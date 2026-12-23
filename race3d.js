/* GT500 3D race renderer - WebGL only, no external libraries. */
(() => {
  'use strict';
  const COURSE_IDS = { 'course-a': 'motegi', 'course-b': 'suzuka', 'course-c': 'fuji' };
  const COURSE_WIDTHS = { motegi: 13.5, suzuka: 13, fuji: 18 };
  const COURSE_LENGTHS = { motegi: 4801.379, suzuka: 5807, fuji: 4563 };
  const cache = new Map();

  const QUALITY_RENDER_SCALE = { low: 0.58, medium: 0.76, high: 1, ultra: 1.12 };
  let sceneTimeOfDay=15.2;
  const clampSceneHour=value=>Math.max(6.5,Math.min(18,Number.isFinite(Number(value))?Number(value):15.2));
  function sceneSunLighting(hour=sceneTimeOfDay){
    const progress=Math.max(0,Math.min(1,(clampSceneHour(hour)-6)/12));
    const elevation=Math.max(.18,Math.sin(progress*Math.PI));
    const horizontal=Math.sqrt(Math.max(.12,1-elevation*elevation));
    const azimuth=(progress-.5)*1.42;
    const direction=[Math.sin(azimuth)*horizontal,elevation,Math.cos(azimuth)*horizontal];
    const warmth=1-Math.max(0,Math.min(1,(elevation-.22)/.66));
    return {direction,sunColor:[1,.985-warmth*.13,.955-warmth*.23],warmth,elevation,progress};
  }
  // Limit fill-rate on integrated GPUs without removing scene geometry or vehicle skins.
  const MAX_RENDER_PIXELS = 1572864;
  // Imported GLB silhouettes and liveries remain visible at every distance; only micro-detail changes.
  const VEHICLE_DETAIL_RADIUS = { low: 48, medium: 66, high: 90, ultra: 120 };
  const TEXTURE_ANISOTROPY = { low: 2, medium: 6, high: 12, ultra: 16 };
  const SMOKE_PARTICLE_LIMIT = { low: 52, medium: 82, high: 128, ultra: 150 };
  const SKID_MARK_LIMIT = { low: 320, medium: 500, high: 720, ultra: 900 };
  let graphicsQuality = 'high';
  let adaptiveRenderScale = 1;
  let resizeCanvas = null;
  let canvas, gl, program, loc, courseBuffer, vertexCount = 0, currentCourse = null;
  let rendererReady=false;
  const raceRenderPerf={setupMs:0,healthMs:0,cameraMs:0,glPrepMs:0,courseMs:0,vehicleMs:0,effectsMs:0,sceneryDrawCalls:0,sceneryChunksTested:0,sceneryChunksDrawn:0,mainMeshMs:0,terrainMs:0,runoffMs:0,motegiSceneryMs:0,roadValidationMs:0,roadSurfaceMs:0,barrierMs:0,startGridMs:0,trackDetailsMs:0,brakingBoardsMs:0,regionalSceneryMs:0,suzukaSceneryMs:0,lastCourseSpike:null};
  const raceRenderHealth={
    frame:0,stage:'waiting',reason:'',course:'-',roadVertices:0,roadBuffer:false,roadBufferBytes:0,
    roadDrawn:false,mainVertices:0,vehicleDraws:0,trackedDrawCalls:0,glError:'未計測',
    updatedAt:0,recoveryAttempted:false
  };
  function updateRaceRenderHealth(stage,reason=''){
    raceRenderHealth.stage=stage;
    raceRenderHealth.reason=reason;
    raceRenderHealth.updatedAt=performance.now();
  }
  let skyProgram, skyLoc, skyBuffer;
  let liveryProgram=null,liveryLoc=null,liveryBuffer=null,activeProjection=null,activeView=null;
  const LIVERY_PANEL_UPLOAD=new Float32Array(30);
  const LIVERY_SIDE_ROWS=17,LIVERY_SIDE_COLS=81;
  const LIVERY_SIDE_UPLOAD=new Float32Array((LIVERY_SIDE_ROWS-1)*(LIVERY_SIDE_COLS-1)*6*5);
  const liveryTextures=new Map();
  const liveryConfigCache=new Map();
  // Curved team-wrap geometry is uploaded once per car mesh, then reused every frame.
  const vehicleLiveryMeshes=new Map();
  let environmentTextureSharp=null,environmentTextureSoft=null;
  const importedVehicleModels=new Map(), importedVehicleMeshes=new Map();
  const sharedVehicleModels=new Set();
  const VEHICLE_MODEL_MAKERS=['honda','toyota','nissan'];
  let vehicleInstancing=null,vehicleInstanceBuffer=null;
  const VEHICLE_WHEEL_INSTANCE_DATA=new Float32Array(64);
  let vehicleModelDbPromise=null, vehicleRestorePromise=null, uintElementIndices=null;
  const vehicleImpostorTextures=new Map(),vehicleImpostorBuildQueue=[];
  let vehicleImpostorProgram=null,vehicleImpostorLoc=null,vehicleImpostorQuadBuffer=null;
  let vehicleImpostorCurrentJob=null,vehicleImpostorBuildScheduled=false;
  let activeRaceCameraMode='follow';
  const SUPRA_LIVERY_NUMBERS=new Set(['1','14','19','37','38','39']);
  const NISSAN_Z_LIVERY_NUMBERS=new Set(['3','12','23','24']);
  const HONDA_CIVIC_LIVERY_NUMBERS=new Set(['8','16','17','64','100']);
  const LIVERY_VERTEX_SHADER=`
    attribute vec3 aPosition; attribute vec2 aUv;
    uniform mat4 uProjection; uniform mat4 uView; uniform mat4 uModel;
    varying vec2 vUv; varying vec3 vViewPosition;
    void main(){
      vUv=aUv;
      gl_Position=uProjection*uView*uModel*vec4(aPosition,1.0);
    }
  `;
  const LIVERY_FRAGMENT_SHADER=`
    precision mediump float;
    uniform sampler2D uTexture;
    varying vec2 vUv;
    void main(){
      vec4 color=texture2D(uTexture,vUv);
      if(color.a<0.08)discard;
      gl_FragColor=color;
    }
  `;
  let particleProgram, particleLoc, particleBuffer;
  const smokeParticles=[];
  let smokeSpawnAccumulator=0,smokeUploadAt=0,smokeVertexCount=0,smokeGpuAllocated=false;
  const smokeUploadData=new Float32Array(150*6*9);
  const SMOKE_CORNERS=[[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,-1,0,0],[1,1,1,1],[-1,1,0,1]];
  const skidMarkSegments=[];
  let skidMarkLast=[null,null],skidMarkBuffer=null,skidMarkUploadAt=0,skidMarkVertexCount=0,skidMarkGpuAllocated=false;
  const skidMarkUploadData=new Float32Array(1000*6*10);
  let cameraSmooth = null, lastCameraMode = '', cockpitSteerSmooth = 0, cameraFrameTime = 0;

  const VERT = `
    attribute vec3 aPosition; attribute vec3 aNormal; attribute vec4 aColor;
    attribute vec4 aInstance0; attribute vec4 aInstance1; attribute vec4 aInstance2; attribute vec4 aInstance3;
    uniform mat4 uProjection; uniform mat4 uView; uniform mat4 uModel; uniform float uVehicleInstanced;
    varying vec3 vNormal; varying vec3 vViewPosition; varying vec3 vWorldPosition; varying vec4 vColor;
    varying vec3 vLocalPosition; varying vec3 vLocalNormal;
    void main(){
      vLocalPosition=aPosition; vLocalNormal=aNormal;
      mat4 activeModel=uModel;
      if(uVehicleInstanced>0.5)activeModel=mat4(aInstance0,aInstance1,aInstance2,aInstance3);
      vec4 world=activeModel*vec4(aPosition,1.0);
      float asphaltMatch=1.0-smoothstep(0.025,0.14,length(aColor.rgb-vec3(0.27,0.29,0.31)));
      // Lift only the asphalt surface color used by the track mesh; keep showroom platforms,
      // concrete buildings and fence geometry at their authored heights.
      if(uVehicleInstanced<0.5&&asphaltMatch>0.55)world.y+=0.10;
      vec4 view=uView*world;
      vViewPosition=view.xyz;vWorldPosition=world.xyz;vNormal=normalize(mat3(uView*activeModel)*aNormal);
      vColor=aColor;gl_Position=uProjection*view;
    }
  `;
  const FRAG = `
    precision mediump float;
    uniform vec3 uLightDirection; uniform vec3 uFogColor; uniform vec3 uSunColor;
    uniform float uFogNear; uniform float uFogFar;
    uniform vec4 uGlbBaseColor; uniform float uGlbPaint; uniform float uGlbWheelMask; uniform float uGlbHighDetail;
    uniform float uVehicleGeneratedPBR;
    uniform sampler2D uVehicleLivery; uniform float uVehicleLiveryEnabled; uniform float uVehicleLiveryType;
    uniform vec4 uVehicleSideLowerRect; uniform vec4 uVehicleSideUpperRect;
    uniform vec4 uVehicleHoodRect; uniform vec4 uVehicleRoofRect; uniform vec4 uVehicleDeckRect;
    uniform vec4 uVehicleFrontRect; uniform vec4 uVehicleRearRect;
    uniform sampler2D uEnvironmentSharp; uniform sampler2D uEnvironmentSoft; uniform float uEnvironmentEnabled;
    varying vec3 vNormal; varying vec3 vViewPosition; varying vec3 vWorldPosition; varying vec4 vColor;
    varying vec3 vLocalPosition; varying vec3 vLocalNormal;
    float hash21(vec2 p){
      p=fract(p*vec2(123.34,456.21));
      p+=vec2(dot(p,p+vec2(45.32)));
      return fract(p.x*p.y);
    }
    float noise21(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
      return mix(mix(hash21(i),hash21(i+vec2(1.0,0.0)),f.x),
                 mix(hash21(i+vec2(0.0,1.0)),hash21(i+vec2(1.0,1.0)),f.x),f.y);
    }
    float srgbChannelToLinear(float c){
      return c <= 0.04045 ? c/12.92 : pow((c+0.055)/1.055,2.4);
    }
    vec3 srgbToLinear(vec3 c){
      return vec3(srgbChannelToLinear(c.r),srgbChannelToLinear(c.g),srgbChannelToLinear(c.b));
    }
    vec3 acesToneMap(vec3 x){
      return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);
    }
    void main(){
      // Static track geometry uses compact lighting; the imported GT500 shell keeps full PBR.
      // Native standard-body cars use the full vehicle material only inside the close-detail radius.
      // Track geometry and distant vehicles stay on the lighter path.
      if(uGlbPaint<0.5&&uVehicleGeneratedPBR<0.5){
        vec3 fastNormal=normalize(vNormal),fastLight=normalize(uLightDirection);
        vec3 fastView=normalize(-vViewPosition);
        float fastDiffuse=max(dot(fastNormal,fastLight),0.0);
        float fastHemi=clamp(fastNormal.y*.5+.5,0.0,1.0);
        vec3 fastAlbedo=srgbToLinear(vColor.rgb);
        // Keep the asphalt's fine-grain/rubbered racing-line feel in the cheaper path.
        float fastAsphaltMask=1.0-smoothstep(.025,.14,length(vColor.rgb-vec3(.27,.29,.31)));
        float fastRoadPolish=0.0;
        if(fastAsphaltMask>.01){
          // Rotated world-space sampling avoids a visible grid while adding asphalt aggregate,
          // aged repair patches and long, low-contrast polished tyre paths.
          vec2 asphaltUv=vec2(vWorldPosition.x*.80-vWorldPosition.z*.60,
            vWorldPosition.x*.60+vWorldPosition.z*.80);
          float fastFine=noise21(asphaltUv*5.2)-.5;
          float fastBroad=noise21(asphaltUv*.19)-.5;
          float fastAggregate=noise21(asphaltUv*24.0)-.5;
          float fastMicroPores=noise21(asphaltUv*46.0);
          float fastPatch=noise21(asphaltUv*.34)-.5;
          float fastPatchEdge=1.0-smoothstep(.018,.064,abs(abs(fastPatch)-.135));
          float fastRubber=noise21(vec2(asphaltUv.x*.075,asphaltUv.y*1.65));
          float fastSeal=noise21(vec2(asphaltUv.x*.22+4.7,asphaltUv.y*.62));
          // Keep the surface slightly polished where repeated GT-car traffic has
          // compacted the aggregate, without turning the whole road into wet asphalt.
          fastRoadPolish=(1.0-smoothstep(.20,.76,fastRubber))*fastAsphaltMask;
          float fastStoneGlint=smoothstep(.76,.94,fastMicroPores);
          float fastStonePores=1.0-smoothstep(.20,.43,fastMicroPores);
          fastAlbedo*=1.0+(fastFine*.067+fastBroad*.078+fastAggregate*.045+fastPatch*.052)*fastAsphaltMask;
          fastAlbedo*=1.0-fastStonePores*.026*fastAsphaltMask;
          fastAlbedo+=vec3(.010,.010,.009)*fastStoneGlint*fastAsphaltMask;
          // Rubbered-in racing lines stay broad and low-contrast rather than looking like painted stripes.
          fastAlbedo*=1.0-(1.0-smoothstep(.20,.76,fastRubber))*.043*fastAsphaltMask;
          // Old sealant and patch boundaries create restrained tonal changes in the pavement.
          fastAlbedo*=1.0-(1.0-smoothstep(.24,.76,fastSeal))*.024*fastAsphaltMask;
          // Fine, irregular repair boundaries add the slight tonal edge of real resurfacing.
          fastAlbedo*=1.0-fastPatchEdge*.032*fastAsphaltMask;
        }
        // Procedural ground detail: fine grass variation, sparse soil and gravel
        // mottling are generated in world space, so they remain stable while driving.
        float greenMask=smoothstep(.025,.105,vColor.g-vColor.r*.92)
          *smoothstep(.018,.09,vColor.g-vColor.b*.96)*(1.0-fastAsphaltMask);
        if(greenMask>.01){
          float grassFine=noise21(vWorldPosition.xz*1.85)-.5;
          float grassPatch=noise21(vWorldPosition.xz*.085)-.5;
          float grassTuft=noise21(vWorldPosition.xz*5.4)-.5;
          float grassDryPatch=smoothstep(.08,.34,grassPatch);
          float grassBladePhase=vWorldPosition.x*2.15+vWorldPosition.z*3.25+grassPatch*4.2;
          float grassBlade=pow(max(0.0,sin(grassBladePhase)),12.0);
          fastAlbedo*=1.0+(grassFine*.105+grassPatch*.23+grassTuft*.055+(grassBlade-.08)*.075)*greenMask;
          fastAlbedo*=vec3(1.0+grassDryPatch*.026,1.0-grassDryPatch*.062,1.0-grassDryPatch*.048)*greenMask
            +vec3(1.0)*(1.0-greenMask);
        }
        float neutralGround=1.0-smoothstep(.045,.15,length(vColor.rgb-vec3(dot(vColor.rgb,vec3(.333)))));
        float gravelMask=neutralGround*(1.0-fastAsphaltMask)
          *smoothstep(.27,.39,dot(vColor.rgb,vec3(.333)))
          *(1.0-smoothstep(.72,.84,dot(vColor.rgb,vec3(.333))));
        if(gravelMask>.01){
          float gravelFine=noise21(vWorldPosition.xz*4.6)-.5;
          float gravelCoarse=noise21(vWorldPosition.xz*.62)-.5;
          float gravelPebbles=noise21(vWorldPosition.xz*9.2);
          float gravelDust=smoothstep(.22,.67,gravelCoarse+.5);
          float gravelFleck=smoothstep(.77,.94,gravelPebbles);
          fastAlbedo*=1.0+(gravelFine*.16+gravelCoarse*.14)*gravelMask;
          fastAlbedo*=vec3(1.0+gravelDust*.045,1.0+gravelDust*.025,1.0-gravelDust*.018)*gravelMask
            +vec3(1.0)*(1.0-gravelMask);
          fastAlbedo+=vec3(.026,.024,.020)*gravelFleck*gravelMask;
        }
        // A slightly lower sky fill and broader direct-light response create more readable
        // sun-facing and shaded surfaces without adding a shadow-map render pass.
        float fastWrapDiffuse=max(0.0,(dot(fastNormal,fastLight)+.16)/1.16);
        float fastAmbient=.48+.25*fastHemi;
        float fastDirect=.49*fastWrapDiffuse;
        vec3 fastColor=fastAlbedo*fastAmbient+fastAlbedo*uSunColor*fastDirect;
        // Keep asphalt matte, while painted metal, glass frames and concrete retain
        // a restrained highlight instead of sharing one plastic-looking specular value.
        float fastSurfaceGloss=mix(.16,.032,fastAsphaltMask);
        fastSurfaceGloss+=fastRoadPolish*.012;
        fastSurfaceGloss=mix(fastSurfaceGloss,.045,greenMask);
        float fastSpec=pow(max(dot(reflect(-fastLight,fastNormal),fastView),0.0),30.0);
        fastColor+=uSunColor*vec3(.085,.10,.115)*fastSpec*fastSurfaceGloss*5.0;
        float fastFog=smoothstep(uFogNear,uFogFar,length(vViewPosition));
        fastColor=mix(fastColor,srgbToLinear(uFogColor),fastFog);
        fastColor=acesToneMap(fastColor);
        fastColor=pow(fastColor,vec3(1.0/2.2));
        gl_FragColor=vec4(fastColor,vColor.a);
        return;
      }
      vec3 localNormal=normalize(vLocalNormal);
      float importedDetail=step(0.5,uGlbPaint);
      float importedGlassMask=importedDetail*(1.0-smoothstep(0.04,0.78,vColor.a));
      float frontSurface=smoothstep(0.30,0.68,localNormal.z);
      float rearSurface=smoothstep(0.30,0.68,-localNormal.z);
      float sideSurface=smoothstep(0.34,0.70,abs(localNormal.x));
      // These masks follow the imported mesh itself: only existing front, side and rear
      // surfaces receive the material layers, so no floating legacy body panels are added.
      float frontSplitterMask=frontSurface*smoothstep(1.78,2.04,vLocalPosition.z)
        *(1.0-smoothstep(0.20,0.36,vLocalPosition.y))
        *(1.0-smoothstep(0.92,1.10,abs(vLocalPosition.x)));
      float rearDiffuserMask=rearSurface*smoothstep(1.76,2.04,-vLocalPosition.z)
        *(1.0-smoothstep(0.22,0.38,vLocalPosition.y))
        *(1.0-smoothstep(0.86,1.08,abs(vLocalPosition.x)));
      float sideSkirtMask=sideSurface*(1.0-smoothstep(0.18,0.34,vLocalPosition.y))
        *smoothstep(0.67,0.82,abs(vLocalPosition.x))
        *(1.0-smoothstep(1.88,2.13,abs(vLocalPosition.z)));
      float rearWingMask=smoothstep(1.86,2.10,-vLocalPosition.z)
        *smoothstep(0.92,1.08,vLocalPosition.y)
        *(1.0-smoothstep(1.36,1.52,vLocalPosition.y))
        *smoothstep(0.42,0.72,abs(localNormal.y));
      float aeroCarbonMask=importedDetail*clamp(max(max(frontSplitterMask,rearDiffuserMask),
        max(sideSkirtMask,rearWingMask)),0.0,1.0);
      // Declared here because this mask is used by the paint pass below.
      float carbonMask=aeroCarbonMask*0.82;
      float headCenterX=uVehicleLiveryType<1.5?0.70:0.73;
      float headCenterY=uVehicleLiveryType<1.5?0.77:(uVehicleLiveryType<2.5?0.74:0.72);
      float headWidth=uVehicleLiveryType<1.5?0.31:0.36;
      float headHeight=uVehicleLiveryType<1.5?0.105:0.085;
      float headAngle=(abs(vLocalPosition.x)-headCenterX)*(uVehicleLiveryType<1.5?0.18:-0.08);
      float headShape=1.0-smoothstep(0.78,1.02,length(vec2(
        (abs(vLocalPosition.x)-headCenterX)/headWidth,
        (vLocalPosition.y-(headCenterY+headAngle))/headHeight)));
      float headlampSurface=importedDetail*frontSurface*smoothstep(1.62,1.92,vLocalPosition.z)
        *headShape*(1.0-importedGlassMask);
      float tailCenterY=uVehicleLiveryType<1.5?0.69:0.70;
      float tailShape=1.0-smoothstep(0.78,1.02,length(vec2(
        (abs(vLocalPosition.x)-0.72)/0.38,(vLocalPosition.y-tailCenterY)/0.09)));
      float taillampSurface=importedDetail*rearSurface*smoothstep(1.68,1.96,-vLocalPosition.z)
        *tailShape*(1.0-importedGlassMask);
      if(uGlbWheelMask>0.5){
        float wheelSide=step(0.62,abs(vLocalPosition.x))*(1.0-step(0.98,abs(vLocalPosition.x)));
        vec2 frontDelta=vec2(vLocalPosition.y-0.36,vLocalPosition.z-1.40);
        vec2 rearDelta=vec2(vLocalPosition.y-0.36,vLocalPosition.z+1.40);
        float frontRadius=length(frontDelta),rearRadius=length(rearDelta);
        float frontRing=step(0.27,frontRadius)*(1.0-step(0.43,frontRadius));
        float rearRing=step(0.27,rearRadius)*(1.0-step(0.43,rearRadius));
        float frontFacing=dot(normalize(localNormal.yz+vec2(0.0001)),normalize(frontDelta+vec2(0.0001)));
        float rearFacing=dot(normalize(localNormal.yz+vec2(0.0001)),normalize(rearDelta+vec2(0.0001)));
        float sideWall=step(0.78,abs(localNormal.x));
        if(wheelSide>0.5&&((frontRing>0.5&&(frontFacing>0.30||sideWall>0.5))
          ||(rearRing>0.5&&(rearFacing>0.30||sideWall>0.5))))discard;
      }
      vec4 paintColor=vColor;
      paintColor.rgb=mix(paintColor.rgb,uGlbBaseColor.rgb,uGlbPaint*paintColor.a);
      // Glass and exposed composite aero are separate surface finishes, not body paint.
      paintColor.rgb=mix(paintColor.rgb,vec3(0.012,0.038,0.052),importedGlassMask*0.94);
      paintColor.rgb=mix(paintColor.rgb,vec3(0.018,0.023,0.029),aeroCarbonMask*0.97);
      paintColor.a=mix(paintColor.a,1.0,uGlbPaint);
      if(uVehicleLiveryEnabled>0.5&&uGlbPaint>0.5&&vColor.a>0.5){
        vec2 decalUv=vec2(0.0); float decalWeight=0.0;
        float sideFacing=smoothstep(0.40,0.72,abs(localNormal.x));
        float sideHeight=clamp((vLocalPosition.y-0.20)/0.82,0.0,1.0);
        float along=clamp((2.36-vLocalPosition.z)/4.72,0.0,1.0);
        if(vLocalPosition.x<0.0)along=1.0-along;
        if(sideFacing>0.01&&vLocalPosition.y>0.20&&vLocalPosition.y<1.12){
          vec4 sideRect=uVehicleSideUpperRect; float sideV=sideHeight;
          if(uVehicleLiveryType>0.5&&uVehicleLiveryType<1.5){
            if(sideHeight<0.48){sideRect=uVehicleSideLowerRect;sideV=sideHeight/0.48;}
            else{sideRect=uVehicleSideUpperRect;sideV=(sideHeight-0.48)/0.52;}
          }
          decalUv=vec2(mix(sideRect.x,sideRect.z,along),mix(sideRect.y,sideRect.w,clamp(sideV,0.0,1.0)));
          decalWeight=sideFacing*(1.0-smoothstep(0.98,1.12,vLocalPosition.y));
        }
        if(uVehicleLiveryType>0.5&&uVehicleLiveryType<3.5&&localNormal.y>0.55){
          vec4 topRect=uVehicleRoofRect;float zFlow=0.0;
          if(vLocalPosition.z>0.62){topRect=uVehicleHoodRect;zFlow=clamp((2.30-vLocalPosition.z)/1.66,0.0,1.0);}
          else if(vLocalPosition.z< -0.62){topRect=uVehicleDeckRect;zFlow=clamp((-0.62-vLocalPosition.z)/1.48,0.0,1.0);}
          else{zFlow=clamp((0.62-vLocalPosition.z)/1.24,0.0,1.0);}
          vec2 topUv=vec2(mix(topRect.x,topRect.z,clamp(vLocalPosition.x/2.0+0.5,0.0,1.0)),
            mix(topRect.y,topRect.w,zFlow));
          float topFacing=smoothstep(0.55,0.80,localNormal.y);
          if(topFacing>decalWeight){decalUv=topUv;decalWeight=topFacing;}
        }
        if(localNormal.z>0.55&&vLocalPosition.z>1.80){
          vec2 frontUv=vec2(
            mix(uVehicleFrontRect.x,uVehicleFrontRect.z,clamp(vLocalPosition.x/2.10+0.5,0.0,1.0)),
            mix(uVehicleFrontRect.y,uVehicleFrontRect.w,1.0-clamp((vLocalPosition.y-0.15)/0.72,0.0,1.0))
          );
          float frontWeight=smoothstep(0.52,0.80,localNormal.z);
          if(frontWeight>decalWeight){decalUv=frontUv;decalWeight=frontWeight;}
        }
        if(localNormal.z< -0.55&&vLocalPosition.z< -1.80){
          vec2 rearUv=vec2(
            mix(uVehicleRearRect.x,uVehicleRearRect.z,clamp(vLocalPosition.x/2.10+0.5,0.0,1.0)),
            mix(uVehicleRearRect.y,uVehicleRearRect.w,1.0-clamp((vLocalPosition.y-0.15)/0.72,0.0,1.0))
          );
          float rearWeight=smoothstep(0.52,0.80,-localNormal.z);
          if(rearWeight>decalWeight){decalUv=rearUv;decalWeight=rearWeight;}
        }
        // Keep the team wrap on painted panels only: glass, carbon aero and lamp lenses
        // retain their own materials instead of receiving a stretched strip of team artwork.
        decalWeight*=1.0-importedGlassMask;
        decalWeight*=1.0-aeroCarbonMask*0.98;
        decalWeight*=1.0-headlampSurface*0.96;
        decalWeight*=1.0-taillampSurface*0.96;
        vec4 decal=texture2D(uVehicleLivery,decalUv);
        paintColor.rgb=mix(paintColor.rgb,decal.rgb,decal.a*decalWeight*0.96);
      }
      // Distant cars keep their imported mesh and team artwork but skip costly micro-surface PBR.
      if(uGlbHighDetail<0.5){
        vec3 distantNormal=normalize(vNormal),distantLight=normalize(uLightDirection);
        vec3 distantView=normalize(-vViewPosition);
        float distantDiffuse=max(dot(distantNormal,distantLight),0.0);
        float distantHemi=clamp(distantNormal.y*.5+.5,0.0,1.0);
        vec3 distantColor=srgbToLinear(paintColor.rgb)*(.60+.20*distantHemi)+srgbToLinear(paintColor.rgb)*uSunColor*(.34*distantDiffuse);
        float distantSpec=pow(max(dot(reflect(-distantLight,distantNormal),distantView),0.0),18.0);
        distantColor+=uSunColor*vec3(.09,.105,.12)*distantSpec;
        float distantFog=smoothstep(uFogNear,uFogFar,length(vViewPosition));
        distantColor=mix(distantColor,srgbToLinear(uFogColor),distantFog);
        distantColor=acesToneMap(distantColor);
        distantColor=pow(distantColor,vec3(1.0/2.2));
        gl_FragColor=vec4(distantColor,paintColor.a);
        return;
      }
      vec3 n=normalize(vNormal), l=normalize(uLightDirection), v=normalize(-vViewPosition);
      float ndl=max(dot(n,l),0.0), ndv=max(dot(n,v),0.001);
      vec3 albedo=srgbToLinear(paintColor.rgb);
      float hi=max(paintColor.r,max(paintColor.g,paintColor.b));
      float lo=min(paintColor.r,min(paintColor.g,paintColor.b));
      float chroma=hi-lo;
      float luminance=(paintColor.r+paintColor.g+paintColor.b)/3.0;
      // Spatially stable micro-grain gives asphalt a less synthetic, uniformly flat finish.
      float neutralSurface=1.0-smoothstep(0.045,0.15,chroma);
      float asphaltMask=neutralSurface*smoothstep(0.13,0.23,luminance)
        *(1.0-smoothstep(0.48,0.72,luminance))*(1.0-uVehicleGeneratedPBR);
      float fineGrain=0.0,broadGrain=0.0,aggregateGrain=0.0,patchGrain=0.0,rubberPolish=0.0;
      if(asphaltMask>0.001){
        vec2 asphaltUv=vec2(vWorldPosition.x*.80-vWorldPosition.z*.60,
          vWorldPosition.x*.60+vWorldPosition.z*.80);
        fineGrain=noise21(asphaltUv*5.2)-0.5;
        broadGrain=noise21(asphaltUv*0.19)-0.5;
        aggregateGrain=noise21(asphaltUv*24.0)-0.5;
        patchGrain=noise21(asphaltUv*.34+vec2(3.1,8.7))-.5;
        rubberPolish=noise21(vec2(asphaltUv.x*.075,asphaltUv.y*1.65));
      }
      float asphaltMicroPores=0.5,asphaltMicroGlint=0.0;
      if(asphaltMask>0.001){
        vec2 microUv=vec2(vWorldPosition.x*.80-vWorldPosition.z*.60,
          vWorldPosition.x*.60+vWorldPosition.z*.80);
        asphaltMicroPores=noise21(microUv*46.0);
        asphaltMicroGlint=smoothstep(.77,.95,asphaltMicroPores);
      }
      // Reuse the existing world-space grain samples for a richer aggregate finish.
      // Detail is stronger without adding extra noise evaluations or another draw pass.
      float asphaltPatchEdge=1.0-smoothstep(.018,.064,abs(abs(patchGrain)-.135));
      albedo*=1.0+(fineGrain*.085+broadGrain*.105+aggregateGrain*.072
        +patchGrain*.071)*asphaltMask;
      albedo*=1.0-(1.0-smoothstep(.18,.48,asphaltMicroPores))*.034*asphaltMask;
      // Irregular, low-contrast repair edges read as resurfaced asphalt rather than decals.
      albedo*=1.0-asphaltPatchEdge*.032*asphaltMask;
      albedo+=vec3(.012,.013,.013)*asphaltMicroGlint*asphaltMask;
      // The darkest lanes are polished by repeated tyre traffic, not painted stripes.
      float rubberWear=smoothstep(0.16,0.78,rubberPolish);
      albedo*=1.0-rubberWear*0.064*asphaltMask;
      // Green turf and foliage receive broad, fine and mottled color variation.
      float greenDominance=paintColor.g-max(paintColor.r,paintColor.b);
      float foliageMask=smoothstep(0.035,0.15,greenDominance)
        *smoothstep(0.11,0.28,paintColor.g)*(1.0-uVehicleGeneratedPBR);
      float turfGrain=0.0,turfFine=0.0,turfTuft=0.0,turfBlade=0.0;
      if(foliageMask>0.001){
        turfGrain=noise21(vWorldPosition.xz*.085)-0.5;
        turfFine=noise21(vWorldPosition.xz*1.9)-0.5;
        turfTuft=noise21(vWorldPosition.xz*5.1)-0.5;
        turfBlade=pow(max(0.0,sin(vWorldPosition.x*2.1+vWorldPosition.z*3.15+turfGrain*4.0)),12.0);
      }
      float turfDryness=smoothstep(.08,.34,turfGrain);
      albedo*=1.0+(turfGrain*.22+turfFine*.11+turfTuft*.055+(turfBlade-.08)*.075)*foliageMask;
      albedo*=vec3(1.0+turfDryness*.026,1.0-turfDryness*.060,1.0-turfDryness*.047)*foliageMask
        +vec3(1.0)*(1.0-foliageMask);
      float roughness=mix(0.78,0.24,smoothstep(0.10,0.72,chroma));
      // Keep very dark slick rubber matte; only the blue-green glass tint receives glass polish.
      float glassLike=(1.0-smoothstep(0.02,0.18,chroma))
        *smoothstep(0.075,0.14,luminance)*(1.0-smoothstep(0.30,0.46,luminance));
      float rubberMask=neutralSurface*(1.0-smoothstep(0.025,0.105,luminance));
      float metalSurface=neutralSurface*smoothstep(0.42,0.62,luminance)*(1.0-smoothstep(0.92,0.98,luminance));
      roughness=mix(roughness,0.13,glassLike*0.72);
      roughness=mix(roughness,0.105,importedGlassMask*0.96);
      roughness=mix(roughness,0.48,aeroCarbonMask*0.82);
      roughness=mix(roughness,0.91,rubberMask);
      roughness=mix(roughness,0.82,asphaltMask);
      roughness=mix(roughness,0.34,metalSurface*0.70);
      roughness=mix(roughness,0.93,foliageMask*0.88);
      // Subtle directional carbon weave on low-gloss composite trim and aero surfaces.
      carbonMask=max(carbonMask,neutralSurface*smoothstep(0.11,0.15,luminance)
        *(1.0-smoothstep(0.235,0.285,luminance))*(1.0-foliageMask)*(1.0-asphaltMask));
      float carbonWeave=0.5;
      if(carbonMask>0.001){
        float weaveA=mod(floor(vWorldPosition.x*42.0)+floor(vWorldPosition.y*42.0),2.0);
        float weaveB=mod(floor(vWorldPosition.y*42.0)+floor(vWorldPosition.z*42.0),2.0);
        carbonWeave=mix(weaveA,weaveB,.42);
      }
      albedo*=1.0+(carbonWeave-.5)*.095*carbonMask;
      roughness=mix(roughness,.42,carbonMask*.74);
      float metalness=0.16*(1.0-smoothstep(0.25,0.72,chroma));
      metalness=mix(metalness,0.76,metalSurface*0.68);
      metalness=mix(metalness,0.24,carbonMask*.78);
      metalness*=1.0-importedGlassMask*0.82;
      metalness*=1.0-foliageMask*0.92;
      vec3 h=normalize(l+v);
      float ndh=max(dot(n,h),0.0), vdh=max(dot(v,h),0.0);
      float a=roughness*roughness, a2=a*a;
      float denom=max(0.001,ndh*ndh*(a2-1.0)+1.0);
      float D=a2/(3.14159265*denom*denom);
      float k=(roughness+1.0)*(roughness+1.0)*0.125;
      float Gv=ndv/(ndv*(1.0-k)+k), Gl=ndl/(ndl*(1.0-k)+k);
      vec3 f0=mix(vec3(0.04),albedo,metalness);
      vec3 F=f0+(1.0-f0)*pow(1.0-vdh,5.0);
      vec3 specular=(D*Gv*Gl*F)/max(0.001,4.0*ndv*max(ndl,0.001));
      // A restrained clearcoat lobe gives painted panels the tight highlight of race-car lacquer.
      float paintMask=smoothstep(0.10,0.42,chroma)*smoothstep(0.13,0.31,luminance);
      float coatA=0.13,coatA2=coatA*coatA*coatA*coatA;
      float coatDen=max(0.001,ndh*ndh*(coatA2-1.0)+1.0);
      float coatD=coatA2/(3.14159265*coatDen*coatDen);
      float coatK=(0.13+1.0)*(0.13+1.0)*0.125;
      float coatGv=ndv/(ndv*(1.0-coatK)+coatK),coatGl=ndl/(ndl*(1.0-coatK)+coatK);
      float coatF=0.04+0.96*pow(1.0-vdh,5.0);
      vec3 clearcoat=vec3(coatD*coatGv*coatGl*coatF/max(0.001,4.0*ndv*max(ndl,0.001)))*paintMask*0.38;
      vec3 diffuseColor=albedo*(1.0-metalness);
      vec3 sky=vec3(0.48,0.57,0.68), ground=vec3(0.20,0.19,0.16);
      float hemi=clamp(n.y*0.5+0.5,0.0,1.0);
      vec3 ambient=mix(ground,sky,hemi)*diffuseColor*0.72;
      vec3 direct=(diffuseColor/3.14159265+specular)*uSunColor*vec3(4.0,3.82,3.55)*ndl;
      // Analytic environment reflection approximates broad sky reflections on polished GT bodywork.
      vec3 reflectedDirection=reflect(-v,n);
      float envLongitude=atan(reflectedDirection.z,reflectedDirection.x);
      float envLatitude=asin(clamp(reflectedDirection.y,-1.0,1.0));
      vec3 environmentTint=mix(vec3(0.105,0.13,0.16),vec3(0.54,0.68,0.82),
        clamp(reflectedDirection.y*0.5+0.5,0.0,1.0));
      if(uEnvironmentEnabled>0.5){
        // A real panoramic lighting probe replaces the old flat blue reflection gradient.
        // A separately blurred probe gives rough paint, carbon and glass distinct response.
        vec2 environmentUv=vec2(envLongitude*0.159154943+0.5,envLatitude*0.318309886+0.5);
        vec3 environmentSharp=srgbToLinear(texture2D(uEnvironmentSharp,environmentUv).rgb);
        vec3 environmentSoft=srgbToLinear(texture2D(uEnvironmentSoft,environmentUv).rgb);
        float environmentBlur=clamp(roughness*1.72,0.0,1.0);
        environmentTint=mix(environmentSharp,environmentSoft,environmentBlur);
      }
      // Broad sky reflections and a restrained grazing-angle Fresnel response give the
      // painted bodywork more depth without adding another texture or render pass.
      float viewFresnel=pow(1.0-ndv,5.0);
      vec3 environmentSpecular=environmentTint*F*(0.30+0.92*(1.0-roughness));
      vec3 edgeReflection=environmentTint*mix(vec3(0.018),albedo*0.20,metalness)
        *viewFresnel*(0.22+0.38*(1.0-roughness));
      vec3 color=ambient+direct+environmentSpecular+edgeReflection+clearcoat;
      // The imported windscreen, side glazing and rear screen receive a dark race-glass
      // tint, soft sky reflection and a restrained moving highlight on their real surfaces.
      float glassFresnel=pow(1.0-ndv,2.35);
      vec3 analyticGlassSky=mix(vec3(0.012,0.026,0.036),vec3(0.30,0.43,0.53),
        clamp(reflectedDirection.y*0.5+0.5,0.0,1.0));
      vec3 glassSky=mix(analyticGlassSky,environmentTint*1.12,0.72);
      color=mix(color,glassSky*(0.64+glassFresnel*0.58),importedGlassMask*0.74);
      float glassStripe=exp(-pow((vLocalPosition.x*0.66+vLocalPosition.y*0.31
        +vLocalPosition.z*0.12-0.36)*7.0,2.0));
      color+=vec3(0.36,0.50,0.60)*glassStripe*importedGlassMask*(0.07+glassFresnel*0.15);
      float glassSeal=smoothstep(0.40,0.78,vColor.a)*(1.0-smoothstep(0.78,0.98,vColor.a))*importedDetail;
      color=mix(color,vec3(0.006,0.011,0.016),glassSeal*0.72);
      // Directional micro-weave gives splitter, skirts, diffuser and rear wing a
      // carbon-composite finish while following the source model's actual aero surfaces.
      float carbonA=mod(floor(vLocalPosition.x*58.0)+floor(vLocalPosition.z*58.0),2.0);
      float carbonB=mod(floor(vLocalPosition.y*58.0)+floor(vLocalPosition.z*58.0),2.0);
      float localCarbonWeave=mix(carbonA,carbonB,0.42);
      color*=1.0+(localCarbonWeave-0.5)*0.105*carbonMask;
      color+=vec3(0.075,0.092,0.11)*pow(max(dot(reflect(-l,n),v),0.0),18.0)*carbonMask*0.16;
      // Headlamp lenses and LED signatures are painted onto the imported front fascia surface.
      float headLed=headlampSurface*(1.0-smoothstep(0.010,0.026,
        abs(vLocalPosition.y-(headCenterY+headAngle+0.012))));
      color=mix(color,vec3(0.49,0.62,0.73),headlampSurface*0.74);
      color+=vec3(0.65,0.82,1.0)*headLed*0.52;
      // Rear lamp lenses are red-tinted; a narrow illuminated band remains visible at speed.
      float tailLed=taillampSurface*(1.0-smoothstep(0.012,0.030,
        abs(vLocalPosition.y-tailCenterY)));
      color=mix(color,vec3(0.24,0.018,0.025),taillampSurface*0.78);
      color+=vec3(1.0,0.035,0.045)*tailLed*0.48;
      // A recessed dark intake with fine horizontal ribs clarifies the front bumper.
      float frontGrille=importedDetail*frontSurface*smoothstep(1.80,2.05,vLocalPosition.z)
        *(1.0-smoothstep(0.34,0.52,vLocalPosition.y))
        *(1.0-smoothstep(0.50,0.72,abs(vLocalPosition.x)));
      float grilleRibs=step(0.52,fract(vLocalPosition.y*48.0));
      color=mix(color,vec3(0.009,0.013,0.017),frontGrille*0.86);
      color+=vec3(0.055,0.068,0.078)*frontGrille*grilleRibs*0.11;
      // Very fine metallic flakes catch the sun only at grazing specular angles.
      float flakeField=0.0;
      if(paintMask>0.001)flakeField=pow(noise21(vWorldPosition.xz*155.0),16.0);
      float flakeHighlight=pow(max(dot(reflect(-l,n),v),0.0),36.0);
      color+=albedo*flakeField*flakeHighlight*paintMask*.085;
      // A broad, soft clear-coat glint rolls across painted panels as the view angle changes.
      // This adds depth to the team liveries without extra textures, passes or draw calls.
      float broadPaintGlint=pow(max(dot(reflect(-l,n),v),0.0),20.0);
      color+=vec3(0.72,0.82,0.94)*broadPaintGlint*paintMask*.052;
      float redLamp=smoothstep(0.42,0.78,paintColor.r)*smoothstep(0.10,0.36,paintColor.r-paintColor.g)*smoothstep(0.08,0.30,paintColor.r-paintColor.b);
      float whiteLamp=step(0.78,hi)*step(0.72,lo);
      color+=vec3(1.0,0.025,0.018)*redLamp*0.42+vec3(0.72,0.86,1.0)*whiteLamp*0.18;
      float fog=smoothstep(uFogNear,uFogFar,length(vViewPosition));
      color=mix(color,srgbToLinear(uFogColor),fog);
      color=acesToneMap(color);
      color=pow(color,vec3(1.0/2.2));
      gl_FragColor=vec4(color,paintColor.a);
    }
  `;
  const SKY_VERT = `
    attribute vec2 aPosition;
    varying vec2 vUv;
    void main(){
      vUv=aPosition*0.5+0.5;
      gl_Position=vec4(aPosition,0.999,1.0);
    }
  `;
  const SKY_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    uniform float uTime;
    uniform float uTrackStyle;
    uniform float uTimeOfDay;
    float hash21(vec2 p){
      p=fract(p*vec2(123.34,456.21));
      p+=vec2(dot(p,p+vec2(45.32)));
      return fract(p.x*p.y);
    }
    float noise21(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.0-2.0*f);
      return mix(mix(hash21(i),hash21(i+vec2(1.0,0.0)),f.x),
                 mix(hash21(i+vec2(0.0,1.0)),hash21(i+vec2(1.0,1.0)),f.x),f.y);
    }
    float clouds(vec2 p){
      float v=0.0,a=0.54;
      for(int i=0;i<3;i++){
        v+=noise21(p)*a;
        p=p*2.03+vec2(7.1,3.7);
        a*=0.5;
      }
      return v;
    }
    void main(){
      float h=clamp(vUv.y,0.0,1.0);
      float dayProgress=clamp((uTimeOfDay-6.0)/12.0,0.0,1.0);
      float sunElevation=max(0.16,sin(dayProgress*3.14159265));
      float goldenHour=1.0-smoothstep(0.20,0.84,sunElevation);
      vec3 horizon=mix(vec3(0.93,0.62,0.46),vec3(0.72,0.80,0.85),1.0-goldenHour*.78);
      vec3 zenith=mix(vec3(0.065,0.105,0.19),vec3(0.115,0.245,0.405),1.0-goldenHour*.20);
      vec3 sky=mix(horizon,zenith,pow(h,0.76));
      vec2 cloudUv=vec2(vUv.x*3.8,vUv.y*2.0+uTime*0.002);
      float cloudField=clouds(cloudUv);
      float cloudMask=smoothstep(0.49,0.75,cloudField)*smoothstep(0.19,0.62,h)*0.48;
      float cloudLight=smoothstep(0.54,0.82,cloudField);
      vec3 cloudColor=mix(vec3(0.62,0.70,0.77),vec3(0.985,0.99,0.99),cloudLight);
      sky=mix(sky,cloudColor,cloudMask);
      float cirrusField=noise21(vec2(vUv.x*18.0,vUv.y*3.6+uTime*0.003));
      float cirrus=smoothstep(0.66,0.84,cirrusField)*smoothstep(0.38,0.72,h)*0.095;
      sky=mix(sky,vec3(0.91,0.95,0.98),cirrus);
      vec2 sunPosition=vec2(mix(0.12,0.82,dayProgress),0.20+sunElevation*.56);
      float sunDistance=length((vUv-sunPosition)*vec2(1.0,1.38));
      float sunDisc=1.0-smoothstep(0.010,0.026,sunDistance);
      float sunGlow=exp(-sunDistance*15.5)*mix(.12,.18,1.0-goldenHour);
      float sunAureole=exp(-sunDistance*5.2)*mix(.032,.052,1.0-goldenHour);
      vec3 sunTint=mix(vec3(1.0,.57,.38),vec3(1.0,.90,.73),1.0-goldenHour);
      sky+=sunTint*(sunDisc*0.66+sunGlow+sunAureole);
      float horizonDelta=(h-0.16)*8.0;
      float horizonGlow=exp(-horizonDelta*horizonDelta)*0.075;
      sky+=mix(vec3(.96,.55,.36),vec3(.95,.83,.70),1.0-goldenHour)*horizonGlow;
      // Fuji's mountain is real scene geometry now; keep only a soft atmospheric
      // horizon here so the old flat, triangular sky silhouette cannot double-render.
      if(uTrackStyle>1.5){
        float farRidge=.205+.018*sin(vUv.x*10.5+.8)+.012*sin(vUv.x*22.0);
        float farMask=1.0-smoothstep(farRidge-.002,farRidge+.002,h);
        sky=mix(sky,vec3(.27,.38,.35),farMask*.92);
        float nearRidge=.176+.018*sin(vUv.x*15.0+1.4)+.012*sin(vUv.x*31.0+.3);
        float nearMask=1.0-smoothstep(nearRidge-.002,nearRidge+.002,h);
        sky=mix(sky,vec3(.16,.29,.22),nearMask*.96);
      }else{
        float lowTown=.167+.010*sin(vUv.x*9.0)+.006*sin(vUv.x*25.0+.5);
        float townMask=1.0-smoothstep(lowTown-.002,lowTown+.002,h);
        sky=mix(sky,vec3(.34,.43,.46),townMask*.75);
      }
      gl_FragColor=vec4(clamp(sky,0.0,1.0),1.0);
    }
  `;
  const PARTICLE_VERT = `
    attribute vec3 aPosition;
    attribute vec2 aUv;
    attribute vec4 aColor;
    uniform mat4 uProjection;
    uniform mat4 uView;
    uniform mat4 uModel;
    varying vec2 vUv;
    varying vec4 vColor;
    void main(){
      vUv=aUv;
      vColor=aColor;
      gl_Position=uProjection*uView*uModel*vec4(aPosition,1.0);
    }
  `;
  const PARTICLE_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    varying vec4 vColor;
    uniform float uTime;
    float hash21(vec2 p){
      p=fract(p*vec2(123.34,456.21));
      p+=vec2(dot(p,p+vec2(45.32)));
      return fract(p.x*p.y);
    }
    float noise21(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
      return mix(mix(hash21(i),hash21(i+vec2(1.0,0.0)),f.x),
        mix(hash21(i+vec2(0.0,1.0)),hash21(i+vec2(1.0,1.0)),f.x),f.y);
    }
    void main(){
      vec2 p=(vUv-vec2(0.5))*2.0;
      float radius=length(p);
      float softEdge=1.0-smoothstep(0.24,1.0,radius);
      float irregular=0.78+0.22*noise21(vUv*5.8+vec2(uTime*.13,uTime*.07));
      float alpha=softEdge*irregular*vColor.a;
      if(alpha<0.008)discard;
      vec3 cloud=vColor.rgb*(0.92+noise21(vUv*8.0+vec2(uTime*.08))*0.12);
      gl_FragColor=vec4(cloud,alpha);
    }
  `;
  function initVehicleImpostorRenderer(){
    try{
      const vertexSource=`
        attribute vec2 aPosition;attribute vec2 aUv;
        uniform mat4 uProjection;uniform mat4 uView;uniform mat4 uModel;
        uniform vec2 uCardSize;uniform vec4 uUvRect;
        varying vec2 vUv;
        void main(){
          vec3 localPosition=vec3(aPosition*uCardSize,0.0);
          vUv=mix(uUvRect.xy,uUvRect.zw,aUv);
          gl_Position=uProjection*uView*uModel*vec4(localPosition,1.0);
        }`;
      const fragmentSource=`
        precision mediump float;
        uniform sampler2D uSprite;varying vec2 vUv;
        void main(){vec4 color=texture2D(uSprite,vUv);if(color.a<0.08)discard;gl_FragColor=color;}
      `;
      const nextProgram=gl.createProgram();
      if(!nextProgram)throw new Error('遠距離車両表示シェーダーを確保できません');
      const vs=compile(gl.VERTEX_SHADER,vertexSource),fs=compile(gl.FRAGMENT_SHADER,fragmentSource);
      gl.attachShader(nextProgram,vs);gl.attachShader(nextProgram,fs);gl.linkProgram(nextProgram);
      gl.deleteShader(vs);gl.deleteShader(fs);
      if(!gl.getProgramParameter(nextProgram,gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(nextProgram)||'遠距離車両表示シェーダーのリンクに失敗しました');
      const nextLoc={
        position:gl.getAttribLocation(nextProgram,'aPosition'),uv:gl.getAttribLocation(nextProgram,'aUv'),
        projection:gl.getUniformLocation(nextProgram,'uProjection'),view:gl.getUniformLocation(nextProgram,'uView'),
        model:gl.getUniformLocation(nextProgram,'uModel'),cardSize:gl.getUniformLocation(nextProgram,'uCardSize'),
        uvRect:gl.getUniformLocation(nextProgram,'uUvRect'),texture:gl.getUniformLocation(nextProgram,'uSprite')
      };
      if(nextLoc.position<0||nextLoc.uv<0||!nextLoc.projection||!nextLoc.view||!nextLoc.model
        ||!nextLoc.cardSize||!nextLoc.uvRect||!nextLoc.texture)
        throw new Error('遠距離車両表示シェーダーの属性またはuniformが不足しています');
      const buffer=gl.createBuffer();
      if(!buffer)throw new Error('遠距離車両表示用板ポリゴンを確保できません');
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([
        -.5,-.5,0,0, .5,-.5,1,0, .5,.5,1,1,
        -.5,-.5,0,0, .5,.5,1,1, -.5,.5,0,1
      ]),gl.STATIC_DRAW);
      vehicleImpostorProgram=nextProgram;vehicleImpostorLoc=nextLoc;vehicleImpostorQuadBuffer=buffer;
    }catch(error){
      console.warn('遠距離車両の板ポリゴン表示は無効です。通常の3D車体を使います:',error);
      vehicleImpostorProgram=null;vehicleImpostorLoc=null;vehicleImpostorQuadBuffer=null;
    }
  }
  function compile(type, source) {
    // Use full fragment precision whenever the active Chrome/WebGL GPU reports support.
    if(type===gl.FRAGMENT_SHADER){
      const precision=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT);
      if(precision&&precision.precision>0)source=source.replace(/precision mediump float;/g,'precision highp float;');
    }
    const sh = gl.createShader(type); gl.shaderSource(sh, source); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'Shader compile failed');
    return sh;
  }
  function buildRacingEnvironmentTextures(hour=sceneTimeOfDay){
    // A lightweight procedural 360-degree lighting probe: sky, sun, treeline,
    // grandstand silhouettes, pit buildings and trackside ground all contribute
    // to reflections without requiring external image downloads or another render pass.
    const width=512,height=256;
    const progress=Math.max(0,Math.min(1,(clampSceneHour(hour)-6)/12));
    const elevation=Math.max(.16,Math.sin(progress*Math.PI));
    const warmth=1-Math.max(0,Math.min(1,(elevation-.20)/.66));
    const source=document.createElement('canvas');
    source.width=width;source.height=height;
    const ctx=source.getContext('2d');
    if(!ctx)return null;

    const sky=ctx.createLinearGradient(0,0,0,height*.58);
    sky.addColorStop(0,'#294c6d');
    sky.addColorStop(.42,'#7595ad');
    sky.addColorStop(.78,warmth>.25?'#c5aaa1':'#b8c7ca');
    sky.addColorStop(1,warmth>.25?'#e6b79b':'#e2d9c9');
    ctx.fillStyle=sky;ctx.fillRect(0,0,width,height*.59);

    // Layered soft cloud banks, with deterministic placement to keep the probe stable.
    for(let i=0;i<42;i++){
      const x=(i*137.5+31)%width;
      const y=18+(i*29%78);
      const rx=18+(i*17%39),ry=4+(i*7%10);
      const cloud=ctx.createRadialGradient(x,y,1,x,y,rx);
      cloud.addColorStop(0,'rgba(250,253,255,.46)');
      cloud.addColorStop(.58,'rgba(231,241,246,.20)');
      cloud.addColorStop(1,'rgba(222,235,242,0)');
      ctx.fillStyle=cloud;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();
    }
    const sunX=width*(.10+progress*.80),sunY=height*(.13+(1-elevation)*.20);
    const sunGlow=ctx.createRadialGradient(sunX,sunY,2,sunX,sunY,74);
    sunGlow.addColorStop(0,'rgba(255,250,231,.96)');
    sunGlow.addColorStop(.12,warmth>.25?'rgba(255,214,179,.66)':'rgba(255,238,204,.62)');
    sunGlow.addColorStop(.42,warmth>.25?'rgba(255,176,137,.23)':'rgba(255,224,181,.19)');
    sunGlow.addColorStop(1,'rgba(255,220,180,0)');
    ctx.fillStyle=sunGlow;ctx.fillRect(sunX-76,sunY-76,152,152);

    // Atmospheric distance layers and an irregular tree-line silhouette.
    for(let layer=0;layer<3;layer++){
      ctx.beginPath();ctx.moveTo(0,126+layer*3);
      for(let x=0;x<=width;x+=8){
        const y=119+layer*4+Math.sin(x*.031+layer*1.7)*3.2
          +Math.sin(x*.087+layer*.6)*1.4;
        ctx.lineTo(x,y);
      }
      ctx.lineTo(width,153+layer*3);ctx.lineTo(0,153+layer*3);ctx.closePath();
      ctx.fillStyle=['#71817e','#53685f','#394f46'][layer];ctx.fill();
    }
    // Distant race-control / pit-building masses and glazed horizontal bands.
    ctx.fillStyle='#68767a';
    ctx.fillRect(42,121,108,15);
    ctx.fillRect(188,124,82,11);
    ctx.fillRect(344,120,116,16);
    ctx.fillStyle='#354d58';
    ctx.fillRect(42,119,108,4);
    ctx.fillRect(188,122,82,3);
    ctx.fillRect(344,118,116,4);
    ctx.fillStyle='rgba(174,207,218,.72)';
    for(let x=47;x<146;x+=12)ctx.fillRect(x,124,7,7);
    for(let x=193;x<265;x+=11)ctx.fillRect(x,126,6,5);
    for(let x=349;x<454;x+=12)ctx.fillRect(x,123,7,8);
    // Grandstand roof lines and fine seat / support rhythm.
    ctx.fillStyle='#303f47';
    ctx.beginPath();ctx.moveTo(8,119);ctx.lineTo(166,116);ctx.lineTo(156,121);ctx.lineTo(17,124);ctx.closePath();ctx.fill();
    ctx.fillRect(12,124,4,13);ctx.fillRect(158,122,4,15);
    ctx.fillStyle='#9aadb0';
    for(let x=22;x<155;x+=5)ctx.fillRect(x,128+(x%3),1,5);
    ctx.fillStyle='#394951';
    ctx.fillRect(277,123,57,3);
    ctx.fillRect(283,126,3,11);ctx.fillRect(326,126,3,11);

    const ground=ctx.createLinearGradient(0,132,0,height);
    ground.addColorStop(0,'#5c6c58');
    ground.addColorStop(.18,'#4b604b');
    ground.addColorStop(.56,'#303e37');
    ground.addColorStop(1,'#182128');
    ctx.fillStyle=ground;ctx.fillRect(0,132,width,height);
    // Receding runoff, pit-wall and asphalt strips add recognisable motorsport reflections.
    ctx.fillStyle='#8e9892';ctx.fillRect(0,145,width,4);
    ctx.fillStyle='#343d42';ctx.fillRect(0,151,width,7);
    ctx.fillStyle='#bdc2bd';ctx.fillRect(0,151,width,1);
    ctx.fillStyle='#4a5557';
    for(let x=0;x<width;x+=24)ctx.fillRect(x,159,12,2);
    ctx.fillStyle='rgba(133,157,129,.27)';
    for(let y=169;y<height;y+=13){
      ctx.fillRect(0,y,width,1);
    }

    // Blur the panorama horizontally with wraparound, avoiding a visible seam at 0/360°.
    const expanded=document.createElement('canvas');
    expanded.width=width*3;expanded.height=height;
    const ex=expanded.getContext('2d');
    const soft=document.createElement('canvas');
    soft.width=width;soft.height=height;
    const sx=soft.getContext('2d');
    if(ex&&sx){
      ex.filter='blur(8px)';
      ex.drawImage(source,0,0);ex.drawImage(source,width,0);ex.drawImage(source,width*2,0);
      sx.drawImage(expanded,width,0,width,height,0,0,width,height);
    }else{
      sx?.drawImage(source,0,0);
    }

    const upload=(image,withMips)=>{
      const texture=gl.createTexture();
      if(!texture)return null;
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,withMips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
      if(withMips)gl.generateMipmap(gl.TEXTURE_2D);
      return texture;
    };
    try{
      const sharp=upload(source,true),softTexture=upload(soft,true);
      if(!sharp||!softTexture)throw new Error('environment texture allocation failed');
      return {sharp,soft:softTexture};
    }catch(error){
      console.warn('Racing environment reflections unavailable:',error);
      return null;
    }
  }
  function installWebGLResourceTracking(context){
    const methods=[
      ['createBuffer','bufferCreate',true],
      ['createTexture','textureCreate',true],
      ['bufferData','bufferStore',false],
      ['texImage2D','textureUpload',false]
    ];
    let installed=0;
    for(const [method,kind,needsResult] of methods){
      const original=context[method];
      if(typeof original!=='function')continue;
      try{
        const wrapped=function(){
          const result=original.apply(this,arguments);
          if(!needsResult||result)window.GT500Performance?.recordResourceEvent?.(kind);
          return result;
        };
        Object.defineProperty(context,method,{value:wrapped,configurable:true,writable:true});
        if(context[method]===wrapped)installed++;
      }catch(error){
        // Resource telemetry is optional; a browser that forbids method wrapping
        // still runs the original renderer unchanged.
      }
    }
    window.GT500Performance?.setResourceTracking?.(installed===methods.length);
  }
  function init() {
    rendererReady=false;
    // A previous init may have failed after the WebGL context was created but
    // before the main uniform table existed. Rebuild all shader handles together.
    loc=null;skyLoc=null;liveryLoc=null;particleLoc=null;
    program=null;skyProgram=null;liveryProgram=null;particleProgram=null;
    cockpitDisplayResources=null;
    vehicleImpostorTextures.clear();vehicleImpostorBuildQueue.length=0;vehicleImpostorCurrentJob=null;
    vehicleImpostorBuildScheduled=false;vehicleImpostorProgram=null;vehicleImpostorLoc=null;vehicleImpostorQuadBuffer=null;
    canvas = document.getElementById('race-canvas');
    if(!canvas)throw new Error('3D描画Canvasが見つかりません。');
    gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGLを利用できません。Chromeのハードウェアアクセラレーションを確認してください。');
    installWebGLResourceTracking(gl);
    uintElementIndices=gl.getExtension('OES_element_index_uint');
    program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Shader link failed');
    gl.useProgram(program);
    liveryProgram=gl.createProgram();
    gl.attachShader(liveryProgram,compile(gl.VERTEX_SHADER,LIVERY_VERTEX_SHADER));
    gl.attachShader(liveryProgram,compile(gl.FRAGMENT_SHADER,LIVERY_FRAGMENT_SHADER));
    gl.linkProgram(liveryProgram);
    if(!gl.getProgramParameter(liveryProgram,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(liveryProgram)||'Livery shader link failed');
    liveryLoc={
      position:gl.getAttribLocation(liveryProgram,'aPosition'),
      uv:gl.getAttribLocation(liveryProgram,'aUv'),
      projection:gl.getUniformLocation(liveryProgram,'uProjection'),
      view:gl.getUniformLocation(liveryProgram,'uView'),
      model:gl.getUniformLocation(liveryProgram,'uModel'),
      texture:gl.getUniformLocation(liveryProgram,'uTexture')
    };
    liveryBuffer=gl.createBuffer();
    if(!liveryBuffer)throw new Error('カラーリング画像用バッファを確保できません');
    particleProgram=gl.createProgram();
    gl.attachShader(particleProgram,compile(gl.VERTEX_SHADER,PARTICLE_VERT));
    gl.attachShader(particleProgram,compile(gl.FRAGMENT_SHADER,PARTICLE_FRAG));
    gl.linkProgram(particleProgram);
    if(!gl.getProgramParameter(particleProgram,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(particleProgram)||'Particle shader link failed');
    particleLoc={
      position:gl.getAttribLocation(particleProgram,'aPosition'),
      uv:gl.getAttribLocation(particleProgram,'aUv'),
      color:gl.getAttribLocation(particleProgram,'aColor'),
      projection:gl.getUniformLocation(particleProgram,'uProjection'),
      view:gl.getUniformLocation(particleProgram,'uView'),
      model:gl.getUniformLocation(particleProgram,'uModel'),
      time:gl.getUniformLocation(particleProgram,'uTime')
    };
    particleBuffer=gl.createBuffer();smokeUploadAt=0;smokeVertexCount=0;smokeGpuAllocated=false;
    skidMarkBuffer=gl.createBuffer();skidMarkUploadAt=0;skidMarkVertexCount=0;skidMarkGpuAllocated=false;
    skyProgram=gl.createProgram();
    gl.attachShader(skyProgram,compile(gl.VERTEX_SHADER,SKY_VERT));
    gl.attachShader(skyProgram,compile(gl.FRAGMENT_SHADER,SKY_FRAG));
    gl.linkProgram(skyProgram);
    if(!gl.getProgramParameter(skyProgram,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(skyProgram)||'Sky shader link failed');
    skyLoc={position:gl.getAttribLocation(skyProgram,'aPosition'),time:gl.getUniformLocation(skyProgram,'uTime'),
      trackStyle:gl.getUniformLocation(skyProgram,'uTrackStyle'),timeOfDay:gl.getUniformLocation(skyProgram,'uTimeOfDay')};
    skyBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,skyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    gl.useProgram(program);
    loc = {
      pos: gl.getAttribLocation(program, 'aPosition'), normal: gl.getAttribLocation(program, 'aNormal'), color: gl.getAttribLocation(program, 'aColor'),
      instance0:gl.getAttribLocation(program,'aInstance0'),instance1:gl.getAttribLocation(program,'aInstance1'),
      instance2:gl.getAttribLocation(program,'aInstance2'),instance3:gl.getAttribLocation(program,'aInstance3'),
      vehicleInstanced:gl.getUniformLocation(program,'uVehicleInstanced'),
      projection: gl.getUniformLocation(program, 'uProjection'), view: gl.getUniformLocation(program, 'uView'), model: gl.getUniformLocation(program, 'uModel'),
      light: gl.getUniformLocation(program, 'uLightDirection'), sunColor:gl.getUniformLocation(program,'uSunColor'), fog: gl.getUniformLocation(program, 'uFogColor'),
      fogNear: gl.getUniformLocation(program, 'uFogNear'), fogFar: gl.getUniformLocation(program, 'uFogFar'),
      glbBaseColor:gl.getUniformLocation(program,'uGlbBaseColor'),glbPaint:gl.getUniformLocation(program,'uGlbPaint'),
      glbWheelMask:gl.getUniformLocation(program,'uGlbWheelMask'),glbHighDetail:gl.getUniformLocation(program,'uGlbHighDetail'),
      vehicleGeneratedPBR:gl.getUniformLocation(program,'uVehicleGeneratedPBR'),
      vehicleLivery:gl.getUniformLocation(program,'uVehicleLivery'),
      vehicleLiveryEnabled:gl.getUniformLocation(program,'uVehicleLiveryEnabled'),vehicleLiveryType:gl.getUniformLocation(program,'uVehicleLiveryType'),
      vehicleSideLowerRect:gl.getUniformLocation(program,'uVehicleSideLowerRect'),vehicleSideUpperRect:gl.getUniformLocation(program,'uVehicleSideUpperRect'),
      vehicleHoodRect:gl.getUniformLocation(program,'uVehicleHoodRect'),vehicleRoofRect:gl.getUniformLocation(program,'uVehicleRoofRect'),
      vehicleDeckRect:gl.getUniformLocation(program,'uVehicleDeckRect'),vehicleFrontRect:gl.getUniformLocation(program,'uVehicleFrontRect'),
      vehicleRearRect:gl.getUniformLocation(program,'uVehicleRearRect'),
      environmentSharp:gl.getUniformLocation(program,'uEnvironmentSharp'),environmentSoft:gl.getUniformLocation(program,'uEnvironmentSoft'),
      environmentEnabled:gl.getUniformLocation(program,'uEnvironmentEnabled')
    };
    initVehicleImpostorRenderer();
    const initialLighting=sceneSunLighting(sceneTimeOfDay);
    gl.uniform3f(loc.light,initialLighting.direction[0],initialLighting.direction[1],initialLighting.direction[2]);
    gl.uniform3f(loc.sunColor,initialLighting.sunColor[0],initialLighting.sunColor[1],initialLighting.sunColor[2]);
    vehicleInstancing=gl.getExtension('ANGLE_instanced_arrays');
    vehicleInstanceBuffer=vehicleInstancing?gl.createBuffer():null;
    if(vehicleInstanceBuffer){
      gl.bindBuffer(gl.ARRAY_BUFFER,vehicleInstanceBuffer);
      gl.bufferData(gl.ARRAY_BUFFER,VEHICLE_WHEEL_INSTANCE_DATA.byteLength,gl.DYNAMIC_DRAW);
    }
    gl.uniform1f(loc.vehicleInstanced,0);
    gl.uniform1f(loc.vehicleGeneratedPBR,0);
    const environmentTextures=buildRacingEnvironmentTextures(sceneTimeOfDay);
    environmentTextureSharp=environmentTextures?.sharp||null;
    environmentTextureSoft=environmentTextures?.soft||null;
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,environmentTextureSharp);
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,environmentTextureSoft);
    gl.uniform1i(loc.environmentSharp,1);gl.uniform1i(loc.environmentSoft,2);
    gl.uniform1f(loc.environmentEnabled,environmentTextureSharp&&environmentTextureSoft?1:0);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(loc.glbPaint,0);gl.uniform1f(loc.glbWheelMask,0);gl.uniform1f(loc.glbHighDetail,1);
    gl.uniform1f(loc.vehicleLiveryEnabled,0);
    restoreVehicleModels().then(()=>queueVehicleImpostorBuilds())
      .catch(error=>console.warn('Saved GT500 GLB models could not be restored:',error));
    courseBuffer = gl.createBuffer(); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.clearColor(0.57, 0.70, 0.75, 1);
    const resize = () => {
      const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
      const deviceScale = Math.min(window.devicePixelRatio || 1, 2);
      const qualityScale = QUALITY_RENDER_SCALE[graphicsQuality] || QUALITY_RENDER_SCALE.high;
      // Bound framebuffer allocation on integrated GPUs while preserving all scene geometry and shader detail.
      const pixelBudgetScale = Math.sqrt(MAX_RENDER_PIXELS / Math.max(1, w * h));
      const viewportLimits = gl.getParameter(gl.MAX_VIEWPORT_DIMS) || [w * 2.25, h * 2.25];
      const viewportScale = Math.min(viewportLimits[0] / w, viewportLimits[1] / h);
      const requestedScale = deviceScale * qualityScale * adaptiveRenderScale;
      const renderScale = Math.max(0.5, Math.min(2.25, requestedScale, pixelBudgetScale, viewportScale));
      const W = Math.max(1, Math.floor(w * renderScale)), H = Math.max(1, Math.floor(h * renderScale));
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resizeCanvas = resize;
    new ResizeObserver(resize).observe(canvas); window.addEventListener('resize', resize); resize();
    canvas.addEventListener('pointerdown',event=>{
      if(!showroomActive)return;
      showroomDragging=true;showroomPointerX=event.clientX;
      try{canvas.setPointerCapture(event.pointerId);}catch{}
    });
    canvas.addEventListener('pointermove',event=>{
      if(!showroomDragging)return;
      showroomYaw+=(event.clientX-showroomPointerX)*0.009;
      showroomPointerX=event.clientX;
    });
    const releaseShowroomPointer=()=>{showroomDragging=false;};
    canvas.addEventListener('pointerup',releaseShowroomPointer);
    canvas.addEventListener('pointercancel',releaseShowroomPointer);
    canvas.addEventListener('lostpointercapture',releaseShowroomPointer);
    // The renderer is ready only after the primary, livery, particle and sky
    // programs all have their expected uniform/attribute records.
    if(!program||!loc||loc.projection===undefined||loc.view===undefined
      ||!liveryProgram||!liveryLoc||liveryLoc.projection===undefined
      ||!particleProgram||!particleLoc||particleLoc.projection===undefined
      ||!skyProgram||!skyLoc||skyLoc.position===undefined||skyLoc.trackStyle===undefined){
      throw new Error('3D描画シェーダーの初期化が完了していません。');
    }
    rendererReady=true;
  }
  function resetFailedRendererInit(){
    rendererReady=false;loc=null;skyLoc=null;liveryLoc=null;particleLoc=null;vehicleInstancing=null;vehicleInstanceBuffer=null;vehicleLiveryMeshes.clear();liveryBuildTarget=null;
    program=null;skyProgram=null;liveryProgram=null;particleProgram=null;
    environmentTextureSharp=null;environmentTextureSoft=null;
    gl=null;resizeCanvas=null;vehicleInstancing=null;vehicleInstanceBuffer=null;
    vehicleImpostorTextures.clear();vehicleImpostorBuildQueue.length=0;vehicleImpostorCurrentJob=null;
    vehicleImpostorBuildScheduled=false;vehicleImpostorProgram=null;vehicleImpostorLoc=null;vehicleImpostorQuadBuffer=null;
  }
  const CAMERA_WORLD_UP=[0,1,0];
  const RACE_EYE_SCRATCH=[0,0,0],RACE_TARGET_SCRATCH=[0,0,0];
  const RACE_PROJECTION_SCRATCH=new Float32Array(16),RACE_VIEW_SCRATCH=new Float32Array(16);
  function mixScalar(a,b,t){return a+(b-a)*t;}
  function mixHeading(a,b,t){return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;}
  function mixTrackProgress(a,b,t){
    let delta=b-a;
    if(delta<-.5)delta+=1;else if(delta>.5)delta-=1;
    return (a+delta*t+1)%1;
  }
  function clampFinite(value,min,max){return Math.max(min,Math.min(max,Number.isFinite(value)?value:min));}
  function springCameraVector(position,velocity,destination,dt,omega,decay){
    for(let i=0;i<3;i++){
      const error=position[i]-destination[i];
      const impulse=velocity[i]+omega*error;
      position[i]=destination[i]+(error+impulse*dt)*decay;
      velocity[i]=(velocity[i]-omega*impulse*dt)*decay;
    }
  }
  function perspective(fovy,aspect,near,far,out=null){
    const m=out||new Float32Array(16),f=1/Math.tan(fovy/2),nf=1/(near-far);
    m.fill(0);
    m[0]=f/aspect;m[5]=f;m[10]=(far+near)*nf;m[11]=-1;m[14]=2*far*near*nf;
    return m;
  }
  // Scalar look-at construction avoids the many temporary arrays/functions created
  // by Array.map/reduce/cross products on every race frame.
  function lookAt(eye,target,up=CAMERA_WORLD_UP,out=null){
    const m=out||new Float32Array(16),ex=eye[0],ey=eye[1],ez=eye[2];
    let zx=ex-target[0],zy=ey-target[1],zz=ez-target[2];
    let length=Math.hypot(zx,zy,zz)||1;zx/=length;zy/=length;zz/=length;
    let xx=up[1]*zz-up[2]*zy,xy=up[2]*zx-up[0]*zz,xz=up[0]*zy-up[1]*zx;
    length=Math.hypot(xx,xy,xz)||1;xx/=length;xy/=length;xz/=length;
    const yx=zy*xz-zz*xy,yy=zz*xx-zx*xz,yz=zx*xy-zy*xx;
    m[0]=xx;m[1]=yx;m[2]=zx;m[3]=0;
    m[4]=xy;m[5]=yy;m[6]=zy;m[7]=0;
    m[8]=xz;m[9]=yz;m[10]=zz;m[11]=0;
    m[12]=-(xx*ex+xy*ey+xz*ez);
    m[13]=-(yx*ex+yy*ey+yz*ez);
    m[14]=-(zx*ex+zy*ey+zz*ez);m[15]=1;
    return m;
  }
  const modelMatrixScratch=new Float32Array(16);
  const wheelMatrixScratch=new Float32Array(16);
  const VEHICLE_WORLD_POSITION_SCRATCH=[0,0,0];
  const VEHICLE_SAMPLE_POSITION_SCRATCH=[0,0,0];
  const VEHICLE_IMPOSTOR_POSITION_SCRATCH=[0,0,0];
  const steeringMatrixScratch=new Float32Array(16);
  function modelMatrix(p, yaw) {
    return modelMatrixXYZ(p[0],p[1],p[2],yaw);
  }
  function modelMatrixXYZ(x,y,z,yaw){
    const c=Math.cos(yaw),s=Math.sin(yaw),m=modelMatrixScratch;
    m[0]=c;m[1]=0;m[2]=-s;m[3]=0;
    m[4]=0;m[5]=1;m[6]=0;m[7]=0;
    m[8]=s;m[9]=0;m[10]=c;m[11]=0;
    m[12]=x;m[13]=y;m[14]=z;m[15]=1;
    return m;
  }
  const vehicleBodyMatrixScratch=new Float32Array(16);
  function vehicleBodyMatrix(p,yaw,lateralG=0,longitudinalAccel=0){
    // GT500 slick-tyre chassis movement: subtle body roll under lateral load and
    // nose lift/dive under acceleration/braking. Wheels remain independently grounded.
    const pitch=Math.max(-.032,Math.min(.032,-(Number(longitudinalAccel)||0)*.00145));
    const roll=Math.max(-.038,Math.min(.038,(Number(lateralG)||0)*.011));
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),
      cr=Math.cos(roll),sr=Math.sin(roll),m=vehicleBodyMatrixScratch;
    // R = yaw * roll * pitch, pivoted close to the chassis centre of gravity.
    m[0]=cy*cr;m[1]=sr;m[2]=-sy*cr;m[3]=0;
    m[4]=-cy*sr*cp+sy*sp;m[5]=cr*cp;m[6]=sy*sr*cp+cy*sp;m[7]=0;
    m[8]=cy*sr*sp+sy*cp;m[9]=-cr*sp;m[10]=-sy*sr*sp+cy*cp;m[11]=0;
    const pivotY=.44;
    m[12]=p[0]-m[4]*pivotY;
    m[13]=p[1]+pivotY-m[5]*pivotY;
    m[14]=p[2]-m[6]*pivotY;m[15]=1;
    return m;
  }
  function bindInterleaved(buffer, stride, colorType, normalized, colorOffset) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(loc.pos); gl.vertexAttribPointer(loc.pos,3,gl.FLOAT,false,stride,0);
    gl.enableVertexAttribArray(loc.normal); gl.vertexAttribPointer(loc.normal,3,gl.FLOAT,false,stride,12);
    gl.enableVertexAttribArray(loc.color); gl.vertexAttribPointer(loc.color,4,colorType,normalized,stride,colorOffset);
  }
  function parseHex(hex) {
    // Geometry builders pass both CSS hex colors and already-normalized RGBA arrays.
    // Preserve array channels instead of accidentally parsing their string form as white.
    if(Array.isArray(hex)||ArrayBuffer.isView(hex)){
      const channels=Array.from(hex).slice(0,4).map(Number);
      const scale=Math.max(...channels.slice(0,3))>1?255:1;
      return [
        Math.max(0,Math.min(1,(channels[0]||0)/scale)),
        Math.max(0,Math.min(1,(channels[1]||0)/scale)),
        Math.max(0,Math.min(1,(channels[2]||0)/scale)),
        channels.length>3?Math.max(0,Math.min(1,Number.isFinite(channels[3])?channels[3]:1)):1
      ];
    }
    const h=String(hex||'#dddddd').replace('#','');
    const n=parseInt(h.length===3?h.split('').map(x=>x+x).join(''):h,16)||0xffffff;
    return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255,1];
  }
  function boxData(parts, center, size, color) {
    const [cx,cy,cz]=center, [sx,sy,sz]=size, col=parseHex(color);
    const v=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(p=>[cx+p[0]*sx/2,cy+p[1]*sy/2,cz+p[2]*sz/2]);
    const faces=[[0,2,1,0,3,2],[4,5,6,4,6,7],[0,1,5,0,5,4],[3,7,6,3,6,2],[0,4,7,0,7,3],[1,2,6,1,6,5]];
    for(const f of faces){ for(let i=0;i<6;i+=3){const a=v[f[i]],b=v[f[i+1]],c=v[f[i+2]];const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],ac=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];let n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];const d=Math.hypot(...n)||1;n=n.map(x=>x/d);for(const p of [a,b,c])parts.push(...p,...n,...col);}}
  }
  function pushQuad(data,a,b,c,d,color){
    // Accept both CSS hex strings and normalized RGBA arrays at every call site.
    // Manufacturer-specific body details sometimes pass the original livery string.
    const col=parseHex(color);
    const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],ac=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    let n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
    const len=Math.hypot(...n)||1;n=n.map(v=>v/len);
    for(const p of [a,b,c,a,c,d])data.push(p[0],p[1],p[2],n[0],n[1],n[2],...col);
  }
  function pushTriangle(data,a,b,c,color){
    const col=parseHex(color);
    const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],ac=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    let n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
    const len=Math.hypot(...n)||1;n=n.map(v=>v/len);
    data.push(a[0],a[1],a[2],n[0],n[1],n[2],...col,b[0],b[1],b[2],n[0],n[1],n[2],...col,c[0],c[1],c[2],n[0],n[1],n[2],...col);
  }
  function sectionShell(data,sections,color,skipCell=null){
    // Dense Catmull-Rom body stations and interpolated vertex normals produce
    // continuous fender, bonnet, roof and rear-quarter surfaces without faceted bands.
    const values=sections.map(s=>[s.w,s.bottom,s.shoulder,s.tw,s.top,s.z]);
    const sample=(p0,p1,p2,p3,t)=>{
      const t2=t*t,t3=t2*t;
      return p1.map((v,i)=>Math.max(-20,Math.min(20,0.5*((2*v)+(-p0[i]+p2[i])*t+(2*p0[i]-5*v+4*p2[i]-p3[i])*t2+(-p0[i]+3*v-3*p2[i]+p3[i])*t3))));
    };
    const dense=[];
    for(let i=0;i<values.length-1;i++){
      const p0=values[Math.max(0,i-1)],p1=values[i],p2=values[i+1],p3=values[Math.min(values.length-1,i+2)];
      for(let j=0;j<12;j++)dense.push(sample(p0,p1,p2,p3,j/12));
    }
    dense.push(values[values.length-1]);
    const rings=dense.map(v=>{
      const [w,bottom,shoulder,tw,top,z]=v;
      const control=[
        [-w*.5,bottom,z],[w*.5,bottom,z],
        [w*.5,shoulder,z],[w*.5*.82,shoulder+(top-shoulder)*.56,z],
        [tw*.5,top,z],[-tw*.5,top,z],
        [-w*.5*.82,shoulder+(top-shoulder)*.56,z],[-w*.5,shoulder,z]
      ];
      const smooth=[];
      for(let k=0;k<control.length;k++){
        const p0=control[(k+control.length-1)%control.length],p1=control[k];
        const p2=control[(k+1)%control.length],p3=control[(k+2)%control.length];
        for(let j=0;j<4;j++)smooth.push(sample(p0,p1,p2,p3,j/4));
      }
      return smooth;
    });
    const normals=rings.map((ring,i)=>ring.map((point,k)=>{
      const before=rings[Math.max(0,i-1)][k],after=rings[Math.min(rings.length-1,i+1)][k];
      const aroundA=ring[(k+ring.length-1)%ring.length],aroundB=ring[(k+1)%ring.length];
      const along=[after[0]-before[0],after[1]-before[1],after[2]-before[2]];
      const around=[aroundB[0]-aroundA[0],aroundB[1]-aroundA[1],aroundB[2]-aroundA[2]];
      let n=[along[1]*around[2]-along[2]*around[1],along[2]*around[0]-along[0]*around[2],along[0]*around[1]-along[1]*around[0]];
      const len=Math.hypot(...n)||1;
      return n.map(v=>v/len);
    }));
    const emit=(i,k)=>{
      const p=rings[i][k],n=normals[i][k];
      data.push(p[0],p[1],p[2],n[0],n[1],n[2],...color);
    };
    for(let i=0;i<rings.length-1;i++)for(let k=0;k<rings[i].length;k++){
      const next=(k+1)%rings[i].length;
      if(typeof skipCell==='function'){
        const a=rings[i][k],b=rings[i+1][k],c=rings[i+1][next],d=rings[i][next];
        const z=(a[2]+b[2]+c[2]+d[2])*.25,y=(a[1]+b[1]+c[1]+d[1])*.25;
        if(skipCell(z,y,k))continue;
      }
      emit(i,k);emit(i+1,k);emit(i+1,next);
      emit(i,k);emit(i+1,next);emit(i,next);
    }
    for(let k=1;k<rings[0].length-1;k++){
      pushTriangle(data,rings[0][0],rings[0][k],rings[0][k+1],color);
      pushTriangle(data,rings[rings.length-1][0],rings[rings.length-1][k+1],rings[rings.length-1][k],color);
    }
  }
  function cylinderX(data,cx,cy,cz,radius,width,color){
    const col=parseHex(color),segments=32,x0=cx-width*.5,x1=cx+width*.5;
    const left=[],right=[];
    for(let i=0;i<segments;i++){
      const a=i*Math.PI*2/segments,y=cy+Math.cos(a)*radius,z=cz+Math.sin(a)*radius;
      left.push([x0,y,z]);right.push([x1,y,z]);
    }
    for(let i=0;i<segments;i++){
      const j=(i+1)%segments;pushQuad(data,left[i],right[i],right[j],left[j],col);
      pushTriangle(data,[x0,cy,cz],left[j],left[i],col);
      pushTriangle(data,[x1,cy,cz],right[i],right[j],col);
    }
  }
  function cylinderZ(data,cx,cy,cz,radius,depth,color){
    const col=parseHex(color),segments=32,z0=cz-depth*.5,z1=cz+depth*.5,front=[],back=[];
    for(let i=0;i<segments;i++){
      const a=i*Math.PI*2/segments,x=cx+Math.cos(a)*radius,y=cy+Math.sin(a)*radius;
      front.push([x,y,z1]);back.push([x,y,z0]);
    }
    for(let i=0;i<segments;i++){
      const j=(i+1)%segments;
      pushQuad(data,back[i],back[j],front[j],front[i],col);
      pushTriangle(data,[cx,cy,z0],back[j],back[i],col);
      pushTriangle(data,[cx,cy,z1],front[i],front[j],col);
    }
  }
  function wheelSpokes(data,cx,cy,cz,rimColor='#c5cdd0',width=.34){
    const lateral=width/.34;
    for(const side of [-1,1]){
      const x=cx+side*.194*lateral;
      for(let i=0;i<12;i++){
        const a=i*Math.PI*2/12,half=.030;
        const point=(r,t)=>[x,cy+Math.sin(t)*r,cz+Math.cos(t)*r];
        const p1=point(.045,a-half),p2=point(.178,a-half*.58),p3=point(.178,a+half*.58),p4=point(.045,a+half);
        if(side>0)pushQuad(data,p1,p2,p3,p4,parseHex(rimColor));
        else pushQuad(data,p4,p3,p2,p1,parseHex(rimColor));
      }
      cylinderX(data,cx,cy,cz,.058,.405*lateral,rimColor);
      // GT500 centre-lock hub: layered locknut, retaining ring and six visible fasteners.
      cylinderX(data,cx+side*.207*lateral,cy,cz,.043,.020,'#59656d');
      cylinderX(data,cx+side*.220*lateral,cy,cz,.029,.010,'#c0c9ce');
      cylinderX(data,cx+side*.228*lateral,cy,cz,.014,.008,'#303a41');
      for(let bolt=0;bolt<8;bolt++){
        const a=bolt*Math.PI*2/8;
        cylinderX(data,cx+side*.220*lateral,cy+Math.sin(a)*.047,cz+Math.cos(a)*.047,.006,.010,'#dce2e4');
      }
    }
  }
  function buildTrackDetails(course){
    const pts=visualPath(course),n=pts.length,half=course.width*.5;
    const lift=course.id==='motegi'?.85:course.id==='suzuka'?.06:.48,data=[];
    const red=parseHex('#b52f39'),white=parseHex('#e9e8df'),edgeWhite=parseHex('#f4f3e9');
    const kerbConcrete=parseHex('#858b87'),kerbGroove=parseHex('#555d5a');
    const seamColor=parseHex('#353a3a'),rubberBase=[.218,.229,.233,1];
    const rubberContact=[.184,.193,.197,1];
    const repairDark=parseHex('#3e4546'),repairLight=parseHex('#484e4f');
    const marbleColors=[parseHex('#303434'),parseHex('#454847'),parseHex('#5a5b55'),parseHex('#282d2e')];
    let travelled=0;
    const point=(p,bank,rx,rz,side,lateral,height)=>[
      p[0]+rx*side*lateral,p[1]+lift+height+bank*side*lateral,p[2]+rz*side*lateral
    ];
    const strip=(a,b,side,rx,rz,bankA,bankB,inner,outer,height,color)=>{
      pushQuad(data,
        point(a,bankA,rx,rz,side,inner,height),
        point(b,bankB,rx,rz,side,inner,height),
        point(b,bankB,rx,rz,side,outer,height),
        point(a,bankA,rx,rz,side,outer,height),color);
    };
    for(let i=0;i<n;i++){
      const prev=pts[(i+n-1)%n],a=pts[i],b=pts[(i+1)%n],next=pts[(i+2)%n];
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1;
      const prevLen=Math.hypot(a[0]-prev[0],a[2]-prev[2])||1;
      const h1=Math.atan2(a[0]-prev[0],a[2]-prev[2]),h2=Math.atan2(dx,dz);
      const h3=Math.atan2(next[0]-b[0],next[2]-b[2]);
      const turn=Math.abs(Math.atan2(Math.sin(h2-h1),Math.cos(h2-h1)));
      const turnNext=Math.abs(Math.atan2(Math.sin(h3-h2),Math.cos(h3-h2)));
      const curvature=(turn+turnNext)/Math.max(1,(prevLen+len)*.5);
      const rx=dz/len,rz=-dx/len;
      const bankA=Number(course.roadCross?.[i])||0,bankB=Number(course.roadCross?.[(i+1)%n])||0;
      // 130R kerbs continue through the 340R exit instead of disappearing
      // when the compound corner opens out at its second radius.
      const suzuka130R=course.id==='suzuka'&&travelled>=4520&&travelled<=4935;
      const kerbActive=curvature>.0030||(suzuka130R&&curvature>.00115);
      const kerbColor=(Math.floor(travelled/4.35)%2===0)?red:white;
      // Degner 1/2 (Suzuka Turns 8/9): retain the red/white primary kerb,
      // then add the green/white secondary kerb and green painted runoff on the
      // outside only. Distances follow the course's measured centreline chainage.
      const suzukaDegner=course.id==='suzuka'&&travelled>=1870&&travelled<=2225;
      const signedTurn=Math.atan2(Math.sin(h2-h1),Math.cos(h2-h1));
      const degnerOutside=signedTurn>=0?-1:1;
      const degnerStripe=(Math.floor(travelled/3.8)%2===0);
      for(const side of [-1,1]){
        // Continuous regulation-width white edge line with a narrow dark asphalt
        // joint on its inboard side; both follow banking and elevation exactly.
        strip(a,b,side,rx,rz,bankA,bankB,half-.31,half-.19,.052,edgeWhite);
        strip(a,b,side,rx,rz,bankA,bankB,half-.40,half-.34,.050,seamColor);
        // A light concrete shoulder lip separates the painted boundary from turf.
        strip(a,b,side,rx,rz,bankA,bankB,half+.79,half+.98,.024,kerbConcrete);
        if(kerbActive){
          // Two-piece raised kerb: alternating red/white top and a separate
          // pale concrete outer band, rather than a single flat coloured strip.
          strip(a,b,side,rx,rz,bankA,bankB,half-.17,half+.62,.081,kerbColor);
          if(suzukaDegner&&side===degnerOutside){
            // The second Degner kerb is green/white, set beyond the red/white
            // kerb. The green apron continues outward as painted asphalt.
            const greenWhite=degnerStripe?parseHex('#e8e9df'):parseHex('#27824f');
            strip(a,b,side,rx,rz,bankA,bankB,half+.66,half+1.48,.064,greenWhite);
            strip(a,b,side,rx,rz,bankA,bankB,half+1.48,half+1.58,.041,kerbConcrete);
            const greenRunoff=degnerStripe?parseHex('#287b4d'):parseHex('#2d8554');
            strip(a,b,side,rx,rz,bankA,bankB,half+1.58,half+4.15,.035,greenRunoff);
          }else{
            strip(a,b,side,rx,rz,bankA,bankB,half+.62,half+.82,.038,kerbConcrete);
          }
          // Exposed riser faces reveal the raised kerb profile instead of a flat coloured decal.
          const curbFace=(lateral,baseHeight,topHeight,color)=>{
            const lowA=point(a,bankA,rx,rz,side,lateral,baseHeight);
            const lowB=point(b,bankB,rx,rz,side,lateral,baseHeight);
            const highA=point(a,bankA,rx,rz,side,lateral,topHeight);
            const highB=point(b,bankB,rx,rz,side,lateral,topHeight);
            pushQuad(data,lowA,lowB,highB,highA,color);
          };
          curbFace(half-.17,.024,.081,parseHex('#6d3839'));
          if(!(suzukaDegner&&side===degnerOutside))curbFace(half+.62,.026,.081,parseHex('#69716d'));
          // Thin inboard highlight and outer concrete joint catch directional light.
          strip(a,b,side,rx,rz,bankA,bankB,half-.20,half-.16,.086,edgeWhite);
          if(suzukaDegner&&side===degnerOutside){
            // A thin pale seam makes the transition between the two kerbs legible.
            strip(a,b,side,rx,rz,bankA,bankB,half+.62,half+.66,.072,edgeWhite);
          }
          // Narrow transverse anti-slip grooves are modelled as actual surface strips.
          if(i%3===0){
            const t=.5,px=a[0]+dx*t,pz=a[2]+dz*t,py=a[1]+(b[1]-a[1])*t;
            const bank=(bankA+bankB)*.5,along=Math.min(.075,len*.11);
            const p0=[px+rx*side*(half-.17)-dx/len*along,py+lift+.087+bank*side*(half-.17),pz+rz*side*(half-.17)-dz/len*along];
            const p1=[px+rx*side*(half+.62)-dx/len*along,py+lift+.087+bank*side*(half+.62),pz+rz*side*(half+.62)-dz/len*along];
            const p2=[px+rx*side*(half+.62)+dx/len*along,py+lift+.087+bank*side*(half+.62),pz+rz*side*(half+.62)+dz/len*along];
            const p3=[px+rx*side*(half-.17)+dx/len*along,py+lift+.087+bank*side*(half-.17),pz+rz*side*(half-.17)+dz/len*along];
            if(side>0)pushQuad(data,p0,p1,p2,p3,kerbGroove);
            else pushQuad(data,p0,p3,p2,p1,kerbGroove);
          }
          // Faint scuffs on the kerb crown show repeated tyre contact on corner exits.
          if(i%17===5){
            const t=.47,px=a[0]+dx*t,pz=a[2]+dz*t,py=a[1]+(b[1]-a[1])*t;
            const bank=bankA+(bankB-bankA)*t;
            const along=.18+((i*3)%4)*.035;
            const inner=half+.03+((i*7)%3)*.055,outer=inner+.16;
            const start=[px-dx/len*along,py,pz-dz/len*along];
            const end=[px+dx/len*along,py+(b[1]-a[1])*(along*2/Math.max(len,1)),pz+dz/len*along];
            const q0=point(start,bank,rx,rz,side,inner,.088);
            const q1=point(end,bank,rx,rz,side,inner,.088);
            const q2=point(end,bank,rx,rz,side,outer,.088);
            const q3=point(start,bank,rx,rz,side,outer,.088);
            const scuffColor=(i%34===5)?parseHex('#77736a'):parseHex('#68675f');
            if(side>0)pushQuad(data,q0,q1,q2,q3,scuffColor);
            else pushQuad(data,q0,q3,q2,q1,scuffColor);
          }
        }
      }
      // Two subtly offset slick-rubber bands form the polished racing lanes.
      const rubberStrength=Math.max(0,Math.min(1,(curvature-.0010)/.010));
      const rubberColor=[
        rubberBase[0]-rubberStrength*.045,
        rubberBase[1]-rubberStrength*.047,
        rubberBase[2]-rubberStrength*.048,1
      ];
      if((Math.floor(travelled/19)+(i%2))%15!==0){
        for(const lane of [-.78,.78]){
          const width=.13+rubberStrength*.035;
          const p0=point(a,bankA,rx,rz,1,lane-width,.057);
          const p1=point(a,bankA,rx,rz,1,lane+width,.057);
          const p2=point(b,bankB,rx,rz,1,lane+width,.057);
          const p3=point(b,bankB,rx,rz,1,lane-width,.057);
          pushQuad(data,p0,p1,p2,p3,rubberColor);
        }
      }
      // Narrow contact-patch traces sit inside the broader polished racing lanes.
      // Their broken rhythm avoids the appearance of two continuous painted stripes.
      if(i%2===0 && (Math.floor(travelled/7)+(i%5))%13!==0){
        const wearPulse=.82+.18*Math.sin(travelled*.29+i*1.31);
        const wearColor=[
          rubberContact[0]-rubberStrength*.012,
          rubberContact[1]-rubberStrength*.013,
          rubberContact[2]-rubberStrength*.014,1
        ];
        for(const lane of [-.78,.78]){
          const width=(.043+rubberStrength*.012)*wearPulse;
          pushQuad(data,
            point(a,bankA,rx,rz,1,lane-width,.060),
            point(b,bankB,rx,rz,1,lane-width,.060),
            point(b,bankB,rx,rz,1,lane+width,.060),
            point(a,bankA,rx,rz,1,lane+width,.060),wearColor);
        }
      }
      // Braking and traction scuffs build up before loaded corners and exits.
      if(curvature>.0060&&i%4===0){
        const t=.42,px=a[0]+dx*t,pz=a[2]+dz*t,py=a[1]+(b[1]-a[1])*t+lift+.062;
        for(const lane of [-.78,.78]){
          const width=.205,along=Math.min(len*.24,1.15);
          const q0=[px+rx*(lane-width)-dx/len*along,py,pz+rz*(lane-width)-dz/len*along];
          const q1=[px+rx*(lane+width)-dx/len*along,py,pz+rz*(lane+width)-dz/len*along];
          const q2=[px+rx*(lane+width)+dx/len*along,py,pz+rz*(lane+width)+dz/len*along];
          const q3=[px+rx*(lane-width)+dx/len*along,py,pz+rz*(lane-width)+dz/len*along];
          pushQuad(data,q0,q1,q2,q3,seamColor);
        }
      }
      // Sparse full-width construction joints and asphalt repair seams add scale cues.
      if(i%41===0){
        const yA=a[1]+lift+.054,yB=b[1]+lift+.054,halfSpan=half*.94,thickness=.014;
        const q0=[a[0]-rx*halfSpan-dx/len*thickness,yA,a[2]-rz*halfSpan-dz/len*thickness];
        const q1=[a[0]+rx*halfSpan-dx/len*thickness,yA,a[2]+rz*halfSpan-dz/len*thickness];
        const q2=[a[0]+rx*halfSpan+dx/len*thickness,yA,a[2]+rz*halfSpan+dz/len*thickness];
        const q3=[a[0]-rx*halfSpan+dx/len*thickness,yA,a[2]-rz*halfSpan+dz/len*thickness];
        pushQuad(data,q0,q1,q2,q3,parseHex('#414746'));
      }
      // Small rubber marbles and aggregate shed by tyres collect just beyond
      // the kerb on heavily loaded bends. They are sparse, irregular ground flecks,
      // not particles, so they add no per-frame update or transparency overdraw.
      if(kerbActive && curvature>.0042 && i%6===2){
        const t=.28+((i*17)%5)*.105;
        const baseX=a[0]+dx*t,baseY=a[1]+(b[1]-a[1])*t,baseZ=a[2]+dz*t;
        const bank=bankA+(bankB-bankA)*t;
        for(const side of [-1,1]){
          const count=2+(i%3);
          for(let k=0;k<count;k++){
            const lateral=half+.92+((k*7+i)%5)*.115;
            const along=((k%3)-1)*.24+Math.sin(i*1.9+k*4.7)*.14;
            const width=.026+((i+k*3)%4)*.009;
            const length=.038+((i*3+k)%4)*.012;
            const centerY=baseY+lift+.033+bank*side*lateral;
            const debrisPoint=(alongOffset,crossOffset)=>[
              baseX+dx/len*alongOffset+rx*side*(lateral+crossOffset),
              centerY+bank*side*crossOffset,
              baseZ+dz/len*alongOffset+rz*side*(lateral+crossOffset)
            ];
            const p0=debrisPoint(-length,-width*.5);
            const p1=debrisPoint(length,-width*.25);
            const p2=debrisPoint(length*.12,width*.72);
            const color=marbleColors[(i*5+k*3+(side>0?1:0))%marbleColors.length];
            if(side>0)pushTriangle(data,p0,p1,p2,color);
            else pushTriangle(data,p0,p2,p1,color);
          }
        }
      }
      // Repaired asphalt panels: shallow, irregularly positioned resurfacing strips
      // follow the local road direction and banking instead of floating as flat decals.
      if(i%113===23 && n>8){
        const endIndex=(i+5)%n,end=pts[endIndex];
        const patchDx=end[0]-a[0],patchDz=end[2]-a[2];
        const patchLen=Math.hypot(patchDx,patchDz)||1;
        const patchRx=patchDz/patchLen,patchRz=-patchDx/patchLen;
        const patchBankA=bankA,patchBankB=Number(course.roadCross?.[endIndex])||0;
        const patchWidth=1.05+((i*19)%7)*.17;
        const laneSeed=((i*13)%17)/16-.5;
        const patchLimit=Math.max(0,half-patchWidth*.58);
        const patchLane=Math.max(-patchLimit,Math.min(patchLimit,laneSeed*half*1.45));
        const patchColor=(Math.floor(i/113)%3===0)?repairLight:repairDark;
        pushQuad(data,
          point(a,patchBankA,patchRx,patchRz,1,patchLane-patchWidth*.5,.058),
          point(end,patchBankB,patchRx,patchRz,1,patchLane-patchWidth*.5,.058),
          point(end,patchBankB,patchRx,patchRz,1,patchLane+patchWidth*.5,.058),
          point(a,patchBankA,patchRx,patchRz,1,patchLane+patchWidth*.5,.058),
          patchColor);
      }
      travelled+=len;
    }
    return uploadStaticCourseMesh(data,'コース路面表示・縁石・摩耗ディテール');
  }
  // Suzuka-specific scenery built from the measured path trace. Distances are approximate
  // placements from the official course diagram, not surveyed object coordinates.
  function orientedBox(data,center,size,forward,color){
    const [w,h,d]=size,rx=forward[1],rz=-forward[0],col=parseHex(color);
    const v=(x,y,z)=>[center[0]+rx*x+forward[0]*z,center[1]+y,center[2]+rz*x+forward[1]*z];
    const p=[v(-w/2,-h/2,-d/2),v(w/2,-h/2,-d/2),v(w/2,h/2,-d/2),v(-w/2,h/2,-d/2),v(-w/2,-h/2,d/2),v(w/2,-h/2,d/2),v(w/2,h/2,d/2),v(-w/2,h/2,d/2)];
    const faces=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]];
    for(const face of faces)pushTriangle(data,p[face[0]],p[face[1]],p[face[2]],col);
  }
  function appendLowPolyEllipsoid(data,center,radii,color,seed=0,sides=8,bands=4){
    const [cx,cy,cz]=center,[rx,ry,rz]=radii,base=Array.isArray(color)?color:parseHex(color);
    const rings=[];
    for(let band=1;band<bands;band++){
      const phi=-Math.PI*.5+Math.PI*band/bands,ring=[];
      for(let side=0;side<sides;side++){
        const angle=side*Math.PI*2/sides;
        const irregular=1+Math.sin(seed*.71+side*2.13+band*1.37)*.035
          +Math.sin(seed*.19+side*.73-band*2.41)*.018;
        ring.push([
          cx+Math.cos(phi)*Math.cos(angle)*rx*irregular,
          cy+Math.sin(phi)*ry+Math.sin(seed+side*1.7+band)*ry*.012,
          cz+Math.cos(phi)*Math.sin(angle)*rz*irregular
        ]);
      }
      rings.push(ring);
    }
    const shade=(index)=>{
      const factor=.84+((Math.sin(seed*1.31+index*2.17)*.5+.5)*.25);
      return [Math.min(1,base[0]*factor),Math.min(1,base[1]*factor),
        Math.min(1,base[2]*factor),1];
    };
    const south=[cx,cy-ry,cz],north=[cx,cy+ry,cz];
    if(!rings.length)return;
    for(let side=0;side<sides;side++){
      const next=(side+1)%sides;
      pushTriangle(data,south,rings[0][side],rings[0][next],shade(side));
      for(let band=0;band<rings.length-1;band++){
        pushQuad(data,rings[band][side],rings[band+1][side],
          rings[band+1][next],rings[band][next],shade(side+band*3));
      }
      pushTriangle(data,north,rings[rings.length-1][next],rings[rings.length-1][side],
        shade(side+bands*3));
    }
  }
  function appendNaturalTree(data,center,height,radius,palette,seed=0,style='broadleaf'){
    const [x,y,z]=center,h=Math.max(3,height),r=Math.max(1,radius);
    const colors=Array.isArray(palette)
      ?palette.map(value=>Array.isArray(value)?value:parseHex(value))
      :[parseHex(palette||'#3d6848')];
    const color=index=>colors[Math.abs(index)%colors.length];
    const forward=[0,1];
    const trunkHeight=h*(style==='conifer'?.58:.48);
    orientedBox(data,[x,y+trunkHeight*.5,z],[Math.max(.18,r*.075),trunkHeight,
      Math.max(.18,r*.075)],forward,'#514334');
    if(style==='conifer'){
      for(let layer=0;layer<4;layer++){
        const t=layer/3,centerY=y+h*(.46+t*.115),spread=r*(1-t*.19);
        appendLowPolyEllipsoid(data,[x+Math.sin(seed+layer)*r*.045,centerY,z],
          [spread,h*(.245-t*.025),spread*.91],color(layer+Math.floor(seed)),seed+layer*3,8,4);
      }
    }else{
      // Several interlocking rounded crowns replace the repeated triangular tree plates.
      const driftX=Math.sin(seed*.17)*r*.10,driftZ=Math.cos(seed*.13)*r*.10;
      appendLowPolyEllipsoid(data,[x+driftX,y+h*.70,z+driftZ],
        [r*1.10,h*.28,r*.98],color(0),seed+1,9,4);
      appendLowPolyEllipsoid(data,[x-r*.43+driftX,y+h*.66,z+r*.10+driftZ],
        [r*.76,h*.235,r*.72],color(1),seed+5,8,4);
      appendLowPolyEllipsoid(data,[x+r*.42+driftX,y+h*.68,z-r*.14+driftZ],
        [r*.78,h*.245,r*.74],color(2),seed+9,8,4);
      appendLowPolyEllipsoid(data,[x+driftX*.4,y+h*.86,z+driftZ*.4],
        [r*.64,h*.22,r*.61],color(3),seed+13,8,4);
    }
  }
  function spectatorFigure(data,seatPos,trackForward,trackRight,side,seed){
    const towardTrack=[-side*trackRight[0],-side*trackRight[1]];
    const outfit=['#293f56','#a63d3f','#d3d5cc','#4b6554','#d1a24e','#526b83','#6a5550','#bac6c5',
      '#d9ded8','#384f65','#8b463f','#6d7b4b'];
    const skin=['#d2a17e','#b98264','#8f624c','#e0b695'];
    const shirt=outfit[Math.abs(seed*7+Math.floor(seed/3))%outfit.length];
    const face=skin[Math.abs(seed*11+1)%skin.length];
    const at=(x,y,z)=>[
      seatPos[0]+trackRight[0]*x+towardTrack[0]*z,
      seatPos[1]+y,
      seatPos[2]+trackRight[1]*x+towardTrack[1]*z
    ];
    // Crowd impostors are baked as a handful of static, track-facing polygons.
    // This allows several thousand spectators without a per-frame character rig.
    planeRect(data,at(0,.19,.045),trackForward,.34,.15,'#252e35',side);
    planeRect(data,at(0,.405,.065),trackForward,.35,.34,shirt,side);
    planeRect(data,at(-.205,.405,.07),trackForward,.095,.25,shirt,side);
    planeRect(data,at(.205,.405,.07),trackForward,.095,.25,shirt,side);
    planeRect(data,at(0,.655,.085),trackForward,.145,.17,face,side);
    planeRect(data,at(0,.755,.095),trackForward,.16,.055,
      seed%5===0?'#d8d9d2':'#20262b',side);
    // A few spectators wave flags above the crowd line.
    if(Math.abs(seed*13)%47===0){
      const flagColor=seed%2?'#c63832':'#f0f0e8';
      orientedBox(data,at(.22,1.04,.085),[.035,.54,.035],trackForward,'#d7d9d4');
      planeRect(data,at(.31,1.23,.09),trackForward,.28,.18,flagColor,side);
      if(seed%3===0)planeRect(data,at(.31,1.23,.095),trackForward,.08,.08,'#c63832',side);
    }
  }
  function planeRect(data,center,horizontal,width,height,color,normalSign=1){
    const towardTrack=[-side*trackRight[0],-side*trackRight[1]];
    const outfit=['#293f56','#a63d3f','#d3d5cc','#4b6554','#d1a24e','#526b83','#6a5550','#bac6c5'];
    const skin=['#d2a17e','#b98264','#8f624c','#e0b695'];
    const shirt=outfit[Math.abs(seed*7+Math.floor(seed/3))%outfit.length];
    const face=skin[Math.abs(seed*11+1)%skin.length];
    const at=(x,y,z)=>[
      seatPos[0]+trackRight[0]*x+towardTrack[0]*z,
      seatPos[1]+y,
      seatPos[2]+trackRight[1]*x+towardTrack[1]*z
    ];
    // Compact seated silhouettes: torso, head, legs and arms, all facing the circuit.
    orientedBox(data,at(0,.37,.02),[.40,.39,.29],towardTrack,shirt);
    appendLowPolyEllipsoid(data,at(0,.67,.06),[.105,.112,.102],face,seed+17,6,3);
    appendLowPolyEllipsoid(data,at(0,.775,.055),[.112,.043,.108],
      seed%4===0?'#343236':'#20262b',seed+23,6,2);
    orientedBox(data,at(-.075,.13,-.025),[.16,.23,.20],towardTrack,'#26323b');
    orientedBox(data,at(.075,.13,-.025),[.16,.23,.20],towardTrack,'#26323b');
    for(const arm of [-1,1]){
      const raised=(seed+arm*3)%17===0;
      orientedBox(data,at(arm*.225,raised?.52:.34,.055),[.105,raised?.34:.22,.12],towardTrack,shirt);
      if(raised)orientedBox(data,at(arm*.24,.72,.075),[.075,.11,.075],towardTrack,face);
    }
  }
  function planeRect(data,center,horizontal,width,height,color,normalSign=1){
    const up=[0,1,0],at=(x,y)=>[center[0]+horizontal[0]*x,center[1]+y,center[2]+horizontal[1]*x];
    const a=at(-width/2,-height/2),b=at(width/2,-height/2),c=at(width/2,height/2),d=at(-width/2,height/2);
    if(normalSign>=0)pushQuad(data,a,b,c,d,parseHex(color));else pushQuad(data,d,c,b,a,parseHex(color));
  }
  const SIGN_FONT={
    A:"01110/10001/10001/11111/10001/10001/10001",B:"11110/10001/10001/11110/10001/10001/11110",
    C:"01111/10000/10000/10000/10000/10000/01111",D:"11110/10001/10001/10001/10001/10001/11110",
    E:"11111/10000/10000/11110/10000/10000/11111",F:"11111/10000/10000/11110/10000/10000/10000",
    G:"01111/10000/10000/10111/10001/10001/01111",H:"10001/10001/10001/11111/10001/10001/10001",
    I:"11111/00100/00100/00100/00100/00100/11111",J:"00111/00010/00010/00010/10010/10010/01100",
    K:"10001/10010/10100/11000/10100/10010/10001",L:"10000/10000/10000/10000/10000/10000/11111",
    M:"10001/11011/10101/10101/10001/10001/10001",N:"10001/11001/10101/10011/10001/10001/10001",
    O:"01110/10001/10001/10001/10001/10001/01110",P:"11110/10001/10001/11110/10000/10000/10000",
    Q:"01110/10001/10001/10001/10101/10010/01101",R:"11110/10001/10001/11110/10100/10010/10001",
    S:"01111/10000/10000/01110/00001/00001/11110",T:"11111/00100/00100/00100/00100/00100/00100",
    U:"10001/10001/10001/10001/10001/10001/01110",V:"10001/10001/10001/10001/10001/01010/00100",
    W:"10001/10001/10001/10101/10101/10101/01010",X:"10001/10001/01010/00100/01010/10001/10001",
    Y:"10001/10001/01010/00100/00100/00100/00100",Z:"11111/00001/00010/00100/01000/10000/11111",
    "0":"01110/10001/10011/10101/11001/10001/01110","1":"00100/01100/00100/00100/00100/00100/01110",
    "2":"01110/10001/00001/00010/00100/01000/11111","3":"11110/00001/00001/01110/00001/00001/11110",
    "4":"00010/00110/01010/10010/11111/00010/00010","5":"11111/10000/10000/11110/00001/00001/11110",
    "6":"01110/10000/10000/11110/10001/10001/01110","7":"11111/00001/00010/00100/01000/01000/01000",
    "8":"01110/10001/10001/01110/10001/10001/01110","9":"01110/10001/10001/01111/00001/00001/01110"
  };
  function bitmapText(data,center,horizontal,text,scale,color,normalSign=1){
    const chars=String(text).toUpperCase(),cell=scale*.78,step=scale*1.08,total=(chars.length*6-1)*step/1.08*scale*.78;
    const fullWidth=chars.length*6*cell-scale*.78;
    for(let k=0;k<chars.length;k++){
      const rows=(SIGN_FONT[chars[k]]||"00000/00000/00000/00000/00000/00000/00000").split("/");
      for(let y=0;y<7;y++)for(let x=0;x<5;x++)if(rows[y][x]==="1"){
        const u=-fullWidth/2+(k*6+x+.5)*cell;
        const v=(3-y)*cell;
        const c=[center[0]+horizontal[0]*u,center[1]+v,center[2]+horizontal[1]*u];
        planeRect(data,c,horizontal,cell*.88,cell*.88,color,normalSign);
      }
    }
  }
  function addRaceSponsorBoard(data,center,forward,side,label,background='#172d3b',foreground='#f3f2e9',width=10){
    // Taller panels and larger lettering make the sponsor band readable from the braking zone.
    const baseY=center[1]+.10,boardY=baseY+1.36,boardH=2.28;
    for(const end of [-1,1]){
      const x=center[0]+forward[0]*end*(width*.47),z=center[2]+forward[1]*end*(width*.47);
      orientedBox(data,[x,baseY+1.42,z],[.18,2.88,.20],forward,'#69777d');
      orientedBox(data,[x,baseY+.08,z],[.58,.16,.60],forward,'#46545a');
      orientedBox(data,[x,baseY+2.82,z],[.34,.12,.38],forward,'#aab5b4');
    }
    orientedBox(data,[center[0],boardY,center[2]],[.34,2.56,width+.34],forward,'#4a5960');
    planeRect(data,[center[0],boardY,center[2]],forward,width,boardH,background,side);
    planeRect(data,[center[0],boardY+boardH*.5-.07,center[2]],forward,width,.12,'#d9dfd9',side);
    planeRect(data,[center[0],boardY-boardH*.5+.055,center[2]],forward,width,.075,'#e2c65a',side);
    bitmapText(data,[center[0],boardY-.035,center[2]],forward,label,
      Math.min(.36,width/Math.max(15,label.length*5.35)),foreground,side);
  }
  function addPaddockTransporter(data,center,forward,right,side,brand,baseColor,accentColor='#e5e7e2'){
    const point=(along,lateral,y)=>[
      center[0]+forward[0]*along+right[0]*lateral,
      center[1]+y,
      center[2]+forward[1]*along+right[1]*lateral
    ];
    // Tractor / race transporter geometry is static; it adds paddock scale with no per-frame work.
    orientedBox(data,point(-1.6,0,2.35),[2.72,3.95,12.4],forward,'#7e898c');
    orientedBox(data,point(-1.6,0,4.38),[2.84,.16,12.55],forward,'#c6ccca');
    orientedBox(data,point(-1.6,0,.55),[2.45,.12,11.9],forward,accentColor);
    // Tractor cab sits at the front of the trailer, with dark glass and a roof air deflector.
    orientedBox(data,point(7.2,0,1.62),[2.68,2.92,3.9],forward,accentColor);
    orientedBox(data,point(7.15,0,3.18),[2.72,.24,3.95],forward,baseColor);
    const cabSide=point(7.05,-side*1.345,2.10);
    planeRect(data,cabSide,forward,2.45,.92,'#294652',side);
    const trailerSide=point(-1.55,-side*1.375,2.55);
    planeRect(data,trailerSide,forward,10.95,1.50,baseColor,side);
    planeRect(data,point(-1.55,-side*1.38,1.70),forward,10.8,.12,accentColor,side);
    bitmapText(data,point(-1.55,-side*1.39,2.50),forward,brand,
      Math.min(.24,10.2/Math.max(14,brand.length*6.2)),accentColor,side);
    for(const along of [-5.9,-3.2,.2,5.0,8.2]){
      for(const lateral of [-1.33,1.33]){
        const wheel=point(along,lateral,.53);
        appendLowPolyEllipsoid(data,wheel,[.40,.53,.26],'#161b1e',
          along*2.3+lateral*4.1,7,3);
        appendLowPolyEllipsoid(data,point(along,lateral*1.055,.53),[.19,.28,.28],
          '#a8b2b2',along+lateral,7,3);
      }
    }
    for(const marker of [-5.6,4.5]){
      orientedBox(data,point(marker,-side*1.39,.72),[.08,.30,.13],forward,'#d7dcda');
    }
  }
  function addPaddockMarquee(data,center,forward,right,side,brand,accentColor='#263d4c'){
    const w=15.5,l=18.0,base=center[1],roofY=base+3.3,ridgeY=base+4.15;
    const point=(lateral,along,y)=>[
      center[0]+right[0]*lateral+forward[0]*along,
      y,
      center[2]+right[1]*lateral+forward[1]*along
    ];
    const lf=point(-w*.5,-l*.5,roofY),rf=point(w*.5,-l*.5,roofY);
    const lr=point(-w*.5,l*.5,roofY),rr=point(w*.5,l*.5,roofY);
    const ridgeF=point(0,-l*.5,ridgeY),ridgeR=point(0,l*.5,ridgeY);
    pushQuad(data,lf,ridgeF,ridgeR,lr,parseHex('#e2e4df'));
    pushQuad(data,ridgeF,rf,rr,ridgeR,parseHex('#f4f2e9'));
    for(const lateral of [-w*.5,w*.5])for(const along of [-l*.5,l*.5]){
      orientedBox(data,point(lateral,along,(roofY+base)*.5),[.16,roofY-base,.16],forward,'#a9b2b0');
    }
    orientedBox(data,point(0,0,base+.18),[w,.30,l],forward,'#59666b');
    for(const y of [base+1.1,base+2.0]){
      planeRect(data,point(-side*(w*.5-.035),0,y),forward,l*.86,.58,accentColor,side);
    }
    bitmapText(data,point(-side*(w*.5-.05),0,base+1.96),forward,brand,.17,'#f5f3e9',side);
  }

  function appendRaceTireTorus(data,center,majorRadius=.31,tubeRadius=.115,seed=0){
    const color=parseHex(seed%5===0?'#242a2d':'#151a1d');
    const segments=10,ringSegments=4;
    const point=(u,v)=>{
      const ring=majorRadius+tubeRadius*Math.cos(v);
      return [center[0]+Math.cos(u)*ring,center[1]+Math.sin(v)*tubeRadius,
        center[2]+Math.sin(u)*ring];
    };
    for(let i=0;i<segments;i++)for(let j=0;j<ringSegments;j++){
      const u0=i*Math.PI*2/segments,u1=(i+1)*Math.PI*2/segments;
      const v0=j*Math.PI*2/ringSegments,v1=(j+1)*Math.PI*2/ringSegments;
      pushQuad(data,point(u0,v0),point(u1,v0),point(u1,v1),point(u0,v1),color);
    }
  }
  function appendRaceTireStack(data,base,forward,seed=0){
    for(let column=0;column<3;column++)for(let row=0;row<3;row++){
      const along=(column-1)*.76;
      appendRaceTireTorus(data,[base[0]+forward[0]*along,base[1]+.145+row*.235,
        base[2]+forward[1]*along],.315,.112,seed+column*7+row);
    }
    const right=[forward[1],-forward[0]];
    for(const side of [-1,1]){
      orientedBox(data,[base[0]+right[0]*side*.39,base[1]+.48,
        base[2]+right[1]*side*.39],[.085,.82,2.42],forward,
        side>0?'#d9d9cf':'#b63a38');
    }
  }
  function addPitGarageInterior(data,door,forward,right,side,bayWidth,seed=0){
    const baseY=door[1]-1.45;
    const point=(along,depth,height)=>[
      door[0]+forward[0]*along-right[0]*side*depth,baseY+height,
      door[2]+forward[1]*along-right[1]*side*depth
    ];
    orientedBox(data,point(0,.075,2.12),[bayWidth*.57,.065,.12],forward,'#f4edcf');
    orientedBox(data,point(0,.10,2.22),[bayWidth*.62,.055,.16],forward,'#b9c5c6');
    if(seed%2===0){
      appendRaceTireStack(data,point(-bayWidth*.27,.22,.12),forward,seed);
      orientedBox(data,point(bayWidth*.23,.20,.52),[.88,1.04,.48],forward,'#c2c9c5');
      orientedBox(data,point(bayWidth*.23,.20,1.08),[.93,.10,.52],forward,'#4a5960');
      orientedBox(data,point(bayWidth*.23,.205,.93),[.76,.045,.54],forward,'#e2b34e');
    }else{
      orientedBox(data,point(-bayWidth*.20,.24,.56),[.92,1.08,.48],forward,'#bdc5c4');
      orientedBox(data,point(-bayWidth*.20,.245,1.15),[.98,.10,.54],forward,'#c84a3e');
      orientedBox(data,point(bayWidth*.20,.38,.39),[1.05,.13,.48],forward,'#65747a');
      orientedBox(data,point(bayWidth*.20,.38,.72),[.78,.52,.35],forward,'#d1d5d0');
      orientedBox(data,point(bayWidth*.20,.38,1.02),[.09,.62,.09],forward,'#68777d');
      appendLowPolyEllipsoid(data,point(bayWidth*.36,.29,.22),[.16,.28,.16],'#9babb0',seed+11,7,3);
    }
    orientedBox(data,point(0,.54,.16),[.55,.17,.42],forward,'#343d43');
    orientedBox(data,point(0,.57,.27),[.10,.56,.08],forward,'#d6b24d');
  }
  function addRaceLightTower(data,center,forward,right,side,height=16,seed=0){
    const topY=center[1]+height;
    orientedBox(data,[center[0],center[1]+height*.48,center[2]],[.42,height*.96,.42],forward,'#65747b');
    for(const lateral of [-.48,.48])for(const along of [-.38,.38]){
      orientedBox(data,[center[0]+right[0]*lateral+forward[0]*along,center[1]+height*.49,
        center[2]+right[1]*lateral+forward[1]*along],[.12,height*.98,.12],forward,'#77858a');
    }
    for(const y of [.24,.48,.72,.94])
      orientedBox(data,[center[0],center[1]+height*y,center[2]],[1.12,.12,1.02],forward,'#7f8b8d');
    orientedBox(data,[center[0],topY-.18,center[2]],[4.6,.28,1.55],forward,'#4b5b62');
    for(let lamp=0;lamp<8;lamp++){
      const x=(lamp-3.5)*.49;
      orientedBox(data,[center[0]+right[0]*x-side*right[0]*.04,topY-.28,
        center[2]+right[1]*x-side*right[1]*.04],[.38,.34,.16],forward,
        lamp%3===0?'#f5f0d9':'#e5e8df');
    }
    orientedBox(data,[center[0]+right[0]*side*.74,center[1]+1.12,center[2]+right[1]*side*.74],
      [.52,1.25,.52],forward,'#48565d');
    orientedBox(data,[center[0],center[1]+.18,center[2]],[1.6,.35,1.6],forward,'#535f64');
  }
  function addRaceCameraPlatform(data,center,forward,right,side,seed=0){
    orientedBox(data,[center[0],center[1]+2.5,center[2]],[.42,5.0,.42],forward,'#637178');
    orientedBox(data,[center[0]+right[0]*side*.9,center[1]+2.5,center[2]+right[1]*side*.9],
      [.30,5.0,.30],forward,'#637178');
    orientedBox(data,[center[0]+right[0]*side*.45,center[1]+5.05,center[2]+right[1]*side*.45],
      [3.9,.30,3.4],forward,'#65747a');
    for(const lateral of [-1.82,1.82]){
      orientedBox(data,[center[0]+right[0]*lateral,center[1]+5.62,center[2]+right[1]*lateral],
        [.10,1.05,3.3],forward,'#a9b3b3');
    }
    for(const along of [-1.55,1.55]){
      orientedBox(data,[center[0]+forward[0]*along,center[1]+5.62,center[2]+forward[1]*along],
        [3.7,1.05,.10],forward,'#a9b3b3');
    }
    const camera=[center[0]-right[0]*side*.55,center[1]+6.15,center[2]-right[1]*side*.55];
    orientedBox(data,camera,[.95,.52,.68],forward,'#232c32');
    orientedBox(data,[camera[0]+forward[0]*.42,camera[1],camera[2]+forward[1]*.42],
      [.32,.34,.30],forward,'#637e87');
    appendLowPolyEllipsoid(data,[camera[0]+forward[0]*.58,camera[1],camera[2]+forward[1]*.58],
      [.15,.15,.15],'#11191d',seed,7,3);
    orientedBox(data,[center[0],center[1]+.28,center[2]],[1.8,.55,1.8],forward,'#59676d');
  }
  function addRaceMarshalStation(data,center,forward,right,side,number='01'){
    const baseY=center[1];
    orientedBox(data,[center[0],baseY+.24,center[2]],[3.9,.48,3.2],forward,'#59666c');
    orientedBox(data,[center[0],baseY+1.48,center[2]],[3.05,2.25,2.35],forward,'#d7d9d3');
    const face=[center[0]-right[0]*side*1.19,baseY+1.67,center[2]-right[1]*side*1.19];
    planeRect(data,face,forward,2.32,.88,'#3b5c68',side);
    planeRect(data,[face[0],face[1]+.43,face[2]],forward,2.18,.10,'#a9c1c6',side);
    orientedBox(data,[center[0]-right[0]*side*.12,baseY+2.68,center[2]-right[1]*side*.12],
      [3.55,.22,2.75],forward,'#4c5a60');
    const signCenter=[center[0]-right[0]*side*1.34,baseY+2.63,center[2]-right[1]*side*1.34];
    planeRect(data,signCenter,forward,1.25,.34,'#e4c64b',side);
    bitmapText(data,signCenter,forward,'MP'+String(number).padStart(2,'0'),.075,'#19252b',side);
    for(const flag of [-1,1]){
      orientedBox(data,[center[0]+forward[0]*flag*1.36,baseY+1.25,center[2]+forward[1]*flag*1.36],
        [.13,.88,.13],forward,'#5a6265');
      planeRect(data,[center[0]+forward[0]*flag*1.36,baseY+1.78,center[2]+forward[1]*flag*1.36],
        forward,.34,.25,flag>0?'#d8c84b':'#c5403a',side);
    }
    orientedBox(data,[center[0],baseY+.52,center[2]+forward[1]*.8],[.38,.92,.38],forward,'#879397');
  }
  function appendDistantRidges(data,course){
    // Build a distant landscape only on the true outside of the closed circuit.
    // Offsetting both sides of a tight hairpin folds the inner ridge back over
    // the racing surface; polygon winding gives us a stable outside direction.
    const source=visualPath(course,900),n=source.length;
    if(n<80)return;
    const distances=new Float64Array(n+1);
    let signedArea=0,baseY=0;
    for(let i=0;i<n;i++){
      const a=source[i],b=source[(i+1)%n];
      distances[i+1]=distances[i]+Math.hypot(b[0]-a[0],b[2]-a[2]);
      signedArea+=a[0]*b[2]-b[0]*a[2];
      baseY+=a[1];
    }
    const lap=distances[n],half=course.width*.5;
    baseY/=n;
    const outerSide=signedArea>=0?1:-1;
    const sample=distance=>{
      const d=((distance%lap)+lap)%lap;
      let lo=0,hi=n;
      while(lo+1<hi){const mid=(lo+hi)>>1;if(distances[mid]<=d)lo=mid;else hi=mid;}
      const a=source[lo],b=source[(lo+1)%n];
      const t=(d-distances[lo])/Math.max(.001,distances[lo+1]-distances[lo]);
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1;
      return {x:a[0]+dx*t,z:a[2]+dz*t,rx:dz/len,rz:-dx/len,d};
    };
    const spacing=Math.max(52,lap/96),samples=[];
    for(let d=0;d<lap;d+=spacing)samples.push(sample(d));
    if(samples.length<24)return;

    // The first foothill now begins well beyond run-off, fences and grandstands.
    // Several wider, lower-frequency bands create a layered horizon rather than
    // a steep wall immediately beside the circuit.
    const rows=[half+240,half+350,half+500,half+690,half+920,half+1180,half+1480,half+1810,half+2180];
    const palettes=course.id==='motegi'
      ?['#355640','#41634a','#52715a','#637d67','#718579','#7b8983']
      :course.id==='fuji'
        ?['#354f44','#45614f','#536e5b','#667d6b','#788981','#7f8d91']
        :['#344e46','#435f50','#536d5b','#667b69','#77867d','#7c898d'];

    const strips=rows.map(()=>[]);
    const ridgeBase=course.id==='fuji'?1.12:(course.id==='motegi'?0.92:1);
    for(const p of samples){
      const broad=Math.sin(p.d*.0019+outerSide*.8)*.5+.5;
      const medium=Math.sin(p.d*.0047+1.4)*.5+Math.sin(p.d*.0031+outerSide*1.7)*.5;
      const peak=Math.sin(p.d*.0086+outerSide*.55)*.5;
      const heights=[
        -2.2,
        1.5+broad*2.8,
        11+broad*7+medium*2,
        28+broad*13+peak*6,
        (course.id==='fuji'?59:48)*ridgeBase+broad*20+peak*9,
        29+broad*14+medium*5,
        7+broad*5,
        3.5+broad*2.6+medium*.8,
        .8+broad*1.2+medium*.3
      ];
      for(let band=0;band<rows.length;band++){
        const offset=rows[band],lateral=outerSide*offset;
        const undulation=Math.sin(p.d*.0008+band*.73)*1.35;
        strips[band].push([
          p.x+p.rx*lateral,
          baseY+heights[band]+undulation,
          p.z+p.rz*lateral
        ]);
      }
    }

    // A path-distance guard is retained even though the ridge is on the outer
    // side. It rejects any vertex/quad that folds back toward the circuit at a
    // very tight bend or near Suzuka's grade-separated crossing.
    const routeSegments=source.map((a,i)=>({a,b:source[(i+1)%n]}));
    const distanceToRouteSq=(x,z)=>{
      let best=Infinity;
      for(const seg of routeSegments){
        const vx=seg.b[0]-seg.a[0],vz=seg.b[2]-seg.a[2];
        const len2=vx*vx+vz*vz||1;
        const t=Math.max(0,Math.min(1,((x-seg.a[0])*vx+(z-seg.a[2])*vz)/len2));
        const dx=x-(seg.a[0]+vx*t),dz=z-(seg.a[2]+vz*t),d2=dx*dx+dz*dz;
        if(d2<best)best=d2;
      }
      return best;
    };
    const safeDistance=half+85,safeDistanceSq=safeDistance*safeDistance;
    const vertexDistance=strips.map(strip=>strip.map(p=>distanceToRouteSq(p[0],p[2])));
    for(let band=0;band<rows.length-1;band++){
      for(let i=0;i<samples.length;i++){
        const next=(i+1)%samples.length;
        const a=strips[band][i],b=strips[band][next];
        const c=strips[band+1][next],d=strips[band+1][i];
        if(vertexDistance[band][i]<safeDistanceSq||
           vertexDistance[band][next]<safeDistanceSq||
           vertexDistance[band+1][next]<safeDistanceSq||
           vertexDistance[band+1][i]<safeDistanceSq)continue;
        const centerX=(a[0]+b[0]+c[0]+d[0])*.25;
        const centerZ=(a[2]+b[2]+c[2]+d[2])*.25;
        if(distanceToRouteSq(centerX,centerZ)<safeDistanceSq)continue;
        const paletteIndex=Math.min(palettes.length-1,band);
        const variation=(i%11===0)?1:(i%7===0?-1:0);
        const color=palettes[Math.max(0,Math.min(palettes.length-1,paletteIndex+variation))];
        pushQuad(data,a,b,c,d,parseHex(color));
      }
    }
  }
  function buildSuzukaScenery(course){
    if(course.id!=='suzuka')return null;
    const pts=course.path,n=pts.length,dist=[0],total=[];
    for(let i=0;i<n;i++){const a=pts[i],b=pts[(i+1)%n];dist.push(dist[i]+Math.hypot(b[0]-a[0],b[2]-a[2]));}
    const lap=dist[n],data=[],half=course.width*.5;
    const at=(distance,side=1,offset=half+12)=>{
      const d=((distance%lap)+lap)%lap;
      let lo=0,hi=n;while(lo+1<hi){const m=(lo+hi)>>1;if(dist[m]<=d)lo=m;else hi=m;}
      const a=pts[lo],b=pts[(lo+1)%n],span=Math.max(.001,dist[lo+1]-dist[lo]),t=(d-dist[lo])/span;
      const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,z=a[2]+(b[2]-a[2])*t;
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1,forward=[dx/len,dz/len],right=[forward[1],-forward[0]];
      return {pos:[x+right[0]*side*offset,y,z+right[1]*side*offset],road:[x,y,z],forward,right,y,side};
    };
    const sign=(distance,side,width,height,label,bg='#172a35',fg='#f4f2df')=>{
      const hero=!['50','100'].includes(String(label).trim())&&label!=='LEADER';
      const boardWidth=hero?Math.max(width,String(label).length>=12?27:22):width;
      const boardH=hero?3.25:height*.56,postHeight=hero?6.35:Math.max(2.78,height);
      const p=at(distance,side,half+(hero?14.8:10.4)),base=p.y+.18;
      const faceY=base+(hero?4.08:height*.72);
      const bgRgb=parseHex(bg),ink=fg||(bgRgb[0]+bgRgb[1]+bgRgb[2]>2.05?'#17242b':'#f5f4e9');
      const accent=bg.toLowerCase().includes('c9')||bg.toLowerCase().includes('b5')?'#f1d45b':'#d7dedb';
      // Famous corner and sponsor names are larger static landmarks; braking numbers stay compact.
      for(const s of [-1,1]){
        const x=p.pos[0]+p.forward[0]*s*(boardWidth*.46),z=p.pos[2]+p.forward[1]*s*(boardWidth*.46);
        orientedBox(data,[x,base+postHeight*.48,z],[hero ? .34 : .26,postHeight,hero ? .38 : .28],p.forward,'#68767d');
        orientedBox(data,[x,base+.10,z],[hero ? .88 : .64,.18,hero ? .92 : .66],p.forward,'#46545a');
        orientedBox(data,[x,base+postHeight-.12,z],[hero ? .58 : .42,.13,hero ? .62 : .44],p.forward,'#aeb8b7');
      }
      orientedBox(data,[p.pos[0],faceY,p.pos[2]],[.48,boardH+.34,boardWidth+.58],p.forward,'#4d5c63');
      orientedBox(data,[p.pos[0],faceY+boardH*.5,p.pos[2]],[.52,.14,boardWidth+.68],p.forward,'#aeb8b7');
      orientedBox(data,[p.pos[0],faceY-boardH*.5,p.pos[2]],[.52,.14,boardWidth+.68],p.forward,'#718087');
      planeRect(data,[p.pos[0],faceY,p.pos[2]],p.forward,boardWidth,boardH,bg,side);
      planeRect(data,[p.pos[0],faceY+boardH*.5-.09,p.pos[2]],p.forward,boardWidth,.12,accent,side);
      planeRect(data,[p.pos[0],faceY-boardH*.5+.07,p.pos[2]],p.forward,boardWidth,.055,hero?'#e2c65a':'#e4e7e0',side);
      const scale=hero
        ?Math.min(.47,boardWidth/Math.max(12,label.length*4.95))
        :Math.min(.22,width/Math.max(15,label.length*6.2));
      bitmapText(data,[p.pos[0],faceY-.06,p.pos[2]],p.forward,label,scale,ink,side);
    };
    const addSuzukaRaceOverpass=()=>{
      const crossings=Array.isArray(course.gradeSeparatedCrossings)?course.gradeSeparatedCrossings:[];
      if(!crossings.length)return;
      // The source centreline intersects at the Degner exit and 130R approach.
      // GSI elevations identify the West Straight/130R approach as the upper road.
      const gradeCrossing=crossings.reduce((best,item)=>
        !best||Number(item.verticalGap)>Number(best.verticalGap)?item:best,null);
      const upperD=Number(gradeCrossing.upperDistance),lowerD=Number(gradeCrossing.lowerDistance);
      if(!Number.isFinite(upperD)||!Number.isFinite(lowerD))return;
      const upper=at(upperD,1,0),lower=at(lowerD,1,0);
      const bridgeFlagRanges=Array.isArray(course.bridgeFlagRanges)?course.bridgeFlagRanges:[];
      const upperRange=bridgeFlagRanges.find(range=>
        upperD>=Number(range.start)-18&&upperD<=Number(range.end)+18
      );
      const upperStart=upperRange?Number(upperRange.start):upperD-70;
      const upperEnd=upperRange?Number(upperRange.end):upperD+70;
      if(!(upperEnd>upperStart))return;
      const upperForward=upper.forward,lowerForward=lower.forward;
      const lowerRight=[lowerForward[1],-lowerForward[0]];
      const sinCross=Math.abs(upperForward[0]*lowerForward[1]-upperForward[1]*lowerForward[0]);
      const lowerClearance=half+4.0;
      const supportAlong=lowerClearance/Math.max(.45,sinCross);
      const deckLift=.06;
      // Continuous reinforced deck follows the actual upper West Straight bridge span.
      for(let distance=upperStart;distance<upperEnd;distance+=8){
        const a=at(distance,1,0),b=at(Math.min(upperEnd,distance+8),1,0);
        const vx=b.road[0]-a.road[0],vz=b.road[2]-a.road[2],segLen=Math.hypot(vx,vz)||8;
        const forward=[vx/segLen,vz/segLen],right=[forward[1],-forward[0]];
        const center=[
          (a.road[0]+b.road[0])*.5,
          (a.y+b.y)*.5+deckLift-.42,
          (a.road[2]+b.road[2])*.5
        ];
        // Deck top stays just below the asphalt ribbon; rails and girders frame the span.
        orientedBox(data,center,[course.width+2.0,.78,segLen+.55],forward,'#68777d');
        for(const side of [-1,1]){
          const rail=[center[0]+right[0]*side*(half+.35),center[1]+.94,center[2]+right[1]*side*(half+.35)];
          orientedBox(data,rail,[.34,1.55,segLen+.45],forward,'#89969a');
          const girder=[center[0]+right[0]*side*(half-.35),center[1]-.52,center[2]+right[1]*side*(half-.35)];
          orientedBox(data,girder,[.62,.64,segLen+.4],forward,'#48585f');
        }
      }
      // Two piers are offset along the upper road until their full columns clear
      // the lower Degner-exit racing corridor and its run-off.
      for(const side of [-1,1]){
        const pillar=at(upperD+side*supportAlong,1,0);
        const lowerLateral=Math.abs(
          (pillar.road[0]-lower.road[0])*lowerRight[0]+
          (pillar.road[2]-lower.road[2])*lowerRight[1]
        );
        if(lowerLateral<lowerClearance-.25)continue;
        const bottom=lower.y-.72,top=pillar.y+deckLift-.81,height=top-bottom;
        if(height<2)continue;
        orientedBox(data,[pillar.road[0],(top+bottom)*.5,pillar.road[2]],
          [2.25,height,2.25],upperForward,'#6a777d');
        orientedBox(data,[pillar.road[0],top-.12,pillar.road[2]],
          [course.width+2.8,.42,2.8],upperForward,'#aab3b5');
      }
    };
    const grandstand=(distance,side,scale=1)=>{
      const p=at(distance,side,half+37),base=p.pos;
      const standWidth=36*scale,standLength=112*scale,rows=10;
      orientedBox(data,[base[0],p.y+1.35,base[2]],[standWidth,2.8,standLength],p.forward,'#515e65');
      for(let row=0;row<rows;row++){
        const lateral=side*(row-(rows-1)*.5)*(standWidth/(rows+1));
        const rowY=p.y+2.30+row*.43;
        const q=[base[0]+p.right[0]*lateral,rowY,base[2]+p.right[1]*lateral];
        orientedBox(data,q,[standWidth/(rows+1)*.88,.34,standLength*.94],p.forward,
          row%3===0?'#9e3e40':row%2?'#bfc5c1':'#657983');
        const rowPitch=standWidth/(rows+1);
        orientedBox(data,[base[0]+p.right[0]*(lateral-side*rowPitch*.43),rowY-.18,
          base[2]+p.right[1]*(lateral-side*rowPitch*.43)],[.14,.34,standLength*.94],p.forward,'#929c9d');
        for(const aisle of [-.31,.31]){
          orientedBox(data,[base[0]+p.forward[0]*standLength*aisle+p.right[0]*lateral,
            rowY+.08,base[2]+p.forward[1]*standLength*aisle+p.right[1]*lateral],
            [rowPitch*.78,.16,2.0],p.forward,'#b7bfbd');
        }
        const seatCount=Math.max(20,Math.floor(standLength/.94));
        for(let seat=0;seat<seatCount;seat++){
          const along=(seat-(seatCount-1)*.5)*.94;
          const seatPos=[base[0]+p.forward[0]*along+p.right[0]*lateral,
            rowY+.27,base[2]+p.forward[1]*along+p.right[1]*lateral];
          if(seat%3===0)orientedBox(data,seatPos,[.64,.16,.50],p.forward,
            seat%9===0?'#c54a4b':'#465b65');
          spectatorFigure(data,seatPos,p.forward,p.right,side,seat+row*seatCount+Math.floor(distance*3));
        }
      }
      for(const s of [-1,1]){
        const q=[base[0]+p.forward[0]*s*standLength*.43,p.y+7.4,base[2]+p.forward[1]*s*standLength*.43];
        orientedBox(data,q,[.7,10,.7],p.forward,'#64747c');
      }
      const roof=[base[0]+p.right[0]*side*6,p.y+11.2,base[2]+p.right[1]*side*6];
      orientedBox(data,roof,[standWidth+7,.9,standLength+8],p.forward,'#454f55');
      orientedBox(data,[roof[0],roof[1]-.48,roof[2]],[standWidth+5.8,.13,standLength+6.8],p.forward,'#303b41');
      orientedBox(data,[roof[0],roof[1]+.48,roof[2]],[standWidth+8,.14,standLength+9],p.forward,'#aeb7b3');
      for(const lateral of [-.44,0,.44]){
        orientedBox(data,[base[0]+p.right[0]*side*6+p.right[0]*lateral*standWidth,
          roof[1]-.78,base[2]+p.right[1]*side*6+p.right[1]*lateral*standWidth],
          [.5,.34,standLength+2],p.forward,'#78868b');
      }
      orientedBox(data,[roof[0],roof[1]+.5,roof[2]],[standWidth+4,.22,standLength+7],p.forward,'#adb5b4');
      // Exposed canopy trusses and supports keep the roof from reading as a flat slab.
      for(const along of [-.42,-.21,0,.21,.42]){
        const beam=[base[0]+p.forward[0]*standLength*along+p.right[0]*side*6,
          roof[1]-.53,base[2]+p.forward[1]*standLength*along+p.right[1]*side*6];
        orientedBox(data,beam,[standWidth+2,.20,.52],p.forward,'#6d7a80');
      }
      const supportBottom=p.y+2.9,supportTop=roof[1]-.55,supportHeight=Math.max(1.2,supportTop-supportBottom);
      for(const along of [-.40,-.13,.13,.40])for(const outer of [-1,1]){
        const support=[base[0]+p.forward[0]*standLength*along+p.right[0]*outer*(standWidth*.52),
          supportBottom+supportHeight*.5,
          base[2]+p.forward[1]*standLength*along+p.right[1]*outer*(standWidth*.52)];
        orientedBox(data,support,[.52,supportHeight,.62],p.forward,'#66747a');
      }
      const fascia=[base[0]-p.right[0]*side*(standWidth*.5+1.9),p.y+5.2,
        base[2]-p.right[1]*side*(standWidth*.5+1.9)];
      orientedBox(data,fascia,[1.0,.86,standLength*.92],p.forward,'#263a44');
      planeRect(data,[fascia[0]-p.right[0]*side*.53,fascia[1],fascia[2]-p.right[1]*side*.53],
        p.forward,standLength*.80,.66,'#172d3b',side);
      bitmapText(data,[fascia[0]-p.right[0]*side*.54,fascia[1]-.04,fascia[2]-p.right[1]*side*.54],
        p.forward,'SUZUKA CIRCUIT',.22,'#f1f0e8',side);
      sign(distance-22,side,12,3.4,'SUZUKA','#182a34','#f1f0e8');
    };
    // Main straight: pit complex, grandstand, control tower and timing/leader boards.
    const pit=at(95,1,half+20),pitCenter=pit.pos;
    orientedBox(data,[pitCenter[0],pit.y+7,pitCenter[2]],[23,14,155],pit.forward,'#89979b');
    orientedBox(data,[pitCenter[0],pit.y+14.3,pitCenter[2]],[25,.8,158],pit.forward,'#3f5159');
    // Fifteen pit garages, roller-door ribs, illuminated bay headers and rooftop service plant.
    const lowerFace=[pitCenter[0]-pit.right[0]*11.65,pit.y+1.42,pitCenter[2]-pit.right[1]*11.65];
    for(let bay=0;bay<15;bay++){
      const along=(bay-7)*9.15,door=[lowerFace[0]+pit.forward[0]*along,lowerFace[1],lowerFace[2]+pit.forward[1]*along];
      planeRect(data,door,pit.forward,8.1,2.15,bay%3===0?'#7f9299':'#425c68',1);
      planeRect(data,[door[0],door[1]+1.13,door[2]],pit.forward,8.1,.12,'#d7dcd8',1);
      planeRect(data,[door[0],door[1]+2.27,door[2]],pit.forward,7.8,.13,bay%2?'#d9ded9':'#be4a43',1);
      for(let rib=0;rib<7;rib++){
        const x=pit.forward[0]*((rib-3)*.92);
        const z=pit.forward[1]*((rib-3)*.92);
        planeRect(data,[door[0]+x,door[1]+.90,door[2]+z],pit.forward,.035,1.55,'#9ba8aa',1);
      }
    }
    const pitFace=[pitCenter[0]-pit.right[0]*11.65,pit.y+7,pitCenter[2]-pit.right[1]*11.65];
    for(let floor=0;floor<4;floor++){
      const fy=pit.y+2.7+floor*2.45;
      planeRect(data,[pitFace[0],fy,pitFace[2]],pit.forward,146,1.55,floor===0?'#263e49':'#406273',1);
      for(let k=-10;k<=10;k++){
        const q=[pitFace[0]+pit.forward[0]*k*6.8,fy,pitFace[2]+pit.forward[1]*k*6.8];
        planeRect(data,q,pit.forward,.16,1.6,'#d0d5d0',1);
      }
    }
    for(let unit=0;unit<8;unit++){
      const along=(unit-3.5)*18.2;
      const q=[pitCenter[0]+pit.forward[0]*along+pit.right[0]*6.5,pit.y+14.9,pitCenter[2]+pit.forward[1]*along+pit.right[1]*6.5];
      orientedBox(data,q,[3.4,.85,5.0],pit.forward,'#64747b');
      orientedBox(data,[q[0],q[1]+.44,q[2]],[3.7,.12,5.3],pit.forward,'#aab4b4');
    }
    orientedBox(data,[pitCenter[0]-pit.right[0]*13.7,pit.y+5.3,pitCenter[2]-pit.right[1]*13.7],[4,1.1,142],pit.forward,'#d4d9d5');
    // Lower pit garages and their alternating roller doors face the racing surface.
    for(let bay=0;bay<15;bay++){
      const along=(bay-7)*9.2,door=[pitFace[0]+pit.forward[0]*along,pit.y+1.55,pitFace[2]+pit.forward[1]*along];
      planeRect(data,door,pit.forward,8.2,2.25,bay%3===0?'#7e8e91':'#526872',1);
      planeRect(data,[door[0],door[1]+1.12,door[2]],pit.forward,8.2,.16,'#d3d8d4',1);
      addPitGarageInterior(data,door,pit.forward,pit.right,1,8.1,bay);
    }
    sign(180,1,14,4.2,'PIT');
    const tower=at(165,1,half+43);
    orientedBox(data,[tower.pos[0],tower.y+10,tower.pos[2]],[12,20,14],tower.forward,'#59666c');
    orientedBox(data,[tower.pos[0],tower.y+20.7,tower.pos[2]],[14,4.5,16],tower.forward,'#254452');
    orientedBox(data,[tower.pos[0],tower.y+23.2,tower.pos[2]],[15,.55,17],tower.forward,'#d0d7d2');
    const towerFace=[tower.pos[0]-tower.right[0]*6.2,tower.y+20.7,tower.pos[2]-tower.right[1]*6.2];
    planeRect(data,towerFace,tower.forward,13,3,'#8db0b8',1);
    sign(48,-1,7,12,'LEADER','#15222d','#efefdf');
    // Build the actual racing-surface crossover once, with all support columns
    // outside both carriageways. Remove the former guessed overhead bridges at
    // the start line, West Straight and chicane, which were not reliably located.
    addSuzukaRaceOverpass();
    // The real Hairpin spectator view includes an infield pond on the inside of the corner.
    {
      const pond=at(2660,-1,half+48);
      const center=[pond.pos[0],pond.y-(.48+Math.min(4.4,48*.026))+.018,pond.pos[2]];
      const point=(u,v,y=center[1])=>[
        center[0]+pond.right[0]*u+pond.forward[0]*v,y,
        center[2]+pond.right[1]*u+pond.forward[1]*v
      ];
      const segments=32,outerRx=19,outerRz=13,waterRx=16,waterRz=10;
      const waterColor=parseHex('#315b60'),bankColor=parseHex('#626f50');
      for(let k=0;k<segments;k++){
        const a=k*Math.PI*2/segments,b=(k+1)*Math.PI*2/segments;
        const outerA=point(Math.cos(a)*outerRx,Math.sin(a)*outerRz,center[1]-.035);
        const outerB=point(Math.cos(b)*outerRx,Math.sin(b)*outerRz,center[1]-.035);
        const waterA=point(Math.cos(a)*waterRx,Math.sin(a)*waterRz);
        const waterB=point(Math.cos(b)*waterRx,Math.sin(b)*waterRz);
        pushQuad(data,outerA,outerB,waterB,waterA,bankColor);
        pushTriangle(data,center,waterA,waterB,waterColor);
      }
      pushQuad(data,point(-5.5,1.8,center[1]+.003),point(5.0,2.5,center[1]+.003),
        point(3.8,3.2,center[1]+.003),point(-5.0,2.7,center[1]+.003),parseHex('#6b9290'));
    }
    grandstand(255,-1,1.05);
    grandstand(660,1,.78);
    grandstand(2750,-1,.68);
    // More spectator banks at S Curves and Spoon add a continuous race-event scale.
    grandstand(1180,-1,.54);
    grandstand(3520,1,.62);
    grandstand(4890,1,.62);

    // Landmark boards are deliberately spaced so they can be read on approach.
    // Landmark order follows the operator's four-wheel course guide:
    // First/Second → S Curves → Gyaku Bank → NIPPO → Degner → Hairpin
    // → 200R/Spoon → West Straight → 130R → Astemo Chicane → Last Curve.
    sign(300,-1,10,3.6,'1 CORNER');
    sign(820,1,10,3.6,'S CURVE');
    sign(1230,-1,12,3.6,'GYAKU BANK');
    sign(1560,1,10,3.6,'NIPPO');
    sign(1950,-1,10,3.6,'DEGNER 1');
    sign(2120,1,10,3.6,'DEGNER 2');
    sign(2600,-1,11,3.8,'HAIRPIN');
    sign(3600,1,10,3.6,'SPOON');
    sign(4140,-1,12,3.6,'WEST STRAIGHT');
    sign(4740,1,9,3.8,'130R','#182a34','#f5e6c5');
    sign(5140,1,11,3.8,'ASTEMO');
    sign(5500,-1,10,3.6,'LAST');
    // Permanent circuit-side advertising boards, based on the Suzuka signboard map.
    sign(360,-1,15,3.2,'HONDA','#c91f2b','#ffffff');
    sign(475,-1,15,3.2,'DENSO','#f0f1ed','#cf202b');
    sign(1120,1,13,3.1,'NGK','#172e58','#ffffff');
    sign(1665,-1,15,3.2,'POTENZA','#161d24','#f0f0e8');
    sign(2375,1,16,3.2,'BRIDGESTONE','#171b20','#ffffff');
    sign(2895,-1,14,3.2,'DENSO','#f0f1ed','#cf202b');
    sign(3415,1,15,3.2,'HONDA','#c91f2b','#ffffff');
    sign(4140,-1,13,3.2,'NGK','#172e58','#ffffff');
    sign(4725,1,15,3.2,'ASTEMO','#172b35','#ffffff');
    sign(5250,-1,13,3.2,'LEON','#20242a','#f2f2e9');
    // 100 m / 50 m braking boards near the main braking zones.
    for(const d of [430,480,2540,2590,5010,5060]){
      sign(d,d%2?1:-1,2.5,2.6,d%100>65?'50':'100','#f2f1e8','#1a252a');
    }
    // Marshal posts and small service boxes at selected turns.
    for(let i=0;i<9;i++){
      const [d,side]=[[640,-1],[1030,1],[1570,-1],[2140,1],[2780,-1],[3220,1],[4050,-1],[4610,1],[5120,-1]][i];
      const p=at(d,side,half+18);
      addRaceMarshalStation(data,p.pos,p.forward,p.right,side,i+1);
    }
    for(const [d,side] of [[880,-1],[1810,1],[2680,-1],[3820,1],[4810,-1]]){
      const p=at(d,side,half+20);
      addRaceCameraPlatform(data,p.pos,p.forward,p.right,side,Math.floor(d));
    }
    // Catch fencing and guardrails through the fast and spectator-heavy sectors.
    for(let d=520;d<5480;d+=38){
      for(const side of [-1,1]){
        const p=at(d,side,half+7.8),q=p.pos;
        orientedBox(data,[q[0],p.y+2.5,q[2]],[.16,5.0,.16],p.forward,'#7d898c');
        if(d%76<38){
          const mid=at(d+19,side,half+7.8);
          orientedBox(data,[mid.pos[0],mid.y+2.3,mid.pos[2]],[.12,.16,38],mid.forward,'#9aa3a2');
          orientedBox(data,[mid.pos[0],mid.y+4.7,mid.pos[2]],[.12,.16,38],mid.forward,'#aeb7b3');
        }
      }
    }
    // Suzuka woodland uses rounded, overlapping foliage crowns rather than cone stacks.
    const suzukaForestPalette=['#31583d','#3c6848','#497450','#567a54'];
    function tree(p,height,radius,shade,offset=60){
      if(offset>=72){
        const [x,y,z]=p;
        orientedBox(data,[x,y+height*.24,z],[Math.max(.2,radius*.09),height*.48,Math.max(.2,radius*.09)],[0,1],'#514334');
        appendLowPolyEllipsoid(data,[x,y+height*.68,z],[radius*1.12,height*.31,radius],shade,p[0]*.13+p[2]*.07,7,3);
        appendLowPolyEllipsoid(data,[x+radius*.34,y+height*.76,z-radius*.12],[radius*.62,height*.22,radius*.64],suzukaForestPalette[1],p[2]*.11,7,3);
      }else appendNaturalTree(data,p,height,radius,[shade,...suzukaForestPalette],p[0]*.13+p[2]*.07,'broadleaf');
    }
    for(let k=0;k<150;k++){
      const d=720+k*32,side=(k%4<2)?-1:1,offset=54+(k%6)*12,p=at(d,side,offset);
      const height=8+(k%6)*1.8,radius=2.8+(k%4)*.55;
      tree(p.pos,height,radius,k%3===0?'#345a43':k%3===1?'#3e684b':'#4b7451',offset);
    }
    // Sponsor boards on the racing-side fence.
    const suzukaBoardSet=[
      [64,1,'DUNLOP','#f1d82a','#171c20'],[96,1,'NGK','#f0f0e7','#192c57'],
      [130,1,'HONDA','#cf2a32','#ffffff'],[166,1,'POTENZA','#20262b','#ffffff'],
      [202,1,'DENSO','#f2f0e9','#c52830'],[238,1,'AUTOBACS','#e3e7df','#142b47'],
      [274,1,'BRIDGESTONE','#171d22','#ffffff'],[310,1,'NGK','#f0f0e7','#192c57'],
      [346,1,'DUNLOP','#f1d82a','#171c20'],[382,1,'HONDA','#cf2a32','#ffffff']
    ];
    for(const [distance,side,label,bg,fg] of suzukaBoardSet){
      const p=at(distance,side,half+8.9);
      addRaceSponsorBoard(data,p.pos,p.forward,side,label,bg,fg,29.0);
    }
    // Service transporters and hospitality marquees behind the main pit complex.
    for(const [distance,brand,bg,accent] of [
      [68,'NISMO','#182b3c','#e5e8e5'],[108,'TOYOTA GAZOO','#dce0dc','#20272b'],
      [148,'HONDA RACING','#c52b34','#f1f0e8']
    ]){
      const p=at(distance,1,half+61);
      addPaddockTransporter(data,p.pos,p.forward,p.right,1,brand,bg,accent);
    }
    for(const [distance,brand] of [[188,'TEAM GARAGE'],[222,'RACE SERVICE']]){
      const p=at(distance,1,half+94);
      addPaddockMarquee(data,p.pos,p.forward,p.right,1,brand);
    }
    // Distant Ferris wheel landmark visible near the final sector.
    {
      const p=at(5160,-1,145),center=[p.pos[0],p.y+25,p.pos[2]],R=19,segments=24;
      for(let k=0;k<segments;k++){
        const a=k*Math.PI*2/segments,b=(k+1)*Math.PI*2/segments;
        const point=(t,r)=>[center[0]+p.right[0]*Math.cos(t)*r,center[1]+Math.sin(t)*r,center[2]+p.right[1]*Math.cos(t)*r];
        const a0=point(a,R-.55),a1=point(a,R+.55),b0=point(b,R-.55),b1=point(b,R+.55);
        pushQuad(data,a0,b0,b1,a1,parseHex('#d5dadd'));
      }
      for(let k=0;k<12;k++){
        const a=k*Math.PI/6,edge=[center[0]+p.right[0]*Math.cos(a)*R,center[1]+Math.sin(a)*R,center[2]+p.right[1]*Math.cos(a)*R];
        const perp=[-p.right[0]*Math.sin(a),Math.cos(a),-p.right[1]*Math.sin(a)];
        const c1=[center[0]+perp[0]*.22,center[1]+perp[1]*.22,center[2]+perp[2]*.22],c2=[center[0]-perp[0]*.22,center[1]-perp[1]*.22,center[2]-perp[2]*.22];
        const e1=[edge[0]+perp[0]*.22,edge[1]+perp[1]*.22,edge[2]+perp[2]*.22],e2=[edge[0]-perp[0]*.22,edge[1]-perp[1]*.22,edge[2]-perp[2]*.22];
        pushQuad(data,c1,e1,e2,c2,parseHex('#aeb9bd'));
      }
      orientedBox(data,[center[0]-p.right[0]*8, p.y+10,center[2]-p.right[1]*8],[2.2,20,2.2],p.forward,'#7b8588');
      orientedBox(data,[center[0]+p.right[0]*8, p.y+10,center[2]+p.right[1]*8],[2.2,20,2.2],p.forward,'#7b8588');
      orientedBox(data,[center[0],p.y+1.2,center[2]],[19,2.4,9],p.forward,'#64757b');
    }
    // Suzuka circuit perimeter lighting and multi-level debris fencing.
    for(let d=120;d<lap;d+=310){
      for(const side of [-1,1]){
        const p=at(d,side,half+21),c=p.pos;
        addRaceLightTower(data,c,p.forward,p.right,side,15,d);
        
        for(let rail=0;rail<4;rail++)orientedBox(data,[c[0]+p.right[0]*side*2.5,p.y+.95+rail*.66,c[2]+p.right[1]*side*2.5],[.09,.07,19],p.forward,'#aeb7b7');
        for(let post=-9;post<=9;post+=3){
          const q=[c[0]+p.forward[0]*post+p.right[0]*side*2.5,p.y+1.05,c[2]+p.forward[1]*post+p.right[1]*side*2.5];
          orientedBox(data,q,[.09,2.25,.09],p.forward,'#66737a');
        }
      }
    }
    appendDistantRidges(data,course);
    return uploadStaticCourseMesh(data,'鈴鹿サーキット景観・遠景地形',true);
  }
  // Fuji / Motegi trackside scenery: approximate distance-based facilities and readable boards.
  function buildRegionalScenery(course){
    if(course.id!=='fuji'&&course.id!=='motegi')return null;
    const pts=course.path,n=pts.length,dist=[0];
    for(let i=0;i<n;i++){const a=pts[i],b=pts[(i+1)%n];dist.push(dist[i]+Math.hypot(b[0]-a[0],b[2]-a[2]));}
    const lap=dist[n],half=course.width*.5,data=[];
    const at=(distance,side=1,offset=half+12)=>{
      const d=((distance%lap)+lap)%lap;let lo=0,hi=n;
      while(lo+1<hi){const m=(lo+hi)>>1;if(dist[m]<=d)lo=m;else hi=m;}
      const a=pts[lo],b=pts[(lo+1)%n],t=(d-dist[lo])/Math.max(.001,dist[lo+1]-dist[lo]);
      const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,z=a[2]+(b[2]-a[2])*t;
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1,forward=[dx/len,dz/len],right=[forward[1],-forward[0]];
      return {road:[x,y,z],pos:[x+right[0]*side*offset,y,z+right[1]*side*offset],forward,right,y};
    };
    const sign=(d,side,label,bg='#172b35',width=12,fg=null)=>{
      const hero=!['50','100','150'].includes(String(label).trim());
      const boardWidth=hero?Math.max(width,String(label).length>=12?27:22):width;
      const boardH=hero?3.05:1.72,postHeight=hero?5.72:2.78;
      const p=at(d,side,half+(hero?14.2:8.1)),base=p.y+.22;
      const boardY=base+(hero?3.72:2.16);
      const bgRgb=parseHex(bg),ink=fg||(bgRgb[0]+bgRgb[1]+bgRgb[2]>2.05?'#17242b':'#f5f4e9');
      const accent=bg.toLowerCase().includes('c9')||bg.toLowerCase().includes('b5')?'#f1d45b':'#d7dedb';
      // Recognizable circuit names and sponsor brands stand above the routine braking markers.
      for(const q of [-1,1]){
        const x=p.pos[0]+p.forward[0]*q*boardWidth*.45,z=p.pos[2]+p.forward[1]*q*boardWidth*.45;
        orientedBox(data,[x,base+postHeight*.48,z],[hero ? .34 : .28,postHeight,hero ? .38 : .30],p.forward,'#69777d');
        orientedBox(data,[x,base+.12,z],[hero ? .88 : .72,.20,hero ? .92 : .76],p.forward,'#46545a');
        orientedBox(data,[x,base+postHeight-.12,z],[hero ? .58 : .44,.14,hero ? .62 : .48],p.forward,'#9aa5a5');
      }
      orientedBox(data,[p.pos[0],boardY,p.pos[2]],[.48,boardH+.34,boardWidth+.58],p.forward,'#4d5c63');
      orientedBox(data,[p.pos[0],boardY+boardH*.5,p.pos[2]],[.52,.14,boardWidth+.68],p.forward,'#aeb8b7');
      orientedBox(data,[p.pos[0],boardY-boardH*.5,p.pos[2]],[.52,.14,boardWidth+.68],p.forward,'#718087');
      planeRect(data,[p.pos[0],boardY,p.pos[2]],p.forward,boardWidth,boardH,bg,side);
      planeRect(data,[p.pos[0],boardY+boardH*.5-.09,p.pos[2]],p.forward,boardWidth,.12,accent,side);
      planeRect(data,[p.pos[0],boardY-boardH*.5+.07,p.pos[2]],p.forward,boardWidth,.055,hero?'#e2c65a':'#e4e7e0',side);
      for(const q of [-1,1])for(const ySign of [-1,1]){
        const bolt=[p.pos[0]+p.forward[0]*q*(boardWidth*.5-.16),boardY+ySign*(boardH*.5-.15),
          p.pos[2]+p.forward[1]*q*(boardWidth*.5-.16)];
        orientedBox(data,bolt,[.07,.07,.07],p.forward,'#e0e4df');
      }
      const scale=hero
        ?Math.min(.47,boardWidth/Math.max(12,label.length*4.95))
        :Math.min(.22,width/Math.max(15,label.length*6.2));
      bitmapText(data,[p.pos[0],boardY-.06,p.pos[2]],p.forward,label,scale,ink,side);
    };
    const bridge=(d,label)=>{
      const p=at(d,1,0),span=course.width+17;
      for(const side of [-1,1]){
        const x=p.road[0]+p.right[0]*side*(half+5),z=p.road[2]+p.right[1]*side*(half+5);
        orientedBox(data,[x,p.y+4.1,z],[.85,8.2,.9],p.forward,'#68767b');
      }
      orientedBox(data,[p.road[0],p.y+8.2,p.road[2]],[span,1.0,3.5],p.forward,'#58676e');
      planeRect(data,[p.road[0],p.y+9.28,p.road[2]],p.right,span-1,2.35,'#172a35',-1);
      planeRect(data,[p.road[0],p.y+10.37,p.road[2]],p.right,span-1,.13,'#e2c65a',-1);
      bitmapText(data,[p.road[0],p.y+9.24,p.road[2]],p.right,label,
        Math.min(.34,(span-1)/Math.max(15,label.length*5.0)),'#f4f2e9',-1);
    };
    const grandstand=(d,side,scale=1)=>{
      const isMotegi=course.id==='motegi';
      const standOffset=half+(isMotegi?165:36);
      const p=at(d,side,standOffset),c=p.pos;
      // Motegi stands are angled outward so their long ends do not intrude toward the circuit.
      const angle=isMotegi?side*.38:0,co=Math.cos(angle),si=Math.sin(angle);
      const forward=[p.forward[0]*co+p.right[0]*si,p.forward[1]*co+p.right[1]*si];
      const right=[p.right[0]*co-p.forward[0]*si,p.right[1]*co-p.forward[1]*si];
      const standWidth=(isMotegi?20:36)*scale,standLength=(isMotegi?62:92)*scale;
      orientedBox(data,[c[0],p.y+1.35,c[2]],[standWidth,2.7,standLength],forward,'#56636a');
      const rows=isMotegi?8:10;
      const rowPitch=standWidth/(rows+1);
      for(let row=0;row<rows;row++){
        const lateral=side*(row-(rows-1)*.5)*rowPitch;
        const rowY=p.y+2.05+row*(isMotegi?.40:.44);
        const q=[c[0]+right[0]*lateral,rowY,c[2]+right[1]*lateral];
        orientedBox(data,q,[rowPitch*.88,.34,standLength*.94],forward,
          row%3===0?'#a83b3e':row%2?'#c5c9c4':'#687a83');
        const riser=[c[0]+right[0]*(lateral-side*rowPitch*.43),rowY-.18,
          c[2]+right[1]*(lateral-side*rowPitch*.43)];
        orientedBox(data,riser,[.14,.34,standLength*.94],forward,'#929c9d');
        for(const aisle of [-.31,.31]){
          const stair=[c[0]+forward[0]*standLength*aisle+right[0]*lateral,
            rowY+.08,c[2]+forward[1]*standLength*aisle+right[1]*lateral];
          orientedBox(data,stair,[rowPitch*.78,.16,2.0],forward,'#b7bfbd');
        }
        const seatCount=Math.max(18,Math.floor(standLength/.94));
        for(let seat=0;seat<seatCount;seat++){
          const along=(seat-(seatCount-1)*.5)*.94;
          const seatPos=[c[0]+forward[0]*along+right[0]*lateral,
            rowY+.25,c[2]+forward[1]*along+right[1]*lateral];
          if(seat%3===0)orientedBox(data,seatPos,[.62,.15,.48],forward,
            seat%9===0?'#c14648':'#465a65');
          spectatorFigure(data,seatPos,forward,right,side,seat+row*seatCount+Math.floor(d*3));
        }
      }
      const roofHeight=isMotegi?6.8:8.8;
      const roofCenter=[c[0]+right[0]*side*5,p.y+roofHeight,c[2]+right[1]*side*5];
      orientedBox(data,roofCenter,[standWidth+7,.62,standLength+7],forward,'#414e55');
      orientedBox(data,[roofCenter[0],roofCenter[1]-.36,roofCenter[2]],[standWidth+5.8,.13,standLength+5.8],forward,'#303c42');
      orientedBox(data,[roofCenter[0],roofCenter[1]+.35,roofCenter[2]],[standWidth+7.8,.14,standLength+7.8],forward,'#aeb7b3');
      for(const lateral of [-.44,0,.44]){
        const girder=[c[0]+right[0]*side*5+right[0]*lateral*standWidth,
          roofCenter[1]-.68,c[2]+right[1]*side*5+right[1]*lateral*standWidth];
        orientedBox(data,girder,[.48,.28,standLength+2],forward,'#78868b');
      }
      // Steel roof purlins and cross-bracing give the canopy a visible structural depth.
      for(const along of [-.42,-.14,.14,.42]){
        const beam=[c[0]+forward[0]*standLength*along+right[0]*side*5,
          roofCenter[1]-.52,
          c[2]+forward[1]*standLength*along+right[1]*side*5];
        orientedBox(data,beam,[standWidth+3.2,.22,.46],forward,'#718087');
      }
      const supportBottom=p.y+2.75,supportTop=roofCenter[1]-.42,supportHeight=Math.max(1.2,supportTop-supportBottom);
      for(const along of [-.41,-.14,.14,.41])for(const outerSide of [-1,1]){
        const support=[c[0]+forward[0]*standLength*along+right[0]*outerSide*(standWidth*.5+1.3),
          supportBottom+supportHeight*.5,
          c[2]+forward[1]*standLength*along+right[1]*outerSide*(standWidth*.5+1.3)];
        orientedBox(data,support,[.48,supportHeight,.58],forward,'#66747a');
        orientedBox(data,[support[0],supportBottom+.28,support[2]],[.86,.28,.92],forward,'#879397');
      }
      // Track-facing fascia and a narrow roof-edge cap make the stand read as a real venue.
      const fascia=[c[0]-right[0]*side*(standWidth*.5+1.9),p.y+4.7,
        c[2]-right[1]*side*(standWidth*.5+1.9)];
      orientedBox(data,fascia,[1.05,.92,standLength*.92],forward,'#273b45');
      const fasciaLip=[fascia[0],fascia[1]+.49,fascia[2]];
      orientedBox(data,fasciaLip,[1.15,.12,standLength*.94],forward,'#b7c0bd');
      if(isMotegi){
        for(const along of [-.44,.44])for(const lateral of [-.43,.43]){
          const q=[c[0]+forward[0]*standLength*along+right[0]*standWidth*lateral,
                   p.y+3.25,
                   c[2]+forward[1]*standLength*along+right[1]*standWidth*lateral];
          orientedBox(data,q,[.42,5.1,.42],forward,'#65737a');
        }
        orientedBox(data,[c[0]+right[0]*side*7,p.y+2.8,c[2]+right[1]*side*7],[standWidth+1,.24,standLength],forward,'#d0d4d0');
      }
    };
    const forestPalette=['#294c37','#31583d','#3c6647','#47734e','#536f48','#355b43'];
    const tree=(d,side,h=8,lateral=23)=>{
      const p=at(d,side,half+lateral),seed=d*.017+side*2.1;
      const radius=h*(course.id==='motegi'?.43:.34);
      if(lateral>=70){
        const [x,y,z]=p.pos;
        orientedBox(data,[x,y+h*.23,z],[Math.max(.22,radius*.09),h*.46,Math.max(.22,radius*.09)],p.forward,'#514334');
        appendLowPolyEllipsoid(data,[x,y+h*.68,z],[radius*1.14,h*.31,radius],forestPalette[Math.abs(Math.floor(seed))%forestPalette.length],seed,7,3);
        appendLowPolyEllipsoid(data,[x+radius*.34,y+h*.76,z-radius*.12],[radius*.62,h*.22,radius*.64],forestPalette[Math.abs(Math.floor(seed+2))%forestPalette.length],seed+4,7,3);
      }else{
        appendNaturalTree(data,p.pos,h,radius,forestPalette,seed,
          course.id==='motegi'?'broadleaf':'conifer');
      }
    };
    // A short run of race-day sponsor boards brings the spectator-side fence to life.
    const sponsorRows=course.id==='fuji'
      ?[[48,1,'DUNLOP','#f1d82a','#171c20'],[88,1,'DENSO','#f0f0e7','#c52830'],
        [128,1,'AUTOBACS','#e4e7e2','#192e50'],[168,1,'BRIDGESTONE','#171d22','#ffffff'],
        [208,1,'TGR','#d1272f','#ffffff'],[248,1,'POTENZA','#1b2228','#f1f1e8'],
        [288,1,'NGK','#f0f0e7','#182d58'],[328,1,'WAKOS','#214b72','#ffffff'],
        [368,1,'DUNLOP','#f1d82a','#171c20'],[408,1,'AISIN','#1f3545','#ffffff']]
      :[[4428,1,'DUNLOP','#f1d82a','#171c20'],[4464,1,'AUTOBACS','#e4e7e2','#192e50'],
        [4500,1,'BRIDGESTONE','#171d22','#ffffff'],[4536,1,'DENSO','#f0f0e7','#c52830'],
        [4572,1,'HONDA','#c52b34','#ffffff'],[4608,1,'POTENZA','#1b2228','#f1f1e8'],
        [4644,1,'NGK','#f0f0e7','#182d58'],[4680,1,'WAKOS','#214b72','#ffffff'],
        [4716,1,'DUNLOP','#f1d82a','#171c20'],[4752,1,'AISIN','#1f3545','#ffffff']];
    for(const [distance,side,label,bg,fg] of sponsorRows){
      const p=at(distance,side,half+8.9);
      addRaceSponsorBoard(data,p.pos,p.forward,side,label,bg,fg,27.5);
    }
    const controlTower=(distance,side,offset,height=20)=>{
      const p=at(distance,side,offset),base=p.pos,width=11,length=14;
      orientedBox(data,[base[0],p.y+height*.45,base[2]],[width,height*.9,length],p.forward,'#66747a');
      orientedBox(data,[base[0],p.y+height*.78,base[2]],[width+1.8,4.1,length+1.8],p.forward,'#263f4b');
      // Panoramic race-control glazing with narrow aluminium mullions.
      const face=[base[0]-p.right[0]*(width*.5+.04),p.y+height*.78,base[2]-p.right[1]*(width*.5+.04)];
      for(let bay=0;bay<7;bay++){
        const along=(bay-3)*1.72;
        const center=[face[0]+p.forward[0]*along,face[1],face[2]+p.forward[1]*along];
        planeRect(data,center,p.forward,1.45,2.55,bay%2?'#345b69':'#294653',1);
        planeRect(data,[center[0],center[1]+.58,center[2]],p.forward,1.2,.12,'#99b3bc',1);
      }
      for(const floor of [height*.34,height*.53]){
        orientedBox(data,[base[0],p.y+floor,base[2]],[width+1.4,.18,length+1.2],p.forward,'#aeb7b5');
      }
      orientedBox(data,[base[0],p.y+height*1.02,base[2]],[width+2.5,.65,length+2.5],p.forward,'#d1d7d4');
      for(let lamp=0;lamp<3;lamp++){
        const x=(lamp-1)*.8;
        orientedBox(data,[base[0]+p.right[0]*x,p.y+height*1.07,base[2]+p.right[1]*x],[.28,.18,.45],p.forward,lamp===1?'#d75b45':'#e3e6df');
      }
      // Exterior lift/stair core and antenna mast.
      const core=[base[0]+p.right[0]*(width*.62),p.y+height*.44,base[2]+p.right[1]*(width*.62)];
      orientedBox(data,core,[3.2,height*.88,3.4],p.forward,'#44545c');
      orientedBox(data,[base[0],p.y+height*1.32,base[2]],[.18,3.6,.18],p.forward,'#596971');
      orientedBox(data,[base[0],p.y+height*1.48,base[2]],[1.4,.10,1.4],p.forward,'#9ca6a5');
    };
    const pitFacade=(pit,width,length,height,floors,bays)=>{
      const face=[pit.pos[0]-pit.right[0]*(width*.5+.035),pit.y,pit.pos[2]-pit.right[1]*(width*.5+.035)];
      const baySpan=length/bays;
      // Ground-level pit garages: recessed dark openings, segmented roller shutters,
      // steel jambs and individual bay fascia give the frontage real depth.
      for(let bay=0;bay<bays;bay++){
        const along=(bay-(bays-1)*.5)*baySpan;
        const door=[face[0]+pit.forward[0]*along,pit.y+1.45,face[2]+pit.forward[1]*along];
        planeRect(data,door,pit.forward,baySpan*.78,2.25,'#18242b',1);
        for(const edge of [-1,1]){
          const jamb=[door[0]+pit.forward[0]*edge*baySpan*.405,door[1],door[2]+pit.forward[1]*edge*baySpan*.405];
          orientedBox(data,jamb,[.16,2.42,.22],pit.forward,'#aab3b5');
        }
        for(let slat=0;slat<7;slat++){
          const y=pit.y+.54+slat*.255;
          planeRect(data,[door[0],y,door[2]],pit.forward,baySpan*.72,.035,slat%2?'#59666b':'#738087',1);
        }
        const header=[door[0],pit.y+2.72,door[2]];
        planeRect(data,header,pit.forward,baySpan*.80,.22,'#303f47',1);
        const bayNumber=String(bay+1).padStart(2,'0');
        bitmapText(data,[header[0],header[1]-.01,header[2]],pit.forward,bayNumber,.105,'#e8e9e3',1);
        addPitGarageInterior(data,door,pit.forward,pit.right,1,baySpan*.78,bay);
      }
      for(let floor=0;floor<floors;floor++){
        const y=pit.y+2.0+(floor+.5)*(height-2.5)/floors;
        for(let bay=0;bay<bays;bay++){
          const along=(bay-(bays-1)*.5)*baySpan;
          const center=[face[0]+pit.forward[0]*along,y,face[2]+pit.forward[1]*along];
          planeRect(data,center,pit.forward,baySpan*.76,1.32,bay%4===0?'#3f626e':'#294955',1);
          const reflection=[center[0]+pit.forward[0]*(-baySpan*.16),y+.33,center[2]+pit.forward[1]*(-baySpan*.16)];
          planeRect(data,reflection,pit.forward,baySpan*.34,.12,'#93acb4',1);
          planeRect(data,[center[0],y-.73,center[2]],pit.forward,baySpan*.82,.09,'#8b999c',1);
        }
        // Narrow aluminium mullions and balcony lips stop the windows reading as flat decals.
        for(let bay=0;bay<=bays;bay++){
          const along=(bay-bays*.5)*baySpan;
          const mullion=[face[0]+pit.forward[0]*along,y,face[2]+pit.forward[1]*along];
          planeRect(data,mullion,pit.forward,.105,1.48,'#aab5b6',1);
        }
        planeRect(data,[face[0],y-1.0,face[2]],pit.forward,length,.10,'#d2d7d4',1);
        const balcony=[face[0]-pit.right[0]*.17,y-.80,face[2]-pit.right[1]*.17];
        orientedBox(data,balcony,[.16,.13,length+.8],pit.forward,'#6e7d82');
      }
      // Repeating roof-edge parapet, drainage trough and service walkway.
      orientedBox(data,[pit.pos[0]-pit.right[0]*(width*.5+.52),pit.y+height+.16,
        pit.pos[2]-pit.right[1]*(width*.5+.52)],[.34,.28,length+1.6],pit.forward,'#a9b2b2');
      orientedBox(data,[pit.pos[0],pit.y+height+.08,pit.pos[2]],[width+1.2,.16,length+1.4],pit.forward,'#bdc4c2');
      for(let bay=0;bay<=bays;bay++){
        const along=(bay-bays*.5)*baySpan;
        const seam=[pit.pos[0]+pit.forward[0]*along,pit.y+height*.56,
          pit.pos[2]+pit.forward[1]*along];
        orientedBox(data,seam,[.10,height*.82,.11],pit.forward,'#77868b');
      }
      // Roof plant, ventilation housings and service walkways break up the long roof silhouette.
      for(let unit=0;unit<7;unit++){
        const along=(unit-3)*22;
        const center=[pit.pos[0]+pit.forward[0]*along+pit.right[0]*width*.19,
          pit.y+height+.52,
          pit.pos[2]+pit.forward[1]*along+pit.right[1]*width*.19];
        orientedBox(data,center,[3.1,.95,5.5],pit.forward,'#66747a');
        orientedBox(data,[center[0],center[1]+.49,center[2]],[3.4,.10,5.8],pit.forward,'#9ba5a5');
      }
    };
    if(course.id==='fuji'){
      // Main straight / pit complex, grandstands and timing bridge.
      const pit=at(120,1,half+24);
      orientedBox(data,[pit.pos[0],pit.y+6,pit.pos[2]],[28,12,178],pit.forward,'#8e999d');
      orientedBox(data,[pit.pos[0],pit.y+12.3,pit.pos[2]],[30,.7,181],pit.forward,'#46565d');
      pitFacade(pit,28,178,12,2,22);
      controlTower(190,1,half+62,22);
      for(let bay=0;bay<18;bay++){
        const q=[pit.pos[0]+pit.forward[0]*(bay-8.5)*9,pit.y+1.5,pit.pos[2]+pit.forward[1]*(bay-8.5)*9];
        planeRect(data,q,pit.forward,7.6,2.2,bay%3?'#526975':'#9a3c3c',1);
      }
      bridge(28,'FUJI SPEEDWAY');
      grandstand(220,-1,1.15);grandstand(410,1,.8);grandstand(760,-1,.65);
      // Mt. Fuji distant landmark: many uneven contour bands soften the old cone silhouette.
      {
        const mountainCenter=[
          pit.road[0]+pit.forward[0]*1320+pit.right[0]*365,
          pit.y-18,
          pit.road[2]+pit.forward[1]*1320+pit.right[1]*365
        ];
        const rings=[
          {radius:470,height:-28},{radius:438,height:8},{radius:397,height:48},
          {radius:350,height:94},{radius:302,height:145},{radius:254,height:202},
          {radius:207,height:260},{radius:160,height:318},{radius:112,height:368},
          {radius:66,height:408},{radius:28,height:435}
        ];
        const segments=88,mountainPalette=['#354d43','#3d5748','#4b6252','#596e5f','#697a70','#7b8985'];
        const ringPoints=rings.map((ring,layer)=>Array.from({length:segments},(_,k)=>{
          const angle=k*Math.PI*2/segments;
          const irregular=1+Math.sin(k*2.7+layer*1.3)*.022
            +Math.sin(k*.71+layer*.89)*.014+Math.sin(k*.19-layer*1.7)*.009;
          const shoulder=Math.sin(k*.23+layer*.61)*1.05;
          return [
            mountainCenter[0]+Math.cos(angle)*ring.radius*irregular,
            mountainCenter[1]+ring.height+shoulder,
            mountainCenter[2]+Math.sin(angle)*ring.radius*irregular
          ];
        }));
        for(let layer=0;layer<rings.length-1;layer++){
          const ringA=ringPoints[layer],ringB=ringPoints[layer+1];
          for(let k=0;k<segments;k++){
            const next=(k+1)%segments;
            const snowBand=layer>=7&&Math.sin(k*.31+layer*1.7)>.05;
            const exposedRock=Math.sin(k*.13+layer*.87)>.72&&layer>4;
            const color=snowBand?'#d8deda':exposedRock?'#77817c':
              mountainPalette[(k+layer*3)%mountainPalette.length];
            pushQuad(data,ringA[k],ringB[k],ringB[next],ringA[next],parseHex(color));
          }
        }
        const summit=[mountainCenter[0]+12,mountainCenter[1]+454,mountainCenter[2]-9];
        const summitRing=ringPoints[ringPoints.length-1];
        for(let k=0;k<segments;k++){
          const next=(k+1)%segments;
          pushTriangle(data,summit,summitRing[next],summitRing[k],
            parseHex(k%7===0?'#edf0eb':'#d7dedb'));
        }
        // Broken snow fingers descend between dark volcanic rock ribs.
        for(let streak=0;streak<15;streak++){
          const start=(streak*7)%segments,span=2+(streak%4);
          for(let k=0;k<span;k++){
            const index=(start+k)%segments,next=(index+1)%segments;
            const upper=ringPoints[7],lower=ringPoints[9];
            if((streak+k)%3===0)continue;
            pushTriangle(data,upper[index],lower[index],lower[next],parseHex('#e0e5e1'));
          }
        }
      }
      for(const [distance,brand,bg,accent] of [
        [150,'TOYOTA GAZOO','#e3e5e1','#20262b'],[210,'NISMO','#182b3c','#e5e8e5'],
        [270,'HONDA RACING','#c52b34','#f1f0e8']
      ]){
        const p=at(distance,1,half+65);
        addPaddockTransporter(data,p.pos,p.forward,p.right,1,brand,bg,accent);
      }
      for(const [distance,brand] of [[335,'TEAM HOSPITALITY'],[390,'PADDOCK SERVICE']]){
        const p=at(distance,1,half+94);
        addPaddockMarquee(data,p.pos,p.forward,p.right,1,brand);
      }
      sign(610,1,'TGR CORNER','#c51f2b',14);
      sign(930,-1,'COCA COLA','#b52227',14);
      sign(1510,1,'100R','#172b35',10);
      sign(2050,-1,'ADVAN','#c91f2b',12);
      {
        const ad=at(2105,-1,half+47),base=[ad.pos[0],ad.y,ad.pos[2]];
        // The ADVAN corner has a distinctive tall infield sign and repeated sponsor boards.
        orientedBox(data,[base[0],base[1]+7.0,base[2]],[3.0,14.0,5.2],ad.forward,'#3d4a51');
        orientedBox(data,[base[0],base[1]+14.1,base[2]],[3.6,.35,5.8],ad.forward,'#aeb8b7');
        const face=[base[0]-ad.right[0]*1.56,base[1]+7.25,base[2]-ad.right[1]*1.56];
        planeRect(data,face,ad.forward,4.8,10.6,'#c91f2b',-1);
        bitmapText(data,[face[0],face[1]-.12,face[2]],ad.forward,'ADVAN',.18,'#ffffff',-1);
        for(let row=0;row<3;row++){
          const board=[base[0]+ad.forward[0]*(row-1)*16,base[1]+.95,base[2]+ad.forward[1]*(row-1)*16];
          orientedBox(data,board,[.44,1.72,13.8],ad.forward,'#252c31');
          planeRect(data,[board[0]-ad.right[0]*.23,board[1],board[2]-ad.right[1]*.23],ad.forward,13.4,1.42,'#20262b',-1);
          bitmapText(data,[board[0]-ad.right[0]*.24,board[1]-.03,board[2]-ad.right[1]*.24],ad.forward,'LEON',.20,'#f2f2e9',-1);
        }
      }
      sign(2470,1,'300R','#172b35',10);
      sign(2860,1,'DUNLOP','#172b35',13);
      sign(3240,-1,'13TH CORNER','#172b35',14);
      sign(3460,-1,'GR GT CORNER','#172b35',15);
      sign(4050,1,'PANASONIC','#172b35',14);
      for(const d of [570,620,2580,2630,3880,3930])sign(d,d%2?1:-1,d%100<50?'100':'50','#f0f0e7',3.2);
      for(let d=860;d<4450;d+=120){
        const side=d%2?1:-1;
        tree(d,side,7+(d%3),27);
        if(d%240<120)tree(d+24,side,6.5+(d%4),45);
      }
      // A second, more distant tree line breaks the flat horizon without another render pass.
      for(let d=820;d<4450;d+=84){
        const side=(Math.floor(d/118)%2===0)?1:-1;
        tree(d,side,8.2+(d%3)*.55,76);
        if(d%168<84)tree(d+30,side,7.0+(d%4)*.35,112);
      }
    }else{
      // Motegi's official start/finish is on the pit straight just before distance zero.
      // The pit entry is published at 4,486.9 m, so the garage frontage is anchored there.
      const pitDistance=4620,pit=at(pitDistance,1,half+78);
      const axisStart=at(4480,1,0).road,axisEnd=at(4750,1,0).road;
      const axisLen=Math.hypot(axisEnd[0]-axisStart[0],axisEnd[2]-axisStart[2])||1;
      const straightForward=[(axisEnd[0]-axisStart[0])/axisLen,(axisEnd[2]-axisStart[2])/axisLen];
      const straightRight=[straightForward[1],-straightForward[0]];
      pit.forward=straightForward;pit.right=straightRight;
      pit.pos=[pit.road[0]+straightRight[0]*(half+78),pit.y,pit.road[2]+straightRight[1]*(half+78)];
      orientedBox(data,[pit.pos[0],pit.y+5.5,pit.pos[2]],[20,11,132],pit.forward,'#8e999d');
      orientedBox(data,[pit.pos[0],pit.y+11.2,pit.pos[2]],[22,.65,135],pit.forward,'#45565e');
      pitFacade(pit,20,132,11,2,18);
      controlTower(4650,1,half+123,19);
      for(let bay=0;bay<14;bay++){
        const q=[pit.pos[0]+pit.forward[0]*(bay-6.5)*8.2,pit.y+1.35,pit.pos[2]+pit.forward[1]*(bay-6.5)*8.2];
        planeRect(data,q,pit.forward,6.8,2.0,bay%3?'#536b76':'#a43b3e',1);
      }
      for(const [distance,brand,bg,accent] of [
        [4515,'MUGEN','#2449a2','#e6edf2'],[4575,'NISMO','#182b3c','#e5e8e5'],
        [4635,'TOYOTA GAZOO','#e3e5e1','#20262b']
      ]){
        const p=at(distance,1,half+111);
        addPaddockTransporter(data,p.pos,p.forward,p.right,1,brand,bg,accent);
      }
      for(const [distance,brand] of [[4690,'MOBILITY RESORT'],[4740,'TEAM HOSPITALITY']]){
        const p=at(distance,1,half+145);
        addPaddockMarquee(data,p.pos,p.forward,p.right,1,brand);
      }
      // The main venue name gets a tall, high-contrast sign beside the pit straight.
      sign(4655,1,'MOBILITY RESORT','#244c7d',28,'#ffffff');
      // Corner locations are measured along the rotated GPX centreline; names follow the official map.
      const cornerSigns=[
        [318,1,'FIRST 45R'],[1033,-1,'SECOND 45R'],[1673,1,'THIRD 30R'],
        [1951,-1,'FOURTH 70R'],[2305,1,'FIFTH 30R'],[2449,-1,'90 DEGREE'],
        [2755,1,'VICTORY'],[3203,-1,'V CORNER'],[4032,1,'S CURVE'],
        [4309,-1,'130R'],[4421,1,'NIPPO HAIRPIN']
      ];
      for(const [distance,side,label] of cornerSigns)sign(distance,side,label,'#172b35',Math.max(10,label.length*.72));
      for(const [distance,side] of [[318,1],[1033,-1],[2449,1],[4032,-1],[4421,1]]){
        for(const marker of [150,100,50])if(distance>marker+12)sign(distance-marker,side,String(marker),'#f0f0e7',3.2);
      }
      grandstand(4660,-1,1.05);grandstand(160,1,.72);grandstand(1030,-1,.62);grandstand(2850,1,.7);
      for(let d=680;d<4550;d+=190){
        const side=d%2?1:-1;
        tree(d,side,7+(d%4),26);
        if(d%380<190)tree(d+26,side,6.2+(d%3),47);
      }
      // Motegi's wooded resort setting: staggered forest rows on both sides of the circuit.
      for(let d=520;d<4560;d+=108){
        for(const side of [-1,1]){
          tree(d,side,8.0+(d%4)*.55,36);
          if(Math.floor(d/108)%2===0)tree(d+29,side,7.1+(d%3)*.4,78);
        }
      }
    }
    // Trackside floodlight masts, camera platforms and layered catch fencing.
    for(let d=135;d<lap;d+=285){
      for(const side of [-1,1]){
        const p=at(d,side,half+18),c=p.pos;
        if(d%570<285)addRaceLightTower(data,c,p.forward,p.right,side,16,d);
        else{
          orientedBox(data,[c[0],p.y+5.7,c[2]],[.34,11.4,.34],p.forward,'#647178');
          orientedBox(data,[c[0]+p.right[0]*.72,p.y+10.9,c[2]+p.right[1]*.72],[1.65,.16,.18],p.forward,'#78858a');
          for(let lamp=0;lamp<3;lamp++)orientedBox(data,[c[0]+p.right[0]*(.25+lamp*.48),p.y+10.78,c[2]+p.right[1]*(.25+lamp*.48)],[.25,.10,.20],p.forward,'#e8e5d7');
        }
        // Three rails and regularly spaced posts form a readable safety fence silhouette.
        for(let rail=0;rail<3;rail++){
          orientedBox(data,[c[0]+p.right[0]*side*2.2,p.y+1.05+rail*.72,c[2]+p.right[1]*side*2.2],[.10,.075,17],p.forward,'#aab3b4');
        }
        for(let post=-8;post<=8;post+=4){
          const q=[c[0]+p.forward[0]*post+p.right[0]*side*2.2,p.y+1.12,c[2]+p.forward[1]*post+p.right[1]*side*2.2];
          orientedBox(data,q,[.10,2.35,.10],p.forward,'#6b777d');
        }
        // Elevated marshal/camera platform with guard rail.
        if(d%570<285){
          const platform=[c[0]+p.right[0]*side*5,p.y,c[2]+p.right[1]*side*5];
          addRaceCameraPlatform(data,platform,p.forward,p.right,side,d);
        }
      }
    }
    const marshalDistances=course.id==='fuji'
      ?[280,910,1460,2120,2860,3650,4250]
      :[330,1080,1720,2420,3210,4070,4510];
    marshalDistances.forEach((distance,index)=>{
      const side=index%2===0?1:-1,p=at(distance,side,half+23);
      addRaceMarshalStation(data,p.pos,p.forward,p.right,side,index+1);
    });
    appendDistantRidges(data,course);
    return uploadStaticCourseMesh(data,'富士・もてぎ景観・遠景地形',true);
  }
  function buildFujiBrakingBoards(course){
    if(course.id!=='fuji')return null;
    const pts=course.path,n=pts.length,dist=[0],curvature=[];
    for(let i=0;i<n;i++){
      const a=pts[i],b=pts[(i+1)%n];
      dist.push(dist[i]+Math.hypot(b[0]-a[0],b[2]-a[2]));
      const prev=pts[(i+n-1)%n],next=pts[(i+1)%n];
      const h1=Math.atan2(a[0]-prev[0],a[2]-prev[2]),h2=Math.atan2(next[0]-a[0],next[2]-a[2]);
      const turn=Math.abs(Math.atan2(Math.sin(h2-h1),Math.cos(h2-h1)));
      const span=(Math.hypot(a[0]-prev[0],a[2]-prev[2])+Math.hypot(next[0]-a[0],next[2]-a[2]))*.5;
      curvature.push(turn/Math.max(1,span));
    }
    const total=dist[n];
    const peaks=[];
    for(let i=0;i<n;i++)if(curvature[i]>.018&&curvature[i]>=curvature[(i+n-1)%n]&&curvature[i]>=curvature[(i+1)%n])peaks.push({i,d:dist[i],c:curvature[i]});
    peaks.sort((a,b)=>b.c-a.c);
    const corners=[];
    for(const peak of peaks){
      if(corners.every(p=>Math.min(Math.abs(p.d-peak.d),total-Math.abs(p.d-peak.d))>180))corners.push(peak);
    }
    const data=[],black=parseHex('#141b20'),white=parseHex('#f4f4e9');
    const rect=(center,right,lateral,y,w,h,color)=>{
      const at=(u,v)=>[center[0]+right[0]*u,y+v,center[2]+right[1]*u];
      pushQuad(data,at(lateral-w*.5,-h*.5),at(lateral+w*.5,-h*.5),at(lateral+w*.5,h*.5),at(lateral-w*.5,h*.5),color);
    };
    const digits={
      0:['a','b','c','d','e','f'],1:['b','c'],5:['a','f','g','c','d']
    };
    const drawDigit=(center,right,cx,baseY,digit)=>{
      const w=.34,h=.62,t=.052,mid=baseY+h*.5;
      const segs={
        a:[cx,mid+h*.5-t*.5,w,t],g:[cx,mid,w,t],d:[cx,mid-h*.5+t*.5,w,t],
        f:[cx-w*.5+t*.5,mid+h*.25,t,h*.5],b:[cx+w*.5-t*.5,mid+h*.25,t,h*.5],
        e:[cx-w*.5+t*.5,mid-h*.25,t,h*.5],c:[cx+w*.5-t*.5,mid-h*.25,t,h*.5]
      };
      for(const name of digits[digit]||[])rect(center,right,segs[name][0],segs[name][1],segs[name][2],segs[name][3],white);
    };
    for(const corner of corners)for(const marker of [150,100,50]){
      const wanted=(corner.d-marker+total)%total;
      let lo=0,hi=n;while(lo+1<hi){const m=(lo+hi)>>1;if(dist[m]<=wanted)lo=m;else hi=m;}
      const a=pts[lo],b=pts[(lo+1)%n],t=(wanted-dist[lo])/Math.max(.001,dist[lo+1]-dist[lo]);
      const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,z=a[2]+(b[2]-a[2])*t;
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1,tx=dx/len,tz=dz/len;
      const right=[tz,-tx],outside=[-tz,tx],offset=course.width*.5+6.2;
      const center=[x+outside[0]*offset,y,z+outside[1]*offset];
      // Two supports and a black sign face, all tied to the local track elevation.
      for(const side of [-.72,.72]){
        const px=center[0]+right[0]*side,pz=center[2]+right[1]*side;
        boxData(data,[px,y+1.25,pz],[.11,2.5,.11],'#7b858b');
      }
      const faceY=y+2.18;
      rect(center,right,0,faceY,1.8,1.0,black);
      const value=String(marker),start=-(value.length*.34+(value.length-1)*.10)*.5+.17;
      for(let k=0;k<value.length;k++)drawDigit(center,right,start+k*.44,y+1.88,Number(value[k]));
    }
    return uploadStaticCourseMesh(data,'富士ブレーキングボード');
  }
  function buildOuterBarrier(course){
    const pts=visualPath(course),n=pts.length,offset=course.width*.5+10,data=[];
    let marshalStationIndex=1;
    const body=parseHex('#a4adb0'),inside=parseHex('#7e898e'),top=parseHex('#d0d5d4'),post=parseHex('#59666b');
    for(const side of [-1,1]){
      const edge=pts.map((p,i)=>{
        const prev=pts[(i+n-1)%n],next=pts[(i+1)%n],dx=next[0]-prev[0],dz=next[2]-prev[2],len=Math.hypot(dx,dz)||1;
        const nx=-dz/len,nz=dx/len,bank=Number(course.roadCross?.[i])||0;
        // Barrier offset uses the opposite normal to track-right; continue the road camber outward.
        return {x:p[0]+nx*offset*side,y:p[1]-bank*offset*side,z:p[2]+nz*offset*side,nx,nz};
      });
      for(let i=0;i<n;i++){
        const a=edge[i],b=edge[(i+1)%n];
        const outerA=[a.x+a.nx*.18*side,a.y-.12,a.z+a.nz*.18*side],outerB=[b.x+b.nx*.18*side,b.y-.12,b.z+b.nz*.18*side];
        const innerA=[a.x-a.nx*.18*side,a.y-.12,a.z-a.nz*.18*side],innerB=[b.x-b.nx*.18*side,b.y-.12,b.z-b.nz*.18*side];
        const topOuterA=[outerA[0],a.y+1.18,outerA[2]],topOuterB=[outerB[0],b.y+1.18,outerB[2]];
        const topInnerA=[innerA[0],a.y+1.18,innerA[2]],topInnerB=[innerB[0],b.y+1.18,innerB[2]];
        pushQuad(data,outerA,outerB,topOuterB,topOuterA,body);
        pushQuad(data,innerB,innerA,topInnerA,topInnerB,inside);
        pushQuad(data,topOuterA,topOuterB,topInnerB,topInnerA,top);
        if(i%3===0)boxData(data,[a.x,a.y-.12,a.z],[.32,2.6,.32],'#59666b');
        // Raised galvanized Armco rails and reflective joints sit just outside the concrete base.
        if(i%4===0){
          const next=edge[(i+4)%n],dx=next.x-a.x,dz=next.z-a.z,span=Math.hypot(dx,dz);
          if(span>.1){
            const forward=[dx/span,dz/span],mx=(a.x+next.x)*.5+a.nx*side*.28,
              mz=(a.z+next.z)*.5+a.nz*side*.28,my=(a.y+next.y)*.5;
            for(let rail=0;rail<3;rail++){
              const y=my+.53+rail*.29;
              orientedBox(data,[mx,y,mz],[.16,.12,span+.24],forward,rail===2?'#c5ccce':'#89979c');
            }
            // Red-white retroreflective panel and vertical bracket at regular intervals.
            orientedBox(data,[mx+forward[0]*span*.32,my+1.25,mz+forward[1]*span*.32],[.10,.16,.48],forward,i%8===0?'#b63b3d':'#e0e3df');
            orientedBox(data,[a.x+a.nx*side*.30,my+.58,a.z+a.nz*side*.30],[.13,1.18,.13],forward,'#68777d');
          }
        }
      }
      // Fine catch fencing above the Armco: support posts every ~22 m,
      // six tension strands and sparse vertical mesh wires. All geometry is
      // baked once into the barrier buffer to avoid runtime object/update cost.
      const fenceSamples=[];
      let fenceTravelled=0,nextFenceAt=0;
      for(let i=0;i<n;i++){
        const a=edge[i],b=edge[(i+1)%n];
        const dx=b.x-a.x,dz=b.z-a.z,span=Math.hypot(dx,dz);
        if(span<.01)continue;
        while(nextFenceAt<=fenceTravelled+span&&fenceSamples.length<1800){
          const t=Math.max(0,Math.min(1,(nextFenceAt-fenceTravelled)/span));
          const nx=a.nx+(b.nx-a.nx)*t,nz=a.nz+(b.nz-a.nz)*t,nl=Math.hypot(nx,nz)||1;
          const x=a.x+(b.x-a.x)*t+(nx/nl)*side*1.65;
          const z=a.z+(b.z-a.z)*t+(nz/nl)*side*1.65;
          fenceSamples.push({
            x,y:a.y+(b.y-a.y)*t+1.28,z,
            forward:[dx/span,dz/span]
          });
          nextFenceAt+=22;
        }
        fenceTravelled+=span;
      }
      for(let panel=0;panel<fenceSamples.length;panel++){
        const a=fenceSamples[panel],b=fenceSamples[(panel+1)%fenceSamples.length];
        const dx=b.x-a.x,dz=b.z-a.z,span=Math.hypot(dx,dz);
        if(span<.5)continue;
        const forward=[dx/span,dz/span],right=[forward[1],-forward[0]];
        orientedBox(data,[a.x,a.y+2.12,a.z],[.18,4.28,.18],forward,'#606f76');
        const wireColor=parseHex('#7d898e'),topWireColor=parseHex('#aab4b5');
        for(let wire=0;wire<6;wire++){
          const h=.10+wire*.82,yA=a.y+h,yB=b.y+h,thickness=.024;
          const c=wire===5?topWireColor:wireColor;
          pushQuad(data,
            [a.x,yA,a.z],[b.x,yB,b.z],[b.x,yB+thickness,b.z],[a.x,yA+thickness,a.z],c);
        }
        const verticalCount=Math.max(2,Math.floor(span/2.15));
        for(let wire=1;wire<verticalCount;wire++){
          const t=wire/verticalCount,x=a.x+dx*t,z=a.z+dz*t,baseY=a.y+(b.y-a.y)*t;
          const wx=-right[0]*.013,wz=-right[1]*.013;
          pushQuad(data,
            [x-wx,baseY+.12,z-wz],[x+wx,baseY+.12,z+wz],
            [x+wx,baseY+4.23,z+wz],[x-wx,baseY+4.23,z-wz],wireColor);
        }
      }
      // Numbered marshal-light panels are mounted to the fence, facing the racing
      // surface. Their brackets, backing and three coloured lenses are static
      // geometry in the existing barrier mesh (no per-frame updates).
      let marshalTravelled=0,nextMarshalAt=side>0?165:330;
      for(let i=0;i<n&&marshalStationIndex<=40;i++){
        const a=edge[i],b=edge[(i+1)%n],dx=b.x-a.x,dz=b.z-a.z,span=Math.hypot(dx,dz);
        if(span<.01){marshalTravelled+=span;continue;}
        while(nextMarshalAt<=marshalTravelled+span&&marshalStationIndex<=40){
          const t=Math.max(0,Math.min(1,(nextMarshalAt-marshalTravelled)/span));
          const nx=a.nx+(b.nx-a.nx)*t,nz=a.nz+(b.nz-a.nz)*t,nl=Math.hypot(nx,nz)||1;
          const x=a.x+(b.x-a.x)*t+(nx/nl)*side*1.65;
          const z=a.z+(b.z-a.z)*t+(nz/nl)*side*1.65;
          const y=a.y+(b.y-a.y)*t,forward=[dx/span,dz/span];
          const right=[forward[1],-forward[0]],faceX=x+right[0]*side*.161,
            faceZ=z+right[1]*side*.161,label='MP'+String(marshalStationIndex++).padStart(2,'0');
          for(const supportSide of [-.92,.92]){
            const bracket=[x+forward[0]*supportSide+right[0]*side*.16,y+4.12,
              z+forward[1]*supportSide+right[1]*side*.16];
            orientedBox(data,bracket,[.14,1.28,.18],forward,'#68767d');
          }
          orientedBox(data,[x,y+4.12,z],[.30,1.18,2.42],forward,'#253239');
          planeRect(data,[faceX,y+4.12,faceZ],forward,2.20,.94,'#e5c54b',side);
          bitmapText(data,[faceX,y+4.08,faceZ],forward,label,.092,'#19252b',side);
          for(let lamp=0;lamp<3;lamp++){
            const lateral=(lamp-1)*.36,light=[faceX+forward[0]*lateral,y+4.83,
              faceZ+forward[1]*lateral];
            orientedBox(data,light,[.18,.16,.18],forward,
              lamp===0?'#c94c43':lamp===1?'#e9c34b':'#4b9a68');
          }
          nextMarshalAt+=330;
        }
        marshalTravelled+=span;
      }
    }
    return uploadStaticCourseMesh(data,'コース外側バリア',true,384);
  }
  function buildStartGrid(course){
    const pts=course.path,p0=pts[0],p1=pts[1],dx=p1[0]-p0[0],dz=p1[2]-p0[2],len=Math.hypot(dx,dz)||1;
    const tx=dx/len,tz=dz/len,rx=tz,rz=-tx,data=[],white=parseHex('#f3f2e8'),black=parseHex('#20262a');
    const lift=(course.id==='motegi'?.85:course.id==='suzuka'?.06:.48)+.15,lineY=p0[1]+lift;
    const startBank=Number(course.roadCross?.[0])||0;
    const half=course.width*.46,tiles=16,tileWidth=half*2/tiles;
    for(let i=0;i<tiles;i++){
      const lateral=-half+(i+.5)*tileWidth,cx=p0[0]+rx*lateral,cz=p0[2]+rz*lateral;
      const c=[cx,lineY+startBank*lateral,cz],hw=tileWidth*.5,hl=.42,col=i%2?black:white,tileY=lineY+startBank*lateral-(i%2?.1:0);
      pushQuad(data,[c[0]-rx*hw-tx*hl,tileY,c[2]-rz*hw-tz*hl],[c[0]+rx*hw-tx*hl,tileY,c[2]+rz*hw-tz*hl],[c[0]+rx*hw+tx*hl,tileY,c[2]+rz*hw+tz*hl],[c[0]-rx*hw+tx*hl,tileY,c[2]-rz*hw+tz*hl],col);
    }
    const addLine=(a,b,y,color,thickness=.11)=>{
      const lx=b[0]-a[0],lz=b[2]-a[2],ll=Math.hypot(lx,lz)||1,ox=-lz/ll*thickness*.5,oz=lx/ll*thickness*.5;
      pushQuad(data,[a[0]+ox,y,a[2]+oz],[b[0]+ox,y,b[2]+oz],[b[0]-ox,y,b[2]-oz],[a[0]-ox,y,a[2]-oz],color);
    };
    const slots=[{gap:0,lane:2.1}];
    for(let i=0;i<14;i++){
      const gap=i===0?8:18*Math.ceil(i/2)+(i%2===0?8:0);
      slots.push({gap,lane:i%2===0?-2.1:2.1});
    }
    for(const slot of slots){
      const progress=(.001-slot.gap/course.length+1)%1,n=pts.length,pos=sampleAt(progress),right=[pos.tangent[1],-pos.tangent[0]];
      const center=[pos.pos[0]+right[0]*slot.lane,pos.pos[2]+right[1]*slot.lane],halfW=1.18,halfL=2.35,y=pos.pos[1]+lift+.015+(Number(pos.bank)||0)*slot.lane;
      const front=[center[0]+pos.tangent[0]*halfL,center[1]+pos.tangent[1]*halfL];
      const back=[center[0]-pos.tangent[0]*halfL,center[1]-pos.tangent[1]*halfL];
      const left=[center[0]-right[0]*halfW,center[1]-right[1]*halfW],rightPt=[center[0]+right[0]*halfW,center[1]+right[1]*halfW];
      const fl=[front[0]-right[0]*halfW,front[1]-right[1]*halfW],fr=[front[0]+right[0]*halfW,front[1]+right[1]*halfW];
      const bl=[back[0]-right[0]*halfW,back[1]-right[1]*halfW],br=[back[0]+right[0]*halfW,back[1]+right[1]*halfW];
      addLine(fl,fr,y,white);addLine(bl,br,y,white);addLine(fl,bl,y,white);addLine(fr,br,y,white);
    }
    return uploadStaticCourseMesh(data,'スタートグリッド');
  }
  function buildPitLaneOverlay(course){
    const ranges=course.id==='fuji'?
      [{start:34,end:410,side:1,boxStart:118,boxEnd:306,stallCount:16}]:
      course.id==='motegi'?
      [{start:4428,end:4788,side:1,boxStart:4560,boxEnd:4708,stallCount:14}]:
      course.id==='suzuka'?
      [{start:92,end:454,side:1,boxStart:174,boxEnd:370,stallCount:18}]:[];
    if(!ranges.length)return null;
    const pts=course.path,n=pts.length,dist=new Float64Array(n+1);
    for(let i=0;i<n;i++){
      const a=pts[i],b=pts[(i+1)%n];
      dist[i+1]=dist[i]+Math.hypot(b[0]-a[0],b[2]-a[2]);
    }
    const lap=dist[n],lift=course.id==='motegi'?.85:course.id==='suzuka'?.06:.48;
    const data=[],asphalt=parseHex('#292e31'),line=parseHex('#ecece4');
    const yellow=parseHex('#e0bf42'),dark=parseHex('#3d4242');
    const sample=(distance)=>{
      const d=((distance%lap)+lap)%lap;
      let lo=0,hi=n;
      while(lo+1<hi){const mid=(lo+hi)>>1;if(dist[mid]<=d)lo=mid;else hi=mid;}
      const a=pts[lo],b=pts[(lo+1)%n];
      const t=(d-dist[lo])/Math.max(.001,dist[lo+1]-dist[lo]);
      const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,z=a[2]+(b[2]-a[2])*t;
      const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz)||1;
      const fx=dx/length,fz=dz/length,rx=fz,rz=-fx;
      const bankA=Number(course.roadCross?.[lo])||0;
      const bankB=Number(course.roadCross?.[(lo+1)%n])||0;
      return {x,y,z,fx,fz,rx,rz,bank:bankA+(bankB-bankA)*t};
    };
    const point=(p,side,offset,height=.075)=>[
      p.x+p.rx*side*offset,
      p.y+lift+height+p.bank*side*offset,
      p.z+p.rz*side*offset
    ];
    const strip=(a,b,side,inner,outer,height,color)=>{
      pushQuad(data,point(a,side,inner,height),point(b,side,inner,height),
        point(b,side,outer,height),point(a,side,outer,height),color);
    };
    for(const range of ranges){
      const side=range.side,inner=course.width*.5+1.8,outer=course.width*.5+12.2;
      for(let i=0;i<n;i++){
        const d=dist[i],next=dist[i+1];
        if(next<range.start||d>range.end)continue;
        const a=sample(d),b=sample(next);
        strip(a,b,side,inner,outer,.045,asphalt);
        strip(a,b,side,inner-.16,inner+.02,.086,line);
        strip(a,b,side,outer-.02,outer+.16,.086,line);
        if(Math.floor(d/7.5)%2===0)
          strip(a,b,side,inner+.38,inner+.49,.091,yellow);
        strip(a,b,side,outer+.32,outer+.48,.058,dark);
      }
      // Entry and exit transverse lines.
      for(const distance of [range.start+12,range.end-12]){
        const p=sample(distance),a=point(p,side,inner+.18,.102),b=point(p,side,outer-.18,.102);
        const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1;
        const ox=-dz/len*.075,oz=dx/len*.075;
        pushQuad(data,[a[0]+ox,a[1],a[2]+oz],[b[0]+ox,b[1],b[2]+oz],
          [b[0]-ox,b[1],b[2]-oz],[a[0]-ox,a[1],a[2]-oz],line);
      }
      // Pit-box stop lines, drawn perpendicular to the direction of travel.
      for(let stall=0;stall<range.stallCount;stall++){
        const d=range.boxStart+(range.boxEnd-range.boxStart)*stall/Math.max(1,range.stallCount-1);
        const p=sample(d),a=point(p,side,inner+.72,.112),b=point(p,side,outer-.62,.112);
        const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1;
        const ox=-dz/len*.055,oz=dx/len*.055;
        pushQuad(data,[a[0]+ox,a[1],a[2]+oz],[b[0]+ox,b[1],b[2]+oz],
          [b[0]-ox,b[1],b[2]-oz],[a[0]-ox,a[1],a[2]-oz],line);
        const frontA=sample(d-3.6),frontB=sample(d+3.6);
        strip(frontA,frontB,side,inner+.72,inner+.84,.105,dark);
        strip(frontA,frontB,side,outer-.74,outer-.62,.105,dark);
      }
    }
    return uploadStaticCourseMesh(data,'ピットレーン舗装・区画線',true,384);
  }
  function vehicleSideText(data,side,centerY,centerZ,label,scale,color,maxWidth=1.0,surfaceX=.948){
    let chars=String(label||'').toUpperCase().replace(/[^A-Z0-9 ]/g,'');
    if(side<0)chars=chars.split('').reverse().join('');
    const cell=scale*.78,fullWidth=chars.length*6*cell-scale*.78;
    if(fullWidth>maxWidth)scale*=maxWidth/fullWidth;
    const unit=scale*.78,width=chars.length*6*unit-unit;
    for(let k=0;k<chars.length;k++){
      const rows=(SIGN_FONT[chars[k]]||"00000/00000/00000/00000/00000/00000/00000").split("/");
      for(let row=0;row<7;row++)for(let col=0;col<5;col++)if(rows[row][col]==="1"){
        const z0=centerZ-width/2+(k*6+col)*unit,z1=z0+unit*.82;
        const y0=centerY+(3-row)*unit,y1=y0+unit*.82,x=side*surfaceX;
        const xAt=(yy,zz)=>side*(typeof surfaceX==='function'?surfaceX(yy,zz):surfaceX);
        const p1=[xAt(y0,z0),y0,z0],p2=[xAt(y0,z1),y0,z1];
        const p3=[xAt(y1,z1),y1,z1],p4=[xAt(y1,z0),y1,z0];
        if(side>0)pushQuad(data,p4,p3,p2,p1,parseHex(color));else pushQuad(data,p1,p2,p3,p4,parseHex(color));
      }
    }
  }
  function vehicleTopText(data,centerX,y,centerZ,label,scale,color,maxWidth=.85){
    const chars=String(label||'').toUpperCase().replace(/[^A-Z0-9 ]/g,'');
    const cell=scale*.78,fullWidth=chars.length*6*cell-scale*.78;
    if(fullWidth>maxWidth)scale*=maxWidth/fullWidth;
    const unit=scale*.78,width=chars.length*6*unit-unit;
    for(let k=0;k<chars.length;k++){
      const rows=(SIGN_FONT[chars[k]]||"00000/00000/00000/00000/00000/00000/00000").split("/");
      for(let row=0;row<7;row++)for(let col=0;col<5;col++)if(rows[row][col]==="1"){
        const x0=centerX-width/2+(k*6+col)*unit,x1=x0+unit*.82;
        const z0=centerZ+(3-row)*unit,z1=z0+unit*.82;
        pushQuad(data,[x0,y,z1],[x1,y,z1],[x1,y,z0],[x0,y,z0],parseHex(color));
      }
    }
  }
  const carBuffers = new Map();
  const cockpitBuffers=new Map();
  let cockpitDisplayResources=null;
  const steeringWheelBuffers=new Map();
  const brakeLightBuffers=new Map();
  const headlightGlowBuffers=new Map();
  const brakeCaliperBuffers=new Map();
  const wheelBuffers=new Map();
  const wheelSpinPhases=new Map();
  const IDENTITY_MATRIX=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  let wheelFrameTime=0;
  let showroomActive=false,showroomRaf=0,showroomCar=null,showroomYaw=0,showroomDragging=false,showroomPointerX=0,showroomLastFrame=0,showroomLastRender=0;
  let showroomGround=null,showroomPlatform=null;
  function addTireSidewallMark(data,side,radius,width,tireCode){
    // Tiny embossed supplier marks use the tyre identity already registered for each 2025 entry.
    const glyphs={
      B:['110','101','110','101','110'],S:['111','100','111','001','111'],
      Y:['101','101','010','010','010'],H:['101','101','111','101','101'],
      D:['110','101','101','101','110'],L:['100','100','100','100','111']
    };
    const code=String(tireCode||'BS').toUpperCase().slice(0,2);
    const patterns=code.split('').map(char=>glyphs[char]||glyphs.B);
    const cell=.0052,totalCells=patterns.length*4-1,totalWidth=totalCells*cell;
    const angle=2.18,radial=radius/.405,markRadius=.365*radial,lateral=width/.34;
    const tangent=[Math.cos(angle),-Math.sin(angle)],outward=[Math.sin(angle),Math.cos(angle)];
    const x=side*(.174*lateral+.0008);
    const brandColor=code==='YH'?'#d9dfe2':code==='DL'?'#d5c36a':'#b8c1c5';
    const point=(u,v)=>[
      x,
      Math.sin(angle)*markRadius+tangent[0]*u+outward[0]*v,
      Math.cos(angle)*markRadius+tangent[1]*u+outward[1]*v
    ];
    for(let char=0;char<patterns.length;char++)for(let row=0;row<5;row++)for(let col=0;col<3;col++){
      if(patterns[char][row][col]!=='1')continue;
      const u=-totalWidth*.5+(char*4+col+.5)*cell,v=(2-row)*cell;
      const hu=cell*.39,hv=cell*.39;
      const a=point(u-hu,v-hv),b=point(u+hu,v-hv),c=point(u+hu,v+hv),d=point(u-hu,v+hv);
      if(side>0)pushQuad(data,a,b,c,d,brandColor);else pushQuad(data,d,c,b,a,brandColor);
    }
  }
  function wheelSidewall(data,side,radius,width){
    const radial=radius/.405,lateral=width/.34,x=side*.174*lateral,segments=64;
    const point=(r,angle)=>[x,Math.sin(angle)*r*radial,Math.cos(angle)*r*radial];
    // Fine sidewall moulding follows the axle-specific nominal 2025 slick dimensions.
    for(const [inner,outer,color] of [[.315,.323,'#333b40'],[.374,.383,'#30373c'],[.391,.397,'#242b30']]){
      for(let i=0;i<segments;i++){
        const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments;
        const p1=point(inner,a),p2=point(inner,b),p3=point(outer,b),p4=point(outer,a),col=parseHex(color);
        if(side>0)pushQuad(data,p1,p2,p3,p4,col);else pushQuad(data,p4,p3,p2,p1,col);
      }
    }
    for(let i=0;i<32;i++){
      const angle=i*Math.PI*2/32,half=.018;
      const a=point(.339,angle-half),b=point(.382,angle-half),c=point(.382,angle+half),d=point(.339,angle+half);
      const shade=i%4===0?'#515a60':'#252c31';
      if(side>0)pushQuad(data,a,b,c,d,parseHex(shade));else pushQuad(data,d,c,b,a,parseHex(shade));
    }
    const valve=point(.285,Math.PI*.72);
    boxData(data,[side*.183*lateral,valve[1],valve[2]],[.018*lateral,.042,.028],'#b9c1c2');
    for(let i=0;i<5;i++){
      const stud=point(.105,i*Math.PI*2/5);
      boxData(data,[side*.186*lateral,stud[1],stud[2]],[.018*lateral,.028,.028],'#d6dadd');
    }
  }
  function getWheelBuffer(car,front=false,detailed=true){
    // 2025 GT500 nominal slick sizes: front 300/680 R18, rear 330/710 R18.
    // Keep axle-specific tyre diameter in both LODs; distant wheels omit tiny rotor/spoke geometry.
    const rimColor=car?.wheelColor||'#c5cdd0';
    const radius=front?.340:.355,width=front?.300:.330,lateral=width/.34,radial=radius/.405;
    const tireCode=String(car?.tireCode||'BS').toUpperCase();
    const key='gt500-wheel-'+String(rimColor).toLowerCase()+'-'+tireCode+(front?'-front680':'-rear710')+(detailed?'-detailed':'-distance');
    if(wheelBuffers.has(key))return wheelBuffers.get(key);
    const d=[];
    cylinderX(d,0,0,0,radius,width,'#080c10');
    cylinderX(d,0,0,0,radius*.926,width*1.018,'#151b20');
    if(detailed){
      cylinderX(d,0,0,0,.295*radial,.355*lateral,'#252e35');
      cylinderX(d,0,0,0,.245,.37*lateral,'#59666e');
      cylinderX(d,0,0,0,.218,.365*lateral,'#7b858a');
      cylinderX(d,0,0,0,.195,.372*lateral,'#30383d');
      // Cross-drilled rotor holes follow the rotating disc, while the caliper stays fixed to the chassis.
      for(const side of [-1,1])for(let hole=0;hole<24;hole++){
        const angle=hole*Math.PI*2/24;
        const hy=Math.sin(angle)*.168,hz=Math.cos(angle)*.168;
        cylinderX(d,side*.187*lateral,hy,hz,.010,.012,'#20292e');
      }
      cylinderX(d,0,0,0,.195,.37*lateral,rimColor);
      cylinderX(d,0,0,0,.105,.385*lateral,'#5a6871');
      wheelSidewall(d,-1,radius,width);wheelSidewall(d,1,radius,width);
      addTireSidewallMark(d,-1,radius,width,tireCode);addTireSidewallMark(d,1,radius,width,tireCode);
      wheelSpokes(d,0,0,0,rimColor,width);
    }else{
      // The tyre silhouette and a clean rim disc remain visible at distance, without micro-geometry.
      cylinderX(d,0,0,0,.245,.37*lateral,rimColor);
      cylinderX(d,0,0,0,.105,.385*lateral,'#5a6871');
    }
    const arr=new Float32Array(d),buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);
    const result={buffer,count:arr.length/10,data:arr,radius,width};wheelBuffers.set(key,result);return result;
  }
  function wheelModelMatrix(x,y,z,yaw,spin){
    const c=Math.cos(yaw),s=Math.sin(yaw),cs=Math.cos(spin),ss=Math.sin(spin),m=wheelMatrixScratch;
    m[0]=c;m[1]=0;m[2]=-s;m[3]=0;
    m[4]=s*ss;m[5]=cs;m[6]=c*ss;m[7]=0;
    m[8]=s*cs;m[9]=-ss;m[10]=c*cs;m[11]=0;
    m[12]=x;m[13]=y;m[14]=z;m[15]=1;
    return m;
  }
  function drawVehicleWheels(car,x,y,z,yaw,spin=0,steer=0,detailed=true){
    const cosYaw=Math.cos(yaw),sinYaw=Math.sin(yaw);
    for(const wx of [-.99,.99])for(const wz of [-1.40,1.38]){
      const front=wz>0,mesh=getWheelBuffer(car,front,detailed),turn=front?steer:0;
      bindInterleaved(mesh.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,wheelModelMatrix(x+wx*cosYaw+wz*sinYaw,y+mesh.radius,z-wx*sinYaw+wz*cosYaw,yaw+turn,spin));
      gl.drawArrays(gl.TRIANGLES,0,mesh.count);
    }
  }
  function advanceWheelSpin(key,speed,delta){
    // Average rolling radius from the 2025 GT500 nominal front and rear tyre diameters.
    const phase=((wheelSpinPhases.get(key)||0)+(Number(speed)||0)*delta/.3475)%(Math.PI*2);
    const normalized=(phase+Math.PI*2)%(Math.PI*2);
    wheelSpinPhases.set(key,normalized);
    return normalized;
  }
  function getCockpitBuffer(car){
    const key='gt500-driver-cockpit-v6-race-instrumentation|'+String(car.id)+'|'+String(car.color)+'|'+String(car.accent);
    if(cockpitBuffers.has(key))return cockpitBuffers.get(key);
    const d=[],dark='#10171e',carbon='#202b34',soft='#303a42',screen='#050b10';
    const metal='#aebbc1',accent=car.accent||'#d6dce0';
    const beam=(start,end,width,depth,color)=>{
      const sub=(a,b)=>a.map((v,i)=>v-b[i]);
      const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
      const norm=v=>{const m=Math.hypot(...v)||1;return v.map(n=>n/m);};
      const dir=norm(sub(end,start));
      let side=cross(dir,[0,1,0]);
      if(Math.hypot(...side)<.001)side=cross(dir,[0,0,1]);
      side=norm(side);
      const up=norm(cross(side,dir));
      const point=(p,s,u)=>[p[0]+side[0]*s+up[0]*u,p[1]+side[1]*s+up[1]*u,p[2]+side[2]*s+up[2]*u];
      const p0=[point(start,-width/2,-depth/2),point(start,width/2,-depth/2),point(start,width/2,depth/2),point(start,-width/2,depth/2)];
      const p1=[point(end,-width/2,-depth/2),point(end,width/2,-depth/2),point(end,width/2,depth/2),point(end,-width/2,depth/2)];
      pushQuad(d,p0[0],p0[1],p0[2],p0[3],color);
      pushQuad(d,p1[3],p1[2],p1[1],p1[0],color);
      for(let i=0;i<4;i++){const j=(i+1)%4;pushQuad(d,p0[i],p0[j],p1[j],p1[i],color);}
    };
    // Deep, low GT500 dash shell with a soft upper pad and layered carbon fascia.
    boxData(d,[0,.735,.88],[1.94,.245,1.04],dark);
    boxData(d,[0,.865,.70],[1.86,.075,.60],carbon);
    boxData(d,[0,.895,.92],[1.78,.045,.46],soft);
    boxData(d,[0,.805,.405],[1.74,.105,.055],carbon);
    // The instrument binnacle is angled toward the driver's seat and separated from the dash.
    boxData(d,[0,1.055,.685],[1.02,.305,.37],dark);
    boxData(d,[0,1.052,.493],[.82,.205,.018],screen);
    boxData(d,[0,1.052,.481],[.72,.157,.012],'#102b36');
    boxData(d,[0,1.052,.472],[.62,.112,.008],'#16414d');
    // Layered anti-glare lens, bright active data field and a fine aluminium inner bezel.
    boxData(d,[0,1.052,.463],[.655,.137,.008],'#07151c');
    boxData(d,[0,1.052,.458],[.625,.111,.006],'#0b2631');
    boxData(d,[0,1.052,.454],[.605,.094,.004],'#102f3a');
    boxData(d,[-.184,1.052,.451],[.205,.082,.003],'#071b24');
    boxData(d,[.184,1.052,.451],[.205,.082,.003],'#0a202a');
    // Small high-contrast telemetry labels and a large central gear readout.
    // The live colour display is drawn on the recessed glass at runtime.
    // Recessed digital display bezel, shift-light strip and warning indicators.
    boxData(d,[0,1.164,.475],[.56,.022,.012],carbon);
    for(let i=0;i<11;i++){
      const x=-.245+i*.049;
      boxData(d,[x,1.166,.466],[.028,.012,.008],i<3?'#3cc4b6':i<8?'#c7d96a':'#e45b48');
    }
    boxData(d,[-.29,1.045,.466],[.045,.075,.008],'#b7c6ca');
    boxData(d,[.29,1.045,.466],[.045,.075,.008],'#b7c6ca');
    // Individually recessed demist outlets and their satin-metal control lips.
    for(const side of [-1,1]){
      boxData(d,[side*.53,.947,.386],[.37,.055,.095],dark);
      for(let vent=0;vent<5;vent++){
        boxData(d,[side*(.40+vent*.066),.947,.333],[.014,.028,.012],'#89979b');
      }
      boxData(d,[side*.53,.982,.331],[.39,.012,.025],metal);
    }
    // Machined rotary controls and guarded switches add physical depth around the cluster.
    for(const side of [-1,1]){
      cylinderZ(d,side*.43,.995,.438,.032,.025,'#10171c');
      cylinderZ(d,side*.43,.995,.421,.018,.012,side<0?'#d7a84f':'#c64a45');
      boxData(d,[side*.43,.942,.425],[.11,.022,.025],'#bbc6c6');
    }
    for(const side of [-1,1]){
      // Driver-selectable rotary dials and guarded toggles.
      boxData(d,[side*.67,.84,.515],[.26,.13,.045],dark);
      for(let i=0;i<4;i++)boxData(d,[side*(.59+i*.052),.86,.484],[.025,.07,.012],i===1?'#d94e43':metal);
      cylinderZ(d,side*.70,.925,.49,.036,.026,'#151d23');
      cylinderZ(d,side*.70,.925,.472,.018,.012,accent);
      boxData(d,[side*.91,.79,.68],[.07,.17,.48],carbon);
    }
    // Switch panel along the lower fascia with grouped race controls.
    boxData(d,[0,.70,.43],[.92,.13,.20],dark);
    for(let row=0;row<2;row++)for(let col=0;col<6;col++){
      const colors=['#d44e45','#d4a64c','#6a9eab','#c5d1d2'];
      boxData(d,[-.36+col*.144,.735-row*.047,.315],[.088,.026,.035],colors[(row*3+col)%colors.length]);
    }
    // A shaped steering-column shroud, ignition barrel and paired stalk controls.
    boxData(d,[0,.735,.695],[.31,.20,.31],dark);
    boxData(d,[0,.642,.83],[.19,.075,.12],carbon);
    cylinderZ(d,0,.704,.904,.045,.025,'#707f83');
    cylinderZ(d,0,.704,.921,.026,.015,'#c5cdca');
    for(const side of [-1,1]){
      beam([side*.20,.70,.73],[side*.31,.88,.48],.018,.022,'#a7b3b8');
      boxData(d,[side*.31,.88,.48],[.10,.035,.07],side<0?'#d5a64b':'#c34a45');
    }
    // Footwell heel plate, drilled pedal faces and raised anti-slip ribs.
    boxData(d,[0,.175,.49],[.78,.055,.56],'#252f36');
    for(let pedal=0;pedal<3;pedal++){
      const x=(pedal-1)*.235,w=pedal===1?.19:.15;
      boxData(d,[x,.245,.635],[w,.255,.075],pedal===1?'#8f9ca0':'#66747a');
      boxData(d,[x,.383,.636],[w*.78,.026,.084],'#b1bbbd');
      for(let rib=0;rib<4;rib++)boxData(d,[x-w*.34+rib*w*.22,.25,.678],[.018,.17,.012],'#303a40');
    }
    // Compact centre tunnel, selector, handbrake and physical switch bank.
    boxData(d,[0,.405,-.02],[.42,.39,1.02],carbon);
    boxData(d,[0,.62,.28],[.34,.14,.38],dark);
    boxData(d,[0,.72,.35],[.12,.12,.15],metal);
    boxData(d,[0,.80,.37],[.10,.09,.11],'#111920');
    beam([-.12,.51,-.38],[-.12,.79,.08],.035,.045,metal);
    boxData(d,[.13,.55,-.23],[.055,.19,.10],'#10171c');
    for(let i=0;i<5;i++)boxData(d,[-.27+i*.135,.67,.48],[.075,.022,.05],i===2?'#d94a43':'#9eabb0');
    // Driver knee panels, door cards, padded arm rests and deep sill structures.
    for(const side of [-1,1]){
      boxData(d,[side*.83,.625,.02],[.16,.48,1.38],carbon);
      boxData(d,[side*.82,.875,.25],[.17,.075,.88],dark);
      boxData(d,[side*.81,.925,.30],[.07,.035,.25],metal);
      boxData(d,[side*.81,.53,.40],[.18,.12,.55],dark);
      boxData(d,[side*.88,.39,.02],[.10,.13,1.50],soft);
      beam([side*.84,.72,-.62],[side*.84,.91,.78],.075,.075,dark);
    }
    // Real windscreen opening: visible upper header and swept A-pillars, with no opaque glass plane.
    beam([-1.28,.94,1.18],[-1.04,1.94,.91],.078,.078,carbon);
    beam([1.28,.94,1.18],[1.04,1.94,.91],.078,.078,carbon);
    boxData(d,[0,1.955,.91],[2.14,.085,.105],dark);
    boxData(d,[0,1.905,.925],[2.06,.016,.016],accent);
    // A solid GT500 roof/headliner sits directly behind the windscreen header,
    // so the sky and track scenery remain framed by the actual glass opening.
    boxData(d,[0,1.905,-.015],[2.06,.055,1.84],'#151d24');
    boxData(d,[0,1.873,-.025],[1.92,.012,1.66],'#26323a');
    // Roof-side rails and rear roll-cage crossbar close the cabin without blocking the view.
    for(const side of [-1,1]){
      beam([side*.96,1.94,.91],[side*.98,1.47,-.66],.065,.065,metal);
      beam([side*.79,1.47,-.66],[side*.79,1.30,-.86],.07,.07,carbon);
    }
    beam([-.79,1.30,-.79],[.79,1.30,-.79],.065,.065,metal);
    beam([-.78,1.53,-.52],[.78,1.53,-.52],.06,.06,carbon);
    // Rear-view mirror and its compact mounting stay high in the windscreen aperture.
    beam([0,1.48,.79],[0,1.62,.91],.026,.026,metal);
    boxData(d,[0,1.625,.91],[.39,.105,.055],dark);
    boxData(d,[0,1.625,.879],[.33,.068,.012],'#304c57');
    // Low-profile windscreen demist ducts, dashboard stitching and carbon edge trim.
    for(const side of [-1,1]){
      boxData(d,[side*.60,.91,.355],[.27,.018,.026],dark);
      for(let i=0;i<5;i++)boxData(d,[side*(.52+i*.043),.912,.335],[.012,.012,.018],metal);
    }
    const arr=new Float32Array(d),buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);
    const result={buffer,count:arr.length/10};cockpitBuffers.set(key,result);return result;
  }
  function getSteeringWheelBuffer(car){
    const key='gt500-flat-bottom-wheel-v3-rounded-grip|'+String(car.id)+'|'+String(car.accent||'#d6dce0');
    if(steeringWheelBuffers.has(key))return steeringWheelBuffers.get(key);
    const d=[],dark='#10161c',carbon='#252f37',metal='#abb7bd',accent=car.accent||'#d6dce0';
    // Rounded, padded steering-wheel rim with a real tube cross-section instead of a flat band.
    // The lower arc is flattened to the characteristic GT multifunction-wheel silhouette.
    const segments=48,profile=10,outerX=.365,outerY=.272;
    const rimPoint=(a,b)=>{
      const cy=Math.max(-.205,Math.sin(a)*outerY);
      const radial=Math.cos(b)*.038,depth=Math.sin(b)*.046;
      return [Math.cos(a)*outerX+Math.cos(a)*radial,cy+Math.sin(a)*radial,depth];
    };
    for(let i=0;i<segments;i++){
      const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments;
      for(let j=0;j<profile;j++){
        const u=j*Math.PI*2/profile,v=(j+1)*Math.PI*2/profile;
        const grip=Math.abs(Math.cos((a+b)*.5))>.72;
        pushQuad(d,rimPoint(a,u),rimPoint(b,u),rimPoint(b,v),rimPoint(a,v),grip?'#10171d':carbon);
      }
    }
    // Front stitching marks and tactile grip rings make the rim read as a padded part.
    for(let i=0;i<24;i++){
      const a=i*Math.PI*2/24,cy=Math.max(-.205,Math.sin(a)*outerY);
      const x=Math.cos(a)*outerX,y=cy;
      boxData(d,[x*.91,y*.91,.039],[.014,.006,.006],i%3===0?'#929da1':'#3a454b');
    }
    // Flat-bottom hub, broad three-spoke structure and an engraved centre cap.
    boxData(d,[0,-.142,0],[.078,.245,.075],dark);
    boxData(d,[-.126,.025,0],[.195,.062,.075],dark);
    boxData(d,[.126,.025,0],[.195,.062,.075],dark);
    cylinderZ(d,0,0,.012,.078,.088,carbon);
    cylinderZ(d,0,0,.062,.061,.018,metal);
    boxData(d,[0,0,.075],[.105,.075,.018],accent);
    boxData(d,[0,.247,.047],[.065,.034,.035],accent);
    // Multifunction thumb buttons and rotary switches on the two grips.
    for(const side of [-1,1]){
      boxData(d,[side*.195,-.012,.018],[.075,.135,.066],carbon);
      boxData(d,[side*.151,.052,.072],[.045,.032,.016],side<0?'#d9a64b':'#cc4849');
      boxData(d,[side*.205,-.060,.071],[.038,.027,.014],metal);
      for(let i=0;i<3;i++)boxData(d,[side*(.18+i*.025),.105,.045],[.014,.025,.022],i===1?accent:metal);
    }
    // Rear-mounted paddle shifters move with the wheel and remain distinct from the rim.
    for(const side of [-1,1]){
      boxData(d,[side*.385,.025,-.11],[.045,.36,.035],metal);
      boxData(d,[side*.385,.025,-.133],[.055,.27,.018],carbon);
    }
    const arr=new Float32Array(d),buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);
    const result={buffer,count:arr.length/10};steeringWheelBuffers.set(key,result);return result;
  }
  function steeringWheelMatrix(base,yaw,angle){
    const c=Math.cos(yaw),s=Math.sin(yaw),ca=Math.cos(angle),sa=Math.sin(angle),m=steeringMatrixScratch;
    const x=base[0]+s*.25,y=base[1]+1.095,z=base[2]+c*.24;
    // Vehicle heading multiplied by the driver's actual wheel rotation about its face.
    m[0]=c*ca;m[1]=sa;m[2]=-s*ca;m[3]=0;
    m[4]=-c*sa;m[5]=ca;m[6]=s*sa;m[7]=0;
    m[8]=s;m[9]=0;m[10]=c;m[11]=0;
    m[12]=x;m[13]=y;m[14]=z;m[15]=1;
    return m;
  }
  function getHeadlightGlowBuffer(car){
    const maker=String(car?.manufacturer||'').toLowerCase();
    const model=String(car?.model||'').toLowerCase();
    const family=(maker==='nissan'||model.includes('z nismo'))?'nissan-z'
      :(maker==='honda'||model.includes('civic'))?'civic-type-r':'gr-supra';
    if(headlightGlowBuffers.has(family))return headlightGlowBuffers.get(family);
    const data=[],color=family==='nissan-z'?[.58,.82,1,.30]:[.76,.90,1,.25];
    const addQuad=(cx,cy,cz,halfW,halfH)=>{
      const points=[
        [cx-halfW,cy-halfH,cz],[cx+halfW,cy-halfH,cz],
        [cx+halfW,cy+halfH,cz],[cx-halfW,cy+halfH,cz]
      ];
      const uv=[[0,0],[1,0],[1,1],[0,1]],order=[0,1,2,0,2,3];
      for(const index of order)data.push(...points[index],...uv[index],...color);
    };
    // Headlamp bloom follows each 2025 GT500 silhouette and is rendered additively.
    if(family==='nissan-z'){
      for(const side of [-1,1])addQuad(side*.73,.705,2.685,.17,.095);
    }else if(family==='civic-type-r'){
      for(const side of [-1,1])addQuad(side*.70,.695,2.655,.285,.052);
    }else{
      for(const side of [-1,1])addQuad(side*.70,.705,2.635,.255,.046);
    }
    const buffer=gl.createBuffer();
    if(!buffer)return null;
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    const result={buffer,count:data.length/9};
    headlightGlowBuffers.set(family,result);
    return result;
  }
  function drawHeadlightGlow(car,x,y,z,yaw){
    const mesh=getHeadlightGlowBuffer(car);
    const uniforms=particleLoc,projectionUniform=uniforms?.projection;
    if(!mesh||!particleProgram||!uniforms||projectionUniform===undefined
      ||uniforms.position===undefined||uniforms.uv===undefined||uniforms.color===undefined)return;
    gl.useProgram(particleProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
    const stride=36;
    gl.enableVertexAttribArray(particleLoc.position);
    gl.vertexAttribPointer(particleLoc.position,3,gl.FLOAT,false,stride,0);
    gl.enableVertexAttribArray(particleLoc.uv);
    gl.vertexAttribPointer(particleLoc.uv,2,gl.FLOAT,false,stride,12);
    gl.enableVertexAttribArray(particleLoc.color);
    gl.vertexAttribPointer(particleLoc.color,4,gl.FLOAT,false,stride,20);
    gl.uniformMatrix4fv(projectionUniform,false,activeProjection);
    gl.uniformMatrix4fv(particleLoc.view,false,activeView);
    gl.uniformMatrix4fv(particleLoc.model,false,modelMatrixXYZ(x,y,z,yaw));
    gl.uniform1f(particleLoc.time,performance.now()*.001);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES,0,mesh.count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(program);
  }
  function getBrakeCaliperBuffer(car){
    const color=String(car?.brakeCaliperColor||'#bd303b').toLowerCase();
    if(brakeCaliperBuffers.has(color))return brakeCaliperBuffers.get(color);
    const data=[];
    // Fixed calipers sit over the stationary rotor; unlike the wheel mesh they do not spin.
    for(const wheelZ of [-1.40,1.38]){
      const radius=wheelZ>0?.340:.355;
      for(const wheelX of [-.99,.99])for(const side of [-1,1]){
        const x=wheelX+side*.158;
        boxData(data,[x,radius+.135,wheelZ+.105],[.115,.205,.185],color);
        boxData(data,[x,radius+.222,wheelZ+.105],[.122,.045,.195],'#20282d');
        boxData(data,[x,radius+.135,wheelZ+.202],[.080,.105,.018],'#d0d5d4');
        // Small bleed nipple and two bridge bolts add recognisable brake hardware.
        cylinderX(data,x,radius+.205,wheelZ+.18,.018,.13,'#aeb8bc');
        for(const dz of [-.045,.045]){
          cylinderX(data,x+side*.065,radius+.135,wheelZ+.105+dz,.012,.025,'#d5dcde');
        }
      }
    }
    const buffer=gl.createBuffer();
    if(!buffer)return null;
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    const result={buffer,count:data.length/10};
    brakeCaliperBuffers.set(color,result);
    return result;
  }
  function drawBrakeCalipers(car,position,yaw){
    const mesh=getBrakeCaliperBuffer(car);
    if(!mesh)return;
    bindInterleaved(mesh.buffer,40,gl.FLOAT,false,24);
    gl.uniformMatrix4fv(loc.model,false,modelMatrix(position,yaw));
    gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  }
  function getBrakeLightBuffer(car){
    const maker=String(car?.manufacturer||'').toLowerCase();
    const model=String(car?.model||'').toLowerCase();
    const isNissan=maker==='nissan'||model.includes('z nismo');
    const isHonda=maker==='honda'||model.includes('civic');
    const family=isNissan?'nissan-z':isHonda?'civic-type-r':'gr-supra';
    const key='gt500-brake-lights-'+family;
    if(brakeLightBuffers.has(key))return brakeLightBuffers.get(key);
    const d=[],tailFace=-2.50;
    // Brake-on overlay follows each manufacturer's actual rear lamp signature.
    if(isNissan){
      // Z: two round LED elements at each outer rear corner.
      for(const side of [-1,1])for(let lamp=0;lamp<2;lamp++){
        const x=side*(.70+lamp*.16);
        cylinderZ(d,x,.665,tailFace-.145,.080,.030,'#ff1a2d');
        cylinderZ(d,x,.665,tailFace-.165,.046,.018,'#ff8992');
      }
    }else if(isHonda){
      // Civic Type R-GT: wide, horizontal hatchback LED clusters.
      for(const side of [-1,1]){
        boxData(d,[side*.67,.68,tailFace-.175],[.49,.105,.028],'#ff172b');
        boxData(d,[side*.67,.682,tailFace-.195],[.43,.035,.014],'#ff7b86');
        for(let led=0;led<6;led++){
          boxData(d,[side*(.46+led*.082),.68,tailFace-.207],[.025,.025,.012],'#fff0ee');
        }
      }
    }else{
      // GR Supra: thin tapered horizontal light bars extending toward each quarter.
      for(const side of [-1,1]){
        pushQuad(d,[side*.98,.64,tailFace-.175],[side*.42,.665,tailFace-.175],
          [side*.48,.725,tailFace-.175],[side*1.00,.71,tailFace-.175],parseHex('#ff1c30'));
        boxData(d,[side*.67,.682,tailFace-.198],[.39,.022,.014],'#ff8992');
        for(let led=0;led<5;led++){
          boxData(d,[side*(.49+led*.087),.683,tailFace-.209],[.024,.025,.012],'#fff0ee');
        }
      }
    }
    const arr=new Float32Array(d),buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);
    const result={buffer,count:arr.length/10};brakeLightBuffers.set(key,result);return result;
  }
  function drawBrakeLights(car,x,y,z,yaw){
    const mesh=getBrakeLightBuffer(car);
    bindInterleaved(mesh.buffer,40,gl.FLOAT,false,24);
    gl.uniformMatrix4fv(loc.model,false,modelMatrixXYZ(x,y,z,yaw));
    gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  }
  function ensureCockpitDisplayResources(){
    if(cockpitDisplayResources?.gl===gl&&cockpitDisplayResources.texture&&cockpitDisplayResources.buffer)return cockpitDisplayResources;
    if(!gl||gl.isContextLost?.()||!liveryProgram||!liveryLoc)return null;
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=100;
    const ctx=canvas.getContext('2d');
    if(!ctx)return null;
    const texture=gl.createTexture(),buffer=gl.createBuffer();
    if(!texture||!buffer){
      if(texture)gl.deleteTexture(texture);if(buffer)gl.deleteBuffer(buffer);
      return null;
    }
    const initialActiveTexture=gl.getParameter(gl.ACTIVE_TEXTURE);
    gl.activeTexture(gl.TEXTURE0);
    const initialTextureBinding=gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.bindTexture(gl.TEXTURE_2D,initialTextureBinding);
    gl.activeTexture(initialActiveTexture);
    // The digital panel is a real perspective surface fixed to the dashboard.
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([
      -.292,1.005,.444,0,0,  .292,1.005,.444,1,0,  .292,1.099,.444,1,1,
      -.292,1.005,.444,0,0,  .292,1.099,.444,1,1, -.292,1.099,.444,0,1
    ]),gl.STATIC_DRAW);
    cockpitDisplayResources={gl,canvas,ctx,texture,buffer,lastUpdate:0};
    return cockpitDisplayResources;
  }
  function drawCockpitDisplay(player,base,yaw){
    try{
      const resource=ensureCockpitDisplayResources();
      if(!resource)return;
      const now=performance.now();
      if(now-resource.lastUpdate>=80){
        const {ctx,canvas}=resource,w=canvas.width,h=canvas.height;
        const speed=Math.max(0,Number(player?.speed)||0),kmh=Math.round(speed*3.6);
        const throttle=Math.max(0,Math.min(1,Number(player?.controls?.throttle)||0));
        const brake=Math.max(0,Math.min(1,Number(player?.controls?.brake)||0));
        const upshift=[78,132,185,236,284],lower=[0,68,120,172,222,270],upper=[82,138,191,242,291,340];
        let gear=1;
        while(gear<6&&kmh>upshift[gear-1])gear++;
        const rpmRatio=Math.max(0,Math.min(1,(kmh-lower[gear-1])/Math.max(1,upper[gear-1]-lower[gear-1])));
        const rpm=Math.max(0,Math.min(1,(2750+rpmRatio*5700+throttle*(1-rpmRatio)*850-2400)/6350));
        const lap=Math.max(1,Math.floor(Number(player?.lap)||1));
        const gradient=ctx.createLinearGradient(0,0,0,h);
        gradient.addColorStop(0,'#102f3a');gradient.addColorStop(.48,'#071a22');gradient.addColorStop(1,'#03090e');
        ctx.clearRect(0,0,w,h);ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
        ctx.strokeStyle='rgba(147,193,199,.72)';ctx.lineWidth=2;ctx.strokeRect(1,1,w-2,h-2);
        ctx.fillStyle='#9fc5c8';ctx.fillRect(12,20,616,1);
        ctx.font='bold 15px Arial,sans-serif';ctx.fillStyle='#d6e9e8';ctx.fillText('GT500  /  RACE SYSTEM',14,17);
        ctx.font='bold 10px Arial,sans-serif';ctx.fillStyle='#8daeb3';ctx.textAlign='right';
        ctx.fillText('LAP '+String(lap).padStart(2,'0'),620,17);ctx.textAlign='left';
        ctx.fillStyle='#061119';ctx.fillRect(12,22,75,67);
        ctx.strokeStyle='#40616b';ctx.lineWidth=1;ctx.strokeRect(12,22,75,67);
        ctx.font='bold 47px Arial,sans-serif';ctx.fillStyle='#e8f3ee';ctx.textAlign='center';
        ctx.fillText(String(gear),49,72);
        ctx.font='bold 10px Arial,sans-serif';ctx.fillStyle='#8ebbc0';ctx.fillText('GEAR',49,84);
        ctx.textAlign='left';
        ctx.font='bold 36px Arial,sans-serif';ctx.fillStyle='#f1f4ed';
        ctx.fillText(String(kmh).padStart(3,'0'),105,62);
        ctx.font='bold 12px Arial,sans-serif';ctx.fillStyle='#9ec1c4';ctx.fillText('km/h',205,61);
        ctx.font='10px Arial,sans-serif';ctx.fillStyle='#a2b8bb';ctx.fillText('ENGINE LOAD',105,81);
        const barX=284,barY=28,barW=326,barH=11,segments=22,segGap=3;
        for(let i=0;i<segments;i++){
          const active=i/segments<rpm,segmentWidth=(barW-(segments-1)*segGap)/segments;
          ctx.fillStyle=i>18?'#db5147':i>14?'#dbb54d':'#43c2b5';
          ctx.globalAlpha=active?1:.18;
          ctx.fillRect(barX+i*(segmentWidth+segGap),barY,segmentWidth,barH);
        }
        ctx.globalAlpha=1;
        ctx.font='10px Arial,sans-serif';ctx.fillStyle='#9eb5b8';ctx.fillText('RPM',barX,54);
        ctx.fillStyle='#132c34';ctx.fillRect(barX+38,47,barW-38,7);
        ctx.fillStyle=rpm>.88?'#d74d43':'#4fc3b8';ctx.fillRect(barX+38,47,(barW-38)*rpm,7);
        ctx.fillStyle='#9eb5b8';ctx.fillText('THR',barX,72);ctx.fillText('BRK',barX+166,72);
        ctx.fillStyle='#152e35';ctx.fillRect(barX+30,64,112,6);ctx.fillRect(barX+196,64,112,6);
        ctx.fillStyle='#47c2a6';ctx.fillRect(barX+30,64,112*throttle,6);
        ctx.fillStyle='#df6558';ctx.fillRect(barX+196,64,112*brake,6);
        ctx.font='9px Arial,sans-serif';ctx.fillStyle='#6e9299';
        ctx.fillText('TIRE / BRAKE / TRACTION',barX,89);
        resource.lastUpdate=now;
        const uploadActiveTexture=gl.getParameter(gl.ACTIVE_TEXTURE);
        gl.activeTexture(gl.TEXTURE0);
        const uploadPreviousTexture=gl.getParameter(gl.TEXTURE_BINDING_2D);
        gl.bindTexture(gl.TEXTURE_2D,resource.texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        gl.bindTexture(gl.TEXTURE_2D,uploadPreviousTexture);
        gl.activeTexture(uploadActiveTexture);
      }
      const oldProgram=gl.getParameter(gl.CURRENT_PROGRAM),oldActive=gl.getParameter(gl.ACTIVE_TEXTURE);
      gl.activeTexture(gl.TEXTURE0);
      const oldTexture=gl.getParameter(gl.TEXTURE_BINDING_2D);
      gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);gl.depthFunc(gl.LEQUAL);
      gl.useProgram(liveryProgram);
      gl.uniformMatrix4fv(liveryLoc.projection,false,activeProjection);
      gl.uniformMatrix4fv(liveryLoc.view,false,activeView);
      gl.uniformMatrix4fv(liveryLoc.model,false,modelMatrix(base,yaw));
      gl.uniform1i(liveryLoc.texture,0);
      gl.bindTexture(gl.TEXTURE_2D,resource.texture);
      gl.bindBuffer(gl.ARRAY_BUFFER,resource.buffer);
      gl.enableVertexAttribArray(liveryLoc.position);
      gl.vertexAttribPointer(liveryLoc.position,3,gl.FLOAT,false,20,0);
      gl.enableVertexAttribArray(liveryLoc.uv);
      gl.vertexAttribPointer(liveryLoc.uv,2,gl.FLOAT,false,20,12);
      gl.drawArrays(gl.TRIANGLES,0,6);
      gl.depthFunc(gl.LESS);gl.bindTexture(gl.TEXTURE_2D,oldTexture);
      gl.activeTexture(oldActive);gl.useProgram(oldProgram||program);
    }catch(error){
      if(!cockpitDisplayResources?.errorReported){
        if(cockpitDisplayResources)cockpitDisplayResources.errorReported=true;
        console.warn('GT500 cockpit display skipped safely:',error);
      }
    }
  }
  function drawSteeringWheel(car,base,yaw,angle){
    const wheel=getSteeringWheelBuffer(car);
    bindInterleaved(wheel.buffer,40,gl.FLOAT,false,24);
    gl.uniformMatrix4fv(loc.model,false,steeringWheelMatrix(base,yaw,angle));
    gl.drawArrays(gl.TRIANGLES,0,wheel.count);
  }
  function createLiveryShellRings(sections){
    // Keep the paint surface on the exact same Catmull-Rom shell used by the body.
    const values=sections.map(section=>[section.w,section.bottom,section.shoulder,section.tw,section.top,section.z]);
    const sample=(p0,p1,p2,p3,t)=>{
      const t2=t*t,t3=t2*t;
      return p1.map((v,i)=>Math.max(-20,Math.min(20,.5*((2*v)+(-p0[i]+p2[i])*t
        +(2*p0[i]-5*v+4*p2[i]-p3[i])*t2+(-p0[i]+3*v-3*p2[i]+p3[i])*t3))));
    };
    const dense=[];
    for(let i=0;i<values.length-1;i++){
      const p0=values[Math.max(0,i-1)],p1=values[i],p2=values[i+1],p3=values[Math.min(values.length-1,i+2)];
      for(let j=0;j<12;j++)dense.push(sample(p0,p1,p2,p3,j/12));
    }
    dense.push(values[values.length-1]);
    return dense.map(value=>{
      const [w,bottom,shoulder,tw,top,z]=value;
      const control=[
        [-w*.5,bottom,z],[w*.5,bottom,z],[w*.5,shoulder,z],
        [w*.5*.82,shoulder+(top-shoulder)*.56,z],[tw*.5,top,z],
        [-tw*.5,top,z],[-w*.5*.82,shoulder+(top-shoulder)*.56,z],[-w*.5,shoulder,z]
      ];
      const smooth=[];
      for(let k=0;k<control.length;k++){
        const p0=control[(k+control.length-1)%control.length],p1=control[k];
        const p2=control[(k+1)%control.length],p3=control[(k+2)%control.length];
        for(let j=0;j<4;j++)smooth.push(sample(p0,p1,p2,p3,j/4));
      }
      return smooth;
    });
  }
  function addAtlasTriangle(out,a,uvA,b,uvB,c,uvC){
    out.push(a[0],a[1],a[2],uvA[0],uvA[1],
      b[0],b[1],b[2],uvB[0],uvB[1],
      c[0],c[1],c[2],uvC[0],uvC[1]);
  }
  function sampleShellSidePoint(rings,side,z,y){
    let before=rings[0],after=rings[rings.length-1],mix=0;
    if(z>=before[0][2]){after=before;mix=0;}
    else if(z<=after[0][2]){before=after;mix=0;}
    else{
      for(let i=0;i<rings.length-1;i++){
        const z0=rings[i][0][2],z1=rings[i+1][0][2];
        if(z0>=z&&z>=z1){before=rings[i];after=rings[i+1];mix=(z0-z)/(z0-z1);break;}
      }
    }
    const atHeight=ring=>{
      const first=side>0?4:20,last=side>0?16:32;
      for(let k=first;k<last;k++){
        const a=ring[k],b=ring[(k+1)%32],low=Math.min(a[1],b[1]),high=Math.max(a[1],b[1]);
        if(y>=low&&y<=high){
          const t=Math.max(0,Math.min(1,(y-a[1])/(b[1]-a[1]||1)));
          return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
        }
      }
      const lastIndex=last%32;
      return (Math.abs(y-ring[first][1])<=Math.abs(y-ring[lastIndex][1])?ring[first]:ring[lastIndex]).slice();
    };
    const a=atHeight(before),b=atHeight(after);
    return [a[0]+(b[0]-a[0])*mix+side*.008,
      a[1]+(b[1]-a[1])*mix,a[2]+(b[2]-a[2])*mix];
  }
  function buildSupraAtlasSurface(bodySections,canopySections,bodyRings,canopyRings){
    // Conform the original artwork to the sculpted Supra skin. UVs remain in
    // the source atlas' native rectangles; only the receiving 3D surface bends.
    const out=[];
    // SVG artwork is authored from a top-left origin, while the uploaded WebGL texture
    // is flipped vertically (UNPACK_FLIP_Y_WEBGL). Map each panel with the matching
    // bottom-origin V coordinates, preserving the intended front/rear and top/bottom order.
    // The six Supra SVGs are now 1024 x 1200: original side/bonnet/roof/fascia
    // regions retain their pixel coordinates, with a dedicated lower rear-deck region.
    const sideUV=[.012,1-216/1200,.988,1-24/1200],
      hoodUV=[.02,1-270/1200,.645,1-568/1200],
      roofUV=[.713,1-270/1200,.98,1-568/1200],
      frontUV=[.02,1-984/1200,.469,1-630/1200],
      rearUV=[.518,1-984/1200,.98,1-630/1200],
      deckUV=[.02,1-1016/1200,.98,1-1192/1200];
    const emitGrid=(rows,cols,pointAt,uvAt,skipCell=null)=>{
      const grid=[];
      for(let r=0;r<rows;r++){
        const line=[];
        for(let c=0;c<cols;c++)line.push({p:pointAt(r/(rows-1),c/(cols-1)),uv:uvAt(r/(rows-1),c/(cols-1))});
        grid.push(line);
      }
      for(let r=0;r<rows-1;r++)for(let c=0;c<cols-1;c++){
        const v=(r+.5)/(rows-1),u=(c+.5)/(cols-1);
        if(typeof skipCell==='function'&&skipCell(v,u))continue;
        const a=grid[r][c],b=grid[r][c+1],d=grid[r+1][c],e=grid[r+1][c+1];
        addAtlasTriangle(out,a.p,a.uv,b.p,b.uv,e.p,e.uv);
        addAtlasTriangle(out,a.p,a.uv,e.p,e.uv,d.p,d.uv);
      }
    };
    const profileAt=z=>{
      for(let i=0;i<bodySections.length-1;i++){
        const a=bodySections[i],b=bodySections[i+1];
        if(a.z>=z&&z>=b.z){
          const t=(a.z-z)/(a.z-b.z),mix=k=>a[k]+(b[k]-a[k])*t;
          return {shoulder:mix('shoulder'),top:mix('top')};
        }
      }
      const p=z>bodySections[0].z?bodySections[0]:bodySections[bodySections.length-1];
      return {shoulder:p.shoulder,top:p.top};
    };
    // Dense side artwork follows the rounded fender and rocker profile without flattening the original wrap.
    for(const side of [-1,1]){
      emitGrid(17,81,(v,u)=>{
        const z=2.43-4.86*u,p=profileAt(z);
        const y=.16+Math.max(.18,p.top-.015-.16)*v;
        return sampleShellSidePoint(bodyRings,side,z,y);
      },(v,u)=>{
        // Mirror the side artwork on the opposite flank so lettering is readable from both sides.
        const panelU=side<0?1-u:u;
        return [sideUV[0]+(sideUV[2]-sideUV[0])*panelU,sideUV[1]+(sideUV[3]-sideUV[1])*v];
      },
      (v,u)=>{
        const z=2.43-4.86*u,p=profileAt(z);
        const y=.16+Math.max(.18,p.top-.015-.16)*v;
        return z>-.91&&z<.99&&y>.77&&y<1.18;
      });
    }
    // Hood and roof artwork follow the actual crown curvature of the body/canopy.
    emitGrid(17,49,(v,u)=>{
      const p=sampleShellTopPoint(bodyRings,2.43-.95*v,1-(.035+.93*u));p[1]+=.009;return p;
    },(v,u)=>[hoodUV[0]+(hoodUV[2]-hoodUV[0])*u,hoodUV[1]+(hoodUV[3]-hoodUV[1])*v]);
    emitGrid(21,49,(v,u)=>{
      const p=sampleShellTopPoint(canopyRings,.93-1.27*v,1-(.035+.93*u));p[1]+=.009;return p;
    },(v,u)=>[roofUV[0]+(roofUV[2]-roofUV[0])*u,roofUV[1]+(roofUV[3]-roofUV[1])*v]);
    // Full-width boot/deck livery follows the actual rear body crown from the
    // rear-window seal to the tail, eliminating the large unwrapped upper surface.
    emitGrid(25,49,(v,u)=>{
      const z=-1.10-1.28*v;
      const p=sampleShellTopPoint(bodyRings,z,.045+.91*u);
      p[1]+=.014;
      return p;
    },(v,u)=>[
      deckUV[0]+(deckUV[2]-deckUV[0])*u,
      deckUV[1]+(deckUV[3]-deckUV[1])*v
    ]);
    // Wrap both end caps over their real tapered cross-sections instead of flat,
    // oversized rectangles. Each cap now meets the adjacent side panels cleanly.
    emitGrid(21,41,(v,u)=>{
      const y=.16+(.73-.16)*v;
      const right=sampleShellSidePoint(bodyRings,1,2.44,y);
      const left=sampleShellSidePoint(bodyRings,-1,2.44,y);
      return [right[0]+(left[0]-right[0])*u,y+.003*Math.sin(Math.PI*u),2.449];
    },(v,u)=>[
      frontUV[0]+(frontUV[2]-frontUV[0])*u,
      frontUV[1]+(frontUV[3]-frontUV[1])*v
    ]);
    emitGrid(21,41,(v,u)=>{
      const y=.17+(.72-.17)*v;
      const right=sampleShellSidePoint(bodyRings,1,-2.43,y);
      const left=sampleShellSidePoint(bodyRings,-1,-2.43,y);
      return [right[0]+(left[0]-right[0])*u,y+.003*Math.sin(Math.PI*u),-2.449];
    },(v,u)=>[
      rearUV[0]+(rearUV[2]-rearUV[0])*u,
      rearUV[1]+(rearUV[3]-rearUV[1])*v
    ]);
    return new Float32Array(out);
  }
  function sampleShellTopPoint(rings,z,across){
    let before=rings[0],after=rings[rings.length-1],mix=0;
    if(z>=before[0][2]){after=before;mix=0;}
    else if(z<=after[0][2]){before=after;mix=0;}
    else{
      for(let i=0;i<rings.length-1;i++){
        const z0=rings[i][0][2],z1=rings[i+1][0][2];
        if(z0>=z&&z>=z1){before=rings[i];after=rings[i+1];mix=(z0-z)/(z0-z1);break;}
      }
    }
    const acrossRing=ring=>{
      const f=Math.max(0,Math.min(1,across))*4,k=16+Math.min(3,Math.floor(f)),t=f-Math.floor(f);
      const a=ring[k],b=ring[k+1];
      return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
    };
    const a=acrossRing(before),b=acrossRing(after);
    return [a[0]+(b[0]-a[0])*mix,a[1]+(b[1]-a[1])*mix,a[2]+(b[2]-a[2])*mix];
  }
  function appendShellGlassPanel(data,zStart,zEnd,ringsAtZ,columns=7,rows=12,widthRatio=.90){
    const grid=[];
    for(let row=0;row<rows;row++){
      const z=zStart+(zEnd-zStart)*row/(rows-1),rings=ringsAtZ(z),line=[];
      for(let col=0;col<columns;col++){
        const rowWidth=typeof widthRatio==='function'?widthRatio(z):widthRatio;
        const across=(1-rowWidth)*.5+rowWidth*col/(columns-1);
        const point=sampleShellTopPoint(rings,z,across);
        point[1]+=.012;
        line.push(point);
      }
      grid.push(line);
    }
    for(let row=0;row<rows-1;row++)for(let col=0;col<columns-1;col++){
      pushQuad(data,grid[row][col],grid[row][col+1],
        grid[row+1][col+1],grid[row+1][col],parseHex('#31505e'));
    }
  }
  function addSupraBonnetContinuation(data,bodyRings,car){
    // The hood sticker is deliberately kept at its native wide/short ratio.
    // Extend its team motif toward the windscreen with matching painted bands
    // rather than stretching the sticker until it becomes unrecognizable.
    const bands=[
      {a:.075,b:.145,color:car.secondary||'#20262d'},
      {a:.155,b:.205,color:car.accent||'#ffffff'},
      {a:.795,b:.845,color:car.accent||'#ffffff'},
      {a:.855,b:.925,color:car.secondary||'#20262d'}
    ];
    const paintPoint=(z,across)=>{
      const point=sampleShellTopPoint(bodyRings,z,across);
      // Paint follows the shell but is given a tiny rasterization-safe lift.
      point[1]+=.006;
      return point;
    };
    const zStart=1.08,zEnd=2.12,steps=8;
    for(let i=0;i<steps;i++){
      const z0=zStart+(zEnd-zStart)*i/steps,z1=zStart+(zEnd-zStart)*(i+1)/steps;
      for(const band of bands){
        const p0=paintPoint(z0,band.a),p1=paintPoint(z0,band.b);
        const p2=paintPoint(z1,band.b),p3=paintPoint(z1,band.a);
        pushQuad(data,p0,p1,p2,p3,parseHex(band.color));
      }
    }
    // A short central accent repeats the dominant color from the hood artwork.
    for(let i=0;i<5;i++){
      const z0=1.18+i*.18,z1=z0+.18;
      const inset=.44+i*.012;
      pushQuad(data,paintPoint(z0,inset),paintPoint(z0,1-inset),
        paintPoint(z1,1-inset),paintPoint(z1,inset),
        parseHex(car.tertiary||car.accent||'#ffffff'));
    }
  }
  function buildSupraAtlasCarBuffer(car,key){
    const data=[],glassData=[],cockpitData=[];
    const body=parseHex(car.color),accent=parseHex(car.accent),
      secondary=parseHex(car.secondary||'#20262d'),dark=parseHex('#10161c'),
      glass=parseHex([.075,.15,.19,.34]),trim=parseHex('#283740');
    // Dedicated Supra GT body profile: wider shoulders, a lower nose and a
    // pronounced rear haunch. The paint and panels are generated from this shape.
    const bodySections=[
      // The actual 2025 Supra has a broad, low front face with the headlights
      // carried out toward the fenders; avoid the old narrow pointed "snout".
      {z:2.44,w:1.66,tw:1.34,bottom:.15,shoulder:.67,top:.82},
      {z:2.12,w:1.80,tw:1.45,bottom:.14,shoulder:.76,top:.93},
      {z:1.62,w:1.98,tw:1.27,bottom:.13,shoulder:.86,top:.99},
      {z:1.02,w:2.18,tw:1.48,bottom:.13,shoulder:.93,top:1.07},
      {z:.35,w:2.14,tw:1.49,bottom:.13,shoulder:.92,top:1.09},
      {z:-.55,w:2.13,tw:1.48,bottom:.13,shoulder:.92,top:1.08},
      {z:-1.30,w:2.18,tw:1.46,bottom:.14,shoulder:.92,top:1.03},
      {z:-1.88,w:2.08,tw:1.31,bottom:.15,shoulder:.86,top:.95},
      {z:-2.22,w:1.66,tw:.96,bottom:.16,shoulder:.69,top:.86},
      // The rear cap is narrowed to match the rear-sticker aspect.
      {z:-2.43,w:.74,tw:.46,bottom:.17,shoulder:.55,top:.72}
    ];
    const canopySections=[
      // Raked GT windscreen, low double-bubble roof and sloping fastback rear glass.
      {z:1.48,w:1.30,tw:.78,bottom:.70,shoulder:.82,top:1.00},
      {z:1.02,w:1.38,tw:1.00,bottom:.70,shoulder:.88,top:1.17},
      {z:.48,w:1.43,tw:1.12,bottom:.71,shoulder:.91,top:1.34},
      {z:-.28,w:1.42,tw:1.10,bottom:.71,shoulder:.90,top:1.36},
      {z:-.72,w:1.38,tw:1.00,bottom:.69,shoulder:.86,top:1.23},
      {z:-1.12,w:1.34,tw:.88,bottom:.67,shoulder:.81,top:1.02}
    ];
    // Build a complete unpainted GT500 Supra body and canopy first.
    // Team artwork is a separate UV skin conforming to these sculpted surfaces;
    // glazing, frames and aero remain independent parts above the painted shell.
    const bodyRings=createLiveryShellRings(bodySections);
    const canopyRings=createLiveryShellRings(canopySections);
    // Carry each team's accent bands over the cowl between the main hood artwork
    // and windshield so the upper body has no unpainted interruption.
    addSupraBonnetContinuation(data,bodyRings,car);
    // Main identity graphics are supplied by the correctly aligned exterior image panels.
    // Do not add curved color bands beneath or between the sticker panels.
    // Windscreen and rear screen are separate glass panels; side windows are
    // sampled from the canopy's actual curved shell rather than placed at a
    // guessed constant X coordinate.
    // Panoramic raked windshield: a curved grid bridges the hood cowl to the roof.
    const glassGrid=(rows,cols,pointAt,color)=>{
      const g=[];
      for(let r=0;r<rows;r++){const line=[];for(let c=0;c<cols;c++)line.push(pointAt(r/(rows-1),c/(cols-1)));g.push(line);}
      for(let r=0;r<rows-1;r++)for(let c=0;c<cols-1;c++)
        pushQuad(glassData,g[r][c],g[r][c+1],g[r+1][c+1],g[r+1][c],color);
    };
    glassGrid(12,15,(v,u)=>{
      const z=1.48-.55*v,across=.08+.84*u;
      const p=sampleShellTopPoint(canopyRings,z,across);p[1]+=.018;return p;
    },glass);
    // Rear screen follows the descending fastback from roof to rear deck.
    glassGrid(10,15,(v,u)=>{
      const z=-.34-.72*v,across=.10+.80*u;
      const p=sampleShellTopPoint(canopyRings,z,across);p[1]+=.019;return p;
    },glass);
    for(const side of [-1,1]){
      // Side glazing is curved in both directions and sits inside the canopy pillars.
      glassGrid(10,17,(v,u)=>{
        const z=.94-1.78*u,y=.78+.29*v;
        const p=sampleShellSidePoint(bodyRings,side,z,y);p[0]+=side*.012;return p;
      },glass);
      const a=sampleShellSidePoint(bodyRings,side,.94,.79);
      const b=sampleShellSidePoint(bodyRings,side,-.84,.79);
      const c=sampleShellSidePoint(bodyRings,side,-.84,1.09);
      const d=sampleShellSidePoint(bodyRings,side,.94,1.09);
      // Black window surround and A/B/C-pillar borders.
      pushQuad(data,a,b,[b[0]+side*.012,b[1]+.035,b[2]], [a[0]+side*.012,a[1]+.035,a[2]],dark);
      pushQuad(data,d,c,[c[0]+side*.012,c[1]-.025,c[2]], [d[0]+side*.012,d[1]-.025,d[2]],dark);
      const pillarA=sampleShellSidePoint(bodyRings,side,.57,.82);
      const pillarB=sampleShellSidePoint(bodyRings,side,.48,1.07);
      const pillarC=sampleShellSidePoint(bodyRings,side,.40,1.07);
      const pillarD=sampleShellSidePoint(bodyRings,side,.48,.82);
      pushQuad(data,pillarA,pillarB,pillarC,pillarD,trim);
      const rearA=sampleShellSidePoint(bodyRings,side,-.58,.82);
      const rearB=sampleShellSidePoint(bodyRings,side,-.69,1.07);
      const rearC=sampleShellSidePoint(bodyRings,side,-.78,1.07);
      const rearD=sampleShellSidePoint(bodyRings,side,-.78,.82);
      pushQuad(data,rearA,rearB,rearC,rearD,trim);
      // Side mirror pods and painted caps are mounted at the A-pillar base.
      pushQuad(data,[side*.78,.91,.58],[side*1.10,.90,.53],
        [side*1.12,.98,.39],[side*.82,1.00,.43],dark);
      pushQuad(data,[side*.91,.96,.43],[side*1.11,.95,.42],
        [side*1.10,.99,.35],[side*.93,1.00,.36],accent);
    }
    // Separate, richly layered cockpit geometry. Kept inside the body and
    // drawn before the transparent glazing so every part reads through the windows.
    // Dashboard and instrument binnacle.
    boxData(cockpitData,[0,.82,.91],[1.18,.16,.42],'#111820');
    boxData(cockpitData,[0,.94,.76],[.78,.16,.23],'#202a32');
    boxData(cockpitData,[0,1.035,.68],[.55,.11,.035],'#080e13');
    boxData(cockpitData,[-.23,1.04,.655],[.18,.075,.018],'#21a7b8');
    boxData(cockpitData,[.02,1.04,.652],[.19,.075,.018],'#d5e0e2');
    boxData(cockpitData,[.25,1.04,.655],[.16,.075,.018],'#e1b54b');
    // Center console, switch bank and sequential shifter.
    boxData(cockpitData,[0,.78,.20],[.42,.13,.72],'#182129');
    boxData(cockpitData,[0,.88,.35],[.34,.08,.30],'#293741');
    boxData(cockpitData,[0,.96,.28],[.075,.23,.075],'#aeb8bd');
    boxData(cockpitData,[0,1.075,.27],[.14,.055,.13],'#171d22');
    for(let row=0;row<2;row++)for(let col=0;col<4;col++)
      boxData(cockpitData,[-.125+col*.083,.935+row*.045,.435],[.045,.025,.025],
        (row+col)%3===0?'#c84a42':(row+col)%3===1?'#e0b94e':'#718e9c');
    // Deep bucket seat, cushion, high head restraint and side bolsters.
    boxData(cockpitData,[0,.79,-.34],[.70,.16,.68],'#10151a');
    boxData(cockpitData,[0,.96,-.50],[.54,.18,.48],'#252d34');
    boxData(cockpitData,[0,1.13,-.70],[.56,.48,.23],'#171d23');
    boxData(cockpitData,[0,1.30,-.69],[.39,.16,.22],'#303a42');
    boxData(cockpitData,[-.255,1.16,-.53],[.12,.48,.50],'#0b1116');
    boxData(cockpitData,[.255,1.16,-.53],[.12,.48,.50],'#0b1116');
    // Harness shoulder straps and lap belts.
    pushQuad(cockpitData,[-.18,1.36,-.565],[-.10,1.36,-.565],[-.20,1.02,-.39],[-.27,1.02,-.39],'#b83d35');
    pushQuad(cockpitData,[.10,1.36,-.565],[.18,1.36,-.565],[.27,1.02,-.39],[.20,1.02,-.39],'#b83d35');
    pushQuad(cockpitData,[-.29,.98,-.32],[.29,.98,-.32],[.22,.91,-.23],[-.22,.91,-.23],'#b83d35');
    boxData(cockpitData,[0,.99,-.27],[.12,.12,.07],'#c6b9a0');
    // Steering column and substantial three-spoke wheel.
    pushQuad(cockpitData,[-.045,.95,.56],[.045,.95,.56],[.07,1.015,.72],[-.07,1.015,.72],'#6e7b82');
    cylinderX(cockpitData,0,1.025,.76,.245,.055,'#12191f');
    wheelSpokes(cockpitData,0,1.025,.76,'#9da8ad');
    boxData(cockpitData,[0,1.03,.755],[.12,.12,.08],'#242c33');
    // Roll cage tubes and door intrusion bars.
    for(const side of [-1,1]){
      pushQuad(cockpitData,[side*.49,.77,.88],[side*.58,.77,.88],
        [side*.53,1.29,.49],[side*.44,1.29,.49],'#aeb8bd');
      pushQuad(cockpitData,[side*.53,1.29,.49],[side*.61,1.29,.49],
        [side*.61,1.27,-.88],[side*.53,1.27,-.88],'#77858c');
      pushQuad(cockpitData,[side*.53,1.27,-.88],[side*.61,1.27,-.88],
        [side*.47,.80,-.88],[side*.39,.80,-.88],'#77858c');
      boxData(cockpitData,[side*.56,.85,-.05],[.09,.11,1.25],'#222d35');
    }
    // The canopy's sculpted cross-section forms the double-bubble roof and fastback;
    // keep its surface clear so the team roof artwork remains fully visible.
    // Carefully restrained GT500 aero details: one outer intake, one dive plane,
    // and rear bumper vents. The end caps themselves are now UV-mapped to their shell.
    for(const side of [-1,1]){
      // Recessed outer brake duct sits below each lamp, aligned to the widened nose.
      pushQuad(data,[side*.79,.325,2.475],[side*1.015,.34,2.475],
        [side*.99,.545,2.475],[side*.82,.525,2.475],dark);
      pushQuad(data,[side*.825,.36,2.482],[side*.975,.37,2.482],
        [side*.955,.405,2.482],[side*.84,.40,2.482],trim);
      pushQuad(data,[side*.78,.39,2.20],[side*1.04,.35,2.08],
        [side*.99,.43,1.93],[side*.76,.49,2.04],accent);
      pushQuad(data,[side*.43,.47,-2.462],[side*.67,.47,-2.462],
        [side*.67,.63,-2.462],[side*.43,.63,-2.462],dark);
      pushQuad(data,[side*.69,.22,-2.27],[side*.99,.18,-2.15],
        [side*.96,.22,-1.94],[side*.68,.27,-2.04],secondary);
    }
    // The hood and side atlas skins now meet on the sculpted shoulder; no flat,
    // body-colour filler plates interrupt the continuous team wrap.
    // Full-width front splitter, side skirts and a shaped rear diffuser.
    boxData(data,[0,.145,2.22],[2.10,.075,.34],'#111820');
    for(const side of [-1,1]){
      boxData(data,[side*1.02,.205,-.08],[.13,.14,2.75],'#111820');
      boxData(data,[side*1.065,.145,-.08],[.035,.025,2.58],car.accent);
    }
    boxData(data,[0,.16,-2.18],[1.96,.15,.44],'#111820');
    for(const x of [-.86,-.58,-.29,0,.29,.58,.86]){
      boxData(data,[x,.15,-2.14],[.045,.18,.48],x===0?car.accent:'#303b43');
    }
    // A properly aligned high GT wing: two mounts, a deep main plane and end plates.
    const wingY=1.22;
    boxData(data,[0,wingY,-2.23],[2.46,.10,.34],car.accent);
    pushQuad(data,[-1.19,wingY+.045,-2.38],[1.19,wingY+.045,-2.38],
      [1.19,wingY+.095,-2.12],[-1.19,wingY+.095,-2.12],secondary);
    for(const side of [-1,1]){
      boxData(data,[side*.88,1.02,-2.15],[.09,.42,.12],dark);
      pushQuad(data,[side*1.14,1.02,-2.38],[side*1.22,1.02,-2.38],
        [side*1.22,1.43,-2.12],[side*1.14,1.43,-2.12],accent);
    }
    // One coherent Supra front fascia: thin outer lamps, large central lower
    // intake, Toyota roundel, hood extraction slots and restrained corner inlets.
    const fasciaZ=2.512;
    pushQuad(data,[-.70,.565,fasciaZ],[.70,.565,fasciaZ],
      [.595,.285,fasciaZ],[-.595,.285,fasciaZ],dark);
    for(let slat=0;slat<6;slat++){
      const y=.335+slat*.034;
      boxData(data,[0,y,fasciaZ+.018],[1.12-.10*slat,.012,.018],'#53616a');
    }
    boxData(data,[0,.425,fasciaZ+.030],[.035,.205,.022],'#111820');
    // Narrow upper grille and central Toyota emblem above the main opening.
    pushQuad(data,[-.47,.612,fasciaZ+.018],[.47,.612,fasciaZ+.018],
      [.40,.578,fasciaZ+.018],[-.40,.578,fasciaZ+.018],parseHex('#111820'));
    cylinderZ(data,0,.635,fasciaZ+.048,.065,.025,'#c4cdd0');
    cylinderZ(data,0,.635,fasciaZ+.066,.045,.016,'#151c22');
    boxData(data,[0,.635,fasciaZ+.078],[.060,.010,.012],'#dce5e8');
    for(const side of [-1,1]){
      // Wide but very shallow GT500 headlight signature, tapering toward the wheel arch.
      pushQuad(data,[side*.45,.653,fasciaZ+.025],[side*.885,.648,fasciaZ+.025],
        [side*.83,.738,fasciaZ+.025],[side*.53,.755,fasciaZ+.025],parseHex('#0b1218'));
      pushQuad(data,[side*.50,.672,fasciaZ+.045],[side*.84,.668,fasciaZ+.045],
        [side*.80,.721,fasciaZ+.045],[side*.56,.734,fasciaZ+.045],parseHex('#dce8e9'));
      for(let led=0;led<4;led++){
        const x=side*(.57+led*.075);
        boxData(data,[x,.696+led*.004,fasciaZ+.066],[.028,.020,.016],'#ffffff');
      }
      // Outer vertical cooling slot and a small bumper-edge blade.
      pushQuad(data,[side*.89,.555,fasciaZ+.02],[side*1.015,.535,fasciaZ+.02],
        [side*.99,.315,fasciaZ+.02],[side*.88,.325,fasciaZ+.02],parseHex('#090f14'));
      pushQuad(data,[side*.86,.30,fasciaZ+.055],[side*1.12,.245,fasciaZ+.10],
        [side*1.08,.31,fasciaZ+.10],[side*.91,.355,fasciaZ+.055],accent);
    }
    // Sculpted twin bonnet vents follow the crown rather than floating as decals.
    const supraTopPoint=(x,z)=>{
      let tw=bodySections[0].tw;
      for(let n=0;n<bodySections.length-1;n++){
        const a=bodySections[n],b=bodySections[n+1];
        if(a.z>=z&&z>=b.z){
          const t=(a.z-z)/(a.z-b.z);
          tw=a.tw+(b.tw-a.tw)*t;
          break;
        }
      }
      const p=sampleShellTopPoint(bodyRings,z,.5-x/Math.max(.2,tw));
      p[1]+=.018;
      return p;
    };
    for(const side of [-1,1]){
      pushQuad(data,supraTopPoint(side*.31,1.75),supraTopPoint(side*.54,1.77),
        supraTopPoint(side*.55,2.02),supraTopPoint(side*.33,2.04),dark);
      pushQuad(data,supraTopPoint(side*.35,1.80),supraTopPoint(side*.39,1.80),
        supraTopPoint(side*.40,1.99),supraTopPoint(side*.36,1.99),parseHex('#39464e'));
    }
    for(const side of [-1,1]){
      // Wheel-arch edging follows the tire shoulders without duplicating sponsor details.
      for(let step=0;step<18;step++){
        const a0=Math.PI*step/18,a1=Math.PI*(step+1)/18;
        const p=(radius,a,z,offset)=> {
          const zz=z+radius*Math.cos(a),y=.38+radius*Math.sin(a);
          const shell=sampleShellSidePoint(bodyRings,side,zz,y);
          return [shell[0]+side*offset,y,zz];
        };
        const frontA=p(.46,a0,1.38,.014),frontB=p(.46,a1,1.38,.014);
        const frontC=p(.46,a1,1.38,.044),frontD=p(.46,a0,1.38,.044);
        const rearA=p(.46,a0,-1.40,.014),rearB=p(.46,a1,-1.40,.014);
        const rearC=p(.46,a1,-1.40,.044),rearD=p(.46,a0,-1.40,.044);
        pushQuad(data,frontA,frontB,frontC,frontD,accent);
        pushQuad(data,rearA,rearB,rearC,rearD,accent);
      }
    }
    boxData(data,[0,.30,-2.44],[.22,.10,.025],'#111820');
    for(const side of [-1,1]){
      boxData(data,[side*.48,.24,-2.40],[.11,.06,.045],'#b9c3c7');
    }
    if(data.length===0||data.length%10!==0||!data.every(Number.isFinite)){
      throw new Error('スープラの新規ボディメッシュに不正な頂点があります');
    }
    // A continuous sculpted base shell gives the car its real GT500 volume:
    // low tapered nose, swollen front/rear fenders, rocker shoulders and a broad rear deck.
    // Livery artwork is still drawn as separate flat, native-ratio image panels above it.
    const shellData=[];
    sectionShell(shellData,bodySections,body,(z,y,k)=>{
      const sidePanel=(k>=8&&k<16)||(k>=20&&k<28);
      const roofPanel=k>=16&&k<20;
      const sideWindow=sidePanel&&z>-.91&&z<.99&&y>.77&&y<1.18;
      const frontScreen=roofPanel&&z>.60&&z<1.47;
      const rearScreen=roofPanel&&z>-1.13&&z<-.68;
      return sideWindow||frontScreen||rearScreen;
    });
    const shellBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,shellBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(shellData),gl.STATIC_DRAW);
    const bodyData=new Float32Array(data);
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,bodyData,gl.STATIC_DRAW);
    const cockpitArray=new Float32Array(cockpitData),cockpitBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,cockpitBuffer);gl.bufferData(gl.ARRAY_BUFFER,cockpitArray,gl.STATIC_DRAW);
    const glassArray=new Float32Array(glassData),glassBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,glassBuffer);gl.bufferData(gl.ARRAY_BUFFER,glassArray,gl.STATIC_DRAW);
    const atlasData=buildSupraAtlasSurface(bodySections,canopySections,bodyRings,canopyRings);
    if(!atlasData.length||atlasData.length%15!==0||!atlasData.every(Number.isFinite)){
      throw new Error('スープラの塗装用UVメッシュを生成できません');
    }
    const atlasBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,atlasBuffer);gl.bufferData(gl.ARRAY_BUFFER,atlasData,gl.STATIC_DRAW);
    const result={shellBuffer,shellCount:shellData.length/10,buffer,count:bodyData.length/10,data:bodyData,
      cockpitBuffer,cockpitCount:cockpitArray.length/10,glassBuffer,glassCount:glassArray.length/10,
      atlasBuffer,atlasCount:atlasData.length/5,atlasData};
    carBuffers.set(key,result);
    return result;
  }

  function vehicleMakerKey(value){
    const maker=String(typeof value==='string'?value:(value?.manufacturer||'')).toLowerCase();
    const model=String(typeof value==='string'?'':(value?.model||'')).toLowerCase();
    if(maker.includes('honda')||model.includes('civic'))return 'honda';
    if(maker.includes('nissan')||model.includes('nissan')||model.includes('z nismo'))return 'nissan';
    if(maker.includes('toyota')||model.includes('supra'))return 'toyota';
    return '';
  }
  function openVehicleModelDb(){
    if(vehicleModelDbPromise)return vehicleModelDbPromise;
    vehicleModelDbPromise=new Promise((resolve,reject)=>{
      if(!window.indexedDB){reject(new Error('このブラウザでは車体モデルの端末保存に対応していません'));return;}
      const request=window.indexedDB.open('gt500-vehicle-model-library',1);
      request.onupgradeneeded=()=>{
        const db=request.result;
        if(!db.objectStoreNames.contains('models'))db.createObjectStore('models',{keyPath:'maker'});
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error('車体モデル保存領域を開けません'));
    });
    return vehicleModelDbPromise;
  }
  function readVehicleModelRecord(maker){
    return openVehicleModelDb().then(db=>new Promise((resolve,reject)=>{
      const tx=db.transaction('models','readonly'),request=tx.objectStore('models').get(maker);
      request.onsuccess=()=>resolve(request.result||null);
      request.onerror=()=>reject(request.error||new Error('保存済み車体モデルを読み込めません'));
    }));
  }
  function writeVehicleModelRecord(record){
    return openVehicleModelDb().then(db=>new Promise((resolve,reject)=>{
      const tx=db.transaction('models','readwrite');
      tx.objectStore('models').put(record);
      tx.oncomplete=()=>resolve(true);
      tx.onerror=()=>reject(tx.error||new Error('車体モデルを端末に保存できません'));
      tx.onabort=()=>reject(tx.error||new Error('車体モデル保存が中断されました'));
    }));
  }
  function buildVehicleDistanceLod(interleaved,indices){
    const sourceVertexCount=Math.floor(interleaved.length/10);
    if(sourceVertexCount<6000||indices.length<9000||sourceVertexCount>250000)return null;
    let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
    for(let i=0;i<interleaved.length;i+=10){
      const x=interleaved[i],y=interleaved[i+1],z=interleaved[i+2];
      minX=Math.min(minX,x);minY=Math.min(minY,y);minZ=Math.min(minZ,z);
      maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);maxZ=Math.max(maxZ,z);
    }
    const span=Math.max(maxX-minX,maxY-minY,maxZ-minZ);
    if(!Number.isFinite(span)||span<.1)return null;
    let best=null,bestError=Infinity;
    // The coarse mesh is built only when a GLB is imported or restored, never in the render loop.
    // Position cells merge sub-centimetre details; normal/material buckets preserve hard edges and glass.
    for(const factor of [.0056,.0070,.0085,.0100]){
      const cell=Math.max(.004,span*factor),inverse=1/cell;
      const remap=new Uint32Array(sourceVertexCount),counts=new Uint32Array(sourceVertexCount);
      const sums=new Float32Array(sourceVertexCount*10),buckets=new Map();
      let uniqueCount=0;
      for(let vertex=0;vertex<sourceVertexCount;vertex++){
        const src=vertex*10,nx=Math.round(interleaved[src+3]*3),ny=Math.round(interleaved[src+4]*3),
          nz=Math.round(interleaved[src+5]*3),material=Math.round(interleaved[src+9]*4);
        const key=Math.round(interleaved[src]*inverse)+','+Math.round(interleaved[src+1]*inverse)+','
          +Math.round(interleaved[src+2]*inverse)+','+nx+','+ny+','+nz+','+material;
        let target=buckets.get(key);
        if(target===undefined){target=uniqueCount++;buckets.set(key,target);}
        remap[vertex]=target;counts[target]++;
        const dst=target*10;
        for(let channel=0;channel<10;channel++)sums[dst+channel]+=interleaved[src+channel];
      }
      if(uniqueCount>=sourceVertexCount*.995)continue;
      const compactVertices=new Float32Array(uniqueCount*10);
      for(let vertex=0;vertex<uniqueCount;vertex++){
        const dst=vertex*10,count=Math.max(1,counts[vertex]);
        for(let channel=0;channel<10;channel++)compactVertices[dst+channel]=sums[dst+channel]/count;
        const nx=compactVertices[dst+3],ny=compactVertices[dst+4],nz=compactVertices[dst+5];
        const normalLength=Math.hypot(nx,ny,nz)||1;
        compactVertices[dst+3]=nx/normalLength;
        compactVertices[dst+4]=ny/normalLength;
        compactVertices[dst+5]=nz/normalLength;
      }
      const compactIndices=new Uint32Array(indices.length);
      let indexCount=0;
      for(let i=0;i<indices.length;i+=3){
        const a=remap[indices[i]],b=remap[indices[i+1]],c=remap[indices[i+2]];
        if(a===b||b===c||c===a)continue;
        compactIndices[indexCount++]=a;
        compactIndices[indexCount++]=b;
        compactIndices[indexCount++]=c;
      }
      const ratio=indexCount/indices.length;
      if(ratio<.70)break;
      if(ratio<=.92){
        const error=Math.abs(ratio-.82);
        if(error<bestError){
          bestError=error;
          const usedIndices=compactIndices.slice(0,indexCount);
          const packedIndices=uniqueCount<=65535?new Uint16Array(usedIndices):usedIndices;
          best={interleaved:compactVertices,indices:packedIndices,vertexCount:uniqueCount,
            indexCount:indexCount,triangleCount:indexCount/3,reduction:1-ratio,
            indexType:packedIndices instanceof Uint16Array?'uint16':'uint32'};
        }
      }
    }
    return best;
  }
  function parseGlbVehicle(arrayBuffer,maker,fileName='vehicle.glb'){
    const view=new DataView(arrayBuffer);
    if(view.byteLength<28||view.getUint32(0,true)!==0x46546c67)throw new Error('GLBファイルではありません');
    if(view.getUint32(4,true)!==2)throw new Error('GLB 2.0形式のみ読み込めます');
    const jsonLength=view.getUint32(12,true),jsonType=view.getUint32(16,true);
    if(jsonType!==0x4e4f534a||20+jsonLength+8>view.byteLength)throw new Error('GLBのJSONチャンクが不正です');
    const json=JSON.parse(new TextDecoder().decode(new Uint8Array(arrayBuffer,20,jsonLength)).trim());
    let chunkOffset=20+jsonLength,binBytes=null;
    while(chunkOffset+8<=view.byteLength){
      const length=view.getUint32(chunkOffset,true),type=view.getUint32(chunkOffset+4,true);
      chunkOffset+=8;
      if(chunkOffset+length>view.byteLength)throw new Error('GLBバイナリチャンクの範囲が不正です');
      if(type===0x004e4942){binBytes=new Uint8Array(arrayBuffer,chunkOffset,length);break;}
      chunkOffset+=length;
    }
    if(!binBytes)throw new Error('GLB内に頂点データがありません');
    const primitive=json.meshes?.[0]?.primitives?.[0];
    if(!primitive?.attributes?.POSITION||!primitive?.attributes?.NORMAL||primitive.indices===undefined)
      throw new Error('POSITION／NORMAL／indicesを持つ単一メッシュが必要です');
    const readAccessor=(index,expectedType)=>{
      const accessor=json.accessors?.[index],bufferView=json.bufferViews?.[accessor?.bufferView];
      if(!accessor||!bufferView||accessor.type!==expectedType||bufferView.buffer!==0)throw new Error('GLBアクセサー構造に対応していません');
      const componentBytes=accessor.componentType===5126||accessor.componentType===5125?4
        :accessor.componentType===5123||accessor.componentType===5122?2
        :accessor.componentType===5121||accessor.componentType===5120?1:0;
      if(!componentBytes)throw new Error('GLBの頂点形式に対応していません');
      const components=expectedType==='SCALAR'?1:expectedType==='VEC3'?3:0;
      if(!components)throw new Error('GLBの頂点属性形式に対応していません');
      const stride=bufferView.byteStride||componentBytes*components;
      const base=(bufferView.byteOffset||0)+(accessor.byteOffset||0);
      const typeMap={5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5122:Int16Array,5121:Uint8Array,5120:Int8Array};
      const values=new (accessor.normalized?Float32Array:typeMap[accessor.componentType])(accessor.count*components);
      const dataView=new DataView(binBytes.buffer,binBytes.byteOffset,binBytes.byteLength);
      for(let i=0;i<accessor.count;i++)for(let c=0;c<components;c++){
        const offset=base+i*stride+c*componentBytes;
        if(offset<0||offset+componentBytes>binBytes.byteLength)throw new Error('GLB頂点データがファイル範囲外です');
        const at=offset;
        const component=accessor.componentType;
        let value=component===5126?dataView.getFloat32(at,true)
          :component===5125?dataView.getUint32(at,true)
          :component===5123?dataView.getUint16(at,true)
          :component===5122?dataView.getInt16(at,true)
          :component===5121?dataView.getUint8(at):dataView.getInt8(at);
        if(accessor.normalized){
          if(component===5120)value=Math.max(-1,value/127);
          else if(component===5121)value/=255;
          else if(component===5122)value=Math.max(-1,value/32767);
          else if(component===5123)value/=65535;
        }
        values[i*components+c]=value;
      }
      return values;
    };
    const positionAccessor=json.accessors?.[primitive.attributes.POSITION];
    const positions=readAccessor(primitive.attributes.POSITION,'VEC3');
    // Bundled positions are normalized 16-bit values; restore their source range
    // before applying the same scaling used by the original user-imported GLBs.
    const decodeMin=positionAccessor?.extras?.decodeMin,decodeMax=positionAccessor?.extras?.decodeMax;
    if(Array.isArray(decodeMin)&&Array.isArray(decodeMax)&&decodeMin.length===3&&decodeMax.length===3){
      for(let i=0;i<positions.length;i++)positions[i]=decodeMin[i%3]+positions[i]*(decodeMax[i%3]-decodeMin[i%3]);
    }
    const normals=readAccessor(primitive.attributes.NORMAL,'VEC3');
    const rawIndices=readAccessor(primitive.indices,'SCALAR');
    if(positions.length!==normals.length||positions.length%3||rawIndices.length%3)throw new Error('GLB頂点数または三角形数が一致しません');
    const vertexCount=positions.length/3;
    if(vertexCount>1000000||rawIndices.length>6000000)throw new Error('GLBのメッシュが大きすぎます');
    let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
    for(let i=0;i<positions.length;i+=3){
      const x=positions[i],y=positions[i+1],z=positions[i+2];
      if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z))throw new Error('GLBに不正な頂点座標があります');
      minX=Math.min(minX,x);minY=Math.min(minY,y);minZ=Math.min(minZ,z);
      maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);maxZ=Math.max(maxZ,z);
    }
    const scale=4.72/Math.max(0.05,maxZ-minZ),centerX=(minX+maxX)*0.5,centerZ=(minZ+maxZ)*0.5;
    const interleaved=new Float32Array(vertexCount*10);
    for(let i=0;i<vertexCount;i++){
      const src=i*3,dst=i*10;
      const x=(positions[src]-centerX)*scale,y=(positions[src+1]-minY)*scale,z=(positions[src+2]-centerZ)*scale;
      const nx=normals[src],ny=normals[src+1],nz=normals[src+2];
      interleaved[dst]=x;interleaved[dst+1]=y;interleaved[dst+2]=z;
      interleaved[dst+3]=nx;interleaved[dst+4]=ny;interleaved[dst+5]=nz;
      const sideGlass=Math.abs(nx)>0.42&&y>0.88&&z>-0.84&&z<0.84;
      const frontGlass=nz>0.55&&y>0.86&&z>0.78;
      const rearGlass=nz< -0.55&&y>0.84&&z< -0.62;
      const glass=sideGlass||frontGlass||rearGlass;
      interleaved[dst+6]=glass?0.035:1.0;
      interleaved[dst+7]=glass?0.105:1.0;
      interleaved[dst+8]=glass?0.145:1.0;
      interleaved[dst+9]=glass?0.0:1.0;
    }
    // The source GLBs already store indices as Uint32Array. Reuse that
    // buffer on mobile/large meshes instead of allocating another ~5 MB copy.
    const indices=vertexCount<=65535
      ?(rawIndices instanceof Uint16Array?rawIndices:new Uint16Array(rawIndices))
      :(rawIndices instanceof Uint32Array?rawIndices:new Uint32Array(rawIndices));
    for(let i=0;i<indices.length;i++)if(indices[i]>=vertexCount)throw new Error('GLBインデックスが頂点範囲を超えています');
    // Mobile browsers have a much tighter JS/GPU memory budget. Building the
    // optional distance mesh uses large temporary Maps and typed arrays; keep
    // the full-resolution GLB body and skip only that optional derived mesh.
    const mobileVehicleRuntime=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
      ||((navigator.maxTouchPoints||0)>1&&Math.min(screen.width||0,screen.height||0)<900);
    const distanceLod=mobileVehicleRuntime?null:buildVehicleDistanceLod(interleaved,indices);
    return {maker,fileName,interleaved,indices,vertexCount,indexCount:indices.length,
      triangleCount:indices.length/3,indexType:indices instanceof Uint16Array?'uint16':'uint32',
      lodInterleaved:distanceLod?.interleaved||null,lodIndices:distanceLod?.indices||null,
      lodVertexCount:distanceLod?.vertexCount||0,lodIndexCount:distanceLod?.indexCount||0,
      lodTriangleCount:distanceLod?.triangleCount||0,lodReduction:distanceLod?.reduction||0,
      lodIndexType:distanceLod?.indexType||null,scale,
      bounds:{width:(maxX-minX)*scale,height:(maxY-minY)*scale,length:(maxZ-minZ)*scale}};
  }
  function uploadImportedVehicleMesh(model){
    if(!gl||gl.isContextLost?.())return false;
    const needsUint32=model.indices instanceof Uint32Array
      ||model.lodIndices instanceof Uint32Array;
    const webgl2=typeof WebGL2RenderingContext!=='undefined'&&gl instanceof WebGL2RenderingContext;
    if(needsUint32&&!webgl2&&!uintElementIndices)uintElementIndices=gl.getExtension('OES_element_index_uint');
    if(needsUint32&&!webgl2&&!uintElementIndices)throw new Error('このGPUのWebGLでは32bitインデックス描画が利用できません');
    const old=importedVehicleMeshes.get(model.maker);
    if(old){
      if(old.buffer)gl.deleteBuffer(old.buffer);if(old.indexBuffer)gl.deleteBuffer(old.indexBuffer);
      if(old.lodBuffer)gl.deleteBuffer(old.lodBuffer);if(old.lodIndexBuffer)gl.deleteBuffer(old.lodIndexBuffer);
    }
    const buffer=gl.createBuffer(),indexBuffer=gl.createBuffer();
    if(!buffer||!indexBuffer)throw new Error('GPUに車体メッシュ用バッファを確保できません');
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,model.interleaved,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,model.indices,gl.STATIC_DRAW);
    let lodBuffer=null,lodIndexBuffer=null;
    if(model.lodInterleaved?.length&&model.lodIndices?.length){
      const vertexBuffer=gl.createBuffer(),elementBuffer=gl.createBuffer();
      if(vertexBuffer&&elementBuffer){
        gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer);gl.bufferData(gl.ARRAY_BUFFER,model.lodInterleaved,gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elementBuffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,model.lodIndices,gl.STATIC_DRAW);
        lodBuffer=vertexBuffer;lodIndexBuffer=elementBuffer;
      }else{
        if(vertexBuffer)gl.deleteBuffer(vertexBuffer);if(elementBuffer)gl.deleteBuffer(elementBuffer);
      }
    }
    importedVehicleMeshes.set(model.maker,{...model,buffer,indexBuffer,lodBuffer,lodIndexBuffer,glbVehicle:true});
    return true;
  }
  async function importVehicleModel(file,maker){
    const key=vehicleMakerKey(maker);
    if(!key)throw new Error('Honda Civic・Toyota Supra・Nissan Z のいずれかを指定してください');
    if(!file||typeof file.arrayBuffer!=='function')throw new Error('読み込むGLBファイルを選択してください');
    if(file.size>50000000)throw new Error('GLBは50MB以下のファイルを選択してください');
    const bytes=await file.arrayBuffer();
    const model=parseGlbVehicle(bytes,key,file.name||key+'.glb');
    await writeVehicleModelRecord({maker:key,fileName:model.fileName,arrayBuffer:bytes,
      updatedAt:Date.now(),source:'user'});
    importedVehicleModels.set(key,model);
    if(gl&&!gl.isContextLost?.())uploadImportedVehicleMesh(model);
    invalidateVehicleImpostorsForMaker(key);
    let sharedInstalled=false,sharedAlreadyExists=false,sharedError='';
    try{
      const response=await fetch('./api/vehicle-models/'+key,{
        method:'PUT',credentials:'same-origin',cache:'no-store',
        headers:{'Content-Type':'model/gltf-binary'},body:bytes
      });
      if(response.status===201){sharedInstalled=true;sharedVehicleModels.add(key);}
      else if(response.status===409){sharedAlreadyExists=true;sharedVehicleModels.add(key);}
      else{
        const detail=await response.json().catch(()=>null);
        sharedError=detail?.message||detail?.error||('HTTP '+response.status);
        console.warn('Shared '+key+' vehicle model was not installed:',sharedError);
      }
    }catch(error){
      sharedError=error?.message||String(error);
      console.warn('Shared '+key+' vehicle model upload unavailable:',error);
    }
    window.dispatchEvent(new CustomEvent('gt500-vehicle-models-ready',{detail:getVehicleModelStatus()}));
    return {maker:key,fileName:model.fileName,vertexCount:model.vertexCount,triangleCount:model.triangleCount,
      bounds:model.bounds,savedLocally:true,sharedInstalled,sharedAlreadyExists,sharedError};
  }
  const bundledVehicleModels=new Set();
  async function restoreVehicleModels(){
    if(vehicleRestorePromise)return vehicleRestorePromise;
    vehicleRestorePromise=(async()=>{
      // Do not read all three ~10 MB GLBs into memory at once. Mobile
      // browsers can otherwise hold 30 MB of IndexedDB ArrayBuffers in addition
      // to decoded vertex arrays and GPU buffers during startup.
      let browserStorageAvailable=true;
      try{await openVehicleModelDb();}
      catch(error){
        browserStorageAvailable=false;
        console.warn('Browser model storage unavailable; shared GT500 models will be loaded in memory:',error);
      }
      try{
        const manifestResponse=await fetch('./api/vehicle-models',{credentials:'same-origin',cache:'no-store'});
        if(manifestResponse.ok){
          const manifest=await manifestResponse.json();
          // Refresh, rather than only add, so a free-server restart that cleared
          // /tmp also clears stale "shared" flags from this still-open browser tab.
          sharedVehicleModels.clear();bundledVehicleModels.clear();
          for(const entry of manifest.models||[])if(VEHICLE_MODEL_MAKERS.includes(entry.maker)&&entry.available){
            if(entry.source==='bundled')bundledVehicleModels.add(entry.maker);else sharedVehicleModels.add(entry.maker);
          }
        }
      }catch(error){console.warn('Shared GT500 vehicle library is not reachable:',error);}
      for(const maker of VEHICLE_MODEL_MAKERS){
        let model=importedVehicleModels.get(maker)||null;
        let localRecord=null;
        if(browserStorageAvailable){
          try{localRecord=await readVehicleModelRecord(maker);}
          catch(error){console.warn('Saved '+maker+' GLB record could not be read:',error);}
        }
        if(!model&&localRecord?.arrayBuffer){
          try{model=parseGlbVehicle(localRecord.arrayBuffer,maker,localRecord.fileName||maker+'.glb');}
          catch(error){console.warn('Saved '+maker+' GLB was invalid; the shared game model will be tried:',error);}
        }
        // Render's free instance may restart and lose its temporary /tmp model
        // library. Re-publish a valid browser-cached GLB so the next participant can
        // download it from this active server instance without a paid persistent disk.
        if(model&&localRecord?.arrayBuffer&&!sharedVehicleModels.has(maker)){
          try{
            const response=await fetch('./api/vehicle-models/'+maker,{
              method:'PUT',credentials:'same-origin',cache:'no-store',
              headers:{'Content-Type':'model/gltf-binary'},body:localRecord.arrayBuffer
            });
            if(response.status===201||response.status===409){
              sharedVehicleModels.add(maker);
            }else{
              const detail=await response.json().catch(()=>null);
              console.warn('Locally saved '+maker+' GLB could not be re-shared:',detail?.message||detail?.error||('HTTP '+response.status));
            }
          }catch(error){
            console.warn('Locally saved '+maker+' GLB re-share unavailable:',error);
          }
        }
        if(!model){
          try{
            const response=await fetch('./assets/vehicles/'+maker+'.glb',{credentials:'same-origin',cache:'force-cache'});
            if(response.ok){
              const bytes=await response.arrayBuffer();
              model=parseGlbVehicle(bytes,maker,maker+' standard GT500 3D model.glb');
              importedVehicleModels.set(maker,model);bundledVehicleModels.add(maker);
              try{
                await writeVehicleModelRecord({maker,fileName:model.fileName,arrayBuffer:bytes,
                  updatedAt:Date.now(),source:'bundled'});
              }catch(error){console.warn('Bundled '+maker+' model loaded but could not be cached locally:',error);}
            }
          }catch(error){console.warn('Bundled '+maker+' vehicle model is not available:',error);}
        }
        // Try the shared endpoint even if the manifest request failed. On mobile,
        // a transient manifest failure must not prevent a valid model download.
        if(!model){
          try{
            const response=await fetch('./api/vehicle-models/'+maker,{credentials:'same-origin',cache:'force-cache'});
            if(!response.ok)throw new Error('HTTP '+response.status);
            if(response.headers.get('X-GT500-Model-Source')==='bundled')bundledVehicleModels.add(maker);
            else sharedVehicleModels.add(maker);
            const bytes=await response.arrayBuffer();
            model=parseGlbVehicle(bytes,maker,maker+' shared GT500 3D model.glb');
            importedVehicleModels.set(maker,model);
            try{
              await writeVehicleModelRecord({maker,fileName:model.fileName,arrayBuffer:bytes,
                updatedAt:Date.now(),source:'shared'});
            }catch(error){console.warn('Shared '+maker+' model loaded but could not be cached locally:',error);}
          }catch(error){
            console.warn('Shared '+maker+' 3D model could not be loaded:',error);
            model=null;
          }
        }
        if(model){
          importedVehicleModels.set(maker,model);
          if(gl&&!gl.isContextLost?.()&&!importedVehicleMeshes.get(maker)?.glbVehicle){
            try{uploadImportedVehicleMesh(model);}
            catch(error){
              console.warn('Saved '+maker+' GLB could not be uploaded; no simplified body will be substituted:',error);
              importedVehicleModels.delete(maker);
              const oldMesh=importedVehicleMeshes.get(maker);
              if(oldMesh?.buffer)gl.deleteBuffer(oldMesh.buffer);
              if(oldMesh?.indexBuffer)gl.deleteBuffer(oldMesh.indexBuffer);
              importedVehicleMeshes.delete(maker);
            }
          }
        }else{
          importedVehicleModels.delete(maker);
          const oldMesh=importedVehicleMeshes.get(maker);
          if(oldMesh&&!oldMesh.glbVehicle){
            importedVehicleMeshes.delete(maker);
          }
        }
        window.dispatchEvent(new CustomEvent('gt500-vehicle-models-ready',{detail:getVehicleModelStatus()}));
      }
      return getVehicleModelStatus();
    })().finally(()=>{vehicleRestorePromise=null;});
    return vehicleRestorePromise;
  }
  function getVehicleModelStatus(){
    return ['honda','toyota','nissan'].map(maker=>{
      const model=importedVehicleModels.get(maker)||importedVehicleMeshes.get(maker);
      const mesh=importedVehicleMeshes.get(maker);
      const uploaded=!!mesh?.glbVehicle;
      return {maker,loaded:!!model&&!model.procedural,uploaded,glb:!!mesh?.glbVehicle,shared:sharedVehicleModels.has(maker),
        bundled:bundledVehicleModels.has(maker),builtIn:false,
        fileName:model?.fileName||'',vertexCount:model?.vertexCount||0,triangleCount:model?.triangleCount||0};
    });
  }
  function getImportedVehicleMesh(car){return importedVehicleMeshes.get(vehicleMakerKey(car))||null;}
  function importedBodyColor(car){
    const no=String(car?.no||'');
    const nissan={'3':'#087c70','12':'#0752ad','23':'#c51d2b','24':'#08458f'};
    const honda={'8':'#f04a16','16':'#0751b8','17':'#76172d','64':'#f4f3ee','100':'#c4cbd0'};
    const maker=vehicleMakerKey(car);
    return maker==='nissan'?(nissan[no]||car.color):maker==='honda'?(honda[no]||car.color):(car.color||'#dedede');
  }
  function rectFromSvg(x0,y0,x1,y1,width,height){return [x0/width,1-y0/height,x1/width,1-y1/height];}
  function importedLiveryConfig(car){
    const no=String(car?.no||''),maker=vehicleMakerKey(car),cacheKey=maker+':'+no;
    const cached=liveryConfigCache.get(cacheKey);if(cached)return cached;
    const zero=[0,0,0,0];let type=0,lower=zero,upper=zero,hood=zero,roof=zero,deck=zero,front=zero,rear=zero;
    if(maker==='toyota'&&SUPRA_LIVERY_NUMBERS.has(no)){
      // Each Supra team has its own complete SVG, so the same panel layout is
      // deliberately reused while the texture itself is selected by entry number.
      type=3;
      lower=rectFromSvg(12,24,1012,216,1024,1200);upper=lower;
      hood=rectFromSvg(20,270,660,568,1024,1200);
      roof=rectFromSvg(730,270,1004,568,1024,1200);
      deck=rectFromSvg(18,1016,1006,1192,1024,1200);
      front=rectFromSvg(20,630,480,984,1024,1200);
      rear=rectFromSvg(530,630,1004,984,1024,1200);
    }else if(maker==='nissan'){
      // The NISSAN atlas stores the side-band UVs in a single left-hand column.
      // The bonnet/roof/deck/front/rear panels are in a separate 2x2 team grid.
      const team={
        '3': {panelX:0,panelY:0,upperY:1216,lowerY:1856},
        '12':{panelX:600,panelY:0,upperY:1376,lowerY:2016},
        '23':{panelX:0,panelY:448,upperY:1536,lowerY:2176},
        '24':{panelX:600,panelY:448,upperY:1696,lowerY:2336}
      }[no];
      if(team){
        type=1;
        const sideX=0,panelX=team.panelX,panelY=team.panelY;
        lower=rectFromSvg(sideX,team.lowerY,sideX+600,team.lowerY+160,1200,2496);
        upper=rectFromSvg(sideX,team.upperY,sideX+600,team.upperY+160,1200,2496);
        hood=rectFromSvg(panelX+15,panelY+232,panelX+245,panelY+375,1200,2496);
        roof=rectFromSvg(panelX+270,panelY+232,panelX+424,panelY+375,1200,2496);
        deck=rectFromSvg(panelX+436,panelY+232,panelX+586,panelY+375,1200,2496);
        front=rectFromSvg(panelX+15,panelY+393,panelX+245,panelY+425,1200,2496);
        rear=rectFromSvg(panelX+263,panelY+378,panelX+585,panelY+440,1200,2496);
      }
    }else if(maker==='honda'){
      // All five Civic teams occupy explicit, non-overlapping 600x448 atlas cells.
      const team={
        '8': {x:0,y:0},
        '16':{x:0,y:896},
        '17':{x:600,y:0},
        '64':{x:0,y:448},
        '100':{x:600,y:448}
      }[no];
      if(team){
        type=2;
        const {x:teamX,y:teamY}=team;
        lower=rectFromSvg(teamX,teamY,teamX+600,teamY+160,1200,1344);upper=lower;
        hood=rectFromSvg(teamX+15,teamY+214,teamX+245,teamY+372,1200,1344);
        roof=rectFromSvg(teamX+265,teamY+214,teamX+420,teamY+372,1200,1344);
        deck=rectFromSvg(teamX+435,teamY+214,teamX+585,teamY+372,1200,1344);
        front=rectFromSvg(teamX+15,teamY+382,teamX+245,teamY+432,1200,1344);
        rear=rectFromSvg(teamX+263,teamY+382,teamX+585,teamY+432,1200,1344);
      }
    }
    const config={type,lower,upper,hood,roof,deck,front,rear,teamNo:no};
    liveryConfigCache.set(cacheKey,config);
    return config;
  }
  function setUniformRect(location,rect){
    if(location)gl.uniform4f(location,rect[0],rect[1],rect[2],rect[3]);
  }
  function drawImportedVehicleBody(mesh,car,position,yaw,highDetail=true,lateralG=0,longitudinalAccel=0,bodyLod=false){
    gl.useProgram(program);
    gl.uniform1f(loc.vehicleGeneratedPBR,0);
    const useDistanceLod=!!bodyLod&&!!mesh.lodBuffer&&!!mesh.lodIndexBuffer;
    bindInterleaved(useDistanceLod?mesh.lodBuffer:mesh.buffer,40,gl.FLOAT,false,24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,useDistanceLod?mesh.lodIndexBuffer:mesh.indexBuffer);
    gl.uniformMatrix4fv(loc.model,false,vehicleBodyMatrix(position,yaw,lateralG,longitudinalAccel));
    gl.uniform4fv(loc.glbBaseColor,parseHex(importedBodyColor(car)));
    gl.uniform1f(loc.glbPaint,1);
    gl.uniform1f(loc.glbHighDetail,highDetail?1:0);
    gl.uniform1f(loc.glbWheelMask,1);
    const texture=ensureLiveryTexture(car),livery=importedLiveryConfig(car);
    gl.uniform1f(loc.vehicleLiveryEnabled,texture?1:0);
    gl.uniform1f(loc.vehicleLiveryType,livery.type);
    setUniformRect(loc.vehicleSideLowerRect,livery.lower);
    setUniformRect(loc.vehicleSideUpperRect,livery.upper);
    setUniformRect(loc.vehicleHoodRect,livery.hood);
    setUniformRect(loc.vehicleRoofRect,livery.roof);
    setUniformRect(loc.vehicleDeckRect,livery.deck);
    setUniformRect(loc.vehicleFrontRect,livery.front);
    setUniformRect(loc.vehicleRearRect,livery.rear);
    if(texture){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(loc.vehicleLivery,0);}
    const drawIndexCount=useDistanceLod?mesh.lodIndexCount:mesh.indexCount;
    const drawIndexType=(useDistanceLod?mesh.lodIndexType:mesh.indexType)==='uint16'
      ?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT;
    gl.drawElements(gl.TRIANGLES,drawIndexCount,drawIndexType,0);
    gl.uniform1f(loc.glbWheelMask,0);
    gl.uniform1f(loc.glbPaint,0);
    gl.uniform1f(loc.glbHighDetail,1);
    gl.uniform1f(loc.vehicleLiveryEnabled,0);
  }
  // Native game data provides a three-shape GT500 baseline even on a first visit
  // where no optional user GLB has been imported. Team-specific paint and sponsor
  // artwork are still applied from the same per-entry vehicle data.
  function drawVehicleBody(mesh,car,position,yaw,highDetail=true,lateralG=0,longitudinalAccel=0,bodyLod=false){
    if(!mesh?.glbVehicle||!mesh.buffer||!mesh.indexBuffer)
      throw new Error('GLB標準3D車体が登録されていません：'+(car?.manufacturer||car?.model||'unknown'));
    drawImportedVehicleBody(mesh,car,position,yaw,highDetail,lateralG,longitudinalAccel,bodyLod);
  }
  function drawImportedVehicleWheels(car,position,yaw,spin=0,steer=0,detailed=true){
    const cosYaw=Math.cos(yaw),sinYaw=Math.sin(yaw);
    const instanceAttrs=[loc.instance0,loc.instance1,loc.instance2,loc.instance3];
    const canInstance=!!vehicleInstancing&&!!vehicleInstanceBuffer
      &&instanceAttrs.every(attribute=>Number.isInteger(attribute)&&attribute>=0)
      &&loc.vehicleInstanced!==null;
    if(!canInstance){
      for(const wx of [-.77,.77])for(const wz of [-1.40,1.40]){
        const front=wz>0,wheel=getWheelBuffer(car,front,detailed);
        bindInterleaved(wheel.buffer,40,gl.FLOAT,false,24);
        gl.uniformMatrix4fv(loc.model,false,wheelModelMatrix(position[0]+wx*cosYaw+wz*sinYaw,position[1]+.36,position[2]-wx*sinYaw+wz*cosYaw,yaw+(front?steer:0),spin));
        gl.drawArrays(gl.TRIANGLES,0,wheel.count);
      }
      return;
    }
    // Four wheel transforms are uploaded together. Each axle is drawn with two
    // instances, cutting wheel draw calls from four to two per visible vehicle.
    let matrixOffset=0;
    for(const front of [true,false]){
      const wz=front?1.40:-1.40;
      for(const wx of [-.77,.77]){
        const matrix=wheelModelMatrix(position[0]+wx*cosYaw+wz*sinYaw,position[1]+.36,position[2]-wx*sinYaw+wz*cosYaw,yaw+(front?steer:0),spin);
        VEHICLE_WHEEL_INSTANCE_DATA.set(matrix,matrixOffset);
        matrixOffset+=16;
      }
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,vehicleInstanceBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,VEHICLE_WHEEL_INSTANCE_DATA);
    gl.uniform1f(loc.vehicleInstanced,1);
    gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
    for(let axle=0;axle<2;axle++){
      const front=axle===0,wheel=getWheelBuffer(car,front,detailed);
      bindInterleaved(wheel.buffer,40,gl.FLOAT,false,24);
      gl.bindBuffer(gl.ARRAY_BUFFER,vehicleInstanceBuffer);
      const baseOffset=axle*128;
      for(let column=0;column<4;column++){
        const attribute=instanceAttrs[column];
        gl.enableVertexAttribArray(attribute);
        gl.vertexAttribPointer(attribute,4,gl.FLOAT,false,64,baseOffset+column*16);
        vehicleInstancing.vertexAttribDivisorANGLE(attribute,1);
      }
      vehicleInstancing.drawArraysInstancedANGLE(gl.TRIANGLES,0,wheel.count,2);
    }
    for(const attribute of instanceAttrs){
      vehicleInstancing.vertexAttribDivisorANGLE(attribute,0);
      gl.disableVertexAttribArray(attribute);
    }
    gl.uniform1f(loc.vehicleInstanced,0);
  }

  function getCarBuffer(car) {
    const key=car.id+'|'+car.manufacturer+'|'+car.model+'|'+car.color+'|'+car.accent+'|'+car.secondary+'|'+car.tertiary+'|'+car.logo+'|'+car.sponsor+'|'+(car.logoColor||'')+'|'+(car.tireCode||'');if(carBuffers.has(key))return carBuffers.get(key);
    const isAtlasSupra=(String(car.manufacturer||'').toLowerCase()==='toyota'||String(car.model||'').toLowerCase().includes('supra'))
      &&SUPRA_LIVERY_NUMBERS.has(String(car.no||''));
    if(isAtlasSupra)return buildSupraAtlasCarBuffer(car,key);
    // Nissan Z GT500 entries use their own team's dominant paint color as the
    // actual body undercoat, not just as a decal texture.
    const maker=String(car.manufacturer||'').toLowerCase();
    const model=String(car.model||'').toLowerCase();
    const isToyota=maker==='toyota'||model.includes('supra');
    const isNissan=maker==='nissan'||model.includes('nissan')||model.includes('z nismo');
    const isHonda=maker==='honda'||model.includes('civic');
    const isArta=isHonda&&String(car.no||'')==='8';
    const nissanTeamBodyColors={'3':'#087c70','12':'#0752ad','23':'#c51d2b','24':'#08458f'};
    const nissanTeamBodyColor=nissanTeamBodyColors[String(car.no||'')];
    const useNissanTeamBody=isNissan&&NISSAN_Z_LIVERY_NUMBERS.has(String(car.no||''));
    const hondaTeamBodyColors={'8':'#f04a16','16':'#0751b8','17':'#76172d','64':'#f4f3ee','100':'#c4cbd0'};
    const hondaTeamBodyColor=hondaTeamBodyColors[String(car.no||'')];
    const useHondaTeamBody=isHonda&&HONDA_CIVIC_LIVERY_NUMBERS.has(String(car.no||''));
    const bodyColor=useNissanTeamBody?(nissanTeamBodyColor||car.color)
      :useHondaTeamBody?(hondaTeamBodyColor||car.color):car.color;
    const data=[],body=parseHex(bodyColor),
      accent=parseHex(car.accent),secondary=parseHex(car.secondary||'#20262d'),
      tertiary=parseHex(car.tertiary||'#aeb8bd');
    const dark=parseHex('#10161c'),glass=parseHex('#132633'),light=parseHex('#dce8e8'),tail=parseHex('#e4313c');
    // Low, wide multi-section shell: tapered nose, swollen wheel arches and cut-off diffuser.
    const hasImageLivery=(isToyota&&SUPRA_LIVERY_NUMBERS.has(String(car.no||'')))
      ||(isNissan&&NISSAN_Z_LIVERY_NUMBERS.has(String(car.no||'')))
      ||(isHonda&&HONDA_CIVIC_LIVERY_NUMBERS.has(String(car.no||'')));
    // Three genuinely different GT silhouettes: the Z's long bonnet/short deck,
    // Civic's long-roof hatchback mass, and Supra's compact two-seat fastback.
    const bodySections=isArta ? [
      // ARTA #8: slightly broader wheel shoulders, squarer front and fuller rear haunches.
      {z:2.46,w:1.72,tw:1.34,bottom:.14,shoulder:.66,top:.82},
      {z:2.08,w:1.82,tw:1.42,bottom:.14,shoulder:.76,top:.94},
      {z:1.35,w:2.02,tw:1.38,bottom:.14,shoulder:.87,top:1.07},
      {z:.55,w:2.10,tw:1.49,bottom:.14,shoulder:.90,top:1.10},
      {z:-.72,w:2.13,tw:1.50,bottom:.14,shoulder:.90,top:1.10},
      {z:-1.55,w:2.09,tw:1.44,bottom:.15,shoulder:.87,top:1.06},
      {z:-2.12,w:1.86,tw:1.22,bottom:.16,shoulder:.78,top:.98},
      {z:-2.42,w:1.42,tw:.90,bottom:.16,shoulder:.65,top:.85}
    ] : isHonda ? [
      {z:2.46,w:1.78,tw:1.34,bottom:.14,shoulder:.68,top:.83},
      {z:2.08,w:1.84,tw:1.42,bottom:.14,shoulder:.77,top:.94},
      {z:1.35,w:1.96,tw:1.34,bottom:.14,shoulder:.84,top:1.04},
      {z:.55,w:2.04,tw:1.43,bottom:.14,shoulder:.88,top:1.08},
      {z:-.72,w:2.08,tw:1.46,bottom:.14,shoulder:.88,top:1.08},
      {z:-1.55,w:2.04,tw:1.40,bottom:.15,shoulder:.85,top:1.04},
      {z:-2.12,w:1.82,tw:1.18,bottom:.16,shoulder:.76,top:.96},
      {z:-2.42,w:1.40,tw:.88,bottom:.16,shoulder:.64,top:.84}
    ] : isNissan ? [
      {z:2.50,w:1.70,tw:1.34,bottom:.14,shoulder:.66,top:.79},
      {z:2.08,w:1.78,tw:1.42,bottom:.14,shoulder:.75,top:.93},
      {z:1.38,w:1.91,tw:1.27,bottom:.14,shoulder:.80,top:1.00},
      {z:.48,w:2.00,tw:1.39,bottom:.14,shoulder:.84,top:1.04},
      {z:-.88,w:2.04,tw:1.43,bottom:.14,shoulder:.85,top:1.05},
      {z:-1.68,w:1.94,tw:1.28,bottom:.15,shoulder:.80,top:.99},
      {z:-2.18,w:1.68,tw:1.04,bottom:.16,shoulder:.69,top:.89},
      {z:-2.42,w:1.34,tw:.78,bottom:.16,shoulder:.59,top:.79}
    ] : [
      {z:2.44,w:1.58,tw:.84,bottom:.14,shoulder:.65,top:.84},
      {z:1.98,w:1.78,tw:1.08,bottom:.14,shoulder:.76,top:.94},
      {z:1.28,w:1.94,tw:1.32,bottom:.14,shoulder:.82,top:1.02},
      {z:.42,w:2.02,tw:1.40,bottom:.14,shoulder:.85,top:1.05},
      {z:-.78,w:2.06,tw:1.43,bottom:.14,shoulder:.86,top:1.05},
      {z:-1.58,w:1.95,tw:1.26,bottom:.15,shoulder:.80,top:.98},
      {z:-2.12,w:1.72,tw:1.02,bottom:.16,shoulder:.69,top:.88},
      {z:-2.40,w:1.42,tw:.80,bottom:.16,shoulder:.58,top:.78}
    ];
    // Surface profiles are shared by the paint and sponsor meshes so the livery
    // hugs the sculpted body instead of hovering above a flat plane.
    const bodyProfileAt=z=>{
      const first=bodySections[0],last=bodySections[bodySections.length-1];
      if(z>=first.z)return first;
      if(z<=last.z)return last;
      for(let i=0;i<bodySections.length-1;i++){
        const a=bodySections[i],b=bodySections[i+1];
        if(z<=a.z&&z>=b.z){
          const t=(a.z-z)/(a.z-b.z),mix=key=>a[key]+(b[key]-a[key])*t;
          return {z,w:mix('w'),tw:mix('tw'),bottom:mix('bottom'),shoulder:mix('shoulder'),top:mix('top')};
        }
      }
      return first;
    };
    const sideSkinX=(z,y)=>{
      const p=bodyProfileAt(z),halfWidth=p.w*.5,upperSide=halfWidth*.82;
      const shoulderY=p.shoulder,rollY=shoulderY+(p.top-shoulderY)*.56;
      if(y<=shoulderY)return halfWidth;
      if(y<=rollY){
        const t=Math.max(0,Math.min(1,(y-shoulderY)/Math.max(.001,rollY-shoulderY)));
        return halfWidth+(upperSide-halfWidth)*t;
      }
      const t=Math.max(0,Math.min(1,(y-rollY)/Math.max(.001,p.top-rollY)));
      return upperSide+(p.tw*.5-upperSide)*t;
    };
    const sideTextOnBody=(side,centerY,centerZ,label,scale,color,maxWidth=1.0,surfaceOffset=.024)=>{
      // Project each glyph onto the actual body cross-section, with adjustable
      // height above the paint for the contrasting outline layer.
      vehicleSideText(data,side,centerY,centerZ,label,scale,color,maxWidth,
        (y,z)=>sideSkinX(z,y)+surfaceOffset);
    };
    const frontFaceText=(centerX,centerY,z,label,scale,color,maxWidth=1.4)=>{
      const chars=String(label||'').toUpperCase().replace(/[^A-Z0-9 ]/g,'');
      const cell=scale*.78,fullWidth=chars.length*6*cell-cell;
      if(fullWidth>maxWidth)scale*=maxWidth/fullWidth;
      const unit=scale*.78,width=chars.length*6*unit-unit;
      for(let k=0;k<chars.length;k++){
        const rows=(SIGN_FONT[chars[k]]||"00000/00000/00000/00000/00000/00000/00000").split("/");
        for(let row=0;row<7;row++)for(let col=0;col<5;col++)if(rows[row][col]==="1"){
          const x0=centerX-width/2+(k*6+col)*unit,x1=x0+unit*.90;
          const y0=centerY+(3-row)*unit,y1=y0+unit*.90;
          pushQuad(data,[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],parseHex(color));
        }
      }
    };
    const rearFaceText=(centerX,centerY,z,label,scale,color,maxWidth=1.4)=>{
      const chars=String(label||'').toUpperCase().replace(/[^A-Z0-9 ]/g,'');
      const cell=scale*.78,fullWidth=chars.length*6*cell-cell;
      if(fullWidth>maxWidth)scale*=maxWidth/fullWidth;
      const unit=scale*.78,width=chars.length*6*unit-unit;
      for(let k=0;k<chars.length;k++){
        const rows=(SIGN_FONT[chars[k]]||"00000/00000/00000/00000/00000/00000/00000").split("/");
        for(let row=0;row<7;row++)for(let col=0;col<5;col++)if(rows[row][col]==="1"){
          const x0=centerX-width/2+(k*6+col)*unit,x1=x0+unit*.90;
          const y0=centerY+(3-row)*unit,y1=y0+unit*.90;
          pushQuad(data,[x0,y0,z],[x0,y1,z],[x1,y1,z],[x1,y0,z],parseHex(color));
        }
      }
    };
    // The simplified Civic gets one continuous clean shell so its new team wrap
    // can sit on real body volume instead of floating over the chassis details.
    // Nissan Z image-livery shells retain their team-color base; other cars are unchanged.
    if(isHonda||(!isNissan||hasImageLivery))sectionShell(data,bodySections,body);
    const canopySections=isHonda ? [
      {z:1.02,w:1.20,tw:1.02,bottom:.70,shoulder:.91,top:1.29},
      {z:.42,w:1.30,tw:1.14,bottom:.72,shoulder:.97,top:1.40},
      {z:-.62,w:1.33,tw:1.15,bottom:.72,shoulder:.97,top:1.40},
      {z:-1.38,w:1.27,tw:1.02,bottom:.69,shoulder:.89,top:1.30}
    ] : isNissan ? [
      {z:.92,w:1.08,tw:.70,bottom:.70,shoulder:.82,top:1.04},
      {z:.38,w:1.15,tw:.91,bottom:.72,shoulder:.87,top:1.26},
      {z:-.52,w:1.17,tw:.94,bottom:.71,shoulder:.87,top:1.28},
      {z:-1.23,w:1.28,tw:.96,bottom:.68,shoulder:.81,top:1.06}
    ] : [
      {z:1.00,w:1.08,tw:.72,bottom:.70,shoulder:.81,top:1.08},
      {z:.50,w:1.14,tw:.95,bottom:.72,shoulder:.87,top:1.25},
      {z:-.35,w:1.12,tw:.91,bottom:.71,shoulder:.84,top:1.23},
      {z:-.91,w:1.18,tw:.80,bottom:.68,shoulder:.79,top:.99}
    ];
    sectionShell(data,canopySections,glass);
    // Laminated windscreen width and rake follow each manufacturer's roof profile.
    const windshieldLower=isHonda ? {w:.66,y:1.085,z:1.06} : isNissan ? {w:.50,y:1.035,z:1.015} : {w:.52,y:1.025,z:1.015};
    const windshieldUpper=isHonda ? {w:.62,y:1.375,z:.52} : isNissan ? {w:.45,y:1.225,z:.43} : {w:.43,y:1.205,z:.53};
    pushQuad(data,[-windshieldLower.w,windshieldLower.y,windshieldLower.z],[windshieldLower.w,windshieldLower.y,windshieldLower.z],
      [windshieldUpper.w,windshieldUpper.y,windshieldUpper.z],[-windshieldUpper.w,windshieldUpper.y,windshieldUpper.z],parseHex('#31505e'));
    // Layered laminated-glass reflections and low-profile wiper blades.
    const screenWiperY=windshieldLower.y+.045,screenWiperZ=windshieldLower.z-.13;
    pushQuad(data,[-windshieldLower.w*.80,screenWiperY,screenWiperZ],
      [-windshieldLower.w*.66,screenWiperY,screenWiperZ],
      [-windshieldUpper.w*.88,windshieldUpper.y-.025,windshieldUpper.z+.06],
      [-windshieldUpper.w,windshieldUpper.y-.025,windshieldUpper.z+.06],parseHex('#7893a1'));
    pushQuad(data,[-windshieldLower.w*.48,screenWiperY-.012,screenWiperZ],
      [-windshieldLower.w*.40,screenWiperY-.012,screenWiperZ],
      [-windshieldUpper.w*.58,windshieldUpper.y-.04,windshieldUpper.z+.08],
      [-windshieldUpper.w*.66,windshieldUpper.y-.04,windshieldUpper.z+.08],parseHex('#557383'));
    boxData(data,[0,windshieldLower.y+.02,windshieldLower.z-.045],[windshieldLower.w*1.72,.014,.026],'#111a21');
    const canopySideX=isHonda ? .995 : isNissan ? .875 : .845;
    for(const side of [-1,1]){
      const x=side*canopySideX;
      const frontY=isHonda ? 1.30 : isNissan ? 1.145 : 1.145;
      const rearY=isHonda ? 1.285 : isNissan ? 1.10 : 1.12;
      const frontZ=isHonda ? .52 : isNissan ? .42 : .53;
      const rearZ=isHonda ? -1.34 : isNissan ? -1.23 : -.91;
      if(side>0)pushQuad(data,[x,.91,isHonda ? .98 : isNissan ? .38 : .49],[x,.91,isHonda ? -1.48 : isNissan ? -1.35 : -1.04],[x,rearY,rearZ],[x,frontY,frontZ],parseHex('#294655'));
      else pushQuad(data,[x,.91,isHonda ? -1.48 : isNissan ? -1.35 : -1.04],[x,.91,isHonda ? .98 : isNissan ? .38 : .49],[x,frontY,frontZ],[x,rearY,rearZ],parseHex('#294655'));
    }
    if(isHonda){
      // FL5-inspired upright rear hatch glazing and thick rear pillars: a true hatchback outline.
      pushQuad(data,[-.60,1.315,-1.31],[.60,1.315,-1.31],[.72,.99,-2.12],[-.72,.99,-2.12],parseHex('#233d49'));
      for(const side of [-1,1]){
        pushQuad(data,[side*.62,1.34,-1.22],[side*.68,1.29,-1.22],[side*.82,.94,-2.17],[side*.72,.94,-2.17],parseHex('#263e49'));
        boxData(data,[side*.92,1.20,-1.62],[.09,.12,.42],accent);
      }
      // Long, nearly level hatch roof and integrated roof spoiler leading edge.
      boxData(data,[0,1.415,-.48],[1.92,.045,1.02],car.accent);
    }else if(isNissan){
      // Z fastback: a long, swept rear screen flowing into a short rear deck.
      pushQuad(data,[-.47,1.245,-.48],[.47,1.245,-.48],[.66,.90,-1.95],[-.66,.90,-1.95],parseHex('#233d49'));
      for(const side of [-1,1]){
        pushQuad(data,[side*.49,1.24,-.52],[side*.55,1.19,-.54],[side*.81,.88,-1.95],[side*.68,.88,-1.95],parseHex('#263e49'));
      }
      boxData(data,[0,1.27,-.05],[1.20,.045,.58],car.accent);
    }else{
      // Supra's compact two-seat canopy tapers sharply into its short rear deck.
      pushQuad(data,[-.43,1.20,-.40],[.43,1.20,-.40],[.59,.91,-1.80],[-.59,.91,-1.80],parseHex('#233d49'));
      boxData(data,[0,1.255,-.05],[1.20,.045,.54],car.accent);
      // Characteristic double-bubble roof: two raised, smoothly segmented roof crowns.
      for(const ridgeX of [-.235,.235]){
        for(let segment=0;segment<10;segment++){
          const z0=.43-segment*.085,z1=z0-.085;
          const t0=segment/10,t1=(segment+1)/10;
          const y0=1.245+.045*Math.sin(Math.PI*t0),y1=1.245+.045*Math.sin(Math.PI*t1);
          const halfWidth=.105;
          pushQuad(data,[ridgeX-halfWidth,y0,z0],[ridgeX+halfWidth,y0,z0],
            [ridgeX+halfWidth,y1,z1],[ridgeX-halfWidth,y1,z1],parseHex('#25333d'));
        }
      }
    }
    // Roof cap follows the individual roofline rather than a shared generic roof.
    if(isHonda)boxData(data,[0,1.425,-.36],[1.02,.035,.18],car.accent);
    // Compact roof antenna and its reinforced mounting pad.
    boxData(data,[0,1.285,-.52],[.12,.025,.16],'#182129');
    pushTriangle(data,[-.018,1.295,-.54],[.018,1.295,-.54],[0,1.43,-.64],parseHex('#28343c'));
    boxData(data,[0,.82,1.52],[.10,.035,.46],car.accent);
    boxData(data,[0,.79,-1.62],[.12,.035,.38],car.accent);
    // Keep the Civic's nose and tail free of the temporary protruding aero kit.
    if(!isHonda){
      // Front splitter, rear diffuser and GT wing.
      boxData(data,[0,.16,2.22],[2.22,.10,.42],'#111820');
      boxData(data,[0,.16,-2.15],[1.90,.15,.42],'#111820');
      const wingY=isNissan?1.31:1.20;
      boxData(data,[0,wingY,-2.23],[2.42,.105,.34],car.accent);
      for(const x of [-.86,.86]){
        const supportY=isNissan?1.02:.93;
        boxData(data,[x,supportY,-2.13],[.105,wingY-supportY+.08,.14],'#252f37');
        boxData(data,[x,.98,-2.22],[.17,.62,.16],'#303c44');
      }
      if(isNissan)for(const side of [-1,1])boxData(data,[side*1.12,1.29,-2.22],[.07,.31,.30],'#141b20');
    }
    // Wheels are independent animated meshes so rotation and front steering remain visible.
    // Sculpted wheel-arch lips: segmented curved fender edges follow the tire radius.
    // The paired bands create a visible rolled edge instead of a flat polygon cutout.
    for(const side of [-1,1])for(const zc of [-1.40,1.38]){
      const steps=20,inner=.405,outer=.485;
      for(let k=0;k<steps;k++){
        const a0=Math.PI*k/steps,a1=Math.PI*(k+1)/steps;
        const point=(r,a,offset)=>{
          const z=zc+r*Math.cos(a),y=.38+r*Math.sin(a);
          return [side*(sideSkinX(z,y)+offset),y,z];
        };
        const a=point(inner,a0,.014),b=point(inner,a1,.014);
        const c=point(outer,a1,.054),d=point(outer,a0,.054);
        const e=point(inner,a0,.038),f=point(inner,a1,.038);
        if(side>0){pushQuad(data,a,b,c,d,body);pushQuad(data,e,d,c,f,accent);}
        else {pushQuad(data,d,c,b,a,body);pushQuad(data,f,c,d,e,accent);}
        pushQuad(data,a,e,f,b,secondary);
      }
      // Functional-looking louvres behind the front wheel and over the rear quarter.
      for(let vent=0;vent<4;vent++){
        const zz=zc+(vent-1.5)*.105;
        boxData(data,[side*1.012,.765,zz],[.035,.018,.072],'#171d22');
      }
    }
    // Fixed monobloc brake calipers are attached to the chassis, not the spinning wheel mesh.
    for(const side of [-1,1])for(const zc of [-1.40,1.38]){
      const isFront=zc>0;
      boxData(data,[side*1.035,.39,zc+.16],[.115,isFront?.23:.18,isFront?.27:.23],car.accent);
      boxData(data,[side*1.097,.39,zc+.16],[.016,.125,isFront?.18:.16],'#202a31');
      for(let bolt=0;bolt<2;bolt++){
        boxData(data,[side*1.106,.34+bolt*.09,zc+.16],[.012,.025,.035],'#b9c4c7');
      }
    }
    // Hood reliefs, front canard planes and rear-quarter cooling details.
    for(const side of [-1,1]){
      pushQuad(data,[side*.22,.808,1.00],[side*.78,.808,1.00],[side*.67,.808,1.72],[side*.28,.808,1.82],secondary);
      pushQuad(data,[side*.24,.814,1.08],[side*.70,.814,1.08],[side*.61,.814,1.66],[side*.31,.814,1.73],accent);
      for(let vent=0;vent<3;vent++){
        boxData(data,[side*.70,.835,-1.12-vent*.13],[.19,.025,.035],'#151b20');
      }
    }
    // Manufacturer-specific body surfacing: each model gets its own side, bonnet
    // and rear-volume cues in addition to the different base shell and glasshouse.
    if(isNissan){
      // Long, low Z bonnet with two raised power bulges and sharply defined shoulders.
      for(const side of [-1,1]){
        pushQuad(data,[side*.18,.812,1.08],[side*.30,.827,1.08],[side*.42,.742,2.30],[side*.29,.742,2.30],parseHex('#26333a'));
        pushQuad(data,[side*.57,.805,1.05],[side*.70,.805,1.05],[side*.88,.705,2.26],[side*.74,.705,2.26],secondary);
        // Z's long front fender and vertical rear-quarter gill.
        boxData(data,[side*.96,.70,.40],[.045,.31,.50],'#111a20');
        for(let vent=0;vent<3;vent++)boxData(data,[side*.992,.70,.24+vent*.14],[.024,.035,.105],accent);
        // Sculpted rear shoulder transitions into the fastback tail.
        pushQuad(data,[side*.90,.79,-.78],[side*.98,.78,-.78],[side*.91,.90,-1.84],[side*.79,.91,-1.84],car.color);
      }
      boxData(data,[0,.615,2.35],[1.05,.22,.10],'#0a1015');
    }else if(isHonda){
      // Civic Type R's wide hatchback shoulders, extended roof and bold side aero blade.
      for(const side of [-1,1]){
        pushQuad(data,[side*.88,.81,-.92],[side*1.00,.80,-.92],[side*1.05,.99,-1.75],[side*.91,1.00,-1.75],car.color);
        boxData(data,[side*1.015,.57,-.34],[.055,.34,.72],'#151c22');
        for(let vent=0;vent<4;vent++)boxData(data,[side*1.048,.60,-.57+vent*.15],[.025,.035,.10],'#9aa8ac');
        if(isArta){
          // Five compact extractor slots sit over the front arch, following its shoulder.
          for(let vent=0;vent<5;vent++){
            const z=1.12+vent*.105,x=side*(sideSkinX(z,.865)+.014);
            boxData(data,[x,.865,z],[.026,.018,.065],'#111318');
          }
          // A narrow red blade follows the actual rear-quarter skin instead of floating outside it.
          const rearShoulder=(z,y)=>[side*(sideSkinX(z,y)+.018),y,z];
          pushQuad(data,rearShoulder(-1.04,.87),rearShoulder(-1.04,.90),
            rearShoulder(-1.78,.90),rearShoulder(-1.78,.87),parseHex('#d82017'));
        }
        // Extended gloss-black side skirt with red Type-R lower pinstripe.
        boxData(data,[side*.98,.22,-.05],[.10,.17,2.65],'#111820');
        boxData(data,[side*1.035,.145,-.05],[.025,.025,2.62],'#c63a42');
      }
      // Front-end bumper pieces are omitted during the Civic body simplification stage.
      // Rear hatch shut-line and high-mounted spoiler bridge.
      pushQuad(data,[-.80,.99,-2.12],[.80,.99,-2.12],[.84,.99,-2.19],[-.84,.99,-2.19],parseHex('#242f36'));
    }else{
      // GR Supra: compact nose, deep double-bubble canopy and pronounced rear haunches.
      for(const side of [-1,1]){
        pushQuad(data,[side*.78,.84,-.66],[side*.94,.82,-.66],[side*1.02,.99,-1.68],[side*.86,1.00,-1.68],car.color);
        // Short, recessed side intake immediately behind the front wheel.
        boxData(data,[side*1.005,.67,.54],[.045,.28,.56],'#0d151b');
        boxData(data,[side*1.032,.67,.54],[.022,.12,.39],secondary);
        // Rear haunch highlight folds inward toward the compact tail.
        pushQuad(data,[side*.95,.90,-1.10],[side*1.03,.89,-1.10],[side*.82,.93,-1.94],[side*.72,.91,-1.94],accent);
      }
      // Low pointed Supra nose and central GT grille.
      boxData(data,[0,.48,2.34],[1.12,.24,.12],'#090e13');
      boxData(data,[0,.77,1.52],[.08,.025,.72],accent);
    }
    // Custom 2025-inspired livery geometry for each entry.
    const top=(z0,z1,w0,w1,color,shift=0,shiftEnd=shift)=>{
      const p0=bodyProfileAt(z0),p1=bodyProfileAt(z1);
      const width0=Math.min(w0,p0.tw*.88),width1=Math.min(w1,p1.tw*.88);
      const offset0=Math.max(-p0.tw*.12,Math.min(p0.tw*.12,shift));
      const offset1=Math.max(-p1.tw*.12,Math.min(p1.tw*.12,shiftEnd));
      const a=[offset0-width0*.5,p0.top+.014,z0],b=[offset1-width1*.5,p1.top+.014,z1];
      const c=[offset1+width1*.5,p1.top+.014,z1],d=[offset0+width0*.5,p0.top+.014,z0];
      pushQuad(data,a,b,c,d,parseHex(color));
    };
    const surfaceTopText=(centerX,centerZ,label,scale,color,maxWidth=.95)=>{
      const chars=String(label||'').toUpperCase().replace(/[^A-Z0-9 ]/g,'');
      const cell=scale*.78,fullWidth=chars.length*6*cell-cell;
      if(fullWidth>maxWidth)scale*=maxWidth/fullWidth;
      const unit=scale*.78,width=chars.length*6*unit-unit;
      for(let k=0;k<chars.length;k++){
        const rows=(SIGN_FONT[chars[k]]||"00000/00000/00000/00000/00000/00000/00000").split("/");
        for(let row=0;row<7;row++)for(let col=0;col<5;col++)if(rows[row][col]==="1"){
          const x0=centerX-width/2+(k*6+col)*unit,x1=x0+unit*.82;
          const z1=centerZ+(3-row)*unit,z0=z1-unit*.82;
          const p0=bodyProfileAt(z0),p1=bodyProfileAt(z1);
          const y0=p0.top+.022,y1=p1.top+.022;
          pushQuad(data,[x0,y0,z0],[x0,y1,z1],[x1,y1,z1],[x1,y0,z0],parseHex(color));
        }
      }
    };
    const flank=(side,z0,z1,y0,y1,color)=>{
      const a=[side*(sideSkinX(z0,y0)+.012),y0,z0];
      const b=[side*(sideSkinX(z1,y0)+.012),y0,z1];
      const c=[side*(sideSkinX(z1,y1)+.012),y1,z1];
      const d=[side*(sideSkinX(z0,y1)+.012),y1,z0];
      if(side>0)pushQuad(data,d,c,b,a,parseHex(color));else pushQuad(data,a,b,c,d,parseHex(color));
    };
    const no=String(car.no||''),ink=["1","14","17","37","39","64","100"].includes(no)?'#151a20':'#f7f5ee';
    const layouts={
      "1":[[.62,2.12,.20,.68,car.accent,-.40,-.18],[.68,2.05,.055,.14,car.tertiary,-.23,-.02],[.78,2.02,.09,.34,car.secondary,.42,.34]],
      "3":[[.58,2.18,.26,.68,car.secondary,-.34,-.12],[.64,2.12,.07,.18,car.tertiary,.20,.32],[.78,1.98,.12,.32,car.accent,.42,.32]],
      "8":[[.62,2.14,.30,.74,car.secondary,-.30,-.02],[.72,2.00,.09,.16,car.tertiary,.32,.24],[.84,1.92,.05,.22,car.secondary,.52,.42]],
      "12":[[.62,2.16,.22,.70,car.secondary,-.35,-.10],[.70,2.08,.07,.18,car.accent,-.12,.12],[.80,1.96,.10,.32,car.tertiary,.38,.25]],
      "14":[[.60,2.14,.18,.72,car.accent,-.34,-.12],[.68,2.02,.07,.20,car.tertiary,-.08,.15],[.82,1.94,.08,.26,car.secondary,.42,.34]],
      "16":[[.62,2.14,.30,.70,car.accent,-.34,-.12],[.70,2.04,.09,.19,car.tertiary,-.02,.18],[.82,1.92,.08,.30,car.secondary,.44,.32]],
      "17":[[.62,2.13,.17,.68,car.accent,-.42,-.18],[.70,2.05,.06,.17,car.secondary,-.14,.10],[.84,1.94,.05,.24,car.tertiary,.38,.30]],
      "19":[[.60,2.14,.20,.66,car.accent,-.36,-.08],[.70,2.05,.06,.18,car.secondary,-.02,.20],[.84,1.92,.05,.23,car.accent,.40,.28]],
      "23":[[.58,2.18,.28,.72,car.secondary,-.36,-.12],[.65,2.08,.08,.19,car.tertiary,-.12,.12],[.78,1.98,.12,.30,car.color,.42,.34]],
      "24":[[.62,2.13,.20,.68,car.accent,-.40,-.12],[.68,2.04,.07,.19,car.secondary,-.08,.12],[.82,1.94,.06,.28,car.tertiary,.42,.34]],
      "37":[[.60,2.16,.20,.72,car.accent,-.36,-.10],[.68,2.08,.07,.18,car.secondary,-.04,.17],[.82,1.96,.06,.24,car.tertiary,.40,.30]],
      "38":[[.62,2.14,.24,.70,car.secondary,-.34,-.10],[.70,2.06,.07,.18,car.tertiary,-.08,.16],[.84,1.94,.05,.24,car.secondary,.40,.30]],
      "39":[[.60,2.16,.19,.70,car.accent,-.34,-.10],[.69,2.06,.07,.18,car.secondary,-.05,.15],[.82,1.94,.06,.26,car.tertiary,.38,.29]],
      "64":[[.62,2.14,.18,.72,car.accent,-.38,-.12],[.70,2.04,.07,.18,car.secondary,-.08,.16],[.84,1.94,.05,.25,car.tertiary,.38,.30]],
      "100":[[.60,2.16,.22,.68,car.accent,-.36,-.10],[.68,2.06,.08,.20,car.secondary,-.06,.16],[.82,1.96,.06,.27,car.tertiary,.40,.30]]
    };
    if(!hasImageLivery){
      for(const p of (layouts[no]||[]))top(...p);
    const flankColors={
      "1":[car.secondary,car.accent],"3":[car.secondary,car.color],"8":[car.secondary,car.color],
      "12":[car.secondary,car.accent],"14":[car.secondary,car.accent],"16":[car.accent,car.tertiary],
      "17":[car.secondary,car.accent],"19":[car.accent,car.secondary],"23":[car.secondary,car.color],
      "24":[car.accent,car.tertiary],"37":[car.secondary,car.accent],"38":[car.secondary,car.tertiary],
      "39":[car.secondary,car.accent],"64":[car.secondary,car.accent],"100":[car.secondary,car.accent]
    }[no]||[car.accent,car.secondary];
    // Each entry gets its own diagonal shoulder-to-rear graphic, not one generic stripe.
    const sideGraphics={
      "1":[[1.88,-1.82,.55,.72,.23,car.accent],[1.74,-1.68,.43,.57,.045,car.tertiary],[1.36,-1.40,.37,.43,.055,car.secondary]],
      "3":[[1.90,-1.82,.60,.69,.24,car.secondary],[1.74,-1.54,.76,.58,.055,car.tertiary],[1.50,-1.70,.42,.47,.045,car.accent]],
      "8":[[1.88,-1.92,.55,.68,.31,car.secondary],[1.72,-1.70,.75,.78,.06,car.tertiary],[1.48,-1.58,.40,.48,.045,car.accent]],
      "12":[[1.92,-1.83,.52,.70,.22,car.secondary],[1.70,-1.62,.40,.55,.055,car.accent],[1.52,-1.42,.76,.78,.045,car.tertiary]],
      "14":[[1.88,-1.80,.52,.69,.23,car.accent],[1.72,-1.62,.39,.55,.055,car.secondary],[1.42,-1.52,.75,.77,.045,car.tertiary]],
      "16":[[1.90,-1.78,.52,.68,.24,car.accent],[1.72,-1.58,.75,.77,.06,car.secondary],[1.45,-1.48,.40,.52,.045,car.tertiary]],
      "17":[[1.90,-1.84,.54,.72,.22,car.accent],[1.72,-1.62,.40,.55,.055,car.secondary],[1.42,-1.50,.76,.78,.045,car.tertiary]],
      "19":[[1.92,-1.86,.52,.68,.22,car.accent],[1.75,-1.65,.39,.54,.055,car.secondary],[1.45,-1.48,.76,.78,.045,car.accent]],
      "23":[[1.90,-1.85,.52,.68,.25,car.secondary],[1.72,-1.63,.76,.78,.06,car.tertiary],[1.42,-1.50,.40,.53,.045,car.color]],
      "24":[[1.92,-1.86,.53,.69,.23,car.accent],[1.72,-1.60,.39,.54,.055,car.secondary],[1.45,-1.48,.76,.78,.045,car.tertiary]],
      "37":[[1.90,-1.86,.53,.69,.24,car.accent],[1.73,-1.62,.40,.55,.055,car.secondary],[1.45,-1.50,.76,.78,.045,car.tertiary]],
      "38":[[1.90,-1.84,.54,.68,.24,car.secondary],[1.72,-1.62,.40,.55,.055,car.tertiary],[1.46,-1.48,.76,.78,.045,car.accent]],
      "39":[[1.90,-1.84,.53,.68,.22,car.accent],[1.72,-1.60,.40,.55,.055,car.secondary],[1.46,-1.48,.76,.78,.045,car.tertiary]],
      "64":[[1.90,-1.84,.53,.69,.22,car.accent],[1.72,-1.62,.40,.55,.055,car.secondary],[1.46,-1.48,.76,.78,.045,car.tertiary]],
      "100":[[1.90,-1.84,.52,.69,.23,car.accent],[1.72,-1.62,.40,.54,.055,car.secondary],[1.46,-1.48,.76,.78,.045,car.tertiary]]
    }[no]||[[1.88,-1.82,.54,.69,.22,car.accent]];
    const sideSweep=(side,zFront,zRear,yFront,yRear,thickness,color)=>{
      const point=(z,y)=>[side*(sideSkinX(z,y)+.020),y,z],half=thickness*.5;
      const a=point(zFront,yFront+half),b=point(zRear,yRear+half);
      const c=point(zRear,yRear-half),d=point(zFront,yFront-half);
      if(side>0)pushQuad(data,d,c,b,a,parseHex(color));else pushQuad(data,a,b,c,d,parseHex(color));
    };
    for(const side of [-1,1]){
      flank(side,-1.88,-.12,.40,.54,flankColors[0]);
      flank(side,-.62,1.90,.55,.78,flankColors[1]);
      for(const stripe of sideGraphics)sideSweep(side,...stripe);
      const numberPanelX=side*(sideSkinX(.92,.79)+.022);
      boxData(data,[numberPanelX,.79,.92],[.032,.29,.52],'#f3f1e9');
      boxData(data,[side*(sideSkinX(.92,.79)+.041),.79,.92],[.009,.255,.475],'#f8f8f2');
      sideTextOnBody(side,.79,.92,String(car.no||''),.050,'#151a20',.48);
      // Team wordmarks are printed close to the existing painted flank, not on a raised plate.
      // Pick an ink tone from the local team livery and add a tiny offset keyline for legibility.
      if(!isHonda){
        const bodyLuma=parseHex(car.color||'#d8d8d8').slice(0,3).reduce((v,q,i)=>v+q*[.299,.587,.114][i],0);
        const logoInk=car.logoColor||(bodyLuma>.48?'#111820':'#f7f7f2');
        const logoKeyline=bodyLuma>.48?'#f7f7f2':'#111820';
        sideTextOnBody(side,.800,-.222,String(car.logo||''),.025,logoKeyline,1.02);
        sideTextOnBody(side,.806,-.214,String(car.logo||''),.025,logoInk,1.02);
      }
      // Entry-specific sponsor signatures add real team identity beyond the number panel.
      if(no==='16')sideTextOnBody(side,.655,-1.36,"WAKO S",.030,'#f4f5f5',.82);
      if(no==='39'){
        sideTextOnBody(side,.675,-.84,"KOBELCO",.033,'#1656a8',.92);
        sideTextOnBody(side,.655,.22,"DENSO",.038,'#d92d36',.74);
      }
      if(no==='64')sideTextOnBody(side,.64,-1.30,"64",.098,'#171d25',.56);
      boxData(data,[side*(sideSkinX(-1.25,.39)+.022),.39,-1.25],[.032,.09,.82],car.secondary||'#20262d');
      boxData(data,[side*(sideSkinX(1.52,.43)+.022),.43,1.52],[.032,.10,.48],car.tertiary||'#aeb8bd');
    }
    // No raised team-name wordmark on the simplified Civic bonnet.
    if(!isHonda){
      surfaceTopText(0,1.505,String(car.logo||''),.041,'#111820',1.12);
      surfaceTopText(0,1.495,String(car.logo||''),.041,'#f7f7f2',1.12);
    }
    // Small roof race number is laid flat on the roof plane, not upright through it.
    vehicleTopText(data,0,1.279,-.02,String(car.no||''),.075,'#f7f5ee',.34);
    // The front grille and lamp clusters are built once in the dedicated nose
    // assembly below. Removing these earlier overlapping blocks prevents the
    // layered "double bumper" appearance seen in head-on views.
    // Detailed GT500 lighting, mirrors, brake hardware and underbody aero.
    const frontZ=isNissan?2.53:2.49,rearZ=-2.45;
    for(const side of [-1,1]){
      // Sculpted mirror stalk and aerodynamic mirror housing.
      boxData(data,[side*.76,.82,.76],[.16,.16,.34],'#171d24');
      boxData(data,[side*1.00,.88,.70],[.27,.18,.34],car.color);
      boxData(data,[side*1.015,.89,.70],[.018,.105,.22],'#263d4a');
      // Simplified Civic keeps its long sill but has no projecting front canard.
      if(!isHonda)boxData(data,[side*.99,.49,1.92],[.34,.075,.32],car.secondary||'#20262d');
      boxData(data,[side*.88,.15,-.10],[.15,.18,3.05],'#111820');
      // Manufacturer-specific headlamps are placed on the nose mesh below;
      // this loop now only supplies mirrors, side panels and cooling outlets.
      // Rear quarter panels, wheel arch highlights and side air outlets.
      boxData(data,[side*.96,.61,1.20],[.13,.28,.88],car.color);
      boxData(data,[side*.97,.61,-1.28],[.13,.28,.82],car.color);
      boxData(data,[side*.965,.62,-.55],[.025,.13,.36],'#171d24');
      // Recessed side radiator duct with stepped inner vanes.
      boxData(data,[side*.965,.73,-.83],[.055,.30,.67],'#111820');
      boxData(data,[side*.997,.73,-.83],[.025,.20,.51],secondary);
      for(let duct=0;duct<4;duct++)boxData(data,[side*1.012,.73,-1.04+duct*.14],[.02,.018,.42],'#52616a');
      // Civic rear brake fences and exhaust tips are omitted with the rear fascia.
      if(!isHonda){
        boxData(data,[side*.48,.15,-1.98],[.055,.18,.42],'#202a31');
        boxData(data,[side*.70,.15,-2.04],[.055,.18,.48],'#303b43');
        cylinderX(data,side*.48,.16,-2.30,.085,.16,'#747e83');
        cylinderX(data,side*.48,.16,-2.30,.052,.17,'#171d22');
      }
    }
    // Continuous rear diffuser strakes and the second wing layer are disabled on the Civic.
    if(!isHonda){
      for(const x of [-.78,-.42,0,.42,.78]){
        boxData(data,[x,.15,-2.12],[.045,.18,.50],'#26313a');
      }
      boxData(data,[0,1.255,-2.22],[2.48,.055,.22],car.secondary||'#20262d');
      for(const side of [-1,1]){
        boxData(data,[side*1.16,1.10,-2.18],[.075,.48,.24],car.accent);
      }
    }
    // Hood and roof highlights make the team accent visible from chase camera distance.
    if(!hasImageLivery)boxData(data,[0,.795,.92],[.16,.025,.95],car.accent);
    // 2025 PHOTO-REFERENCED AERO & LIVERY PACKAGE
    // The official 2025 grid photos show deeper side undercuts, multi-plane canards,
    // wide splitter fences, larger sponsor marks and tall wing endplates. Build these
    // as original low-poly race components rather than relying on flat image overlays.
    const decalLight='#f7f5ee',decalDark='#111820';
    const baseLuma=parseHex(car.color||'#777777').slice(0,3).reduce((v,q,i)=>v+q*[.299,.587,.114][i],0);
    const primaryInk=baseLuma>.47?decalDark:decalLight;
    const manufacturerMark=isToyota?'GR':isNissan?'NISSAN':'HRC';
    const tireMark=car.tireCode==='YH'?'YOKOHAMA':car.tireCode==='DL'?'DUNLOP':'BRIDGESTONE';
    for(const side of [-1,1]){
      // A broad lower contrast band ties the door, sill and rear quarter together.
      if(!hasImageLivery){
        pushQuad(data,[side*.985,.43,-1.88],[side*.985,.43,.98],
          [side*.985,.59,.82],[side*.985,.59,-1.72],parseHex(car.secondary||'#20262d'));
        pushQuad(data,[side*.994,.405,-1.74],[side*.994,.425,.96],
          [side*.994,.475,.88],[side*.994,.455,-1.62],parseHex(car.accent));
      }
      // Layered carbon side skirt with a narrow painted highlight and a stepped kick-up.
      boxData(data,[side*1.005,.205,-.12],[.13,.13,2.82],decalDark);
      boxData(data,[side*1.055,.155,-.12],[.045,.025,2.58],car.accent);
      boxData(data,[side*1.075,.235,1.54],[.055,.12,.44],decalDark);
      // Three-plane front dive planes and outer splitter fences.
      pushTriangle(data,[side*.72,.48,2.02],[side*1.18,.47,1.86],[side*1.13,.53,2.12],car.accent);
      pushTriangle(data,[side*.82,.435,1.98],[side*1.23,.425,1.82],[side*1.18,.46,2.12],decalDark);
      boxData(data,[side*1.105,.255,2.12],[.075,.22,.40],decalDark);
      boxData(data,[side*1.13,.20,2.14],[.035,.035,.34],car.accent);
      // Front wheel extraction louvres: five individually separated blades.
      for(let l=0;l<5;l++){
        const z=.86+l*.105;
        pushQuad(data,[side*1.015,.846,z],[side*1.018,.846,z+.075],
          [side*1.018,.872,z+.075],[side*1.015,.872,z],decalDark);
      }
      // Rear-quarter outlet receives a bright inner edge and a deeper carbon recess.
      boxData(data,[side*1.025,.705,-1.08],[.055,.245,.60],decalDark);
      for(let l=0;l<4;l++){
        const z=-1.30+l*.145;
        boxData(data,[side*1.058,.705,z],[.018,.025,.115],l%2?secondary:tertiary);
      }
      // Main sponsor lettering is deliberately large, like the real 2025 liveries.
      // Two offset layers create a contrasting keyline rather than tiny pixel text.
      if(!hasImageLivery){
        if(!isHonda){
          const mainLogoColor=car.logoColor||primaryInk;
          const logoOutline=baseLuma>.47?decalDark:decalLight;
          sideTextOnBody(side,.735,-.47,String(car.logo||''),.074,logoOutline,2.34,.038);
          sideTextOnBody(side,.735,-.47,String(car.logo||''),.068,mainLogoColor,2.28,.024);
        }
        sideTextOnBody(side,.485,-1.61,String(car.sponsor||''),.026,primaryInk,.94);
        sideTextOnBody(side,.465,1.66,'BOSCH',.020,decalLight,.58);
        sideTextOnBody(side,.345,-.76,tireMark,.014,decalLight,.92);
        boxData(data,[side*1.018,.73,.40],[.018,.17,.34],decalLight);
        if(!isHonda)sideTextOnBody(side,.735,.40,manufacturerMark,.018,decalDark,.30);
      }
      for(const z of [-1.82,-1.68,1.83]){
        boxData(data,[side*1.015,.30,z],[.025,.055,.10],car.tertiary||'#aeb8bd');
      }
    }
    // The image atlas replaces raised hood lettering on the six Supra entries.
    if(!hasImageLivery&&!isHonda){
      surfaceTopText(0,1.48,String(car.logo||''),.078,car.logoColor||primaryInk,2.30);
      surfaceTopText(0,2.02,manufacturerMark,.040,decalLight,1.00);
    }
    // Windshield banner follows the actual rake of each car's laminated front screen.
    const windshieldWord=(label,scale,color,maxWidth=.82,centerZ=.69)=>{
      let chars=String(label||'').toUpperCase().replace(/[^A-Z0-9 ]/g,'');
      const cell=scale*.78,fullWidth=chars.length*6*cell-cell;
      if(fullWidth>maxWidth)scale*=maxWidth/fullWidth;
      const unit=scale*.78,width=chars.length*6*unit-unit;
      const yAt=z=>windshieldLower.y+
        ((windshieldLower.z-z)/(windshieldLower.z-windshieldUpper.z))*(windshieldUpper.y-windshieldLower.y);
      for(let k=0;k<chars.length;k++){
        const rows=(SIGN_FONT[chars[k]]||"00000/00000/00000/00000/00000/00000/00000").split("/");
        for(let row=0;row<7;row++)for(let col=0;col<5;col++)if(rows[row][col]==="1"){
          const x0=-width/2+(k*6+col)*unit,x1=x0+unit*.82;
          const z1=centerZ+(3-row)*unit,z0=z1-unit*.82;
          pushQuad(data,[x0,yAt(z1),z1],[x1,yAt(z1),z1],
            [x1,yAt(z0),z0],[x0,yAt(z0),z0],parseHex(color));
        }
      }
    };
    if(!isHonda)windshieldWord('BOSCH',.045,'#d62d34',1.18,.66);
    // Subtle bonnet louvers and flush quarter-panel fasteners.
    for(const side of [-1,1]){
      for(let l=0;l<4;l++){
        const z=1.26+l*.105;
        boxData(data,[side*.70,.827,z],[.19,.018,.035],decalDark);
      }
      for(let pin=0;pin<3;pin++){
        const z=-1.06+pin*.16;
        cylinderZ(data,side*.91,.815,z,.018,.018,'#b8c1c4');
      }
    }
    // The Civic's front cooling extensions, rear wing flap and diffuser fences are omitted.
    if(!isHonda){
      // Deepen the lower front cooling package with separated side ducts and vertical fences.
      for(const side of [-1,1]){
        boxData(data,[side*.79,.535,2.315],[.31,.265,.085],decalDark);
        pushQuad(data,[side*.64,.405,2.345],[side*.98,.405,2.345],
          [side*.91,.60,2.345],[side*.69,.60,2.345],parseHex(car.secondary||'#20262d'));
        for(let vane=0;vane<3;vane++){
          boxData(data,[side*(.72+vane*.105),.525,2.365],[.018,.115,.018],tertiary);
        }
      }
      const aeroWingY=isNissan?1.31:1.20;
      pushQuad(data,[-1.20,aeroWingY+.067,-2.345],[1.20,aeroWingY+.067,-2.345],
        [1.20,aeroWingY+.105,-2.105],[-1.20,aeroWingY+.105,-2.105],parseHex(car.accent));
      pushQuad(data,[-1.18,aeroWingY+.108,-2.34],[1.18,aeroWingY+.108,-2.34],
        [1.18,aeroWingY+.11,-2.29],[-1.18,aeroWingY+.11,-2.29],parseHex(car.secondary||'#20262d'));
      for(const side of [-1,1]){
        pushQuad(data,[side*1.17,aeroWingY-.20,-2.32],[side*1.25,aeroWingY-.20,-2.32],
          [side*1.25,aeroWingY+.24,-2.12],[side*1.17,aeroWingY+.24,-2.12],parseHex(car.accent));
        boxData(data,[side*.91,1.17,-2.18],[.09,.32,.11],decalDark);
      }
      for(const x of [-1.02,-.78,-.52,-.26,0,.26,.52,.78,1.02]){
        boxData(data,[x,.145,-2.13],[.038,.205,.52],x===0?car.accent:'#303b43');
      }
      boxData(data,[0,.31,-2.385],[.25,.12,.035],decalDark);
      boxData(data,[0,.32,-2.407],[.15,.055,.018],'#ff4249');
    }
    // Honda Civic Type R-GT: complete the GT500 aero package rather than leaving
    // the model without the common rear wing, splitter and diffuser details.
    if(isHonda){
      const carbon='#111820',edgeCarbon='#29343b',wingY=1.22;
      // Thin front splitter with a shallow raised leading edge and side fences.
      boxData(data,[0,.172,2.245],[2.40,.065,.39],carbon);
      pushQuad(data,[-1.18,.205,2.435],[1.18,.205,2.435],
        [1.12,.238,2.30],[-1.12,.238,2.30],edgeCarbon);
      for(const side of [-1,1]){
        boxData(data,[side*1.12,.225,2.13],[.055,.13,.46],carbon);
        boxData(data,[side*1.16,.285,2.05],[.12,.035,.48],car.accent);
        // Two compact, swept canard planes per side, with visible carbon supports.
        pushQuad(data,[side*.92,.405,2.11],[side*1.20,.385,1.98],
          [side*1.16,.435,1.82],[side*.99,.465,1.94],parseHex(car.accent));
        pushQuad(data,[side*.96,.455,2.04],[side*1.12,.447,1.96],
          [side*1.08,.475,1.88],[side*.99,.482,1.94],parseHex(edgeCarbon));
        boxData(data,[side*1.045,.37,2.00],[.035,.12,.10],carbon);
        // Lower side duct vanes and a small front brake-cooling intake.
        boxData(data,[side*.91,.48,2.16],[.22,.17,.12],carbon);
        for(let vane=0;vane<3;vane++){
          pushQuad(data,[side*(.82+vane*.075),.405,2.225],
            [side*(.85+vane*.075),.405,2.225],
            [side*(.85+vane*.075),.56,2.225],
            [side*(.82+vane*.075),.56,2.225],parseHex('#68767d'));
        }
        // Front-fender extraction slots sit above the wheel arch, not on the tyre.
        for(let slot=0;slot<4;slot++){
          const z=.82+slot*.095;
          boxData(data,[side*1.045,.865,z],[.022,.018,.060],carbon);
        }
      }
      // Common-style rear wing assembly: thin main plane, flap, endplates and twin pylons.
      pushQuad(data,[-1.205,wingY+.035,-2.405],[1.205,wingY+.035,-2.405],
        [1.205,wingY+.095,-2.105],[-1.205,wingY+.095,-2.105],parseHex(car.accent));
      pushQuad(data,[-1.19,wingY+.103,-2.39],[1.19,wingY+.103,-2.39],
        [1.19,wingY+.118,-2.285],[-1.19,wingY+.118,-2.285],parseHex('#202a31'));
      for(const side of [-1,1]){
        pushQuad(data,[side*1.16,wingY-.20,-2.37],[side*1.25,wingY-.20,-2.37],
          [side*1.25,wingY+.24,-2.12],[side*1.16,wingY+.24,-2.12],parseHex(car.accent));
        boxData(data,[side*.88,1.045,-2.17],[.075,.39,.105],carbon);
        boxData(data,[side*.88,1.235,-2.17],[.095,.035,.13],edgeCarbon);
      }
      // Rear diffuser tray with separated vertical strakes and two metallic fixings.
      boxData(data,[0,.145,-2.16],[1.98,.105,.48],carbon);
      for(const x of [-.88,-.62,-.36,-.12,.12,.36,.62,.88]){
        pushQuad(data,[x,.105,-2.39],[x+.045,.105,-2.39],
          [x+.045,.275,-1.99],[x,.275,-1.99],
          parseHex(Math.abs(x)<.16?car.accent:'#35414a'));
      }
      for(const side of [-1,1]){
        boxData(data,[side*.96,.19,-2.10],[.06,.17,.43],carbon);
        cylinderZ(data,side*.91,.245,-2.31,.018,.025,'#aab5b9');
      }
      // Rear brake-light and tow-point surround; keep the central lamp unobstructed.
      boxData(data,[0,.335,-2.425],[.30,.095,.035],carbon);
      boxData(data,[0,.345,-2.448],[.17,.035,.018],'#ff4249');
    }
    // Roof-edge antenna base and tow-point accents make the bodywork feel finished.
    boxData(data,[0,1.445,-.58],[.095,.022,.14],decalDark);
    if(!isHonda)for(const side of [-1,1]){
      boxData(data,[side*.89,.255,2.30],[.08,.07,.16],car.accent);
      boxData(data,[side*.46,.24,-2.405],[.11,.06,.045],'#b9c3c7');
    }
    // The Civic skips the bolt-on nose/tail fascia blocks while its clean shell is rebuilt.
    if(!isHonda){
    // Distinctive, forward-facing GT500 nose assembly. The former lamps and intake
    // sat behind the body cap; these pieces sit beyond the nose for clear front views.
    const noseFace=frontZ+.025;
    if(isNissan){
      // 2025 Nissan Z NISMO GT500: wide V-motion mouth, paired projector lamps,
      // recessed outer brake ducts and a low flat splitter, matched to the official head-on view.
      const faceZ=noseFace+.035;
      // Large central cooling aperture: wide at the top and slightly tucked at the chin.
      pushQuad(data,[-.73,.585,faceZ],[.73,.585,faceZ],
        [.655,.275,faceZ],[-.655,.275,faceZ],parseHex('#05090d'));
      // Subtle outer V surround rather than a second overlapping bumper plate.
      pushQuad(data,[-.77,.605,faceZ-.012],[-.68,.585,faceZ+.008],
        [-.54,.315,faceZ+.008],[-.61,.305,faceZ-.012],parseHex('#303a42'));
      pushQuad(data,[.77,.605,faceZ-.012],[.68,.585,faceZ+.008],
        [.54,.315,faceZ+.008],[.61,.305,faceZ-.012],parseHex('#303a42'));
      // Six narrow vertical grille blades and a clear central tow-point opening.
      for(let vane=0;vane<6;vane++){
        const x=-.49+vane*.196;
        boxData(data,[x,.425,faceZ+.025],[.018,.245,.018],'#53616a');
      }
      boxData(data,[0,.395,faceZ+.043],[.038,.205,.025],'#10171d');
      // Sculpted upper bumper lip and a small Nissan roundel above the mouth.
      pushQuad(data,[-.56,.615,faceZ+.025],[.56,.615,faceZ+.025],
        [.48,.572,faceZ+.025],[-.48,.572,faceZ+.025],parseHex('#151d24'));
      cylinderZ(data,0,.635,faceZ+.055,.064,.026,'#c4cdd0');
      cylinderZ(data,0,.635,faceZ+.074,.045,.018,'#18212a');
      boxData(data,[0,.635,faceZ+.086],[.060,.010,.012],'#d9e1e3');
      for(const side of [-1,1]){
        // Long teardrop headlamp housing with two bright round projector elements.
        pushQuad(data,[side*.48,.625,faceZ+.012],[side*.91,.635,faceZ+.012],
          [side*.86,.735,faceZ+.012],[side*.57,.755,faceZ+.012],parseHex('#0a1118'));
        pushQuad(data,[side*.54,.658,faceZ+.035],[side*.855,.665,faceZ+.035],
          [side*.815,.716,faceZ+.035],[side*.59,.728,faceZ+.035],parseHex('#263944'));
        for(const projector of [0,1]){
          const x=side*(.665+projector*.115),y=.685+projector*.012;
          cylinderZ(data,x,y,faceZ+.066,.058,.026,'#d8edf2');
          cylinderZ(data,x,y,faceZ+.084,.031,.015,'#ffffff');
        }
        // Amber outer marker and lower vertical air curtain at the fender edge.
        boxData(data,[side*.915,.625,faceZ+.040],[.028,.060,.018],'#e1a64b');
        pushQuad(data,[side*.79,.55,faceZ+.015],[side*.96,.53,faceZ+.015],
          [side*.91,.305,faceZ+.015],[side*.78,.315,faceZ+.015],parseHex('#090f14'));
        for(let vane=0;vane<3;vane++){
          boxData(data,[side*(.82+vane*.045),.405,faceZ+.035],[.014,.15,.018],'#697981');
        }
        // One integrated outer canard per side, not stacked floating blades.
        pushQuad(data,[side*.84,.30,faceZ+.04],[side*1.13,.245,faceZ+.10],
          [side*1.09,.305,faceZ+.10],[side*.91,.355,faceZ+.04],accent);
      }
      // A narrow lower beam ties the grille, ducts and splitter together.
      boxData(data,[0,.245,faceZ+.025],[1.72,.045,.10],'#111820');
      boxData(data,[0,.175,faceZ+.075],[2.18,.042,.13],'#070c11');
    }else{
      // Fallback GT nose used only by any non-atlas Toyota entries.
      const faceZ=noseFace+.035;
      pushQuad(data,[-.66,.575,faceZ],[.66,.575,faceZ],
        [.53,.315,faceZ],[-.53,.315,faceZ],parseHex('#080e13'));
      for(let slat=0;slat<6;slat++)
        boxData(data,[-.43+slat*.172,.445,faceZ+.02],[.016,.19,.015],'#718087');
      for(const side of [-1,1]){
        pushQuad(data,[side*.45,.655,faceZ+.012],[side*.91,.65,faceZ+.012],
          [side*.86,.73,faceZ+.012],[side*.53,.75,faceZ+.012],parseHex('#0d141b'));
        for(let led=0;led<4;led++){
          boxData(data,[side*(.57+led*.075),.70,faceZ+.04],[.028,.016,.018],'#f7ffff');
        }
      }
    }
    // No raised manufacturer logo plate on the nose; keep the front fascia clean.
    // Separate rear fascia, tail lamps and diffuser, beyond the rear body cap.
    const tailFace=rearZ-.05;
    boxData(data,[0,.545,tailFace],[1.92,.43,.14],'#10161c');
    boxData(data,[0,.315,tailFace-.045],[1.72,.20,.17],'#080d12');
    for(const side of [-1,1]){
      if(isNissan){
        // Z: paired round lamps at each rear corner.
        for(let lamp=0;lamp<2;lamp++){
          const x=side*(.70+lamp*.16);
          cylinderZ(data,x,.665,tailFace-.10,.105,.065,'#6c1723');
          cylinderZ(data,x,.665,tailFace-.145,.070,.028,'#ff4b56');
        }
      }else if(isHonda){
        // Civic: wide horizontal LED clusters high on the hatchback tail.
        boxData(data,[side*.67,.68,tailFace-.10],[.57,.14,.12],'#080d12');
        pushQuad(data,[side*.39,.65,tailFace-.17],[side*.96,.65,tailFace-.17],
          [side*.91,.715,tailFace-.17],[side*.43,.715,tailFace-.17],tail);
        boxData(data,[side*.67,.685,tailFace-.19],[.44,.018,.018],'#ff7378');
      }else{
        // Supra: thin tapered lamps extending from each outer rear quarter.
        boxData(data,[side*.70,.68,tailFace-.10],[.60,.13,.12],'#080d12');
        pushQuad(data,[side*.98,.64,tailFace-.17],[side*.42,.665,tailFace-.17],
          [side*.48,.725,tailFace-.17],[side*1.00,.71,tailFace-.17],tail);
        boxData(data,[side*.67,.682,tailFace-.19],[.39,.016,.018],'#ff7178');
      }
      boxData(data,[side*.89,.42,tailFace-.10],[.20,.18,.17],decalDark);
      cylinderX(data,side*.58,.22,tailFace-.08,.070,.18,'#747e83');
      cylinderX(data,side*.58,.22,tailFace-.17,.044,.19,'#171d22');
    }
    boxData(data,[0,.205,tailFace-.06],[1.65,.25,.26],decalDark);
    for(const x of [-1.0,-.76,-.52,-.26,0,.26,.52,.76,1.0]){
      boxData(data,[x,.20,tailFace-.11],[.045,.28,.24],x===0?car.accent:'#3b464d');
    }
    boxData(data,[0,.37,tailFace-.20],[.27,.10,.035],decalDark);
    boxData(data,[0,.38,tailFace-.23],[.16,.055,.018],'#ff4249');
    boxData(data,[0,.60,tailFace-.11],[.98,.18,.12],decalDark);
    if(!hasImageLivery)rearFaceText(0,.60,tailFace-.175,manufacturerMark,.036,decalLight,1.0);
    if(!hasImageLivery)vehicleTopText(data,0,(isHonda?1.48:isNissan?1.31:1.20)+.057,-2.25,
      String(car.logo||''),.030,car.logoColor||primaryInk,1.18);
    }

    
    }
    let sideLivery=null,nissanLowerSideLivery=null,nissanMiddleSideLivery=null,nissanUpperSideLivery=null,hoodLivery=null,roofLivery=null,deckLivery=null;
    if(hasImageLivery){
      const rows=LIVERY_SIDE_ROWS,cols=LIVERY_SIDE_COLS,baseYMin=.16,zMin=-2.43,zMax=2.49;
      // Reuse the exact Catmull-Rom shell profile used by sectionShell() for matching paint/body curvature.
      const bodySurfaceRings=createLiveryShellRings(bodySections);
      const buildSideLivery=(yStart,yLimit)=>[-1,1].map(side=>{
        const points=new Float32Array(rows*cols*3);
        let cursor=0;
        for(let row=0;row<rows;row++){
          for(let col=0;col<cols;col++){
            const z=zMin+(zMax-zMin)*col/(cols-1);
            const profile=bodyProfileAt(z);
            const fullSideTop=Math.max(baseYMin+.20,profile.top-.035);
            const yMax=yLimit===null?fullSideTop:Math.min(yLimit,fullSideTop);
            const safeYMax=Math.max(yStart+.10,yMax);
            const y=yStart+(safeYMax-yStart)*row/(rows-1);
            const epsilon=.003;
            const sampleSide=(sampleZ,sampleY)=>sampleShellSidePoint(bodySurfaceRings,side,sampleZ,sampleY);
            const surfacePoint=sampleSide(z,y);
            // Calculate normals from the same smoothed ring surface to avoid sinking at curved shoulders and arches.
            const dxDy=(sampleSide(z,y+epsilon)[0]-sampleSide(z,y-epsilon)[0])/(2*epsilon);
            const dxDz=(sampleSide(z+epsilon,y)[0]-sampleSide(z-epsilon,y)[0])/(2*epsilon);
            let nx=side,ny=-side*dxDy,nz=-side*dxDz;
            const normalLength=Math.hypot(nx,ny,nz)||1;
            nx/=normalLength;ny/=normalLength;nz/=normalLength;
            // The ring sampler already adds 8 mm clearance. Keep only a 10 mm
            // skin offset so the wrap reads as paint rather than a floating sticker.
            const offset=0.010;
            points[cursor++]=surfacePoint[0]+nx*offset;
            points[cursor++]=surfacePoint[1]+ny*offset;
            points[cursor++]=surfacePoint[2]+nz*offset;
          }
        }
        return points;
      });
      // Full-height body wrap plus dedicated middle and lower side bands for Nissan Z.
      sideLivery=buildSideLivery(.16,null);
      if(isNissan){
        nissanMiddleSideLivery=buildSideLivery(.56,.88);
        nissanUpperSideLivery=buildSideLivery(.88,null);
        nissanLowerSideLivery=buildSideLivery(.12,.56);
      }
      const canopySurfaceRings=createLiveryShellRings(canopySections);
      const topSurface=(surfaceRings,zStart,zEnd,rowCount=17,colCount=49)=>{
        const points=new Float32Array(rowCount*colCount*3);let cursor=0;
        for(let row=0;row<rowCount;row++){
          const z=zStart+(zEnd-zStart)*row/(rowCount-1);
          for(let col=0;col<colCount;col++){
            // The shell sampler traverses its crown from vehicle-right to vehicle-left;
            // invert that coordinate so artwork reads left-to-right on the physical panel.
            const across=1-(.025+.95*col/(colCount-1));
            const point=sampleShellTopPoint(surfaceRings,z,across);
            // Follow the real crown of each panel; only a 12 mm safety lift remains.
            point[1]+=.012;
            points[cursor++]=point[0];points[cursor++]=point[1];points[cursor++]=point[2];
          }
        }
        return points;
      };
      hoodLivery=topSurface(bodySurfaceRings,2.34,.46);
      roofLivery=topSurface(canopySurfaceRings,.50,-.64);
      if(isNissan||isHonda)deckLivery=topSurface(bodySurfaceRings,-.58,-2.36);
    }
    // 2025 Honda CIVIC TYPE R-GT: dedicated GT500 aero package.
    // Geometry is intentionally shared by #8, #17, #64 and #100; team paint remains
    // on the livery atlas while the physical carbon/aero parts stay separate.
    if(isHonda){
      const hondaCarbon=parseHex('#0b1117');
      const hondaDark=parseHex('#111820');
      const hondaFrontZ=2.535,hondaRearZ=-2.505;
      // The Civic nose is broad and comparatively flat: a narrow upper grille,
      // centered Honda badge, long LED clusters and a single deep lower aperture.
      pushQuad(data,[-.55,.646,hondaFrontZ+.018],[.55,.646,hondaFrontZ+.018],
        [.49,.612,hondaFrontZ+.018],[-.49,.612,hondaFrontZ+.018],hondaCarbon);
      cylinderZ(data,0,.650,hondaFrontZ+.050,.057,.024,'#c9d1d4');
      cylinderZ(data,0,.650,hondaFrontZ+.068,.039,.014,'#151b20');
      boxData(data,[0,.650,hondaFrontZ+.080],[.052,.009,.010],'#e7ecee');
      pushQuad(data,[-.78,.59,hondaFrontZ],[.78,.59,hondaFrontZ],
        [.70,.36,hondaFrontZ+.018],[-.70,.36,hondaFrontZ+.018],hondaDark);
      for(let vane=0;vane<9;vane++){
        const x=-.62+vane*.155;
        boxData(data,[x,.475,hondaFrontZ+.038],[.022,.145,.022],'#718087');
      }
      for(const side of [-1,1]){
        // Recessed outer brake duct follows the fender edge without protruding past it.
        boxData(data,[side*.84,.505,hondaFrontZ],[.19,.225,.060],hondaCarbon);
        pushQuad(data,[side*.77,.43,hondaFrontZ+.040],[side*.94,.43,hondaFrontZ+.040],
          [side*.92,.585,hondaFrontZ+.040],[side*.80,.585,hondaFrontZ+.040],parseHex('#26343d'));
        for(let l=0;l<3;l++){
          boxData(data,[side*(.815+l*.047),.505,hondaFrontZ+.060],[.014,.13,.014],'#8c989e');
        }
        // Long, thin FL5-inspired headlamp: restrained housing, four clear LED cells.
        boxData(data,[side*.68,.705,hondaFrontZ-.008],[.48,.112,.060],hondaCarbon);
        pushQuad(data,[side*.445,.675,hondaFrontZ+.032],[side*.905,.662,hondaFrontZ+.032],
          [side*.87,.728,hondaFrontZ+.032],[side*.49,.744,hondaFrontZ+.032],light);
        for(let led=0;led<4;led++){
          const x=side*(.505+led*.078),y=.686+led*.008;
          boxData(data,[x,y,hondaFrontZ+.050],[.022,.018,.014],'#f6ffff');
        }
        // Front corner dive-plane and vertical end fence.
        pushTriangle(data,[side*.82,.43,2.505],[side*1.12,.23,2.38],[side*1.04,.52,2.47],car.accent);
        pushQuad(data,[side*1.04,.17,2.29],[side*1.11,.17,2.29],
          [side*1.11,.43,2.51],[side*1.04,.48,2.51],hondaCarbon);
      }
      // Deep, nearly full-width carbon splitter and its stepped outer lips.
      pushQuad(data,[-1.20,.155,2.55],[1.20,.155,2.55],
        [1.10,.135,2.20],[-1.10,.135,2.20],hondaCarbon);
      boxData(data,[0,.125,2.39],[2.42,.045,.36],'#080d12');
      for(const side of [-1,1]){
        boxData(data,[side*1.16,.205,2.38],[.055,.20,.34],'#101820');
        pushQuad(data,[side*.92,.20,2.55],[side*1.18,.20,2.48],
          [side*1.13,.27,2.24],[side*.96,.27,2.27],parseHex(car.accent));
      }
      // Enlarged wheel-arch lips: the thin band follows the tire radius and the
      // local Civic body profile instead of using square, floating fender blocks.
      for(const side of [-1,1])for(const zc of [1.38,-1.40]){
        const steps=18;
        const archPoint=(radius,offset,angle)=>{
          const z=zc+radius*Math.cos(angle),y=.38+radius*Math.sin(angle);
          return [side*(sideSkinX(z,y)+offset),y,z];
        };
        for(let step=0;step<steps;step++){
          const a0=Math.PI*step/steps,a1=Math.PI*(step+1)/steps;
          const a=archPoint(.445,.022,a0),b=archPoint(.445,.070,a0);
          const c=archPoint(.515,.070,a1),d=archPoint(.515,.022,a1);
          if(side>0)pushQuad(data,a,b,c,d,body);
          else pushQuad(data,d,c,b,a,body);
        }
      }
      // Continuous multi-stage side sill with a visible carbon lower blade.
      for(const side of [-1,1]){
        const sillPoint=(z,y,offset)=>[side*(sideSkinX(z,y)+offset),y,z];
        const a=sillPoint(1.10,.18,.025),b=sillPoint(-1.70,.18,.025);
        const c=sillPoint(-1.58,.34,.030),d=sillPoint(.98,.34,.030);
        if(side>0)pushQuad(data,d,c,b,a,hondaCarbon);else pushQuad(data,a,b,c,d,hondaCarbon);
        const e=sillPoint(1.03,.155,.055),f=sillPoint(-1.66,.155,.055);
        const g=sillPoint(-1.62,.185,.055),h=sillPoint(1.00,.185,.055);
        if(side>0)pushQuad(data,h,g,f,e,parseHex(car.accent));else pushQuad(data,e,f,g,h,parseHex(car.accent));
        // Rear quarter extraction slots and a short diagonal airflow blade.
        for(let vent=0;vent<4;vent++){
          const z=-.86-vent*.105,y=.78;
          const x=side*(sideSkinX(z,y)+.025);
          boxData(data,[x,y,z],[.022,.018,.075],hondaCarbon);
        }
      }
      // Squared-off hatch tail with thin full-width LED clusters and a deep diffuser.
      boxData(data,[0,.58,hondaRearZ],[1.92,.39,.105],hondaDark);
      boxData(data,[0,.355,hondaRearZ-.035],[1.78,.18,.115],hondaCarbon);
      for(const side of [-1,1]){
        boxData(data,[side*.68,.735,hondaRearZ-.075],[.60,.115,.075],hondaCarbon);
        pushQuad(data,[side*.96,.71,hondaRearZ-.12],[side*.40,.71,hondaRearZ-.12],
          [side*.46,.765,hondaRearZ-.12],[side*.92,.765,hondaRearZ-.12],tail);
        boxData(data,[side*.68,.742,hondaRearZ-.145],[.43,.018,.016],'#ff6b72');
        boxData(data,[side*.90,.43,hondaRearZ-.09],[.15,.19,.07],hondaCarbon);
      }
      // Sloped undertray, seven diffuser tunnels and a broad trailing lip.
      pushQuad(data,[-.98,.30,-2.17],[.98,.30,-2.17],
        [.90,.135,-2.54],[-.90,.135,-2.54],hondaCarbon);
      for(const x of [-.88,-.62,-.36,-.12,.12,.36,.62,.88]){
        boxData(data,[x,.205,-2.36],[.035,.16,.43],x===0?accent:hondaDark);
      }
      boxData(data,[0,.125,-2.49],[2.10,.045,.22],hondaCarbon);
      for(const side of [-1,1]){
        pushQuad(data,[side*.89,.27,-2.20],[side*1.02,.22,-2.14],
          [side*.98,.16,-2.48],[side*.86,.16,-2.48],hondaCarbon);
      }
      // Large GT500 swan-neck-style rear wing: twin uprights, deep mainplane,
      // shaped endplates and a contrasting trailing flap.
      for(const x of [-.62,.62]){
        pushQuad(data,[x-.045,.96,-2.24],[x+.045,.96,-2.24],
          [x+.055,1.54,-2.31],[x-.055,1.54,-2.31],hondaDark);
        boxData(data,[x,1.18,-2.22],[.075,.36,.11],hondaCarbon);
      }
      pushQuad(data,[-1.27,1.555,-2.43],[1.27,1.555,-2.43],
        [1.20,1.575,-2.10],[-1.20,1.575,-2.10],hondaDark);
      pushQuad(data,[-1.22,1.582,-2.29],[1.22,1.582,-2.29],
        [1.18,1.592,-2.12],[-1.18,1.592,-2.12],parseHex(car.accent));
      for(const side of [-1,1]){
        pushQuad(data,[side*1.20,1.27,-2.42],[side*1.27,1.27,-2.42],
          [side*1.27,1.65,-2.12],[side*1.20,1.65,-2.12],hondaCarbon);
        pushQuad(data,[side*1.205,1.34,-2.34],[side*1.275,1.34,-2.34],
          [side*1.275,1.39,-2.25],[side*1.205,1.39,-2.25],parseHex(car.accent));
      }
    }
    if(data.length===0||data.length%10!==0||!data.every(Number.isFinite))throw new Error(`車両メッシュの形状データが不正です (${car.id||'unknown'})`);
    const arr=new Float32Array(data),buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);
    const result={buffer,count:arr.length/10,data:arr,sideLivery,nissanLowerSideLivery,nissanMiddleSideLivery,nissanUpperSideLivery,hoodLivery,roofLivery,deckLivery};carBuffers.set(key,result);return result;
  }
  function exportCarGLB(car){
    if(!car)throw new Error('書き出す車両が選択されていません');
    // The export button can be used before the showroom has initialized WebGL.
    // Build the CPU-side meshes only after a valid context and shader state exist.
    if(!gl||gl.isContextLost?.()){
      gl=null;
      try{init();}catch(error){
        throw new Error('3D書き出し用の描画環境を初期化できません：'+(error?.message||error));
      }
    }
    if(!gl||gl.isContextLost?.())throw new Error('WebGLが利用できないため3Dモデルを作成できません');
    const body=getCarBuffer(car),wheel=getWheelBuffer(car);
    if(!body.data||!wheel.data)throw new Error('3DメッシュのCPUデータを取得できません');
    const wheelOffsets=[[-.99,.38,-1.40],[.99,.38,-1.40],[-.99,.38,1.38],[.99,.38,1.38]];
    const totalFloats=body.data.length+wheel.data.length*wheelOffsets.length;
    const vertices=new Float32Array(totalFloats);
    vertices.set(body.data,0);
    let cursor=body.data.length;
    for(const [ox,oy,oz] of wheelOffsets){
      for(let i=0;i<wheel.data.length;i+=10){
        vertices[cursor++]=wheel.data[i]+ox;
        vertices[cursor++]=wheel.data[i+1]+oy;
        vertices[cursor++]=wheel.data[i+2]+oz;
        vertices[cursor++]=wheel.data[i+3];
        vertices[cursor++]=wheel.data[i+4];
        vertices[cursor++]=wheel.data[i+5];
        vertices[cursor++]=wheel.data[i+6];
        vertices[cursor++]=wheel.data[i+7];
        vertices[cursor++]=wheel.data[i+8];
        vertices[cursor++]=wheel.data[i+9];
      }
    }
    const vertexCount=vertices.length/10;
    let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<vertices.length;i+=10)for(let k=0;k<3;k++){
      const v=vertices[i+k];if(!Number.isFinite(v))throw new Error('車両メッシュに不正な座標があります');
      min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v);
    }
    const bin=vertices.buffer,byteLength=vertices.byteLength;
    const gltf={
      asset:{version:'2.0',generator:'GT500 Circuit Racer Vehicle Exporter'},
      scene:0,scenes:[{nodes:[0]}],
      nodes:[{name:'No.'+String(car.no||car.id)+' '+String(car.name||car.model||'GT500'),mesh:0}],
      meshes:[{name:String(car.name||car.model||'GT500'),primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},indices:undefined,material:0,mode:4}]}],
      materials:[{name:'GT500 painted body and components',pbrMetallicRoughness:{metallicFactor:.28,roughnessFactor:.48},doubleSided:true}],
      buffers:[{byteLength}],
      bufferViews:[{buffer:0,byteOffset:0,byteLength,byteStride:40,target:34962}],
      accessors:[
        {bufferView:0,byteOffset:0,componentType:5126,count:vertexCount,type:'VEC3',min,max},
        {bufferView:0,byteOffset:12,componentType:5126,count:vertexCount,type:'VEC3'},
        {bufferView:0,byteOffset:24,componentType:5126,count:vertexCount,type:'VEC4',normalized:false}
      ]
    };
    const encoder=new TextEncoder(),jsonBytes=encoder.encode(JSON.stringify(gltf));
    const jsonLength=(jsonBytes.length+3)&~3,binLength=(byteLength+3)&~3;
    const totalLength=12+8+jsonLength+8+binLength;
    const out=new ArrayBuffer(totalLength),view=new DataView(out);
    view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,totalLength,true);
    view.setUint32(12,jsonLength,true);view.setUint32(16,0x4e4f534a,true);
    new Uint8Array(out,20,jsonBytes.length).set(jsonBytes);
    new Uint8Array(out,20+jsonBytes.length,jsonLength-jsonBytes.length).fill(0x20);
    const binHeader=20+jsonLength;
    view.setUint32(binHeader,binLength,true);view.setUint32(binHeader+4,0x004e4942,true);
    new Uint8Array(out,binHeader+8,byteLength).set(new Uint8Array(bin));
    const blob=new Blob([out],{type:'model/gltf-binary'});
    if(!blob.size)throw new Error('GLBファイルが空になりました');
    const anchor=document.createElement('a'),url=URL.createObjectURL(blob);
    const safeName=String(car.no||car.id||'GT500').replace(/[^a-z0-9_-]/gi,'_');
    anchor.href=url;anchor.download='GT500_'+safeName+'.glb';
    anchor.style.display='none';
    document.body.appendChild(anchor);
    try{anchor.click();}
    catch(error){URL.revokeObjectURL(url);throw new Error('ブラウザがダウンロードを開始できません：'+(error?.message||error));}
    setTimeout(()=>{anchor.remove();URL.revokeObjectURL(url);},30000);
    return {vertexCount,byteLength,filename:anchor.download};
  }
  async function prepareCars(list=window.GT500CarEntries||window.GT500Cars||[],driverCar=null){
    // A failed showroom initialization must not make every later race attempt fail.
    // Recreate the renderer against the currently connected garage canvas if needed.
    if(!rendererReady||!gl||gl.isContextLost?.()){
      if(gl?.isContextLost?.())invalidateLostContextResources();
      resetFailedRendererInit();
      init();
    }
    if(!rendererReady||!gl||gl.isContextLost?.())throw new Error('標準車体をGPUへ登録できません。WebGLの初期化を確認してください。');
    await restoreVehicleModels();
    const cars=Array.isArray(list)?list.filter(Boolean):[];
    const requiredMakers=['honda','toyota','nissan'];
    const missing=requiredMakers.filter(maker=>!importedVehicleMeshes.get(maker)?.glbVehicle);
    if(missing.length)throw new Error('レース開始には各メーカーのGLB標準3D車体が必要です。簡易ポリゴン車体への代替は行いません：'+missing.join('・'));
    for(const car of cars){
      const body=getImportedVehicleMesh(car);
      if(!body)throw new Error('No.'+(car?.no||'?')+' の標準3D車体データが見つかりません。');
      if(!body.glbVehicle)throw new Error('No.'+(car?.no||'?')+' のGLB標準3D車体が登録されていません。');
      getWheelBuffer(car);
    }
    if(driverCar){getCockpitBuffer(driverCar);getSteeringWheelBuffer(driverCar);}
    // Start SVG livery decode and GPU upload before the race RAF loop begins.
    // This prevents late IMG.onload callbacks from monopolizing a live race frame.
    for(const car of cars)ensureLiveryTexture(car);
    const pendingLiveries=Array.from(liveryTextures.values())
      .filter(state=>state?.loading&&state?.readyPromise).map(state=>state.readyPromise);
    if(pendingLiveries.length)await Promise.all(pendingLiveries);
    return true;
  }
  const COURSE_GPU_FIELDS=['runoffAreas','roadOverlay','pitLaneOverlay','outerBarrier','startGrid','trackDetails','brakingBoards','suzukaScenery','suzukaTerrain','motegiTerrain','fujiTerrain','regionalScenery'];
  function clearGlErrors(){
    if(!gl)return;
    for(let i=0;i<16;i++)if(gl.getError()===gl.NO_ERROR)break;
  }
  function glErrorLabel(code){
    if(code===gl.OUT_OF_MEMORY)return 'GPUメモリ不足 (OUT_OF_MEMORY)';
    if(code===gl.INVALID_VALUE)return '転送サイズ不正 (INVALID_VALUE)';
    if(code===gl.INVALID_OPERATION)return 'GPU転送操作エラー (INVALID_OPERATION)';
    if(code===gl.CONTEXT_LOST_WEBGL)return 'WebGLコンテキスト喪失';
    return 'WebGLエラー '+code;
  }
  function verifyGlTransfer(label){
    const code=gl.getError();
    if(code!==gl.NO_ERROR)throw new Error(label+': '+glErrorLabel(code));
    if(gl.isContextLost?.())throw new Error(label+': WebGLコンテキストが失われました');
  }
  // Transfer scenery vertices with a small reusable staging array.
  // Avoid duplicating a complete JS number array into a second full-size Float32Array.
  function uploadStaticCourseMesh(data,label,spatialChunks=false,verticesPerChunk=6144){
    if(!data||!data.length)return null;
    if(data.length%10!==0)throw new Error(label+': 頂点データの形式が不正です');
    const count=data.length/10,byteLength=data.length*Float32Array.BYTES_PER_ELEMENT;
    // Keep large trackside environments in contiguous draw ranges with bounds. This
    // preserves every authored vertex while allowing distant scenery to be skipped.
    let chunks=null;
    if(spatialChunks){
      chunks=[];
      const chunkVertexLimit=Math.max(6,Math.floor((Number(verticesPerChunk)||6144)/6)*6);
      for(let first=0;first<count;first+=chunkVertexLimit){
        const end=Math.min(count,first+chunkVertexLimit);
        let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
        for(let vertex=first;vertex<end;vertex++){
          const offset=vertex*10,x=data[offset],y=data[offset+1],z=data[offset+2];
          if(x<minX)minX=x;if(x>maxX)maxX=x;
          if(y<minY)minY=y;if(y>maxY)maxY=y;
          if(z<minZ)minZ=z;if(z>maxZ)maxZ=z;
        }
        const cx=(minX+maxX)*.5,cy=(minY+maxY)*.5,cz=(minZ+maxZ)*.5;
        chunks.push({first,count:end-first,x:cx,y:cy,z:cz,
          radius:Math.hypot(maxX-minX,maxY-minY,maxZ-minZ)*.5});
      }
    }
    const buffer=gl.createBuffer();
    if(!buffer){data.length=0;throw new Error(label+': GPUバッファを確保できません');}
    try{
      clearGlErrors();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,byteLength,gl.STATIC_DRAW);
      verifyGlTransfer(label+' GPU領域確保');
      // 32K floats = 128 KiB temporary CPU memory, independent of mesh size.
      const chunkFloats=32*1024;
      let staging;
      try{staging=new Float32Array(Math.min(chunkFloats,data.length));}
      catch(error){throw new Error('CPU作業メモリを確保できません: '+(error?.message||error));}
      const uploadChunkCount=Math.ceil(data.length/chunkFloats);
      for(let start=0;start<data.length;start+=chunkFloats){
        const length=Math.min(chunkFloats,data.length-start);
        for(let i=0;i<length;i++)staging[i]=data[start+i];
        gl.bufferSubData(gl.ARRAY_BUFFER,start*Float32Array.BYTES_PER_ELEMENT,staging.subarray(0,length));
        verifyGlTransfer(label+' CPU→GPU転送 '+Math.floor(start/chunkFloats+1)+'/'+uploadChunkCount);
      }
      return {buffer,count,byteLength,chunks};
    }catch(error){
      try{gl.deleteBuffer(buffer);}catch{}
      throw new Error(label+' ('+(byteLength/1048576).toFixed(2)+' MB): '+(error?.message||error));
    }finally{
      data.length=0;
    }
  }
  function uploadMainCourseMesh(course){
    // The former Suzuka visual mesh contained misplaced buildings and road fragments.
    // Rebuild its racing surface from the measured centreline and GSI elevation profile.
    if(course.id==='suzuka'||course.id==='motegi'){
      if(!courseBuffer)courseBuffer=gl.createBuffer();
      if(!courseBuffer)throw new Error('鈴鹿のコース用GPUバッファを確保できません');
      clearGlErrors();gl.bindBuffer(gl.ARRAY_BUFFER,courseBuffer);
      gl.bufferData(gl.ARRAY_BUFFER,0,gl.STATIC_DRAW);
      verifyGlTransfer((course.id==='motegi'?'茂木':'鈴鹿')+'の旧コースメッシュ除外');
      course.vertexCount=0;return;
    }
    const source=course.meshBytes;
    const bytes=ArrayBuffer.isView(source)
      ?new Uint8Array(source.buffer,source.byteOffset,source.byteLength)
      :new Uint8Array(source);
    if(bytes.byteLength<28*1000||bytes.byteLength%28!==0)
      throw new Error('コース本体のCPUデータ長が不正です ('+bytes.byteLength+' bytes)');
    if(!courseBuffer)courseBuffer=gl.createBuffer();
    if(!courseBuffer)throw new Error('コース本体用GPUバッファを確保できません');

    // The legacy Suzuka visual mesh includes duplicate/decorative geometry in the
    // racing corridor. Rebuild that corridor from the path, kerbs and runoff meshes
    // instead of allowing old structures or road fragments to sit on the asphalt.
    const maskSuzukaCorridor=course.id==='suzuka'&&course.spatialIndex&&currentCourse===course
      &&bytes.byteLength%84===0;
    const floats=maskSuzukaCorridor
      ?new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4):null;
    const triangleCount=bytes.byteLength/84;
    const triangleOnTrack=index=>{
      const k=index*21;
      const x=(floats[k]+floats[k+7]+floats[k+14])/3;
      const z=(floats[k+2]+floats[k+9]+floats[k+16])/3;
      return projectPosition(x,z,null,false).distance<=course.width*.5+1.15;
    };
    let keptTriangles=triangleCount;
    if(maskSuzukaCorridor){
      keptTriangles=0;
      for(let triangle=0;triangle<triangleCount;triangle++){
        if(!triangleOnTrack(triangle))keptTriangles++;
      }
      // Fail safe if the filter would remove an implausibly large share of the source.
      if(keptTriangles<triangleCount*.35||keptTriangles===0)keptTriangles=triangleCount;
    }
    const uploadBytes=keptTriangles*84;
    course.vertexCount=keptTriangles*3;
    clearGlErrors();
    gl.bindBuffer(gl.ARRAY_BUFFER,courseBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,uploadBytes,gl.STATIC_DRAW);
    verifyGlTransfer('コース本体 GPU領域確保');
    if(maskSuzukaCorridor&&keptTriangles!==triangleCount){
      // Bounded staging memory avoids making a second full-size CPU mesh copy.
      const stagingBytes=Math.max(84,Math.floor((256*1024)/84)*84);
      const staging=new Uint8Array(Math.min(stagingBytes,uploadBytes));
      let filled=0,destination=0,chunk=0;
      const flush=()=>{
        if(!filled)return;
        gl.bufferSubData(gl.ARRAY_BUFFER,destination,staging.subarray(0,filled));
        verifyGlTransfer('鈴鹿コース通行帯の再構築 '+(++chunk));
        destination+=filled;filled=0;
      };
      for(let triangle=0;triangle<triangleCount;triangle++){
        if(triangleOnTrack(triangle))continue;
        const offset=triangle*84;
        if(filled+84>staging.length)flush();
        staging.set(bytes.subarray(offset,offset+84),filled);
        filled+=84;
      }
      flush();
    }else{
      const chunkBytes=256*1024,chunks=Math.ceil(bytes.byteLength/chunkBytes);
      for(let offset=0;offset<bytes.byteLength;offset+=chunkBytes){
        const end=Math.min(bytes.byteLength,offset+chunkBytes);
        gl.bufferSubData(gl.ARRAY_BUFFER,offset,bytes.subarray(offset,end));
        verifyGlTransfer('コース本体 CPU→GPU転送 '+Math.floor(offset/chunkBytes+1)+'/'+chunks);
      }
    }
  }
  function disposeCourseGpuResources(course){
    if(!course||!gl)return;
    for(const key of COURSE_GPU_FIELDS){
      const resource=course[key];
      if(resource?.buffer){try{gl.deleteBuffer(resource.buffer);}catch{}}
      course[key]=null;
    }
  }
  function switchActiveCourse(nextCourse){
    if(currentCourse&&currentCourse!==nextCourse){
      const previous=currentCourse;
      disposeCourseGpuResources(previous);
      if(cache.get(previous.id)===previous)cache.delete(previous.id);
      // Drop the previous full road buffer before allocating the next circuit.
      if(courseBuffer&&gl){try{gl.deleteBuffer(courseBuffer);}catch{}}
      courseBuffer=null;vertexCount=0;
    }
    currentCourse=nextCourse;
  }
  function invalidateLostContextResources(){
    for(const course of cache.values())for(const key of COURSE_GPU_FIELDS)course[key]=null;
    carBuffers.clear();vehicleLiveryMeshes.clear();
    for(const state of liveryTextures.values())finishLiveryTextureLoad(state,false);
    liveryTextures.clear();
    liveryAnisoContext=null;liveryAnisoExtension=null;liveryAnisoMax=1;
    liveryBuildTarget=null;cockpitBuffers.clear();steeringWheelBuffers.clear();
    brakeLightBuffers.clear();headlightGlowBuffers.clear();brakeCaliperBuffers.clear();
    wheelBuffers.clear();wheelSpinPhases.clear();
    vehicleShadowBuffer=null;showroomGround=null;showroomPlatform=null;
    environmentTextureSharp=null;environmentTextureSoft=null;
    courseBuffer=null;vertexCount=0;
    particleBuffer=null;skidMarkBuffer=null;vehicleInstancing=null;vehicleInstanceBuffer=null;
    smokeUploadAt=0;smokeVertexCount=0;smokeGpuAllocated=false;
    skidMarkUploadAt=0;skidMarkVertexCount=0;skidMarkGpuAllocated=false;
  }
  function releaseTransientGpuResourcesForCourse(){
    const deleteBuffer=buffer=>{if(buffer&&gl)try{gl.deleteBuffer(buffer);}catch{}};
    for(const map of [carBuffers,cockpitBuffers,steeringWheelBuffers,brakeLightBuffers,headlightGlowBuffers,brakeCaliperBuffers,wheelBuffers]){
      for(const resource of map.values())deleteBuffer(resource?.buffer);
      map.clear();
    }
    for(const resource of vehicleLiveryMeshes.values())if(resource?.owned)deleteBuffer(resource.buffer);
    vehicleLiveryMeshes.clear();
    deleteBuffer(vehicleShadowBuffer);vehicleShadowBuffer=null;
    deleteBuffer(showroomGround?.buffer);showroomGround=null;
    deleteBuffer(showroomPlatform?.buffer);showroomPlatform=null;
    // Particle/skid buffers are reused by the race loop; keep the handles created by init().
    smokeUploadAt=0;smokeVertexCount=0;
    skidMarkUploadAt=0;skidMarkVertexCount=0;
    wheelSpinPhases.clear();
  }
  async function fetchCourseAsset(url,label,decode,attempts=3){
    let lastError=null;
    for(let attempt=1;attempt<=attempts;attempt++){
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),label.includes('メッシュ')?90000:45000);
      try{
        const requestUrl=new URL(url,document.baseURI);
        if(attempt>1)requestUrl.searchParams.set('_retry',String(Date.now())+'-'+attempt);
        const response=await fetch(requestUrl.href,{cache:'no-store',credentials:'same-origin',signal:controller.signal});
        if(!response.ok){
          const error=new Error(`${label}の取得に失敗しました (HTTP ${response.status})`);
          error.retryable=response.status===408||response.status===425||response.status===429||response.status>=500;
          throw error;
        }
        const rawLength=response.headers.get('content-length');
        const contentEncoding=(response.headers.get('content-encoding')||'identity').toLowerCase();
        const expectedLength=rawLength!==null?Number(rawLength):0;
        let bytes;
        // Fetch may transparently decompress encoded responses. In that case the
        // wire Content-Length is not the decoded ArrayBuffer length, so don't pre-size.
        if(response.body?.getReader&&contentEncoding==='identity'&&Number.isSafeInteger(expectedLength)&&expectedLength>0&&expectedLength<=256*1024*1024){
          const target=new ArrayBuffer(expectedLength),targetView=new Uint8Array(target);
          const reader=response.body.getReader();let received=0;
          try{
            while(true){
              const part=await reader.read();
              if(part.done)break;
              if(received+part.value.byteLength>expectedLength){
                const error=new Error(`${label}の転送サイズがContent-Lengthを超えました。`);
                error.retryable=true;throw error;
              }
              targetView.set(part.value,received);received+=part.value.byteLength;
            }
          }catch(error){
            try{await reader.cancel();}catch{}
            throw error;
          }finally{reader.releaseLock();}
          if(received!==expectedLength){
            const error=new Error(`${label}が途中で切断されました (${received}/${expectedLength} bytes)。`);
            error.retryable=true;throw error;
          }
          bytes=target;
        }else{
          bytes=await response.arrayBuffer();
        }
        if(!bytes.byteLength)throw new Error(`${label}が空のデータでした。`);
        return decode(bytes,response);
      }catch(error){
        lastError=error;
        const retryable=error.name==='AbortError'||error instanceof TypeError||error.retryable===true;
        if(!retryable||attempt===attempts)break;
        await new Promise(resolve=>setTimeout(resolve,350*attempt));
      }finally{clearTimeout(timeout);}
    }
    if(lastError?.name==='AbortError')throw new Error(`${label}の読み込みがタイムアウトしました。通信状態を確認して再試行してください。`);
    throw new Error(lastError?.message||`${label}を読み込めませんでした。`);
  }
  async function loadCourse(trackId,onProgress=null) {
    const report=message=>{try{onProgress?.(message);}catch{}};
    report('3Dコースの読み込みを開始しています…');
    stopShowroom();skidMarkSegments.length=0;skidMarkLast=[null,null];smokeParticles.length=0;smokeSpawnAccumulator=0;
    if (!canvas || !canvas.isConnected) throw new Error('3D描画Canvasが画面に接続されていません。');
    if (!rendererReady || !gl || gl.isContextLost?.()) {
      if(gl?.isContextLost?.())invalidateLostContextResources();
      resetFailedRendererInit();
      init();
    }
    if (gl.isContextLost?.()) throw new Error('WebGLコンテキストが失われています。Chromeのハードウェアアクセラレーションを確認してください。');
    // The garage preview is no longer visible during a race; release its GPU resources first.
    releaseTransientGpuResourcesForCourse();
    const id=COURSE_IDS[trackId] || trackId;
    if(!COURSE_WIDTHS[id]||!COURSE_LENGTHS[id])throw new Error('指定された3Dコースが見つかりません。');
    if(cache.has(id)){
      const cached=cache.get(id);
      switchActiveCourse(cached);
      if(!cached.aiCurveProfile)cached.aiCurveProfile=buildAICurveProfile();
      try{await uploadCourse(report);return currentCourse;}
      catch(error){
        disposeCourseGpuResources(cached);
        if(courseBuffer){try{gl.deleteBuffer(courseBuffer);}catch{}courseBuffer=gl.createBuffer();}
        currentCourse=null;
        throw new Error('3Dコース再転送に失敗しました: '+(error?.message||error));
      }
    }
    report('コースの走行ライン・地形データを取得中…');
    const meshUrl=`./${id}_mesh.bin`,pathUrl='./race_paths.json?v=course-review-final3-20261223';
    const [meshBytes,pathBytes]=await Promise.all([
      (id==='suzuka'||id==='motegi')?Promise.resolve(null):fetchCourseAsset(meshUrl,`${id} 3Dコースメッシュ`,bytes=>bytes),
      fetchCourseAsset(pathUrl,'3D走行ライン',bytes=>{
        let parsed;
        try{parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
        catch{throw new Error('走行ラインJSONの形式が正しくありません。');}
        return parsed;
      })
    ]);
    if(meshBytes&&(meshBytes.byteLength<28*1000||meshBytes.byteLength%28!==0))
      throw new Error(`${id}の3Dメッシュデータが不完全です（${meshBytes.byteLength.toLocaleString()} bytes）。再読み込みしてください。`);
    const path=pathBytes?.courses?.[id];
    if(!Array.isArray(path)||path.length<100||path.some(p=>!Array.isArray(p)||p.length<3||!p.slice(0,3).every(Number.isFinite)))
      throw new Error(`${id}の走行ラインデータが欠落または破損しています。`);
    const expectedLength=COURSE_LENGTHS[id];
    let measuredLength=0,maxUphillGradePercent=0,maxDownhillGradePercent=0;
    const routeDistances=new Float64Array(path.length+1);
    for(let i=0;i<path.length;i++){
      const a=path[i],b=path[(i+1)%path.length];
      const segmentLength=Math.hypot(b[0]-a[0],b[2]-a[2]);
      if(!Number.isFinite(segmentLength)||segmentLength<.25||segmentLength>20){
        throw new Error(`${id}の走行ラインに異常な区間長があります（${i}番目：${segmentLength.toFixed(2)}m）。`);
      }
      measuredLength+=segmentLength;
      routeDistances[i+1]=measuredLength;
      const gradePercent=(b[1]-a[1])/segmentLength*100;
      maxUphillGradePercent=Math.max(maxUphillGradePercent,gradePercent);
      maxDownhillGradePercent=Math.min(maxDownhillGradePercent,gradePercent);
    }
    const lengthError=Math.abs(measuredLength-expectedLength)/expectedLength;
    if(lengthError>.015){
      throw new Error(`${id}の走行ライン全長がコース諸元と一致しません（${measuredLength.toFixed(1)}m / ${expectedLength.toFixed(1)}m）。`);
    }
    const metadata=pathBytes?.metadata?.[id]||{};
    const elevationLimits=metadata.elevationProfileProcessing||{};
    if(Number.isFinite(elevationLimits.officialMaximumUphillGradePercent)&&
       maxUphillGradePercent>elevationLimits.officialMaximumUphillGradePercent+.12){
      throw new Error(`${id}の上り勾配が公式諸元の上限を超えています（${maxUphillGradePercent.toFixed(2)}%）。`);
    }
    if(Number.isFinite(elevationLimits.officialMaximumDownhillGradePercent)&&
       maxDownhillGradePercent<-(elevationLimits.officialMaximumDownhillGradePercent+.12)){
      throw new Error(`${id}の下り勾配が公式諸元の上限を超えています（${maxDownhillGradePercent.toFixed(2)}%）。`);
    }
    if(Array.isArray(metadata.crossSlope)){
      if(metadata.crossSlope.length!==path.length||metadata.crossSlope.some(value=>!Number.isFinite(value)||Math.abs(value)>.120001)){
        throw new Error(`${id}の横断勾配データの点数または値が走行ラインと一致しません。`);
      }
    }
    for(const range of metadata.bridgeFlagRanges||[]){
      if(!Number.isFinite(Number(range.start))||!Number.isFinite(Number(range.end))||
         Number(range.start)<0||Number(range.end)<=Number(range.start)||Number(range.end)>expectedLength+1){
        throw new Error(`${id}の立体交差区間データが不正です。`);
      }
    }
    const samplePathAtDistance=distance=>{
      let index=0;
      while(index<path.length-1&&routeDistances[index+1]<distance)index++;
      const segmentLength=Math.max(.000001,routeDistances[index+1]-routeDistances[index]);
      const t=Math.max(0,Math.min(1,(distance-routeDistances[index])/segmentLength));
      const a=path[index],b=path[(index+1)%path.length];
      return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
    };
    for(const crossing of metadata.gradeSeparatedCrossings||[]){
      for(const key of ['lowerDistance','upperDistance']){
        if(!Number.isFinite(Number(crossing[key]))||Number(crossing[key])<0||Number(crossing[key])>expectedLength){
          throw new Error(`${id}の立体交差位置データが不正です。`);
        }
      }
      const lower=samplePathAtDistance(Number(crossing.lowerDistance));
      const upper=samplePathAtDistance(Number(crossing.upperDistance));
      const markerX=Number(crossing.x),markerZ=Number(crossing.z);
      if(Number.isFinite(markerX)&&Number.isFinite(markerZ)){
        const markerError=Math.max(
          Math.hypot(lower[0]-markerX,lower[2]-markerZ),
          Math.hypot(upper[0]-markerX,upper[2]-markerZ)
        );
        if(markerError>3){
          throw new Error(`${id}の立体交差位置が走行ラインと一致しません（誤差${markerError.toFixed(1)}m）。`);
        }
      }
      const verticalGap=Math.abs(lower[1]-upper[1]);
      if(Number.isFinite(Number(crossing.verticalGap))&&Math.abs(verticalGap-Number(crossing.verticalGap))>1){
        throw new Error(`${id}の立体交差の上下差が登録値と一致しません。`);
      }
    }
    let previousSectionEnd=-Infinity;
    for(const section of metadata.sections||[]){
      const start=Number(section.start),end=Number(section.end);
      if(!Number.isFinite(start)||!Number.isFinite(end)||
         start<0||end<=start||end>expectedLength+1||start<previousSectionEnd-.1){
        throw new Error(`${id}のコース区間データが不正または重複しています。`);
      }
      previousSectionEnd=end;
    }
    const c={
      id,meshBytes,vertexCount:meshBytes?meshBytes.byteLength/28:0,path,
      width:COURSE_WIDTHS[id],length:COURSE_LENGTHS[id],
      roadCross:Array.isArray(metadata.crossSlope)?metadata.crossSlope:null,
      bridgeFlagRanges:Array.isArray(metadata.bridgeFlagRanges)?metadata.bridgeFlagRanges:[],
      gradeSeparatedCrossings:Array.isArray(metadata.gradeSeparatedCrossings)?metadata.gradeSeparatedCrossings:[],
      sectionRanges:Array.isArray(metadata.sections)?metadata.sections:[],
      spatialIndex:buildCourseSpatialIndex(path)
    };
    switchActiveCourse(c);
    c.aiCurveProfile=buildAICurveProfile();
    try{
      await uploadCourse(report);
      cache.set(id,c);
    }catch(error){
      disposeCourseGpuResources(c);
      if(courseBuffer){try{gl.deleteBuffer(courseBuffer);}catch{}courseBuffer=gl.createBuffer();}
      currentCourse=null;
      throw new Error(`3DコースのCPUデータ受け渡し／GPU転送に失敗しました: ${error?.message||error}`);
    }
    return currentCourse;
  }
  // Rendering-only LOD: preserve the full precision path for physics, but cap
  // decorative mesh density so lower-memory Chromebooks can upload the course.
  function visualPath(course,maxPoints=1800){
    const pts=course.path;
    if(pts.length<=maxPoints)return pts;
    const stride=Math.ceil(pts.length/maxPoints),out=[];
    for(let i=0;i<pts.length;i+=stride)out.push(pts[i]);
    return out.length>=100?out:pts;
  }
  function buildRoadOverlay(course){
    const pts=visualPath(course),n=pts.length,halfWidth=course.width*.5;
    const lift=course.id==='motegi'?.85:course.id==='suzuka'?.06:.48;
    const data=[],color=[.27,.29,.31,1];
    const edges=pts.map((p,i)=>{
      const prev=pts[(i+n-1)%n],next=pts[(i+1)%n];
      const dx=next[0]-prev[0],dz=next[2]-prev[2],len=Math.hypot(dx,dz)||1;
      const rx=dz/len,rz=-dx/len,bank=Number(course.roadCross?.[i])||0;
      return {
        left:[p[0]-rx*halfWidth,p[1]+lift-bank*halfWidth,p[2]-rz*halfWidth],
        right:[p[0]+rx*halfWidth,p[1]+lift+bank*halfWidth,p[2]+rz*halfWidth]
      };
    });
    // Follow the measured vertical profile and cross-slope through every corner.
    for(let i=0;i<n;i++){
      const a=edges[i],b=edges[(i+1)%n];
      pushQuad(data,a.left,b.left,b.right,a.right,color);
    }
    return uploadStaticCourseMesh(data,'路面メッシュ',true,384);
  }

  function naturalTerrainColor(x,z,seed=0,roadDistance=Infinity,trackHalfWidth=7){
    // Low-frequency rolling patches, medium field variation and sub-patch breakup.
    // A subtle soil-to-turf transition forms a believable worn verge around the circuit.
    const broad=Math.sin(x*.013+seed*.7+Math.cos(z*.009-seed)*.9)
      *Math.cos(z*.016-seed*.5);
    const middle=Math.sin(x*.081+z*.057+seed*1.9)
      *Math.sin(z*.069-x*.047+seed*.4);
    const fine=Math.sin((x+z)*.31+Math.sin(x*.17-z*.13)*1.6);
    const tone=Math.max(0,Math.min(1,.50+broad*.17+middle*.105+fine*.035));
    // A mottled base palette avoids the single-tone green carpet effect.
    const soilNoise=Math.sin(x*.47+z*.31+seed*2.3)*Math.sin(z*.39-x*.22+seed*.8);
    let r=43+tone*13+soilNoise*3.8,g=76+tone*24+soilNoise*5.2,b=46+tone*15+soilNoise*3.2;
    const edgeDistance=roadDistance-trackHalfWidth;
    const edgeT=Math.max(0,Math.min(1,(edgeDistance-2.5)/13.5));
    const smoothEdge=edgeT*edgeT*(3-2*edgeT);
    const wornVerge=(1-smoothEdge)*.30;
    r=r*(1-wornVerge)+104*wornVerge;
    g=g*(1-wornVerge)+91*wornVerge;
    b=b*(1-wornVerge)+70*wornVerge;
    // Bake a narrow, soft contact-darkening band where turf meets the racing surface.
    // This is generated with the static terrain mesh, not evaluated every frame.
    const edgeShadow=Math.exp(-Math.pow((edgeDistance-1.15)/1.35,2))*.105;
    const compactedSoil=Math.exp(-Math.pow((edgeDistance-3.6)/2.5,2))*.075;
    const edgeDarken=1-edgeShadow-compactedSoil;
    r*=edgeDarken;g*=edgeDarken;b*=edgeDarken;
    r=Math.round(Math.max(0,Math.min(255,r)));g=Math.round(Math.max(0,Math.min(255,g)));b=Math.round(Math.max(0,Math.min(255,b)));
    return '#'+[r,g,b].map(value=>value.toString(16).padStart(2,'0')).join('');
  }
  function appendTerrainGrass(data,a,b,c,d,roadDistance,half,cellX,cellZ,seed){
    // Actual crossed blade geometry supplements the shaded turf material near
    // the circuit edge. It is baked into the terrain mesh and culled with its chunk.
    const verge=Math.max(0,Math.min(1,(roadDistance-(half+8))/12));
    const fade=Math.max(0,Math.min(1,(86-roadDistance)/26));
    const density=verge*fade;
    if(density<.12)return;
    const hash=(x,z,k=0)=>{
      const v=Math.sin(x*127.1+z*311.7+k*74.7+seed*19.19)*43758.5453;
      return v-Math.floor(v);
    };
    const chance=hash(cellX,cellZ);
    if(chance>.18+density*.49)return;
    const centerX=(a[0]+b[0]+c[0]+d[0])*.25;
    const centerY=(a[1]+b[1]+c[1]+d[1])*.25+.025;
    const centerZ=(a[2]+b[2]+c[2]+d[2])*.25;
    const clusterCount=chance>.52?2:1;
    const palette=['#355f3b','#416c40','#527847','#607746'];
    for(let cluster=0;cluster<clusterCount;cluster++){
      const jitterX=(hash(cellX,cellZ,cluster+1)-.5)*3.2;
      const jitterZ=(hash(cellX,cellZ,cluster+2)-.5)*3.2;
      const x=centerX+jitterX,y=centerY,z=centerZ+jitterZ;
      const phase=hash(cellX,cellZ,cluster+3)*Math.PI*2;
      for(let blade=0;blade<4;blade++){
        const angle=phase+blade*Math.PI*.5+hash(cellX,cellZ,blade+cluster+4)*.34;
        const width=.032+hash(cellX,cellZ,blade+cluster+8)*.026;
        const height=.19+hash(cellX,cellZ,blade+cluster+12)*.20;
        const lean=.045+height*.28;
        const sx=Math.sin(angle),sz=Math.cos(angle),dx=Math.cos(angle),dz=Math.sin(angle);
        const p0=[x-sx*width,y,z+sz*width];
        const p1=[x+sx*width,y,z-sz*width];
        const tip=[x+dx*lean,y+height,z+dz*lean];
        pushTriangle(data,p0,p1,tip,palette[(blade+cluster+Math.floor(chance*7))%palette.length]);
      }
    }
  }
  function appendRefinedTerrainQuad(data,a,b,c,d,roadDistance,half,cellX,cellZ,seed){
    // Split each coarse height-field cell into four static patches. The route/height
    // samples are reused, so refinement adds no extra closest-track queries.
    const point=(u,v)=>{
      const top=[a[0]+(d[0]-a[0])*u,a[1]+(d[1]-a[1])*u,a[2]+(d[2]-a[2])*u];
      const bottom=[b[0]+(c[0]-b[0])*u,b[1]+(c[1]-b[1])*u,b[2]+(c[2]-b[2])*u];
      const x=top[0]+(bottom[0]-top[0])*v;
      const z=top[2]+(bottom[2]-top[2])*v;
      const fade=Math.max(0,Math.min(1,(roadDistance-(half+12))/38));
      const relief=(Math.sin(x*.17+z*.13+seed)*.105
        +Math.sin(z*.39-x*.31+seed*.7)*.042)*fade;
      return [x,top[1]+(bottom[1]-top[1])*v+relief,z];
    };
    for(let row=0;row<2;row++)for(let column=0;column<2;column++){
      const u0=column*.5,u1=(column+1)*.5,v0=row*.5,v1=(row+1)*.5;
      const p0=point(u0,v0),p1=point(u0,v1),p2=point(u1,v1),p3=point(u1,v0);
      const centerX=(p0[0]+p1[0]+p2[0]+p3[0])*.25;
      const centerZ=(p0[2]+p1[2]+p2[2]+p3[2])*.25;
      pushQuad(data,p0,p1,p2,p3,naturalTerrainColor(centerX,centerZ,seed,roadDistance,half));
      appendTerrainGrass(data,p0,p1,p2,p3,roadDistance,half,
        cellX*2+column,cellZ*2+row,seed);
    }
  }
  function buildSuzukaTerrain(course){
    // Broad backdrop terrain can use a lighter centreline sample. The actual road
    // mesh and physics continue to use every original path point.
    const fullPath=course.path,fullCount=fullPath.length;
    if(fullCount<100)return null;
    const stride=Math.max(1,Math.ceil(fullCount/560)),sourceIndices=[];
    for(let i=0;i<fullCount;i+=stride)sourceIndices.push(i);
    if(sourceIndices[sourceIndices.length-1]!==fullCount-1)sourceIndices.push(fullCount-1);
    const pts=sourceIndices.map(i=>fullPath[i]),n=pts.length;
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(const p of pts){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minZ=Math.min(minZ,p[2]);maxZ=Math.max(maxZ,p[2]);}
    const margin=230,steps=96;
    minX-=margin;maxX+=margin;minZ-=margin;maxZ+=margin;
    const dx=(maxX-minX)/steps,dz=(maxZ-minZ)/steps,half=course.width*.5,grid=[],nearestGrid=[],surfaceGrid=[];
    const fullRouteDistance=new Float64Array(fullCount+1);
    for(let i=0;i<fullCount;i++){
      const a=fullPath[i],b=fullPath[(i+1)%fullCount];
      fullRouteDistance[i+1]=fullRouteDistance[i]+Math.hypot(b[0]-a[0],b[2]-a[2]);
    }
    const routeDistance=sourceIndices.map(index=>fullRouteDistance[index]);
    const crossings=(course.gradeSeparatedCrossings||[]).map(c=>({
      lower:Number(c.lowerDistance),upper:Number(c.upperDistance)
    })).filter(c=>Number.isFinite(c.lower)&&Number.isFinite(c.upper));
    const inRange=(value,center,radius)=>Math.abs(value-center)<=radius;
    const segments=pts.map((p,i)=>{
      const sourceIndex=sourceIndices[i],nextIndex=sourceIndices[(i+1)%n];
      const along=routeDistance[i];
      return {
        a:p,b:pts[(i+1)%n],
        bankA:Number(course.roadCross?.[sourceIndex])||0,
        bankB:Number(course.roadCross?.[nextIndex])||0,
        crossingLower:crossings.some(c=>inRange(along,c.lower,150)),
        crossingUpper:crossings.some(c=>inRange(along,c.upper,150))
      };
    });
    for(let iz=0;iz<=steps;iz++){
      const row=[],distanceRow=[],surfaceRow=[],z=minZ+iz*dz;
      for(let ix=0;ix<=steps;ix++){
        const x=minX+ix*dx;
        let bestD2=Infinity,bestSurface=0,bestLateral=0,bestIsUpper=false;
        let lowSurface=Infinity,lowLateral=0,lowD2=Infinity;
        for(const seg of segments){
          const vx=seg.b[0]-seg.a[0],vz=seg.b[2]-seg.a[2],len2=vx*vx+vz*vz||1;
          const t=Math.max(0,Math.min(1,((x-seg.a[0])*vx+(z-seg.a[2])*vz)/len2));
          const px=seg.a[0]+vx*t,pz=seg.a[2]+vz*t,ex=x-px,ez=z-pz,d2=ex*ex+ez*ez;
          if(d2>625&&d2>bestD2+100&&!seg.crossingLower)continue;
          const len=Math.sqrt(len2),rx=vz/len,rz=-vx/len,lateral=ex*rx+ez*rz;
          const roadY=seg.a[1]+(seg.b[1]-seg.a[1])*t,bank=seg.bankA+(seg.bankB-seg.bankA)*t;
          const surface=roadY+lateral*bank;
          if(d2<bestD2){bestD2=d2;bestSurface=surface;bestLateral=lateral;bestIsUpper=seg.crossingUpper;}
          if(seg.crossingLower&&d2<110*110&&d2<lowD2){
            lowD2=d2;lowSurface=surface;lowLateral=lateral;
          }
        }
        // The West Straight/130R bridge is elevated above the Degner exit.
        // Shape the ground from the lower route beneath and around the bridge,
        // then fade back to the normal terrain field rather than creating a hill.
        if(bestIsUpper&&lowD2<110*110&&bestSurface-lowSurface>3){
          const distance=Math.sqrt(lowD2);
          const t=Math.max(0,Math.min(1,(distance-22)/58));
          const smooth=t*t*(3-2*t);
          const blend=1-smooth;
          bestSurface+=(lowSurface-bestSurface)*blend;
          bestLateral+=(lowLateral-bestLateral)*blend;
        }
        const outside=Math.max(0,Math.abs(bestLateral)-half);
        const reliefFade=Math.max(0,Math.min(1,(Math.sqrt(bestD2)-(half+72))/118));
        const relief=reliefFade*(Math.sin(x*.0041+z*.0023)*1.25
          +Math.sin(z*.010-x*.007)*.38+Math.sin(x*.024+z*.019)*.13);
        row.push([x,bestSurface-(.82+Math.min(5.0,outside*.032))+relief,z]);
        distanceRow.push(bestD2);
        surfaceRow.push(bestSurface);
      }
      grid.push(row);nearestGrid.push(distanceRow);surfaceGrid.push(surfaceRow);
    }
    // Gently relax the coarse terrain field outside the racing corridor.
    // Keep the immediate road shoulder anchored, while removing isolated peaks
    // and pits caused by switching between nearby path segments.
    const rawHeights=grid.map(row=>row.map(p=>p[1]));
    for(let iz=1;iz<steps;iz++)for(let ix=1;ix<steps;ix++){
      const distance=Math.sqrt(nearestGrid[iz][ix]);
      const blendT=Math.max(0,Math.min(1,(distance-(half+8))/46));
      if(blendT<=0)continue;
      const blend=(blendT*blendT*(3-2*blendT))*.58;
      let sum=0,weight=0;
      for(let oz=-1;oz<=1;oz++)for(let ox=-1;ox<=1;ox++){
        const w=(ox===0?2:1)*(oz===0?2:1);
        sum+=rawHeights[iz+oz][ix+ox]*w;weight+=w;
      }
      grid[iz][ix][1]=rawHeights[iz][ix]*(1-blend)+(sum/weight)*blend;
    }
    // The terrain must remain below both track edges, including after smoothing.
    // This is especially important where the sampled centreline changes elevation quickly.
    for(let iz=1;iz<steps;iz++)for(let ix=1;ix<steps;ix++){
      const distance=Math.sqrt(nearestGrid[iz][ix]);
      if(distance<=half+28){
        const clearance=1.05+Math.max(0,distance-half)*.012;
        grid[iz][ix][1]=Math.min(grid[iz][ix][1],surfaceGrid[iz][ix]-clearance);
      }
    }
    const data=[];
    for(let z=0;z<steps;z++)for(let x=0;x<steps;x++){
      const a=grid[z][x],b=grid[z+1][x],cc=grid[z+1][x+1],d=grid[z][x+1];
      const roadDistance=Math.sqrt(nearestGrid[z][x]);
      appendRefinedTerrainQuad(data,a,b,cc,d,roadDistance,half,x,z,1.7);
    }
    return uploadStaticCourseMesh(data,'鈴鹿の地形',true);
  }
  function buildFujiTerrain(course){
    const pts=visualPath(course,460),n=pts.length;
    if(n<100)return null;
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(const p of pts){
      minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);
      minZ=Math.min(minZ,p[2]);maxZ=Math.max(maxZ,p[2]);
    }
    const margin=270,steps=88;
    minX-=margin;maxX+=margin;minZ-=margin;maxZ+=margin;
    const dx=(maxX-minX)/steps,dz=(maxZ-minZ)/steps;
    const half=course.width*.5,grid=[],nearest=[],surfaceGrid=[];
    const segments=pts.map((p,i)=>({a:p,b:pts[(i+1)%n]}));
    for(let iz=0;iz<=steps;iz++){
      const row=[],distanceRow=[],surfaceRow=[],z=minZ+iz*dz;
      for(let ix=0;ix<=steps;ix++){
        const x=minX+ix*dx;
        let bestD2=Infinity,bestSurface=0,bestLateral=0;
        for(const seg of segments){
          const vx=seg.b[0]-seg.a[0],vz=seg.b[2]-seg.a[2];
          const len2=vx*vx+vz*vz||1;
          const t=Math.max(0,Math.min(1,((x-seg.a[0])*vx+(z-seg.a[2])*vz)/len2));
          const px=seg.a[0]+vx*t,pz=seg.a[2]+vz*t;
          const ex=x-px,ez=z-pz,d2=ex*ex+ez*ez;
          if(d2>900&&d2>bestD2+140)continue;
          if(d2<bestD2){
            const len=Math.sqrt(len2),rx=vz/len,rz=-vx/len;
            bestD2=d2;
            bestSurface=seg.a[1]+(seg.b[1]-seg.a[1])*t;
            bestLateral=ex*rx+ez*rz;
          }
        }
        const roadDistance=Math.sqrt(bestD2);
        const outside=Math.max(0,roadDistance-half);
        const fadeT=Math.max(0,Math.min(1,(roadDistance-(half+36))/134));
        const hillFade=fadeT*fadeT*(3-2*fadeT);
        const broad=(Math.sin(x*.0018+z*.0011)*1.75
          +Math.sin(z*.0027-x*.0014)*.92)*hillFade;
        const drainage=Math.sin(x*.010+z*.006)*.14*hillFade;
        const roadClearance=1.48+Math.min(7.5,outside*.040);
        row.push([x,bestSurface-roadClearance+broad+drainage,z]);
        distanceRow.push(bestD2);
        surfaceRow.push(bestSurface);
      }
      grid.push(row);nearest.push(distanceRow);surfaceGrid.push(surfaceRow);
    }
    const raw=grid.map(row=>row.map(p=>p[1]));
    for(let iz=1;iz<steps;iz++)for(let ix=1;ix<steps;ix++){
      const distance=Math.sqrt(nearest[iz][ix]);
      const blendT=Math.max(0,Math.min(1,(distance-(half+11))/54));
      if(blendT<=0)continue;
      const blend=(blendT*blendT*(3-2*blendT))*.56;
      let sum=0,weight=0;
      for(let oz=-1;oz<=1;oz++)for(let ox=-1;ox<=1;ox++){
        const w=(ox===0?2:1)*(oz===0?2:1);
        sum+=raw[iz+oz][ix+ox]*w;weight+=w;
      }
      grid[iz][ix][1]=raw[iz][ix]*(1-blend)+(sum/weight)*blend;
    }
    // Hard safety envelope: no relaxed terrain vertex may rise into the racing
    // surface or the immediate run-off, even on the highest positive hill phase.
    for(let iz=1;iz<steps;iz++)for(let ix=1;ix<steps;ix++){
      const distance=Math.sqrt(nearest[iz][ix]);
      if(distance<=half+34){
        const clearance=1.55+Math.max(0,distance-half)*.014;
        grid[iz][ix][1]=Math.min(grid[iz][ix][1],surfaceGrid[iz][ix]-clearance);
      }
    }
    const data=[];
    for(let z=0;z<steps;z++)for(let x=0;x<steps;x++){
      const a=grid[z][x],b=grid[z+1][x],c=grid[z+1][x+1],d=grid[z][x+1];
      const roadDistance=Math.sqrt(nearest[z][x]);
      appendRefinedTerrainQuad(data,a,b,c,d,roadDistance,half,x,z,5.4);
    }
    return uploadStaticCourseMesh(data,'富士のコース周辺地形',true);
  }
  function buildMotegiTerrain(course){
    const pts=visualPath(course,360),n=pts.length;if(n<100)return null;
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(const p of pts){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minZ=Math.min(minZ,p[2]);maxZ=Math.max(maxZ,p[2]);}
    const margin=215,steps=88;
    minX-=margin;maxX+=margin;minZ-=margin;maxZ+=margin;
    const dx=(maxX-minX)/steps,dz=(maxZ-minZ)/steps,half=course.width*.5,grid=[],nearest=[],surfaceGrid=[];
    const segments=pts.map((p,i)=>({a:p,b:pts[(i+1)%n]}));
    for(let iz=0;iz<=steps;iz++){
      const row=[],distanceRow=[],surfaceRow=[],z=minZ+iz*dz;
      for(let ix=0;ix<=steps;ix++){
        const x=minX+ix*dx;
        let bestD2=Infinity,bestSurface=0,bestLateral=0;
        for(const seg of segments){
          const vx=seg.b[0]-seg.a[0],vz=seg.b[2]-seg.a[2],len2=vx*vx+vz*vz||1;
          const t=Math.max(0,Math.min(1,((x-seg.a[0])*vx+(z-seg.a[2])*vz)/len2));
          const px=seg.a[0]+vx*t,pz=seg.a[2]+vz*t,ex=x-px,ez=z-pz,d2=ex*ex+ez*ez;
          if(d2>625&&d2>bestD2+100)continue;
          if(d2<bestD2){
            bestD2=d2;
            bestSurface=seg.a[1]+(seg.b[1]-seg.a[1])*t;
            bestLateral=(ex*vz-ez*vx)/Math.sqrt(len2);
          }
        }
        const roadDistance=Math.sqrt(bestD2),outside=Math.max(0,roadDistance-half);
        const fadeT=Math.max(0,Math.min(1,(roadDistance-(half+22))/74));
        const hillFade=fadeT*fadeT*(3-2*fadeT);
        const gentleRoll=(Math.sin(x*.0021+z*.0012)*.92
          +Math.sin(z*.0031-x*.0017)*.46
          +Math.sin(x*.0087+z*.0061)*.16)*hillFade;
        row.push([x,bestSurface-(1.08+Math.min(7.8,outside*.038))+gentleRoll,z]);
        distanceRow.push(bestD2);
        surfaceRow.push(bestSurface);
      }
      grid.push(row);nearest.push(distanceRow);surfaceGrid.push(surfaceRow);
    }
    const raw=grid.map(row=>row.map(p=>p[1]));
    for(let iz=1;iz<steps;iz++)for(let ix=1;ix<steps;ix++){
      const distance=Math.sqrt(nearest[iz][ix]);
      const t=Math.max(0,Math.min(1,(distance-(half+9))/42));
      if(t<=0)continue;
      const blend=(t*t*(3-2*t))*.52;
      let sum=0,weight=0;
      for(let oz=-1;oz<=1;oz++)for(let ox=-1;ox<=1;ox++){
        const w=(ox===0?2:1)*(oz===0?2:1);
        sum+=raw[iz+oz][ix+ox]*w;weight+=w;
      }
      grid[iz][ix][1]=raw[iz][ix]*(1-blend)+(sum/weight)*blend;
    }
    // Preserve a clean, driveable shoulder after terrain relaxation.
    for(let iz=1;iz<steps;iz++)for(let ix=1;ix<steps;ix++){
      const distance=Math.sqrt(nearest[iz][ix]);
      if(distance<=half+30){
        const clearance=1.20+Math.max(0,distance-half)*.012;
        grid[iz][ix][1]=Math.min(grid[iz][ix][1],surfaceGrid[iz][ix]-clearance);
      }
    }
    const data=[];
    for(let z=0;z<steps;z++)for(let x=0;x<steps;x++){
      const a=grid[z][x],b=grid[z+1][x],c=grid[z+1][x+1],d=grid[z][x+1];
      const roadDistance=Math.sqrt(nearest[z][x]);
      appendRefinedTerrainQuad(data,a,b,c,d,roadDistance,half,x,z,3.1);
    }
    return uploadStaticCourseMesh(data,'もてぎの地形',true);
  }
  function buildRunoffAreas(course){
    const pts=visualPath(course),n=pts.length,half=course.width*.5;
    const lift=course.id==='motegi'?.85:course.id==='suzuka'?.06:.48,data=[];
    let travelled=0;
    for(let i=0;i<n;i++){
      const prev=pts[(i+n-1)%n],a=pts[i],b=pts[(i+1)%n],next=pts[(i+2)%n];
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1;
      const h1=Math.atan2(a[0]-prev[0],a[2]-prev[2]);
      const h2=Math.atan2(dx,dz);
      const h3=Math.atan2(next[0]-b[0],next[2]-b[2]);
      const signed=Math.atan2(Math.sin(h2-h1),Math.cos(h2-h1));
      const signedNext=Math.atan2(Math.sin(h3-h2),Math.cos(h3-h2));
      const nextLen=Math.hypot(next[0]-b[0],next[2]-b[2]);
      const curvature=(Math.abs(signed)+Math.abs(signedNext))/Math.max(1,len+nextLen);
      const segmentStart=travelled;
      travelled+=len;
      // The 130R apron follows the full compound corner, including its broad 340R exit.
      const suzuka130R=course.id==='suzuka'&&segmentStart>=4520&&segmentStart<=4935;
      if(curvature<.0020&&!suzuka130R)continue;
      if(suzuka130R&&curvature<.00115)continue;
      // Gravel traps are placed on the outside of the bend, beyond the painted kerb.
      const outside=signed>=0?-1:1,rx=dz/len,rz=-dx/len;
      const inner=half+.92,outer=suzuka130R?half+19.5:half+5.8;
      const bankA=Number(course.roadCross?.[i])||0,bankB=Number(course.roadCross?.[(i+1)%n])||0;
      const point=(p,offset,bank)=>[p[0]+rx*outside*offset,p[1]+lift+.043+bank*outside*offset,p[2]+rz*outside*offset];
      const a1=point(a,inner,bankA),b1=point(b,inner,bankB),b2=point(b,outer,bankB),a2=point(a,outer,bankA);
      const variation=Math.sin(i*12.9898+course.id.length*7.17)*.5+.5;
      const color=parseHex(variation>.68?'#918e82':variation>.36?'#817f76':'#73766f');
      if(suzuka130R){
        // Suzuka's high-speed 130R has a deliberately broader outside safety zone.
        // Keep the near-kerb gravel compact, then widen into a lighter outer apron.
        const mid=half+8.2;
        const midA=point(a,mid,bankA),midB=point(b,mid,bankB);
        const innerGravel=parseHex(variation>.55?'#777970':'#696d67');
        const outerGravel=parseHex(variation>.55?'#8a887d':'#7e8077');
        pushQuad(data,a1,b1,midB,midA,innerGravel);
        pushQuad(data,midA,midB,b2,a2,outerGravel);
      }else if(course.id==='fuji'){
        // Fuji uses visible painted green asphalt beyond many red/white kerbs,
        // with gravel remaining farther out rather than one uniform gravel apron.
        const greenOuter=half+2.55,greenA=point(a,greenOuter,bankA),greenB=point(b,greenOuter,bankB);
        const greenColor=parseHex(variation>.62?'#2d8154':variation>.30?'#347e51':'#28764b');
        const stripeInner=point(a,greenOuter-.13,bankA),stripeOuter=point(a,greenOuter,bankA);
        const stripeNextInner=point(b,greenOuter-.13,bankB),stripeNextOuter=greenB;
        pushQuad(data,a1,b1,greenB,greenA,greenColor);
        pushQuad(data,stripeInner,stripeNextInner,stripeNextOuter,stripeOuter,parseHex('#e8e9df'));
        pushQuad(data,greenA,greenB,b2,a2,color);
      }else{
        pushQuad(data,a1,b1,b2,a2,color);
      }
      // Fine gravel islands and a narrow pale boundary lip break up the uniform apron.
      if(i%9===0){
        const t=.35+((i*37)%53)/100;
        const center=[a1[0]+(b1[0]-a1[0])*t+rx*outside*2.6,
          a1[1]+.003,
          a1[2]+(b1[2]-a1[2])*t+rz*outside*2.6];
        const size=.16+((i*13)%7)*.025;
        const p1=[center[0]-rx*size,center[1],center[2]-rz*size];
        const p2=[center[0]+rx*size,center[1],center[2]+rz*size];
        const p3=[center[0]+rx*size*1.6,center[1],center[2]+rz*size*1.6];
        pushTriangle(data,p1,p2,p3,parseHex(i%18?'#a19c8d':'#585f5c'));
      }
      if(!suzuka130R&&i%20===0&&curvature>.0030){
        const tireBase=point(a,half+6.35,bankA);
        appendRaceTireStack(data,tireBase,[dx/len,dz/len],i);
      }
    }
    return uploadStaticCourseMesh(data,'路面オーバーレイ',true,384);
  }
  const yieldCourseFrame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  async function uploadCourse(onProgress=null){
    const stage=async(label,work)=>{
      try{onProgress?.(label);}catch{}
      // Let the loading overlay paint before the next CPU/GPU-heavy build step.
      await yieldCourseFrame();
      return work();
    };
    await stage('コース本体メッシュをGPUへ転送中…',()=>{
      uploadMainCourseMesh(currentCourse);
      vertexCount=currentCourse.vertexCount;
    });
    if(!currentCourse.runoffAreas)await stage('ランオフと路面外側を生成中…',()=>{currentCourse.runoffAreas=buildRunoffAreas(currentCourse);});
    if(!currentCourse.roadOverlay)await stage('アスファルト路面を構築中…',()=>{currentCourse.roadOverlay=buildRoadOverlay(currentCourse);});
    if(!currentCourse.pitLaneOverlay)await stage('ピットレーン舗装・区画線を生成中…',()=>{currentCourse.pitLaneOverlay=buildPitLaneOverlay(currentCourse);});
    if(!currentCourse.outerBarrier)await stage('ガードレールと安全設備を配置中…',()=>{currentCourse.outerBarrier=buildOuterBarrier(currentCourse);});
    if(!currentCourse.startGrid)await stage('スタートグリッドを配置中…',()=>{currentCourse.startGrid=buildStartGrid(currentCourse);});
    if(!currentCourse.trackDetails)await stage('縁石・白線・タイヤ痕を生成中…',()=>{currentCourse.trackDetails=buildTrackDetails(currentCourse);});
    if(!currentCourse.brakingBoards)await stage('ブレーキングボードを配置中…',()=>{currentCourse.brakingBoards=buildFujiBrakingBoards(currentCourse);});
    if(currentCourse.id==='suzuka'&&!currentCourse.suzukaTerrain)await stage('鈴鹿の地形を生成中…',()=>{currentCourse.suzukaTerrain=buildSuzukaTerrain(currentCourse);});
    if(currentCourse.id==='motegi'&&!currentCourse.motegiTerrain)await stage('もてぎの地形を生成中…',()=>{currentCourse.motegiTerrain=buildMotegiTerrain(currentCourse);});
    if(currentCourse.id==='fuji'&&!currentCourse.fujiTerrain)await stage('富士の起伏地形を生成中…',()=>{currentCourse.fujiTerrain=buildFujiTerrain(currentCourse);});
    if(currentCourse.id==='suzuka'&&!currentCourse.suzukaScenery)await stage('鈴鹿の観客席・施設を配置中…',()=>{currentCourse.suzukaScenery=buildSuzukaScenery(currentCourse);});
    if((currentCourse.id==='fuji'||currentCourse.id==='motegi')&&!currentCourse.regionalScenery)
      await stage('コース周辺の施設・森林を配置中…',()=>{currentCourse.regionalScenery=buildRegionalScenery(currentCourse);});
    await stage('描画リソースを最終確認中…',()=>{cameraSmooth=null;lastCameraMode='';cockpitSteerSmooth=0;});
  }

  function drawCourseScenery(resource,cameraMode,eye,forwardX,forwardZ,rightX,rightZ,halfWidth,far){
    if(!resource)return;
    // Older cached resources or failed chunk metadata must still render safely.
    // A full scenery draw is preferable to stopping the entire race renderer.
    const chunks=Array.isArray(resource.chunks)?resource.chunks:null;
    if(!chunks){
      gl.drawArrays(gl.TRIANGLES,0,resource.count);
      raceRenderPerf.sceneryDrawCalls++;raceRenderPerf.sceneryChunksDrawn++;
      return 1;
    }
    let drawn=0;
    for(const chunk of chunks){
      raceRenderPerf.sceneryChunksTested++;
      if(cameraMode!=='overview'){
        const dx=chunk.x-eye[0],dy=chunk.y-eye[1],dz=chunk.z-eye[2];
        const depth=dx*forwardX+dz*forwardZ;
        if(depth+chunk.radius< -10)continue;
        const farLimit=far+35+chunk.radius;
        if(dx*dx+dy*dy+dz*dz>farLimit*farLimit)continue;
        const side=Math.abs(dx*rightX+dz*rightZ);
        const visibleHalf=Math.max(9,Math.max(0,depth+chunk.radius)*halfWidth+5);
        if(side-chunk.radius>visibleHalf)continue;
      }
      gl.drawArrays(gl.TRIANGLES,chunk.first,chunk.count);
      raceRenderPerf.sceneryDrawCalls++;raceRenderPerf.sceneryChunksDrawn++;drawn++;
    }
    return drawn;
  }
  function reusableRoadSample(owner,key){
    let sample=owner?.[key];
    if(!sample){
      sample={pos:[0,0,0],tangent:[0,0]};
      if(owner)owner[key]=sample;
    }
    return sample;
  }
  const offsetRoadSample={pos:[0,0,0],tangent:[0,0]};
  const drawRoadSample={pos:[0,0,0],tangent:[0,0]};
  function sampleAt(progress,out=null) {
    const pts=currentCourse.path,n=pts.length,p=((progress%1)+1)%1*n, i=Math.floor(p),t=p-i,a=pts[i],b=pts[(i+1)%n];
    const sample=out&&typeof out==='object'?out:{pos:[0,0,0],tangent:[0,0]};
    const pos=sample.pos||(sample.pos=[0,0,0]);
    const tangent=sample.tangent||(sample.tangent=[0,0]);
    pos[0]=a[0]+(b[0]-a[0])*t;pos[1]=a[1]+(b[1]-a[1])*t;pos[2]=a[2]+(b[2]-a[2])*t;
    const dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz)||1;
    tangent[0]=dx/d;tangent[1]=dz/d;
    const bankA=Number(currentCourse.roadCross?.[i])||0,bankB=Number(currentCourse.roadCross?.[(i+1)%n])||0;
    sample.yaw=Math.atan2(dx,dz);sample.bank=bankA+(bankB-bankA)*t;
    return sample;
  }
  function sampleYawAt(progress){
    const pts=currentCourse.path,n=pts.length;
    const p=((progress%1)+1)%1*n,i=Math.floor(p),a=pts[i],b=pts[(i+1)%n];
    return Math.atan2(b[0]-a[0],b[2]-a[2]);
  }
  // Precompute the same 180 m look-ahead profile used by the AI fallback.
  // This moves thousands of repeated path samples out of the 120 Hz race loop.
  function buildAICurveProfile(){
    if(!currentCourse?.path?.length)return null;
    const n=currentCourse.path.length,length=Math.max(1,Number(currentCourse.length)||4563);
    const scratch=Array.from({length:11},()=>({pos:[0,0,0],tangent:[0,0]}));
    const curvatureProfile=new Float32Array(n),cornerSpeedProfile=new Float32Array(n),brakeSpeedProfile=new Float32Array(n);
    for(let i=0;i<n;i++){
      const startProgress=i/n;
      for(let step=0;step<=10;step++)
        sampleAt(startProgress+step*18/length,scratch[step]);
      let localCurvature=.00018,brakeSafeSpeed=91;
      for(let step=0;step<10;step++){
        const before=scratch[step],after=scratch[step+1];
        const headingDelta=Math.atan2(
          Math.sin(after.yaw-before.yaw),Math.cos(after.yaw-before.yaw)
        );
        const segmentDistance=Math.max(8,Math.hypot(
          after.pos[0]-before.pos[0],after.pos[2]-before.pos[2]
        ));
        const curvature=Math.abs(headingDelta)/segmentDistance;
        if(step<2)localCurvature=Math.max(localCurvature,curvature);
        const cornerSpeed=Math.sqrt((2.20*9.81)/Math.max(.00018,curvature))*.96;
        const brakingDistance=Math.max(0,step*18-6);
        const approachSpeed=Math.sqrt(cornerSpeed*cornerSpeed+2*19.5*brakingDistance);
        brakeSafeSpeed=Math.min(brakeSafeSpeed,approachSpeed);
      }
      curvatureProfile[i]=localCurvature;
      cornerSpeedProfile[i]=Math.sqrt((2.20*9.81)/Math.max(.00018,localCurvature))*.96;
      brakeSpeedProfile[i]=brakeSafeSpeed;
    }
    return {length:n,curvature:curvatureProfile,cornerSpeed:cornerSpeedProfile,brakeSpeed:brakeSpeedProfile};
  }
  function sampleAICurve(progress,out=null){
    const profile=currentCourse?.aiCurveProfile;
    if(!profile||!profile.length)return null;
    const scaled=((progress%1)+1)%1*profile.length,index=Math.floor(scaled);
    const next=(index+1)%profile.length,t=scaled-index;
    const result=out&&typeof out==='object'?out:{};
    result.curvature=profile.curvature[index]+(profile.curvature[next]-profile.curvature[index])*t;
    result.cornerSpeed=profile.cornerSpeed[index]+(profile.cornerSpeed[next]-profile.cornerSpeed[index])*t;
    result.brakeSpeed=profile.brakeSpeed[index]+(profile.brakeSpeed[next]-profile.brakeSpeed[index])*t;
    return result;
  }
  function offsetPosition(progress,lane=0) {
    const s=sampleAt(progress,offsetRoadSample), right=[s.tangent[1],-s.tangent[0]];
    return [s.pos[0]+right[0]*lane,s.pos[1]+(Number(s.bank)||0)*lane,s.pos[2]+right[1]*lane];
  }
  function buildCourseSpatialIndex(path,cellSize=32){
    const cells=new Map(),n=path.length;
    for(let i=0;i<n;i++){
      const a=path[i],b=path[(i+1)%n];
      const minX=Math.floor(Math.min(a[0],b[0])/cellSize),maxX=Math.floor(Math.max(a[0],b[0])/cellSize);
      const minZ=Math.floor(Math.min(a[2],b[2])/cellSize),maxZ=Math.floor(Math.max(a[2],b[2])/cellSize);
      for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){
        const key=x+','+z;
        let bucket=cells.get(key);
        if(!bucket){bucket=[];cells.set(key,bucket);}
        bucket.push(i);
      }
    }
    return {cells,cellSize,visited:new Uint32Array(n),stamp:0};
  }
  function projectPosition(x,z,hintProgress=null,allowFullSearch=true) {
    const pts=currentCourse.path,n=pts.length,index=currentCourse.spatialIndex;
    let bestDistanceSq=Infinity,bestScore=Infinity,bestProgress=0,bestLane=0,bestY=0,bestX=0,bestZ=0;
    const hint=Number.isFinite(hintProgress)?((hintProgress%1)+1)%1:null;
    let stamp=0;
    if(index){
      stamp=(index.stamp+1)>>>0;
      if(stamp===0){index.visited.fill(0);stamp=1;}
      index.stamp=stamp;
    }
    const testSegment=i=>{
      if(index&&index.visited[i]===stamp)return;
      if(index)index.visited[i]=stamp;
      const a=pts[i],b=pts[(i+1)%n],dx=b[0]-a[0],dz=b[2]-a[2];
      const len2=dx*dx+dz*dz||1;
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/len2));
      const px=a[0]+dx*t,pz=a[2]+dz*t,ex=x-px,ez=z-pz,distanceSq=ex*ex+ez*ez;
      const candidateProgress=(i+t)/n;
      let score=distanceSq;
      if(hint!==null){
        let progressGap=Math.abs(candidateProgress-hint);
        if(progressGap>.5)progressGap=1-progressGap;
        const alongGap=progressGap*(Number(currentCourse.length)||5807);
        // Keep vehicles on their current level where the Suzuka road ribbons overlap.
        score+=alongGap*alongGap*.0015;
      }
      if(score<bestScore){
        const len=Math.sqrt(len2),rightX=dz/len,rightZ=-dx/len;
        bestScore=score;bestDistanceSq=distanceSq;
        bestProgress=candidateProgress>=1?0:candidateProgress;
        bestLane=ex*rightX+ez*rightZ;
        const bankA=Number(currentCourse.roadCross?.[i])||0,bankB=Number(currentCourse.roadCross?.[(i+1)%n])||0;
        bestY=a[1]+(b[1]-a[1])*t+bestLane*(bankA+(bankB-bankA)*t);
        bestX=px;bestZ=pz;
      }
    };
    if(index){
      const cellX=Math.floor(x/index.cellSize),cellZ=Math.floor(z/index.cellSize);
      // Search all track segments in the surrounding 5x5 spatial cells. The AABB index
      // includes every segment intersecting a cell, including adjacent hairpins and crossovers.
      for(let cx=cellX-2;cx<=cellX+2;cx++)for(let cz=cellZ-2;cz<=cellZ+2;cz++){
        const bucket=index.cells.get(cx+','+cz);
        if(bucket)for(const segment of bucket)testSegment(segment);
      }
      // Normal driving stays within this radius, so the local query is exact. Fall back
      // to the complete path after a reset/teleport or when the car is far off circuit.
      const recoveryDistance=45;
      if(allowFullSearch&&bestDistanceSq>recoveryDistance*recoveryDistance){
        for(let i=0;i<n;i++)testSegment(i);
      }
    }else{
      for(let i=0;i<n;i++)testSegment(i);
    }
    return {progress:bestProgress,lane:bestLane,distance:Math.sqrt(bestDistanceSq),y:bestY,centerX:bestX,centerZ:bestZ};
  }
  let vehicleShadowBuffer=null,vehicleShadowVertexCount=0;
  function getVehicleShadowBuffer(){
    if(vehicleShadowBuffer)return vehicleShadowBuffer;
    const data=[],segments=24;
    const add=(v,alpha)=>data.push(v[0],v[1],v[2],0,1,0,.018,.022,.027,alpha);
    const center=[0,.045,0],inner=[.72,1.55],outer=[1.38,2.62];
    for(let i=0;i<segments;i++){
      const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments;
      const p=(r,t)=>[Math.cos(t)*r[0],.045,Math.sin(t)*r[1]];
      const c=center,p1=p(inner,a),p2=p(inner,b),q1=p(outer,a),q2=p(outer,b);
      // Soft two-stage radial falloff keeps the body shadow broad but unobtrusive.
      add(c,.30);add(p1,.23);add(p2,.23);
      add(p1,.23);add(q1,.015);add(q2,.015);
      add(p1,.23);add(q2,.015);add(p2,.23);
    }
    // Separate dark contact patches directly beneath each slick tyre.
    // They are part of the same static shadow mesh, so no extra draw calls are needed.
    for(const wheelX of [-.99,.99])for(const wheelZ of [-1.40,1.38]){
      const tireCenter=[wheelX,.042,wheelZ];
      const point=(rx,rz,angle)=>[
        wheelX+Math.cos(angle)*rx,.042,wheelZ+Math.sin(angle)*rz
      ];
      for(let i=0;i<16;i++){
        const a=i*Math.PI*2/16,b=(i+1)*Math.PI*2/16;
        const innerA=point(.255,.39,a),innerB=point(.255,.39,b);
        const outerA=point(.36,.52,a),outerB=point(.36,.52,b);
        add(tireCenter,.25);add(innerA,.17);add(innerB,.17);
        add(innerA,.17);add(outerA,.012);add(outerB,.012);
        add(innerA,.17);add(outerB,.012);add(innerB,.17);
      }
    }
    vehicleShadowBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,vehicleShadowBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    vehicleShadowVertexCount=data.length/10;
    return vehicleShadowBuffer;
  }
  function drawVehicleShadow(x,y,z,yaw){
    const buffer=getVehicleShadowBuffer();
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    bindInterleaved(buffer,40,gl.FLOAT,false,24);
    gl.uniformMatrix4fv(loc.model,false,modelMatrixXYZ(x,y,z,yaw));
    gl.drawArrays(gl.TRIANGLES,0,vehicleShadowVertexCount);
    gl.depthMask(true);gl.disable(gl.BLEND);
  }
  function drawSupraInteriorAndGlass(mesh,position,yaw){
    if(!mesh?.cockpitBuffer||!mesh?.glassBuffer)return;
    const model=modelMatrix(position,yaw);
    if(mesh.cockpitCount){
      gl.useProgram(program);
      bindInterleaved(mesh.cockpitBuffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,model);
      gl.drawArrays(gl.TRIANGLES,0,mesh.cockpitCount);
    }
    if(mesh.glassCount){
      gl.useProgram(program);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      bindInterleaved(mesh.glassBuffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,model);
      gl.drawArrays(gl.TRIANGLES,0,mesh.glassCount);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }

  const VEHICLE_IMPOSTOR_WIDTH=512,VEHICLE_IMPOSTOR_HEIGHT=128;
  const VEHICLE_IMPOSTOR_CELL_WIDTH=128,VEHICLE_IMPOSTOR_CELL_HEIGHT=64;
  const VEHICLE_IMPOSTOR_VIEW_COUNT=8;
  function vehicleImpostorKey(car){
    const maker=vehicleMakerKey(car),number=String(car?.no||car?.number||'');
    return maker&&number?maker+':'+number:'';
  }
  function vehicleLiveryTextureKey(car){
    const maker=vehicleMakerKey(car),number=String(car?.no||'');
    if(maker==='nissan'&&NISSAN_Z_LIVERY_NUMBERS.has(number))return 'nissan-z-2025-atlas';
    if(maker==='honda'&&HONDA_CIVIC_LIVERY_NUMBERS.has(number))return 'honda-civic-2025-atlas';
    if(maker==='toyota'&&SUPRA_LIVERY_NUMBERS.has(number))return 'supra-'+number;
    return '';
  }
  function disposeVehicleImpostorJob(job){
    if(!job?.resources)return;
    if(gl&&!gl.isContextLost?.()){
      try{gl.deleteFramebuffer(job.resources.framebuffer);}catch{}
      try{gl.deleteRenderbuffer(job.resources.depthBuffer);}catch{}
      if(job.resources.texture)try{gl.deleteTexture(job.resources.texture);}catch{}
    }
    job.resources=null;
  }
  function createVehicleImpostorJobResources(job){
    const oldFramebuffer=gl.getParameter(gl.FRAMEBUFFER_BINDING),oldRenderbuffer=gl.getParameter(gl.RENDERBUFFER_BINDING);
    const oldViewport=gl.getParameter(gl.VIEWPORT),oldActiveTexture=gl.getParameter(gl.ACTIVE_TEXTURE);
    gl.activeTexture(gl.TEXTURE0);const oldTexture=gl.getParameter(gl.TEXTURE_BINDING_2D);
    let texture=null,framebuffer=null,depthBuffer=null;
    try{
      texture=gl.createTexture();framebuffer=gl.createFramebuffer();depthBuffer=gl.createRenderbuffer();
      if(!texture||!framebuffer||!depthBuffer)throw new Error('遠距離車両用の描画領域を確保できません');
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,VEHICLE_IMPOSTOR_WIDTH,VEHICLE_IMPOSTOR_HEIGHT,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
      gl.bindRenderbuffer(gl.RENDERBUFFER,depthBuffer);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,VEHICLE_IMPOSTOR_WIDTH,VEHICLE_IMPOSTOR_HEIGHT);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depthBuffer);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
        throw new Error('遠距離車両用の描画領域を初期化できません');
      job.resources={texture,framebuffer,depthBuffer};texture=null;framebuffer=null;depthBuffer=null;
    }finally{
      if(framebuffer)try{gl.deleteFramebuffer(framebuffer);}catch{}
      if(depthBuffer)try{gl.deleteRenderbuffer(depthBuffer);}catch{}
      if(texture)try{gl.deleteTexture(texture);}catch{}
      gl.bindFramebuffer(gl.FRAMEBUFFER,oldFramebuffer);gl.bindRenderbuffer(gl.RENDERBUFFER,oldRenderbuffer);
      gl.viewport(oldViewport[0],oldViewport[1],oldViewport[2],oldViewport[3]);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,oldTexture);gl.activeTexture(oldActiveTexture);
    }
  }
  function renderOneVehicleImpostorView(job){
    if(!gl||gl.isContextLost?.()||!rendererReady||!job?.resources||!vehicleImpostorProgram)return false;
    const body=getImportedVehicleMesh(job.car);if(!body)return false;
    const oldFramebuffer=gl.getParameter(gl.FRAMEBUFFER_BINDING),oldRenderbuffer=gl.getParameter(gl.RENDERBUFFER_BINDING);
    const oldViewport=gl.getParameter(gl.VIEWPORT),oldScissorBox=gl.getParameter(gl.SCISSOR_BOX);
    const oldActiveTexture=gl.getParameter(gl.ACTIVE_TEXTURE);
    gl.activeTexture(gl.TEXTURE0);const oldTexture0=gl.getParameter(gl.TEXTURE_BINDING_2D);
    const oldProgram=gl.getParameter(gl.CURRENT_PROGRAM);
    const oldDepth=gl.isEnabled(gl.DEPTH_TEST),oldBlend=gl.isEnabled(gl.BLEND);
    const oldCull=gl.isEnabled(gl.CULL_FACE),oldScissor=gl.isEnabled(gl.SCISSOR_TEST);
    const oldDepthMask=gl.getParameter(gl.DEPTH_WRITEMASK),oldColorMask=gl.getParameter(gl.COLOR_WRITEMASK);
    const oldClearColor=gl.getParameter(gl.COLOR_CLEAR_VALUE);
    const oldBlendSrcRgb=gl.getParameter(gl.BLEND_SRC_RGB),oldBlendDstRgb=gl.getParameter(gl.BLEND_DST_RGB);
    const oldBlendSrcAlpha=gl.getParameter(gl.BLEND_SRC_ALPHA),oldBlendDstAlpha=gl.getParameter(gl.BLEND_DST_ALPHA);
    const oldProjection=activeProjection,oldView=activeView;
    const angle=job.viewIndex*Math.PI*2/VEHICLE_IMPOSTOR_VIEW_COUNT;
    const camera=[Math.sin(angle)*6.8,1.55,Math.cos(angle)*6.8];
    const projection=perspective(21*Math.PI/180,2,.1,60),view=lookAt(camera,[0,.8,0],[0,1,0]);
    const column=job.viewIndex%4,row=Math.floor(job.viewIndex/4);
    const vx=column*VEHICLE_IMPOSTOR_CELL_WIDTH,vy=row*VEHICLE_IMPOSTOR_CELL_HEIGHT;
    try{
      gl.bindFramebuffer(gl.FRAMEBUFFER,job.resources.framebuffer);
      gl.viewport(vx,vy,VEHICLE_IMPOSTOR_CELL_WIDTH,VEHICLE_IMPOSTOR_CELL_HEIGHT);
      gl.enable(gl.SCISSOR_TEST);gl.scissor(vx,vy,VEHICLE_IMPOSTOR_CELL_WIDTH,VEHICLE_IMPOSTOR_CELL_HEIGHT);
      gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.colorMask(true,true,true,true);
      gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
      gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      activeProjection=projection;activeView=view;
      gl.useProgram(program);gl.uniformMatrix4fv(loc.projection,false,projection);gl.uniformMatrix4fv(loc.view,false,view);
      gl.uniform1f(loc.vehicleInstanced,0);
      drawVehicleBody(body,job.car,[0,0,0],0,true);
      drawImportedVehicleWheels(job.car,[0,0,0],0,0,0,true);
      return true;
    }finally{
      gl.bindFramebuffer(gl.FRAMEBUFFER,oldFramebuffer);gl.bindRenderbuffer(gl.RENDERBUFFER,oldRenderbuffer);
      gl.viewport(oldViewport[0],oldViewport[1],oldViewport[2],oldViewport[3]);
      if(oldScissor)gl.enable(gl.SCISSOR_TEST);else gl.disable(gl.SCISSOR_TEST);
      gl.scissor(oldScissorBox[0],oldScissorBox[1],oldScissorBox[2],oldScissorBox[3]);
      if(oldDepth)gl.enable(gl.DEPTH_TEST);else gl.disable(gl.DEPTH_TEST);
      if(oldBlend)gl.enable(gl.BLEND);else gl.disable(gl.BLEND);
      if(oldCull)gl.enable(gl.CULL_FACE);else gl.disable(gl.CULL_FACE);
      gl.depthMask(oldDepthMask);gl.colorMask(oldColorMask[0],oldColorMask[1],oldColorMask[2],oldColorMask[3]);
      gl.clearColor(oldClearColor[0],oldClearColor[1],oldClearColor[2],oldClearColor[3]);
      gl.blendFuncSeparate(oldBlendSrcRgb,oldBlendDstRgb,oldBlendSrcAlpha,oldBlendDstAlpha);
      activeProjection=oldProjection;activeView=oldView;
      gl.useProgram(program);
      if(oldProjection)gl.uniformMatrix4fv(loc.projection,false,oldProjection);
      if(oldView)gl.uniformMatrix4fv(loc.view,false,oldView);
      if(oldProgram!==program)gl.useProgram(oldProgram);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,oldTexture0);gl.activeTexture(oldActiveTexture);
    }
  }
  function completeVehicleImpostorJob(job){
    if(!job?.resources)return;
    const oldActive=gl.getParameter(gl.ACTIVE_TEXTURE);
    gl.activeTexture(gl.TEXTURE0);const oldTexture=gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.bindTexture(gl.TEXTURE_2D,job.resources.texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.bindTexture(gl.TEXTURE_2D,oldTexture);gl.activeTexture(oldActive);
    vehicleImpostorTextures.set(job.key,{texture:job.resources.texture});
    gl.deleteFramebuffer(job.resources.framebuffer);gl.deleteRenderbuffer(job.resources.depthBuffer);job.resources=null;
  }
  function processVehicleImpostorBuildStep(deadline=null){
    vehicleImpostorBuildScheduled=false;
    if(!rendererReady||!gl||gl.isContextLost?.()||!vehicleImpostorProgram)return;
    const raceScreen=document.getElementById('race-screen');
    if(raceScreen&&!raceScreen.classList.contains('hidden')){
      setTimeout(()=>scheduleVehicleImpostorBuildStep(),900);return;
    }
    if(deadline&&!deadline.didTimeout&&deadline.timeRemaining()<4){scheduleVehicleImpostorBuildStep();return;}
    if(!vehicleImpostorCurrentJob)vehicleImpostorCurrentJob=vehicleImpostorBuildQueue.shift()||null;
    const job=vehicleImpostorCurrentJob;if(!job)return;
    const textureKey=vehicleLiveryTextureKey(job.car);
    if(textureKey&&liveryTextures.get(textureKey)?.loading){
      setTimeout(()=>scheduleVehicleImpostorBuildStep(),250);return;
    }
    try{
      if(!job.resources)createVehicleImpostorJobResources(job);
      if(!renderOneVehicleImpostorView(job))throw new Error('車両または描画データを取得できません');
      job.viewIndex++;
      if(job.viewIndex>=VEHICLE_IMPOSTOR_VIEW_COUNT){
        completeVehicleImpostorJob(job);vehicleImpostorCurrentJob=null;
      }
    }catch(error){
      console.warn('車両の遠距離板ポリゴンを作成できません。元の3D車体を維持します:',job.key,error);
      disposeVehicleImpostorJob(job);vehicleImpostorCurrentJob=null;
    }
    if(vehicleImpostorCurrentJob||vehicleImpostorBuildQueue.length)scheduleVehicleImpostorBuildStep();
  }
  function scheduleVehicleImpostorBuildStep(){
    if(vehicleImpostorBuildScheduled||!vehicleImpostorProgram||!rendererReady)return;
    vehicleImpostorBuildScheduled=true;
    if(typeof window.requestIdleCallback==='function')window.requestIdleCallback(processVehicleImpostorBuildStep,{timeout:1400});
    else setTimeout(()=>processVehicleImpostorBuildStep(null),500);
  }
  function queueVehicleImpostorBuilds(makerFilter=''){
    if(!rendererReady||!gl||gl.isContextLost?.()||!vehicleImpostorProgram)return;
    const cars=Array.isArray(window.GT500Cars)?window.GT500Cars:[];
    for(const car of cars){
      const maker=vehicleMakerKey(car),key=vehicleImpostorKey(car);
      if(!maker||!key||(makerFilter&&maker!==makerFilter)||!getImportedVehicleMesh(car))continue;
      if(vehicleImpostorTextures.has(key)||vehicleImpostorCurrentJob?.key===key||vehicleImpostorBuildQueue.some(job=>job.key===key))continue;
      ensureLiveryTexture(car);vehicleImpostorBuildQueue.push({car,key,viewIndex:0,resources:null});
    }
    if(vehicleImpostorBuildQueue.length)scheduleVehicleImpostorBuildStep();
  }
  function invalidateVehicleImpostorsForMaker(maker){
    if(!maker)return;
    if(gl&&!gl.isContextLost?.()){
      for(const [key,value] of vehicleImpostorTextures){
        if(key.startsWith(maker+':')){try{gl.deleteTexture(value.texture);}catch{}vehicleImpostorTextures.delete(key);}
      }
      for(let i=vehicleImpostorBuildQueue.length-1;i>=0;i--){
        if(vehicleImpostorBuildQueue[i].key.startsWith(maker+':')){
          disposeVehicleImpostorJob(vehicleImpostorBuildQueue[i]);vehicleImpostorBuildQueue.splice(i,1);
        }
      }
      if(vehicleImpostorCurrentJob?.key.startsWith(maker+':')){
        disposeVehicleImpostorJob(vehicleImpostorCurrentJob);vehicleImpostorCurrentJob=null;
      }
    }
    queueVehicleImpostorBuilds(maker);
  }
  function drawVehicleImpostor(car,position,yaw){
    if(!vehicleImpostorProgram||!vehicleImpostorLoc||!cameraSmooth?.eye||!activeProjection||!activeView
      ||activeRaceCameraMode==='overview'||cameraSmooth.eye[1]-position[1]>18)return false;
    const key=vehicleImpostorKey(car),sprite=vehicleImpostorTextures.get(key);
    if(!sprite?.texture)return false;
    const dx=cameraSmooth.eye[0]-position[0],dz=cameraSmooth.eye[2]-position[2];
    const forward=dx*Math.sin(yaw)+dz*Math.cos(yaw),right=dx*Math.cos(yaw)-dz*Math.sin(yaw);
    const relativeAngle=(Math.atan2(right,forward)+Math.PI*2)%(Math.PI*2);
    const viewIndex=Math.round(relativeAngle/(Math.PI*2/VEHICLE_IMPOSTOR_VIEW_COUNT))%VEHICLE_IMPOSTOR_VIEW_COUNT;
    const column=viewIndex%4,row=Math.floor(viewIndex/4),billboardYaw=Math.atan2(dx,dz);
    const billboardPosition=VEHICLE_IMPOSTOR_POSITION_SCRATCH;
    billboardPosition[0]=position[0];billboardPosition[1]=position[1]+.82;billboardPosition[2]=position[2];
    const model=modelMatrix(billboardPosition,billboardYaw),ui=vehicleImpostorLoc;
    gl.useProgram(vehicleImpostorProgram);
    gl.uniformMatrix4fv(ui.projection,false,activeProjection);gl.uniformMatrix4fv(ui.view,false,activeView);
    gl.uniformMatrix4fv(ui.model,false,model);gl.uniform2f(ui.cardSize,5,2.5);
    const uvPadX=.5/VEHICLE_IMPOSTOR_WIDTH,uvPadY=.5/VEHICLE_IMPOSTOR_HEIGHT;
    gl.uniform4f(ui.uvRect,column*.25+uvPadX,row*.5+uvPadY,
      (column+1)*.25-uvPadX,(row+1)*.5-uvPadY);
    gl.bindTexture(gl.TEXTURE_2D,sprite.texture);gl.uniform1i(ui.texture,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,vehicleImpostorQuadBuffer);
    gl.enableVertexAttribArray(ui.position);gl.vertexAttribPointer(ui.position,2,gl.FLOAT,false,16,0);
    gl.enableVertexAttribArray(ui.uv);gl.vertexAttribPointer(ui.uv,2,gl.FLOAT,false,16,8);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(true);
    gl.drawArrays(gl.TRIANGLES,0,6);
    // Restore the main race renderer's known baseline; no synchronous GPU readback.
    gl.depthMask(true);gl.disable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(program);
    return true;
  }
  function drawVehicleWorld(car,x,y,z,yaw,extraHeight=0,spin=0,steer=0,detailed=true,lateralG=0,longitudinalAccel=0,bodyLod=false) {
    const baseY=y+extraHeight,position=VEHICLE_WORLD_POSITION_SCRATCH;
    position[0]=x;position[1]=baseY;position[2]=z;
    if(!detailed&&drawVehicleImpostor(car,position,yaw))return;
    if(detailed)drawVehicleShadow(x,baseY,z,yaw);
    const body=getImportedVehicleMesh(car);
    if(!body)throw new Error('標準3D車体が登録されていません：'+(car?.manufacturer||car?.model||'unknown'));
    drawVehicleBody(body,car,position,yaw,detailed,lateralG,longitudinalAccel,bodyLod);
    drawImportedVehicleWheels(car,position,yaw,spin,steer,detailed);
  }
  let liveryAnisoContext=null,liveryAnisoExtension=null,liveryAnisoMax=1;
  function applyLiveryTextureAnisotropy(texture){
    if(!gl||!texture||gl.isContextLost?.())return;
    if(liveryAnisoContext!==gl){
      liveryAnisoContext=gl;liveryAnisoExtension=null;liveryAnisoMax=1;
      liveryAnisoExtension=gl.getExtension('EXT_texture_filter_anisotropic')
        ||gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic')
        ||gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
      if(liveryAnisoExtension){
        liveryAnisoMax=gl.getParameter(liveryAnisoExtension.MAX_TEXTURE_MAX_ANISOTROPY_EXT)||1;
      }
    }
    const aniso=liveryAnisoExtension;
    if(!aniso)return;
    const previous=gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,
      Math.min(TEXTURE_ANISOTROPY[graphicsQuality]||8,liveryAnisoMax));
    gl.bindTexture(gl.TEXTURE_2D,previous);
  }
  function finishLiveryTextureLoad(state,ready){
    state.loading=false;
    const resolve=state.resolveReady;
    state.resolveReady=null;
    try{resolve?.(!!ready);}catch{}
  }
  function scheduleLiveryTextureUpload(cacheKey,state,source,bitmap=null){
    if(state.uploadQueued)return;
    state.uploadQueued=true;
    const upload=()=>{
      state.uploadQueued=false;
      if(liveryTextures.get(cacheKey)!==state||!gl||gl.isContextLost?.()){
        try{bitmap?.close?.();}catch{}
        finishLiveryTextureLoad(state,false);
        if(liveryTextures.get(cacheKey)===state)liveryTextures.delete(cacheKey);
        return;
      }
      const uploadGL=gl;
      let texture=null;
      try{
        texture=uploadGL.createTexture();
        if(!texture)throw new Error('チームラッピング用テクスチャを確保できません');
        uploadGL.bindTexture(uploadGL.TEXTURE_2D,texture);
        uploadGL.pixelStorei(uploadGL.UNPACK_FLIP_Y_WEBGL,true);
        // SVG decoding/rasterization is prepared through createImageBitmap before
        // reaching WebGL. Do not pass an SVG HTMLImageElement directly to texImage2D
        // from its onload handler: Chromium may rasterize it synchronously on the
        // race main thread and block animation/input for hundreds of milliseconds.
        uploadGL.texImage2D(uploadGL.TEXTURE_2D,0,uploadGL.RGBA,uploadGL.RGBA,
          uploadGL.UNSIGNED_BYTE,bitmap||source);
        const imageWidth=Number(bitmap?.width)||Number(source?.naturalWidth)||Number(source?.width)||0;
        const imageHeight=Number(bitmap?.height)||Number(source?.naturalHeight)||Number(source?.height)||0;
        const isPowerOfTwo=value=>value>0&&(value&(value-1))===0;
        const canUseMipmaps=isPowerOfTwo(imageWidth)&&isPowerOfTwo(imageHeight);
        if(canUseMipmaps)uploadGL.generateMipmap(uploadGL.TEXTURE_2D);
        uploadGL.texParameteri(uploadGL.TEXTURE_2D,uploadGL.TEXTURE_MIN_FILTER,
          canUseMipmaps?uploadGL.LINEAR_MIPMAP_LINEAR:uploadGL.LINEAR);
        uploadGL.texParameteri(uploadGL.TEXTURE_2D,uploadGL.TEXTURE_MAG_FILTER,uploadGL.LINEAR);
        uploadGL.texParameteri(uploadGL.TEXTURE_2D,uploadGL.TEXTURE_WRAP_S,uploadGL.CLAMP_TO_EDGE);
        uploadGL.texParameteri(uploadGL.TEXTURE_2D,uploadGL.TEXTURE_WRAP_T,uploadGL.CLAMP_TO_EDGE);
        applyLiveryTextureAnisotropy(texture);
        if(uploadGL!==gl||uploadGL.isContextLost?.()){
          try{uploadGL.deleteTexture(texture);}catch{}
          texture=null;
          finishLiveryTextureLoad(state,false);
          if(liveryTextures.get(cacheKey)===state)liveryTextures.delete(cacheKey);
          return;
        }
        state.texture=texture;
        finishLiveryTextureLoad(state,true);
      }catch(error){
        if(texture){try{uploadGL.deleteTexture(texture);}catch{}}
        // Older engines may not accept ImageBitmap as a WebGL source. Keep a
        // compatibility path, but still schedule it outside the image load event.
        if(bitmap&&state.image&&!state.directFallbackAttempted){
          state.directFallbackAttempted=true;
          scheduleLiveryTextureUpload(cacheKey,state,state.image,null);
        }else{
          finishLiveryTextureLoad(state,false);
          console.warn('Vehicle livery texture failed:',cacheKey,error);
          if(liveryTextures.get(cacheKey)===state)liveryTextures.delete(cacheKey);
        }
      }finally{
        try{bitmap?.close?.();}catch{}
      }
    };
    if(typeof requestIdleCallback==='function'){
      requestIdleCallback(upload,{timeout:1500});
    }else{
      setTimeout(upload,80);
    }
  }
  function ensureLiveryTexture(car){
    const no=String(car?.no||''),maker=vehicleMakerKey(car);
    const isSupra=maker==='toyota'&&SUPRA_LIVERY_NUMBERS.has(no);
    const isNissan=maker==='nissan'&&NISSAN_Z_LIVERY_NUMBERS.has(no);
    const isHonda=maker==='honda'&&HONDA_CIVIC_LIVERY_NUMBERS.has(no);
    if((!isSupra&&!isNissan&&!isHonda)||!gl||gl.isContextLost?.())return null;
    // Resolve every entry from its canonical 2025 team artwork. This prevents a
    // missing per-entry liveryAsset field from silently leaving a car unwrapped.
    const cacheKey=isNissan?'nissan-z-2025-atlas':isHonda?'honda-civic-2025-atlas':'supra-'+no;
    const assetPath=isNissan?'/assets/liveries/nissan-z-2025-atlas.svg'
      :isHonda?'/assets/liveries/honda-civic-2025-atlas.svg':`/assets/liveries/supra-${no}.svg`;
    const asset=assetPath+'?v=team-curved-glb-wrap-20261202';
    let state=liveryTextures.get(cacheKey);
    if(state?.gl!==gl){
      if(state?.texture){try{state.gl?.deleteTexture(state.texture);}catch{}}
      if(state)finishLiveryTextureLoad(state,false);
      liveryTextures.delete(cacheKey);state=null;
    }
    if(state?.texture)return state.texture;
    if(!state){
      let resolveReady;
      const readyPromise=new Promise(resolve=>{resolveReady=resolve;});
      state={texture:null,loading:true,uploadQueued:false,image:new Image(),gl,readyPromise,resolveReady};
      liveryTextures.set(cacheKey,state);
      state.image.onload=()=>{
        if(liveryTextures.get(cacheKey)!==state)return;
        if(!gl||gl.isContextLost?.()||state.gl!==gl){
          finishLiveryTextureLoad(state,false);
          liveryTextures.delete(cacheKey);
          return;
        }
        const image=state.image;
        if(typeof createImageBitmap==='function'){
          try{
            createImageBitmap(image).then(bitmap=>{
              scheduleLiveryTextureUpload(cacheKey,state,image,bitmap);
            }).catch(error=>{
              // Preserve the existing artwork if asynchronous rasterization is not
              // supported for this SVG; the fallback is deferred to idle time.
              console.warn('Vehicle livery async rasterization fallback:',cacheKey,error);
              scheduleLiveryTextureUpload(cacheKey,state,image,null);
            });
            return;
          }catch(error){
            console.warn('Vehicle livery async rasterization unavailable:',cacheKey,error);
          }
        }
        scheduleLiveryTextureUpload(cacheKey,state,image,null);
      };
      state.image.onerror=()=>{
        finishLiveryTextureLoad(state,false);
        console.warn('Vehicle livery image could not load:',asset);
        if(liveryTextures.get(cacheKey)===state)liveryTextures.delete(cacheKey);
      };
      state.image.src=asset;
    }
    return state.texture;
  }
  let liveryBuildTarget=null;
  function uploadLiveryVertices(vertices,count){
    const usedCount=count*5;
    if(liveryBuildTarget){
      liveryBuildTarget.push(new Float32Array(vertices.subarray(0,usedCount)));
      return true;
    }
    if(!gl||!liveryBuffer||!liveryLoc||liveryLoc.position===undefined||liveryLoc.uv===undefined)return false;
    gl.bindBuffer(gl.ARRAY_BUFFER,liveryBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STREAM_DRAW);
    gl.enableVertexAttribArray(liveryLoc.position);
    gl.vertexAttribPointer(liveryLoc.position,3,gl.FLOAT,false,20,0);
    gl.enableVertexAttribArray(liveryLoc.uv);
    gl.vertexAttribPointer(liveryLoc.uv,2,gl.FLOAT,false,20,12);
    gl.drawArrays(gl.TRIANGLES,0,count);
    return true;
  }
  function drawLiveryPanel(corners,uvRect){
    const [u0,v0,u1,v1]=uvRect,[a,b,c,d]=corners,v=LIVERY_PANEL_UPLOAD;
    // Panel corners are ordered top-left, top-right, bottom-right, bottom-left.
    // Keep the artwork upright by mapping the top edge to the upper V coordinate.
    v.set([...a,u0,v1,...b,u1,v1,...c,u1,v0,...a,u0,v1,...c,u1,v0,...d,u0,v0]);
    uploadLiveryVertices(v,6);
  }
  function drawLiverySide(points,uvRect,reverse=false,rows=LIVERY_SIDE_ROWS,cols=LIVERY_SIDE_COLS){
    const [u0,v0,u1,v1]=uvRect,v=LIVERY_SIDE_UPLOAD;let at=0;
    const vertex=(row,col)=>{
      const i=(row*cols+col)*3,u=reverse?u1-(u1-u0)*col/(cols-1):u0+(u1-u0)*col/(cols-1);
      const vv=v0+(v1-v0)*row/(rows-1);
      v[at++]=points[i];v[at++]=points[i+1];v[at++]=points[i+2];v[at++]=u;v[at++]=vv;
    };
    for(let row=0;row<rows-1;row++)for(let col=0;col<cols-1;col++){
      vertex(row,col);vertex(row,col+1);vertex(row+1,col+1);
      vertex(row,col);vertex(row+1,col+1);vertex(row+1,col);
    }
    uploadLiveryVertices(v,at/5);
  }
  function cacheVehicleLiveryGeometry(car,mesh=getCarBuffer(car)){
    if(!mesh||vehicleLiveryMeshes.has(mesh))return vehicleLiveryMeshes.get(mesh)||null;
    let cached=null;
    if(mesh.atlasBuffer&&mesh.atlasCount){
      cached={buffer:mesh.atlasBuffer,count:mesh.atlasCount};
    }else if(mesh.sideLivery){
      const no=String(car?.no||''),maker=String(car?.manufacturer||'').toLowerCase(),
        model=String(car?.model||'').toLowerCase();
      const isNissanAtlas=NISSAN_Z_LIVERY_NUMBERS.has(no)&&(maker==='nissan'||model.includes('z nismo'));
      const isHondaAtlas=HONDA_CIVIC_LIVERY_NUMBERS.has(no)&&(maker==='honda'||model.includes('civic'));
      const segments=[];
      liveryBuildTarget=segments;
      try{
    if(mesh.sideLivery){
      if(isNissanAtlas){
        const teamX=(no==='12'||no==='24')?600:0;
        const teamY=(no==='23'||no==='24')?448:0;
        const crop=(x0,y0,x1,y1)=>[
          (teamX+x0)/1200,1-(teamY+y1)/2496,
          (teamX+x1)/1200,1-(teamY+y0)/2496
        ];
        // Top panels run from the front edge to the rear edge, unlike vertical side bands.
        const cropTop=(x0,y0,x1,y1)=>[
          (teamX+x0)/1200,1-(teamY+y0)/2496,
          (teamX+x1)/1200,1-(teamY+y1)/2496
        ];
        // Keep the upper-body artwork separate; the lower half uses one continuous side wrap.
        drawLiverySide(mesh.hoodLivery,cropTop(15,232,245,375),false,17,49);
        drawLiverySide(mesh.roofLivery,cropTop(270,232,424,375),false,17,49);
        if(mesh.deckLivery)drawLiverySide(mesh.deckLivery,cropTop(436,232,586,375),false,17,49);
        if(mesh.nissanMiddleSideLivery){
          const middleAtlasX=(no==='12'||no==='24')?600:0;
          const middleAtlasY=(no==='23'||no==='24')?1056:896;
          const middleSideUV=[
            middleAtlasX/1200,1-(middleAtlasY+160)/2496,
            (middleAtlasX+600)/1200,1-middleAtlasY/2496
          ];
          drawLiverySide(mesh.nissanMiddleSideLivery[0],middleSideUV,false);
          drawLiverySide(mesh.nissanMiddleSideLivery[1],middleSideUV,true);
        }
        // Dedicated lower-side wrap covers the body beside the full tire height.
        if(mesh.nissanLowerSideLivery){
          const lowerAtlasX=(no==='12'||no==='24')?600:0;
          const lowerAtlasY=({ '03':1856, '12':2016, '23':2176, '24':2336 })[no]||1856;
          const lowerSideUV=[
            lowerAtlasX/1200,1-(lowerAtlasY+160)/2496,
            (lowerAtlasX+600)/1200,1-lowerAtlasY/2496
          ];
          drawLiverySide(mesh.nissanLowerSideLivery[0],lowerSideUV,false);
          drawLiverySide(mesh.nissanLowerSideLivery[1],lowerSideUV,true);
        }
        // Fill the remaining upper-side gap with a separate team-matched graphic band.
        if(mesh.nissanUpperSideLivery){
          const upperAtlasX=(no==='12'||no==='24')?600:0;
          const upperAtlasY=({ '03':1216, '12':1376, '23':1536, '24':1696 })[no]||1216;
          const upperSideUV=[
            upperAtlasX/1200,1-(upperAtlasY+160)/2496,
            (upperAtlasX+600)/1200,1-upperAtlasY/2496
          ];
          drawLiverySide(mesh.nissanUpperSideLivery[0],upperSideUV,false);
          drawLiverySide(mesh.nissanUpperSideLivery[1],upperSideUV,true);
        }
        // Team identity now spans the full upper bumper and the center-lower lip.
        drawLiveryPanel([[-.73,.565,2.545],[.73,.565,2.545],[.73,.315,2.545],[-.73,.315,2.545]],crop(15,393,245,425));
        drawLiveryPanel([[-.65,.315,2.545],[.65,.315,2.545],[.65,.215,2.545],[-.65,.215,2.545]],crop(15,378,245,393));
        // Restore the previous rear-end team panel as part of the full-body wrap.
        drawLiveryPanel([[.72,.75,-2.422],[-.72,.75,-2.422],[-.72,.29,-2.422],[.72,.29,-2.422]],crop(263,378,585,440));
      }else if(isHondaAtlas){
        const teamX=(no==='17'||no==='100')?600:0;
        const teamY=no==='16'?896:(no==='64'||no==='100')?448:0;
        const crop=(x0,y0,x1,y1)=>[
          (teamX+x0)/1200,1-(teamY+y1)/1344,
          (teamX+x1)/1200,1-(teamY+y0)/1344
        ];
        const cropTop=(x0,y0,x1,y1)=>[
          (teamX+x0)/1200,1-(teamY+y0)/1344,
          (teamX+x1)/1200,1-(teamY+y1)/1344
        ];
        const sideUV=[teamX/1200,1-(teamY+160)/1344,(teamX+600)/1200,1-teamY/1344];
        drawLiverySide(mesh.sideLivery[0],sideUV,true);
        drawLiverySide(mesh.sideLivery[1],sideUV,false);
        drawLiverySide(mesh.hoodLivery,cropTop(15,214,245,372),false,17,49);
        drawLiverySide(mesh.roofLivery,cropTop(265,214,420,372),false,17,49);
        if(mesh.deckLivery)drawLiverySide(mesh.deckLivery,cropTop(435,214,585,372),false,17,49);
        // Front wrap now spans the broadened nose and meets both headlamp shoulders.
        drawLiveryPanel([[-.82,.76,2.468],[.82,.76,2.468],[.82,.17,2.468],[-.82,.17,2.468]],crop(15,382,245,432));
        drawLiveryPanel([[.66,.78,-2.428],[-.66,.78,-2.428],[-.66,.18,-2.428],[.66,.18,-2.428]],crop(263,382,585,432));
      }else{
        const sideUV=[.015,.785,.985,.98],hoodUV=[.02,.435,.66,.755],
          roofUV=[.71,.435,.985,.755],frontUV=[.02,.02,.465,.385],rearUV=[.51,.02,.985,.385];
        drawLiverySide(mesh.sideLivery[0],sideUV,false);
        drawLiverySide(mesh.sideLivery[1],sideUV,true);
        drawLiverySide(mesh.hoodLivery,hoodUV,false,17,49);
        drawLiverySide(mesh.roofLivery,roofUV,false,17,49);
        if(!mesh.atlasBuffer){
          drawLiveryPanel([[-.50,.69,2.462],[.50,.69,2.462],[.50,.34,2.462],[-.50,.34,2.462]],frontUV);
          drawLiveryPanel([[.62,.69,-2.422],[-.62,.69,-2.422],[-.62,.34,-2.422],[.62,.34,-2.422]],rearUV);
        }
      }
    }

      }finally{
        liveryBuildTarget=null;
      }
      const totalFloats=segments.reduce((sum,part)=>sum+part.length,0);
      if(totalFloats>=15){
        const vertices=new Float32Array(totalFloats);
        let offset=0;
        for(const part of segments){vertices.set(part,offset);offset+=part.length;}
        const buffer=gl.createBuffer();
        if(buffer){
          gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
          gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
          cached={buffer,count:totalFloats/5,owned:true};
        }
      }
    }
    vehicleLiveryMeshes.set(mesh,cached);
    return cached;
  }
  function drawCarLiveryDecals(car,position,yaw){
    const texture=ensureLiveryTexture(car);
    const uniforms=liveryLoc,projectionUniform=uniforms?.projection;
    if(!texture||!liveryProgram||!liveryBuffer||!uniforms||projectionUniform===undefined
      ||uniforms.position===undefined||uniforms.uv===undefined)return;
    const mesh=getCarBuffer(car),cached=cacheVehicleLiveryGeometry(car,mesh);
    if(!cached?.buffer||!cached.count)return;
    gl.useProgram(liveryProgram);
    gl.uniformMatrix4fv(projectionUniform,false,activeProjection);
    gl.uniformMatrix4fv(liveryLoc.view,false,activeView);
    gl.uniformMatrix4fv(liveryLoc.model,false,modelMatrix(position,yaw));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.uniform1i(liveryLoc.texture,0);
    gl.disable(gl.BLEND);
    gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(-1,-1);
    gl.depthFunc(gl.LEQUAL);gl.depthMask(true);
    gl.bindBuffer(gl.ARRAY_BUFFER,cached.buffer);
    gl.enableVertexAttribArray(liveryLoc.position);
    gl.vertexAttribPointer(liveryLoc.position,3,gl.FLOAT,false,20,0);
    gl.enableVertexAttribArray(liveryLoc.uv);
    gl.vertexAttribPointer(liveryLoc.uv,2,gl.FLOAT,false,20,12);
    gl.drawArrays(gl.TRIANGLES,0,cached.count);
    gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.POLYGON_OFFSET_FILL);gl.depthFunc(gl.LESS);
    gl.useProgram(program);
  }
  function drawVehicleAtSample(car,s,lane,extraHeight=0,headingOffset=0,spin=0,steer=0,detail=true,lateralG=0,longitudinalAccel=0,bodyLod=false){
    if(!s||!s.pos||!s.tangent)throw new Error('車両の走行位置データが不正です');
    const rightX=s.tangent[1],rightZ=-s.tangent[0],p=VEHICLE_SAMPLE_POSITION_SCRATCH;
    p[0]=s.pos[0]+rightX*lane;
    p[1]=s.pos[1]+(currentCourse.id==='motegi'?.85:currentCourse.id==='suzuka'?.06:.48)+.03+extraHeight+(Number(s.bank)||0)*lane;
    p[2]=s.pos[2]+rightZ*lane;
    const yaw=s.yaw+headingOffset;
    if(!detail&&drawVehicleImpostor(car,p,yaw))return;
    if(detail)drawVehicleShadow(p[0],p[1],p[2],yaw);
    const body=getImportedVehicleMesh(car);
    if(!body)throw new Error('標準3D車体が登録されていません：'+(car?.manufacturer||car?.model||'unknown'));
    drawVehicleBody(body,car,p,yaw,detail,lateralG,longitudinalAccel,bodyLod);
    drawImportedVehicleWheels(car,p,yaw,spin,steer,detail);
  }
  function drawVehicle(car,progress,lane,extraHeight=0,headingOffset=0,spin=0,steer=0,sampleOverride=null,detail=true,lateralG=0,longitudinalAccel=0,bodyLod=false){
    drawVehicleAtSample(car,sampleOverride||sampleAt(progress),lane,extraHeight,headingOffset,spin,steer,detail,lateralG,longitudinalAccel,bodyLod);
  }
  function updateAndDrawSkidMarks(player,baseY,yaw,dt,renderX=player.x,renderZ=player.z){
    const speed=Math.max(0,Number(player.speed)||0);
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    const forward=(Number(player.vx)||0)*sn+(Number(player.vz)||0)*cs;
    const lateral=(Number(player.vx)||0)*cs-(Number(player.vz)||0)*sn;
    const slip=Math.abs(Math.atan2(lateral,Math.max(1,forward)));
    const hardBrake=Number(player.controls?.brake)>.88&&speed>48;
    const active=speed>13&&(slip>.18||!!player.controls?.handbrake||hardBrake);
    if(active&&Number.isFinite(renderX)&&Number.isFinite(renderZ)){
      for(let index=0;index<2;index++){
        const side=index===0?-1:1,localX=side*.78,localZ=-1.42;
        const current={
          x:renderX+localX*cs+localZ*sn,
          y:baseY-.018,
          z:renderZ-localX*sn+localZ*cs
        };
        const previous=skidMarkLast[index];
        if(previous){
          const dx=current.x-previous.x,dz=current.z-previous.z,distance=Math.hypot(dx,dz);
          if(distance>.075&&distance<2.6){
            const nx=dz/distance*.085,nz=-dx/distance*.085;
            const alpha=Math.min(.48,.20+slip*.78+(player.controls?.handbrake ? .12 : 0));
            skidMarkSegments.push({
              vertices:[
                [previous.x-nx,previous.y,previous.z-nz],
                [current.x-nx,current.y,current.z-nz],
                [current.x+nx,current.y,current.z+nz],
                [previous.x-nx,previous.y,previous.z-nz],
                [current.x+nx,current.y,current.z+nz],
                [previous.x+nx,previous.y,previous.z+nz]
              ],life:0,maxLife:75,alpha
            });
          }
        }
        skidMarkLast[index]=current;
      }
    }else skidMarkLast=[null,null];
    // Compact expired marks in one stable pass instead of repeated array splices.
    let liveMarks=0;
    for(let i=0;i<skidMarkSegments.length;i++){
      const mark=skidMarkSegments[i];mark.life+=dt;
      if(mark.life<mark.maxLife)skidMarkSegments[liveMarks++]=mark;
    }
    skidMarkSegments.length=liveMarks;
    const markLimit=SKID_MARK_LIMIT[graphicsQuality]||720;
    if(skidMarkSegments.length>markLimit)skidMarkSegments.splice(0,skidMarkSegments.length-markLimit);
    const uploadNow=performance.now();
    if(!skidMarkSegments.length)skidMarkVertexCount=0;
    else if(uploadNow-skidMarkUploadAt>=33||!skidMarkVertexCount){
      let offset=0;
      for(const mark of skidMarkSegments){
        const fade=1-mark.life/mark.maxLife,alpha=mark.alpha*fade;
        for(const point of mark.vertices){
          skidMarkUploadData[offset++]=point[0];skidMarkUploadData[offset++]=point[1];skidMarkUploadData[offset++]=point[2];
          skidMarkUploadData[offset++]=0;skidMarkUploadData[offset++]=1;skidMarkUploadData[offset++]=0;
          skidMarkUploadData[offset++]=.035;skidMarkUploadData[offset++]=.040;skidMarkUploadData[offset++]=.044;skidMarkUploadData[offset++]=alpha;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,skidMarkBuffer);
      if(!skidMarkGpuAllocated){gl.bufferData(gl.ARRAY_BUFFER,skidMarkUploadData.byteLength,gl.DYNAMIC_DRAW);skidMarkGpuAllocated=true;}
      gl.bufferSubData(gl.ARRAY_BUFFER,0,skidMarkUploadData.subarray(0,offset));
      skidMarkVertexCount=offset/10;skidMarkUploadAt=uploadNow;
    }
    if(!skidMarkVertexCount)return;
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,skidMarkBuffer);
    bindInterleaved(skidMarkBuffer,40,gl.FLOAT,false,24);
    gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
    gl.drawArrays(gl.TRIANGLES,0,skidMarkVertexCount);
    gl.depthMask(true);gl.disable(gl.BLEND);
  }
  function emitRearTireParticles(player,baseY,yaw,dust){
    const speed=Math.max(0,Number(player.speed)||0);
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    for(const side of [-1,1]){
      const localX=side*.78,localZ=-1.42;
      const x=player.x+localX*cs+localZ*sn;
      const z=player.z-localX*sn+localZ*cs;
      const drift=(Math.random()-.5)*.7;
      smokeParticles.push({
        x,y:baseY+.24,z,
        vx:side*cs*.48-sn*.32+drift,
        vy:dust ? .30 : .48+Math.random()*.24,
        vz:-side*sn*.48-cs*.32+(Math.random()-.5)*.7,
        life:0,maxLife:dust ? 1.05 : .82,size:dust ? .30 : .23+Math.random()*.12,
        color:dust ? [.62,.54,.40] : [.76,.79,.80],alpha:dust ? .30 : .25
      });
    }
    const particleLimit=SMOKE_PARTICLE_LIMIT[graphicsQuality]||128;
    if(smokeParticles.length>particleLimit)smokeParticles.splice(0,smokeParticles.length-particleLimit);
  }
  function emitCollisionSparks(player,baseY,yaw){
    if(!player?.collisionFxPending)return;
    let nx=Number(player.collisionFxNX)||0,nz=Number(player.collisionFxNZ)||0;
    const normalLength=Math.hypot(nx,nz)||1;nx/=normalLength;nz/=normalLength;
    const tx=-nz,tz=nx,strength=Math.max(.18,Math.min(1,Number(player.collisionFxStrength)||.35));
    const bodyX=Number.isFinite(player.collisionFxX)?player.collisionFxX:player.x;
    const bodyZ=Number.isFinite(player.collisionFxZ)?player.collisionFxZ:player.z;
    const originX=bodyX+nx*1.04,originZ=bodyZ+nz*1.04,originY=baseY+.34;
    const count=8+Math.round(strength*10);
    for(let i=0;i<count;i++){
      const spread=(Math.random()-.5)*2.1,push=.72+Math.random()*1.75*strength;
      const bright=i%4===0;
      smokeParticles.push({
        x:originX+(Math.random()-.5)*.12,
        y:originY+Math.random()*.18,
        z:originZ+(Math.random()-.5)*.12,
        vx:-nx*push+tx*spread,
        vy:.32+Math.random()*(.75+1.25*strength),
        vz:-nz*push+tz*spread,
        life:0,maxLife:.16+Math.random()*.17,
        size:.035+Math.random()*.055,
        color:bright?[1,.92,.66]:[1,.48+Math.random()*.24,.075],
        alpha:.92
      });
    }
    const particleLimit=SMOKE_PARTICLE_LIMIT[graphicsQuality]||128;
    if(smokeParticles.length>particleLimit)smokeParticles.splice(0,smokeParticles.length-particleLimit);
    player.collisionFxPending=false;
  }
  function updateAndDrawSmoke(player,baseY,yaw,dt,view,projection){
    emitCollisionSparks(player,baseY,yaw);
    const speed=Math.max(0,Number(player.speed)||0);
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    const forward=(Number(player.vx)||0)*sn+(Number(player.vz)||0)*cs;
    const lateral=(Number(player.vx)||0)*cs-(Number(player.vz)||0)*sn;
    const slip=Math.abs(Math.atan2(lateral,Math.max(1,forward)));
    const handbrake=!!player.controls?.handbrake;
    const dust=(Number(player.offTrack)||0)>.08;
    const smoke=slip>.20||handbrake;
    if((smoke||dust)&&speed>12){
      smokeSpawnAccumulator+=dt;
      const interval=handbrake ? .045 : slip>.34 ? .065 : .105;
      if(smokeSpawnAccumulator>=interval){
        smokeSpawnAccumulator%=interval;
        emitRearTireParticles(player,baseY,yaw,dust);
      }
    }else smokeSpawnAccumulator=0;
    for(let i=smokeParticles.length-1;i>=0;i--){
      const particle=smokeParticles[i];
      particle.life+=dt;
      if(particle.life>=particle.maxLife){
        // Swap-remove avoids shifting the remaining particle list on every expiry.
        const last=smokeParticles.pop();
        if(i<smokeParticles.length)smokeParticles[i]=last;
        continue;
      }
      particle.x+=particle.vx*dt;particle.y+=particle.vy*dt;particle.z+=particle.vz*dt;
      particle.vx*=Math.exp(-.35*dt);particle.vz*=Math.exp(-.35*dt);
      particle.vy+=.24*dt;
    }
    if(!smokeParticles.length){smokeVertexCount=0;return;}
    const uploadNow=performance.now();
    if(uploadNow-smokeUploadAt>=33||!smokeVertexCount){
      const eye=cameraSmooth?.eye||[0,0,-1],target=cameraSmooth?.target||[0,0,0];
      let fx=target[0]-eye[0],fy=target[1]-eye[1],fz=target[2]-eye[2];
      const fl=Math.hypot(fx,fy,fz)||1;fx/=fl;fy/=fl;fz/=fl;
      let rx=-fz,ry=0,rz=fx;const rl=Math.hypot(rx,rz)||1;rx/=rl;rz/=rl;
      const ux=fy*rz-fz*ry,uy=fz*rx-fx*rz,uz=fx*ry-fy*rx;
      smokeParticles.sort((a,b)=>{
        const ax=a.x-eye[0],ay=a.y-eye[1],az=a.z-eye[2],bx=b.x-eye[0],by=b.y-eye[1],bz=b.z-eye[2];
        return (bx*bx+by*by+bz*bz)-(ax*ax+ay*ay+az*az);
      });
      let offset=0;
      for(const particle of smokeParticles){
        const fade=1-particle.life/particle.maxLife,size=particle.size*(1+particle.life*.9),alpha=particle.alpha*fade*fade;
        for(const [sx,sy,u,v] of SMOKE_CORNERS){
          smokeUploadData[offset++]=particle.x+(rx*sx+ux*sy)*size;
          smokeUploadData[offset++]=particle.y+(ry*sx+uy*sy)*size;
          smokeUploadData[offset++]=particle.z+(rz*sx+uz*sy)*size;
          smokeUploadData[offset++]=u;smokeUploadData[offset++]=v;
          smokeUploadData[offset++]=particle.color[0];smokeUploadData[offset++]=particle.color[1];
          smokeUploadData[offset++]=particle.color[2];smokeUploadData[offset++]=alpha;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer);
      if(!smokeGpuAllocated){gl.bufferData(gl.ARRAY_BUFFER,smokeUploadData.byteLength,gl.DYNAMIC_DRAW);smokeGpuAllocated=true;}
      gl.bufferSubData(gl.ARRAY_BUFFER,0,smokeUploadData.subarray(0,offset));
      smokeVertexCount=offset/9;smokeUploadAt=uploadNow;
    }
    if(!smokeVertexCount)return;
    const uniforms=particleLoc,projectionUniform=uniforms?.projection;
    if(!particleProgram||!particleBuffer||!uniforms||projectionUniform===undefined
      ||uniforms.position===undefined||uniforms.uv===undefined||uniforms.color===undefined){
      smokeVertexCount=0;return;
    }
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    gl.useProgram(particleProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer);
    const stride=36;
    gl.enableVertexAttribArray(particleLoc.position);gl.vertexAttribPointer(particleLoc.position,3,gl.FLOAT,false,stride,0);
    gl.enableVertexAttribArray(particleLoc.uv);gl.vertexAttribPointer(particleLoc.uv,2,gl.FLOAT,false,stride,12);
    gl.enableVertexAttribArray(particleLoc.color);gl.vertexAttribPointer(particleLoc.color,4,gl.FLOAT,false,stride,20);
    gl.uniformMatrix4fv(projectionUniform,false,projection);
    gl.uniformMatrix4fv(particleLoc.view,false,view);
    gl.uniformMatrix4fv(particleLoc.model,false,IDENTITY_MATRIX);
    gl.uniform1f(particleLoc.time,uploadNow*.001);
    gl.drawArrays(gl.TRIANGLES,0,smokeVertexCount);
    gl.depthMask(true);gl.disable(gl.BLEND);gl.useProgram(program);
  }
  function drawOnlineNameTags(entries,projection,view){
    const layer=document.getElementById('online-name-tags');
    if(!layer||!canvas)return;
    if(layer.width!==canvas.width||layer.height!==canvas.height){
      layer.width=canvas.width;
      layer.height=canvas.height;
    }
    const ctx=layer.getContext('2d');
    if(!ctx)return;
    const width=layer.width,height=layer.height;
    ctx.clearRect(0,0,width,height);
    if(!entries?.length)return;
    const pixelScale=Math.max(.75,Math.min(2.5,width/Math.max(1,canvas.clientWidth||width)));
    const projected=[];
    for(const entry of entries){
      const x=entry.x,y=entry.y,z=entry.z;
      const vx=view[0]*x+view[4]*y+view[8]*z+view[12];
      const vy=view[1]*x+view[5]*y+view[9]*z+view[13];
      const vz=view[2]*x+view[6]*y+view[10]*z+view[14];
      const vw=view[3]*x+view[7]*y+view[11]*z+view[15];
      const cx=projection[0]*vx+projection[4]*vy+projection[8]*vz+projection[12]*vw;
      const cy=projection[1]*vx+projection[5]*vy+projection[9]*vz+projection[13]*vw;
      const cz=projection[2]*vx+projection[6]*vy+projection[10]*vz+projection[14]*vw;
      const cw=projection[3]*vx+projection[7]*vy+projection[11]*vz+projection[15]*vw;
      if(!Number.isFinite(cw)||cw<=.15)continue;
      const nx=cx/cw,ny=cy/cw,nz=cz/cw;
      if(nz< -1||nz>1||nx< -1.12||nx>1.12||ny< -1.12||ny>1.12)continue;
      const distance=Math.sqrt(Math.max(0,entry.distanceSq||0));
      if(distance>420)continue;
      const fade=Math.max(.18,Math.min(1,(420-distance)/145));
      projected.push({
        x:(nx*.5+.5)*width,
        y:(.5-ny*.5)*height,
        name:String(entry.name||'ONLINE DRIVER').slice(0,18),
        carNo:String(entry.carNo||'').slice(0,4),
        color:entry.color||'#63d5cb',
        distance,fade
      });
    }
    projected.sort((a,b)=>b.distance-a.distance);
    ctx.save();
    for(const item of projected){
      const scale=pixelScale*Math.max(.78,Math.min(1.04,1-item.distance/820));
      const nameSize=12*scale,numberSize=9*scale,padX=9*scale;
      ctx.font=`700 ${nameSize}px "Noto Sans JP",sans-serif`;
      const nameWidth=ctx.measureText(item.name).width;
      ctx.font=`800 ${numberSize}px "Barlow Condensed",sans-serif`;
      const numberWidth=item.carNo?ctx.measureText('No.'+item.carNo).width:0;
      const gap=item.carNo?9*scale:0;
      const boxWidth=Math.max(64*scale,nameWidth+numberWidth+padX*2+gap+7*scale);
      const boxHeight=25*scale;
      const left=Math.max(4*scale,Math.min(width-boxWidth-4*scale,item.x-boxWidth*.5));
      const top=Math.max(2*scale,item.y-boxHeight-10*scale);
      if(top+boxHeight>height-2*scale)continue;
      ctx.globalAlpha=item.fade;
      ctx.fillStyle='rgba(5,13,20,.72)';
      ctx.strokeStyle='rgba(190,224,231,.52)';
      ctx.lineWidth=Math.max(1,pixelScale*.65);
      const radius=5*scale;
      ctx.beginPath();
      ctx.moveTo(left+radius,top);
      ctx.lineTo(left+boxWidth-radius,top);
      ctx.quadraticCurveTo(left+boxWidth,top,left+boxWidth,top+radius);
      ctx.lineTo(left+boxWidth,top+boxHeight-radius);
      ctx.quadraticCurveTo(left+boxWidth,top+boxHeight,left+boxWidth-radius,top+boxHeight);
      ctx.lineTo(left+radius,top+boxHeight);
      ctx.quadraticCurveTo(left,top+boxHeight,left,top+boxHeight-radius);
      ctx.lineTo(left,top+radius);
      ctx.quadraticCurveTo(left,top,left+radius,top);
      ctx.closePath();
      ctx.fill();ctx.stroke();
      ctx.fillStyle=item.color;
      ctx.fillRect(left+1*scale,top+4*scale,2.5*scale,boxHeight-8*scale);
      ctx.fillStyle='#f2f7f8';
      ctx.textAlign='left';ctx.textBaseline='middle';
      ctx.font=`700 ${nameSize}px "Noto Sans JP",sans-serif`;
      ctx.fillText(item.name,left+padX+2*scale,top+boxHeight*.49);
      if(item.carNo){
        ctx.textAlign='right';ctx.fillStyle='#a9c0c9';
        ctx.font=`800 ${numberSize}px "Barlow Condensed",sans-serif`;
        ctx.fillText('No.'+item.carNo,left+boxWidth-padX,top+boxHeight*.51);
      }
      ctx.fillStyle='rgba(5,13,20,.72)';
      ctx.beginPath();
      ctx.moveTo(item.x-4*scale,top+boxHeight-1*scale);
      ctx.lineTo(item.x+4*scale,top+boxHeight-1*scale);
      ctx.lineTo(item.x,top+boxHeight+4*scale);
      ctx.closePath();ctx.fill();
    }
    ctx.restore();
  }
  function render(game, peers, cameraMode) {
    activeRaceCameraMode=cameraMode||'follow';
    const frameUniforms=loc,projectionUniform=frameUniforms?.projection;
    if(!rendererReady||!gl||gl.isContextLost?.()||!program||!frameUniforms
      ||projectionUniform===undefined||frameUniforms.view===undefined||!currentCourse||!game){
      const reason=!rendererReady?'renderer-not-ready':!gl?'webgl-missing'
        :gl?.isContextLost?.()?'webgl-context-lost':!program?'main-program-missing'
        :!currentCourse?'course-missing':!game?'game-state-missing':'uniforms-missing';
      updateRaceRenderHealth('render-skipped',reason);
      return;
    }
    raceRenderHealth.frame++;
    const renderSetupStarted=performance.now();
    raceRenderPerf.setupMs=0;raceRenderPerf.healthMs=0;raceRenderPerf.cameraMs=0;raceRenderPerf.glPrepMs=0;
    raceRenderPerf.courseMs=0;raceRenderPerf.vehicleMs=0;raceRenderPerf.effectsMs=0;
    raceRenderPerf.sceneryDrawCalls=0;raceRenderPerf.sceneryChunksTested=0;raceRenderPerf.sceneryChunksDrawn=0;raceRenderPerf.mainMeshMs=0;raceRenderPerf.terrainMs=0;raceRenderPerf.runoffMs=0;raceRenderPerf.motegiSceneryMs=0;raceRenderPerf.roadValidationMs=0;raceRenderPerf.roadSurfaceMs=0;raceRenderPerf.barrierMs=0;raceRenderPerf.startGridMs=0;raceRenderPerf.trackDetailsMs=0;raceRenderPerf.brakingBoardsMs=0;raceRenderPerf.regionalSceneryMs=0;raceRenderPerf.suzukaSceneryMs=0;
    raceRenderHealth.course=currentCourse.id||'-';
    raceRenderHealth.roadVertices=Number(currentCourse.roadOverlay?.count)||0;
    raceRenderHealth.roadBuffer=!!currentCourse.roadOverlay?.buffer;
    raceRenderHealth.roadDrawn=false;
    raceRenderHealth.mainVertices=Number(vertexCount)||0;
    raceRenderHealth.vehicleDraws=0;
    raceRenderHealth.trackedDrawCalls=0;
    raceRenderHealth.glError='描画中の同期照会なし';
    raceRenderHealth.recoveryAttempted=!!currentCourse._roadRecoveryAttempted;
    updateRaceRenderHealth('camera');
    raceRenderPerf.healthMs=performance.now()-renderSetupStarted;
    const cameraSetupStarted=performance.now();
    const livePlayer=game.player;
    // Interpolate between the two latest 120 Hz simulation poses. The renderer can
    // therefore move smoothly on 60, 90, 120 and 144 Hz displays without changing physics.
    const renderAlpha=Math.max(0,Math.min(1,(Number(game.physicsAccumulator)||0)*120));
    const playerPrevX=Number.isFinite(livePlayer.renderPrevX)?livePlayer.renderPrevX:livePlayer.x;
    const playerPrevZ=Number.isFinite(livePlayer.renderPrevZ)?livePlayer.renderPrevZ:livePlayer.z;
    const playerPrevYaw=Number.isFinite(livePlayer.renderPrevYaw)?livePlayer.renderPrevYaw:livePlayer.headingWorld;
    const playerPrevProgress=Number.isFinite(livePlayer.renderPrevProgress)?livePlayer.renderPrevProgress:livePlayer.progress;
    const playerPrevRoadY=livePlayer.renderPrevRoadYValid&&Number.isFinite(livePlayer.renderPrevRoadY)
      ?livePlayer.renderPrevRoadY:livePlayer.roadY;
    const p=livePlayer;
    const playerX=mixScalar(playerPrevX,livePlayer.x,renderAlpha);
    const playerZ=mixScalar(playerPrevZ,livePlayer.z,renderAlpha);
    const playerProgress=mixTrackProgress(playerPrevProgress,livePlayer.progress,renderAlpha);
    const playerHeading=mixHeading(playerPrevYaw,livePlayer.headingWorld,renderAlpha);
    const here=sampleAt(playerProgress,reusableRoadSample(livePlayer,'renderRoadSample'));
    const playerY=Number.isFinite(playerPrevRoadY)&&Number.isFinite(livePlayer.roadY)
      ?mixScalar(playerPrevRoadY,livePlayer.roadY,renderAlpha)
      :(Number.isFinite(livePlayer.roadY)?livePlayer.roadY:here.pos[1]);
    const aspect=canvas.width/Math.max(1,canvas.height);
    const playerYaw=Number.isFinite(playerHeading)?playerHeading:here.yaw;
    const eye=RACE_EYE_SCRATCH,target=RACE_TARGET_SCRATCH;
    let fogNear,fogFar;
    const speedRatio=Math.min(1,Math.max(0,(p.speed||0)/93));
    let fov=68;
    if(cameraMode==='overview'){
      const viewHeight=currentCourse.id==='suzuka'?1650:1450;
      eye[0]=0;eye[1]=viewHeight;eye[2]=viewHeight*.62;target[0]=0;target[1]=5;target[2]=0;fogNear=950;fogFar=5200;fov=48;
    } else {
      const fx=Math.sin(playerYaw),fz=Math.cos(playerYaw);
      const px=Number.isFinite(playerX)?playerX:here.pos[0],pz=Number.isFinite(playerZ)?playerZ:here.pos[2];
      if(cameraMode==='driver'){
        // GT500 helmet-eye position: low behind the wheel, centred in the windscreen aperture.
        const roadLift=currentCourse.id==='motegi'?.85:currentCourse.id==='suzuka'?.06:.48;
        const driverEyeLongitudinal=-.14;
        const driverEyeHeight=1.58;
        eye[0]=px+fx*driverEyeLongitudinal;eye[1]=playerY+roadLift+driverEyeHeight;eye[2]=pz+fz*driverEyeLongitudinal;
        target[0]=px+fx*92;target[1]=playerY+roadLift+1.34;target[2]=pz+fz*92;
        fogNear=28;fogFar=1150;fov=68;
      } else {
        const back=7.6+speedRatio*3.0,ahead=7.4+speedRatio*3.7;
        eye[0]=px-fx*back;eye[1]=playerY+3.05+speedRatio*.62;eye[2]=pz-fz*back;
        target[0]=px+fx*ahead;target[1]=playerY+1.05;target[2]=pz+fz*ahead;fogNear=85;fogFar=620;fov=61+speedRatio*4.8;
      }
    }
    // A small suspension/head response communicates braking, acceleration and surface texture.
    // Camera roll remains locked to the horizon so steering never tilts the whole image.
    const cameraNow=performance.now();
    const cameraDelta=cameraFrameTime?Math.min(.08,Math.max(0,(cameraNow-cameraFrameTime)/1000)):1/60;
    cameraFrameTime=cameraNow;
    if(cameraMode==='driver'){
      // Subtle helmet/suspension response preserves a stable horizon without a dead, locked camera.
      
      const accel=clampFinite(Number(p.longitudinalAccel)||0,-18,12);
      const brakeDive=clampFinite(-accel/18,0,1);
      const powerSquat=clampFinite(accel/12,0,1);
      const vibration=(.0012+speedRatio*.0032+clampFinite(Number(p.offTrack)||0,0,1)*.008)
        *(Math.sin(cameraNow*.041)+Math.sin(cameraNow*.073)*.22);
      const rightX=Math.cos(playerYaw),rightZ=-Math.sin(playerYaw);
      const lateralLoad=clampFinite((Number(p.yawRate)||0)*Math.min(1,(p.speed||0)/48),-.55,.55);
      const lateralShift=-lateralLoad*.035;
      eye[0]+=rightX*lateralShift;
      eye[2]+=rightZ*lateralShift;
      eye[1]+=vibration-brakeDive*.038+powerSquat*.016;
      target[1]+=vibration*.45-brakeDive*.022+powerSquat*.008;
    }else if(cameraMode!=='overview'){
      const accel=clampFinite(Number(p.longitudinalAccel)||0,-18,12);
      const brakeDive=clampFinite(-accel/18,0,1);
      const powerSquat=clampFinite(accel/12,0,1);
      const vibration=(.0025+speedRatio*.0065+clampFinite(Number(p.offTrack)||0,0,1)*.018)
        *(Math.sin(cameraNow*.038)+Math.sin(cameraNow*.067)*.28);
      const rightX=Math.cos(playerYaw),rightZ=-Math.sin(playerYaw);
      const lateralLoad=clampFinite((Number(p.yawRate)||0)*Math.min(1,(p.speed||0)/42),-.65,.65);
      const lateralShift=-lateralLoad*.11;
      eye[0]+=rightX*lateralShift-Math.sin(playerYaw)*accel*.003;
      eye[2]+=rightZ*lateralShift-Math.cos(playerYaw)*accel*.003;
      eye[1]+=vibration-brakeDive*.045+powerSquat*.022;
      target[1]+=vibration*.55-brakeDive*.018+powerSquat*.009;
    }
    // A brief, restrained camera impulse makes body contact perceptible without
    // rolling the horizon or disturbing the fixed driver-view framing.
    if(cameraMode!=='overview'){
      const impact=Math.max(0,Math.min(1,Number(p.collisionPulse)||0));
      if(impact>.001){
        const pulse=Math.sin(cameraNow*.19);
        const rightX=Math.cos(playerYaw),rightZ=-Math.sin(playerYaw);
        eye[0]+=rightX*pulse*impact*.035;
        eye[2]+=rightZ*pulse*impact*.035;
        eye[1]+=Math.abs(pulse)*impact*.028;
        target[1]+=Math.abs(pulse)*impact*.012;
      }
    }
    // Exponential smoothing is frame-rate independent, so camera response feels consistent
    // on both 60 Hz integrated GPUs and high-refresh displays.
    const cameraUp=CAMERA_WORLD_UP;
    if(!cameraSmooth || lastCameraMode!==cameraMode){
      cameraSmooth={
        eye:eye.slice(),target:target.slice(),
        eyeVelocity:[0,0,0],targetVelocity:[0,0,0]
      };
      lastCameraMode=cameraMode;
    }else{
      // Critically damped camera spring: tracks chassis motion smoothly without the
      // soft, constant lag of simple linear easing or visible overshoot after steering.
      const followTime=cameraMode==='driver'?.075:.14;
      const omega=2/followTime;
      const decay=Math.exp(-omega*cameraDelta);
      if(!Array.isArray(cameraSmooth.eyeVelocity))cameraSmooth.eyeVelocity=[0,0,0];
      if(!Array.isArray(cameraSmooth.targetVelocity))cameraSmooth.targetVelocity=[0,0,0];
      springCameraVector(cameraSmooth.eye,cameraSmooth.eyeVelocity,eye,cameraDelta,omega,decay);
      springCameraVector(cameraSmooth.target,cameraSmooth.targetVelocity,target,cameraDelta,omega,decay);
    }
    const projection=perspective(fov*Math.PI/180,aspect,.2,12000,RACE_PROJECTION_SCRATCH);
    const view=lookAt(cameraSmooth.eye,cameraSmooth.target,cameraUp,RACE_VIEW_SCRATCH);
    activeProjection=projection;activeView=view;
    raceRenderPerf.cameraMs=performance.now()-cameraSetupStarted;
    const glPrepStarted=performance.now();
    // Always clear depth with writes enabled. A stale depth mask from a previous
    // translucent pass must not preserve old depth and hide the circuit on race start.
    gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    // A missing sky attribute object must never abort the vehicle/circuit frame.
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
    if(skyProgram&&skyBuffer&&skyLoc&&skyLoc.position!==undefined&&skyLoc.time!==undefined){
      gl.useProgram(skyProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER,skyBuffer);
      gl.enableVertexAttribArray(skyLoc.position);gl.vertexAttribPointer(skyLoc.position,2,gl.FLOAT,false,0,0);
      gl.uniform1f(skyLoc.time,performance.now()*0.000035);
      gl.uniform1f(skyLoc.timeOfDay,sceneTimeOfDay);
      gl.uniform1f(skyLoc.trackStyle,currentCourse.id==='fuji'?1.0:currentCourse.id==='motegi'?2.0:0.0);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    }
    gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
    gl.disable(gl.POLYGON_OFFSET_FILL);gl.disable(gl.CULL_FACE);
    gl.depthFunc(gl.LESS);gl.useProgram(program);
    gl.uniformMatrix4fv(projectionUniform,false,projection);gl.uniformMatrix4fv(frameUniforms.view,false,view);
    updateRaceRenderHealth('scene');
    const sceneLight=sceneSunLighting(sceneTimeOfDay),sunDirection=sceneLight.direction;
    // Reuse the existing vehicle-specific lamp geometry at low sun angles only.
    // A range gate keeps extra blended draw calls out of distant full-field views.
    const headlightsActive=sceneLight.elevation<.36;
    gl.uniform3f(loc.light,sunDirection[0],sunDirection[1],sunDirection[2]);
    gl.uniform3f(loc.sunColor,sceneLight.sunColor[0],sceneLight.sunColor[1],sceneLight.sunColor[2]);
    if(currentCourse.id==='motegi')gl.uniform3f(loc.fog,.68+sceneLight.warmth*.055,.78-sceneLight.warmth*.015,.72-sceneLight.warmth*.035);
    else if(currentCourse.id==='fuji')gl.uniform3f(loc.fog,.72+sceneLight.warmth*.05,.81-sceneLight.warmth*.035,.89-sceneLight.warmth*.07);
    else gl.uniform3f(loc.fog,.73+sceneLight.warmth*.045,.81-sceneLight.warmth*.025,.86-sceneLight.warmth*.05);
    gl.uniform1f(loc.fogNear,fogNear);gl.uniform1f(loc.fogFar,fogFar);
    const camDx=cameraSmooth.target[0]-cameraSmooth.eye[0],camDz=cameraSmooth.target[2]-cameraSmooth.eye[2],camLength=Math.hypot(camDx,camDz)||1;
    const camForwardX=camDx/camLength,camForwardZ=camDz/camLength,camRightX=camForwardZ,camRightZ=-camForwardX;
    const cameraHalfWidth=Math.tan(fov*Math.PI/360)*aspect;
    const vehicleVisible=(x,z)=>{
      if(cameraMode==='overview')return true;
      const dx=x-cameraSmooth.eye[0],dz=z-cameraSmooth.eye[2];
      const depth=dx*camForwardX+dz*camForwardZ;
      if(depth< -10||depth>fogFar+35)return false;
      const side=Math.abs(dx*camRightX+dz*camRightZ);
      return side<=Math.max(9,Math.max(0,depth)*cameraHalfWidth+5);
    };
    raceRenderPerf.glPrepMs=performance.now()-glPrepStarted;
    raceRenderPerf.setupMs=performance.now()-renderSetupStarted;
    const courseDrawStarted=performance.now();
    let courseStageStarted=performance.now();
    if(courseBuffer&&vertexCount>0){
      bindInterleaved(courseBuffer,28,gl.UNSIGNED_BYTE,true,24);
      gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
      gl.drawArrays(gl.TRIANGLES,0,vertexCount);
      raceRenderHealth.trackedDrawCalls++;
    }
    raceRenderPerf.mainMeshMs=performance.now()-courseStageStarted;courseStageStarted=performance.now();
    const courseTerrain=currentCourse.suzukaTerrain||currentCourse.motegiTerrain||currentCourse.fujiTerrain;
    if(courseTerrain){
      gl.enable(gl.DEPTH_TEST);
      bindInterleaved(courseTerrain.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
      drawCourseScenery(courseTerrain,cameraMode,cameraSmooth.eye,camForwardX,camForwardZ,camRightX,camRightZ,cameraHalfWidth,fogFar);
    }
    raceRenderPerf.terrainMs=performance.now()-courseStageStarted;courseStageStarted=performance.now();
    if(currentCourse.runoffAreas){
      bindInterleaved(currentCourse.runoffAreas.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
      drawCourseScenery(currentCourse.runoffAreas,cameraMode,cameraSmooth.eye,camForwardX,camForwardZ,camRightX,camRightZ,cameraHalfWidth,fogFar);
    }
    raceRenderPerf.runoffMs=performance.now()-courseStageStarted;courseStageStarted=performance.now();
    // Keep Motegi pit-side scenery underneath the asphalt overlay so no building face can cover the racing surface.
    if(currentCourse.id==='motegi'&&currentCourse.regionalScenery){
      gl.enable(gl.DEPTH_TEST);bindInterleaved(currentCourse.regionalScenery.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
      drawCourseScenery(currentCourse.regionalScenery,cameraMode,cameraSmooth.eye,camForwardX,camForwardZ,camRightX,camRightZ,cameraHalfWidth,fogFar);
    }
    raceRenderPerf.motegiSceneryMs=performance.now()-courseStageStarted;courseStageStarted=performance.now();
    // The racing surface is mandatory. Repair a missing/invalid GPU buffer once,
    // then draw it with an explicit, known WebGL state rather than silently showing sky only.
    let roadOverlay=currentCourse.roadOverlay;
    let roadBufferValid=false,roadBufferBytes=0;
    // Course GPU resources are created by uploadStaticCourseMesh(), which records
    // the exact byteLength and verifies every transfer. Context loss/disposal clears
    // the resource field itself, so synchronous WebGL queries are unnecessary here.
    // In particular, do not call gl.isBuffer()/getBufferParameter() in the hot loop:
    // some browser/driver combinations can block the main thread for tens of ms.
    if(roadOverlay?.buffer&&roadOverlay.count>0){
      roadBufferBytes=Number(roadOverlay.byteLength)||0;
      roadBufferValid=roadBufferBytes>=roadOverlay.count*40;
      currentCourse._roadBufferValidationResource=roadOverlay;
      currentCourse._roadBufferValidationBytes=roadBufferBytes;
      currentCourse._roadBufferValidationValid=roadBufferValid;
    }
    raceRenderHealth.roadBufferBytes=roadBufferBytes;
    if((!roadOverlay||!roadOverlay.buffer||!roadBufferValid||!(roadOverlay.count>0))
      &&!currentCourse._roadRecoveryAttempted){
      currentCourse._roadRecoveryAttempted=true;
      raceRenderHealth.recoveryAttempted=true;
      updateRaceRenderHealth('road-buffer-recovery','rebuilding-racing-surface');
      try{
        roadOverlay=buildRoadOverlay(currentCourse);
        currentCourse.roadOverlay=roadOverlay;
      }catch(error){
        raceRenderHealth.reason='road-rebuild-failed: '+(error?.message||String(error));
        console.error('GT500 road surface recovery failed:',error);
      }
    }
    roadOverlay=currentCourse.roadOverlay;
    raceRenderHealth.roadVertices=Number(roadOverlay?.count)||0;
    if(roadOverlay?.buffer&&roadOverlay.count>0){
      roadBufferBytes=Number(roadOverlay.byteLength)||0;
      roadBufferValid=roadBufferBytes>=roadOverlay.count*40;
      currentCourse._roadBufferValidationResource=roadOverlay;
      currentCourse._roadBufferValidationBytes=roadBufferBytes;
      currentCourse._roadBufferValidationValid=roadBufferValid;
    }
    raceRenderHealth.roadBufferBytes=roadBufferBytes;
    raceRenderHealth.roadBuffer=!!(roadOverlay?.buffer&&roadBufferValid);
    raceRenderPerf.roadValidationMs=performance.now()-courseStageStarted;courseStageStarted=performance.now();
    if(roadOverlay?.buffer&&raceRenderHealth.roadBuffer&&roadOverlay.count>0){
      gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);
      gl.disable(gl.POLYGON_OFFSET_FILL);gl.depthFunc(gl.LESS);
      gl.useProgram(program);
      gl.uniformMatrix4fv(projectionUniform,false,projection);
      gl.uniformMatrix4fv(frameUniforms.view,false,view);
      gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
      bindInterleaved(roadOverlay.buffer,40,gl.FLOAT,false,24);
      drawCourseScenery(roadOverlay,cameraMode,cameraSmooth.eye,camForwardX,camForwardZ,camRightX,camRightZ,cameraHalfWidth,fogFar);
      raceRenderHealth.roadDrawn=true;
      raceRenderHealth.trackedDrawCalls++;
    }else{
      updateRaceRenderHealth('road-buffer-missing','vertices='+raceRenderHealth.roadVertices);
    }
    if(currentCourse.pitLaneOverlay){
      gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);
      bindInterleaved(currentCourse.pitLaneOverlay.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
      drawCourseScenery(currentCourse.pitLaneOverlay,cameraMode,cameraSmooth.eye,camForwardX,camForwardZ,camRightX,camRightZ,cameraHalfWidth,fogFar);
    }
    // Motegi's outside barrier is supported below ground level so it no longer appears to float.
    raceRenderPerf.roadSurfaceMs=performance.now()-courseStageStarted;courseStageStarted=performance.now();
    if(currentCourse.outerBarrier){
      gl.enable(gl.DEPTH_TEST);bindInterleaved(currentCourse.outerBarrier.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
      drawCourseScenery(currentCourse.outerBarrier,cameraMode,cameraSmooth.eye,camForwardX,camForwardZ,camRightX,camRightZ,cameraHalfWidth,fogFar);
    }
    raceRenderPerf.barrierMs=performance.now()-courseStageStarted;courseStageStarted=performance.now();
    if(currentCourse.startGrid){
      gl.enable(gl.DEPTH_TEST);bindInterleaved(currentCourse.startGrid.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
      gl.drawArrays(gl.TRIANGLES,0,currentCourse.startGrid.count);
    }
    raceRenderPerf.startGridMs=performance.now()-courseStageStarted;courseStageStarted=performance.now();
    if(currentCourse.trackDetails){
      if(currentCourse.id==='motegi')gl.disable(gl.DEPTH_TEST);
      bindInterleaved(currentCourse.trackDetails.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
      gl.drawArrays(gl.TRIANGLES,0,currentCourse.trackDetails.count);
      gl.enable(gl.DEPTH_TEST);
    }
    raceRenderPerf.trackDetailsMs=performance.now()-courseStageStarted;courseStageStarted=performance.now();
    if(currentCourse.brakingBoards){
      gl.enable(gl.DEPTH_TEST);bindInterleaved(currentCourse.brakingBoards.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
      gl.drawArrays(gl.TRIANGLES,0,currentCourse.brakingBoards.count);
    }
    raceRenderPerf.brakingBoardsMs=performance.now()-courseStageStarted;courseStageStarted=performance.now();
    if(currentCourse.regionalScenery&&currentCourse.id!=='motegi'){
      gl.enable(gl.DEPTH_TEST);bindInterleaved(currentCourse.regionalScenery.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
      drawCourseScenery(currentCourse.regionalScenery,cameraMode,cameraSmooth.eye,camForwardX,camForwardZ,camRightX,camRightZ,cameraHalfWidth,fogFar);
    }
    raceRenderPerf.regionalSceneryMs=performance.now()-courseStageStarted;courseStageStarted=performance.now();
    if(currentCourse.suzukaScenery){
      gl.enable(gl.DEPTH_TEST);bindInterleaved(currentCourse.suzukaScenery.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,IDENTITY_MATRIX);
      drawCourseScenery(currentCourse.suzukaScenery,cameraMode,cameraSmooth.eye,camForwardX,camForwardZ,camRightX,camRightZ,cameraHalfWidth,fogFar);
    }
    raceRenderPerf.suzukaSceneryMs=performance.now()-courseStageStarted;courseStageStarted=performance.now();
    raceRenderPerf.courseMs=performance.now()-courseDrawStarted;
    if(raceRenderPerf.courseMs>=20){raceRenderPerf.lastCourseSpike={courseMs:raceRenderPerf.courseMs,mainMeshMs:raceRenderPerf.mainMeshMs,terrainMs:raceRenderPerf.terrainMs,runoffMs:raceRenderPerf.runoffMs,motegiSceneryMs:raceRenderPerf.motegiSceneryMs,roadValidationMs:raceRenderPerf.roadValidationMs,roadSurfaceMs:raceRenderPerf.roadSurfaceMs,barrierMs:raceRenderPerf.barrierMs,startGridMs:raceRenderPerf.startGridMs,trackDetailsMs:raceRenderPerf.trackDetailsMs,brakingBoardsMs:raceRenderPerf.brakingBoardsMs,regionalSceneryMs:raceRenderPerf.regionalSceneryMs,suzukaSceneryMs:raceRenderPerf.suzukaSceneryMs};}
    // AI cars
    const vehicleDrawStarted=performance.now();
    const frameNow=performance.now(),wheelDelta=wheelFrameTime?Math.min(.05,Math.max(0,(frameNow-wheelFrameTime)/1000)):0;
    wheelFrameTime=frameNow;
    // Keep sponsor, glass, rotor and spoke detail close to the camera; lower-resolution
    // frames automatically use a tighter detail radius to protect Chromebook frame pacing.
    // In a full GT500 field, move only the expensive micro-detail threshold closer
    // to the camera. Full body silhouettes and team liveries remain on every visible car.
    let activeAICars=0;
    for(const car of game.ai||[])if(!car.finish||!car.hidden)activeAICars++;
    let activePeers=0;
    if(peers&&typeof peers.values==='function')for(const peer of peers.values()){
      if(peer&&typeof peer==='object'&&frameNow-(Number(peer.received)||0)<=4500
        &&Number.isFinite(peer.progress))activePeers++;
    }
    const fieldSize=1+activeAICars+activePeers;
    const crowdDetailScale=fieldSize>=13?.70:fieldSize>=10?.80:fieldSize>=7?.90:1;
    const detailRadius=(VEHICLE_DETAIL_RADIUS[graphicsQuality]||98)
      *Math.max(.78,Math.sqrt(adaptiveRenderScale))*crowdDetailScale;
    const detailRadiusSq=detailRadius*detailRadius;
    // In a full 15-car field, keep full-resolution body meshes near the fight and
    // use the prepared distance mesh for cars outside the close-combat envelope.
    const bodyLodRadius=fieldSize>=13?32:fieldSize>=10?40:52;
    const bodyLodRadiusSq=bodyLodRadius*bodyLodRadius;
    for(const a of game.ai){
      if(a.finish&&a.hidden)continue;
      const previousAIProgress=Number.isFinite(a.renderPrevProgress)?a.renderPrevProgress:a.progress;
      const aiProgress=mixTrackProgress(previousAIProgress,a.progress,renderAlpha);
      const previousLane=Number.isFinite(a.renderPrevLane)?a.renderPrevLane:a.lane;
      const lane=mixScalar(Number(previousLane)||0,Number(a.lane)||0,renderAlpha);
      const hereAI=sampleAt(aiProgress,reusableRoadSample(a,'renderRoadSample'));
      const aiX=hereAI.pos[0]+Math.cos(hereAI.yaw)*lane,aiZ=hereAI.pos[2]-Math.sin(hereAI.yaw)*lane;
      if(!vehicleVisible(aiX,aiZ))continue;
      // A passing car's body heading follows its actual lateral velocity. Keep this
      // angular correction in the yaw argument (not the vertical ride-height argument).
      const laneRate=Math.max(-8,Math.min(8,Number(a.laneVelocity)||0));
      const laneHeading=Math.max(-.14,Math.min(.14,
        Math.atan2(laneRate,Math.max(26,Number(a.speed)||0))));
      const renderedYaw=hereAI.yaw+laneHeading;
      const aiRoadY=hereAI.pos[1]+(currentCourse.id==='motegi'?.85:currentCourse.id==='suzuka'?.06:.48)+.03+(Number(hereAI.bank)||0)*lane;
      if(a.collisionFxPending)emitCollisionSparks(a,aiRoadY,renderedYaw);
      const lookYaw=sampleYawAt(aiProgress+.0035);
      const headingDelta=Math.atan2(Math.sin(lookYaw-hereAI.yaw),Math.cos(lookYaw-hereAI.yaw));
      const steer=Math.max(-.42,Math.min(.42,headingDelta*1.18+laneHeading*.82));
      const spin=advanceWheelSpin(a.id,a.speed||0,wheelDelta);
      const aiDistanceSq=(aiX-cameraSmooth.eye[0])**2+(aiRoadY-cameraSmooth.eye[1])**2+(aiZ-cameraSmooth.eye[2])**2;
      const detailed=aiDistanceSq<detailRadiusSq;
      const aiLateralG=Math.sign(headingDelta)*Math.min(3,
        Math.pow(Math.max(0,Number(a.speed)||0),2)*Math.max(.00018,Number(a.aiCurvature)||.00018)/9.81);
      const bodyLod=aiDistanceSq>bodyLodRadiusSq;
      drawVehicle(a.car,aiProgress,lane,0,laneHeading,spin,steer,hereAI,detailed,
        aiLateralG,Number(a.longitudinalAccel)||0,bodyLod);
      raceRenderHealth.vehicleDraws++;
      if(headlightsActive&&aiDistanceSq<300*300)drawHeadlightGlow(a.car,aiX,aiRoadY,aiZ,renderedYaw);
      if(a.braking&&detailed)drawBrakeLights(a.car,aiX,aiRoadY,aiZ,renderedYaw);
    }
    // Remote online cars are rendered on a short interpolation buffer. The 55 ms
    // visual delay bridges ordinary packet spacing and removes visible 20 Hz position snaps.
    const onlineNameTags=[];
    if(peers&&typeof peers.values==='function') for(const peer of peers.values()){
      // A malformed or stale remote packet must never abort the local player's render loop.
      if(!peer||typeof peer!=='object')continue;
      const peerAge=frameNow-(Number(peer.received)||0);
      if(!Number.isFinite(peerAge)||peerAge>4500)continue;
      const rawProgress=Number(peer.progress);
      const peerHasPosition=Number.isFinite(peer.x)&&Number.isFinite(peer.z)
        &&Math.abs(peer.x)<20000&&Math.abs(peer.z)<20000;
      if(!Number.isFinite(rawProgress)&&!peerHasPosition)continue;
      try{
        const car=(window.GT500Cars||[]).find(c=>c&&c.id===peer.carId)||window.GT500Cars?.[0];
        if(!car)continue;
        const previous=peer.renderPrev&&typeof peer.renderPrev==='object'?peer.renderPrev:null;
        const previousTime=Number(peer.renderPrevReceived);
        const currentTime=Number(peer.received)||frameNow;
        const packetSpan=Math.max(1,currentTime-(Number.isFinite(previousTime)?previousTime:currentTime));
        const renderTime=frameNow-55;
        const remoteAlpha=previous
          ?Math.max(0,Math.min(1,(renderTime-(Number.isFinite(previousTime)?previousTime:currentTime))/packetSpan))
          :1;
        const normalizedProgress=Number.isFinite(rawProgress)?((rawProgress%1)+1)%1:0;
        const peerProgress=previous&&Number.isFinite(previous.progress)&&Number.isFinite(rawProgress)
          ?((mixTrackProgress(previous.progress,normalizedProgress,remoteAlpha)%1)+1)%1:normalizedProgress;
        const rawLane=Number(peer.lane);
        const peerLane=previous&&Number.isFinite(previous.lane)&&Number.isFinite(rawLane)
          ?mixScalar(previous.lane,rawLane,remoteAlpha):(Number.isFinite(rawLane)?Math.max(-30,Math.min(30,rawLane)):0);
        const peerSample=sampleAt(peerProgress,reusableRoadSample(peer,'renderRoadSample'));
        const peerX=peerHasPosition
          ?(previous&&Number.isFinite(previous.x)&&Number.isFinite(previous.z)?mixScalar(previous.x,peer.x,remoteAlpha):peer.x)
          :peerSample.pos[0]+peerSample.tangent[1]*peerLane;
        const peerZ=peerHasPosition
          ?(previous&&Number.isFinite(previous.x)&&Number.isFinite(previous.z)?mixScalar(previous.z,peer.z,remoteAlpha):peer.z)
          :peerSample.pos[2]-peerSample.tangent[0]*peerLane;
        if(!Number.isFinite(peerX)||!Number.isFinite(peerZ)||!vehicleVisible(peerX,peerZ))continue;
        const rawSpeed=Number(peer.speed),peerSpeed=Number.isFinite(rawSpeed)?Math.max(0,Math.min(150,rawSpeed)):0;
        const spin=advanceWheelSpin('peer:'+String(peer.id||peer.carId||'remote'),peerSpeed,wheelDelta);
        const roadLift=currentCourse.id==='motegi'?.85:currentCourse.id==='suzuka'?.06:.48;
        const projectedRoad=peerHasPosition?projectPosition(peerX,peerZ,peerProgress):null;
        const peerY=projectedRoad&&Number.isFinite(projectedRoad.y)
          ?projectedRoad.y+roadLift+.03:peerSample.pos[1]+roadLift+.03;
        const rawHeading=Number(peer.headingWorld);
        const peerYaw=peerHasPosition&&Number.isFinite(rawHeading)
          ?(previous&&Number.isFinite(previous.headingWorld)
            ?mixAngle(previous.headingWorld,rawHeading,remoteAlpha):rawHeading)
          :peerSample.yaw+(Number.isFinite(Number(peer.heading))?Number(peer.heading):0);
        if(!Number.isFinite(peerY)||!Number.isFinite(peerYaw))continue;
        const peerDx=peerX-cameraSmooth.eye[0],peerDy=peerY-cameraSmooth.eye[1],peerDz=peerZ-cameraSmooth.eye[2];
        const peerDistanceSq=peerDx*peerDx+peerDy*peerDy+peerDz*peerDz;
        if(!Number.isFinite(peerDistanceSq))continue;
        if(peerDistanceSq<420*420)onlineNameTags.push({
          x:peerX,y:peerY+2.15,z:peerZ,distanceSq:peerDistanceSq,
          name:String(peer.name||'ONLINE DRIVER').slice(0,18),carNo:car.no,color:car.color
        });
        const peerDetailed=peerDistanceSq<detailRadiusSq;
        const peerBodyLod=peerDistanceSq>bodyLodRadiusSq;
        if(peerHasPosition)drawVehicleWorld(car,peerX,peerY,peerZ,peerYaw,0,spin,0,
          peerDetailed,0,0,peerBodyLod);
        else drawVehicleAtSample(car,peerSample,peerLane,0,Number(peer.heading)||0,spin,0,
          peerDetailed,0,0,peerBodyLod);
        raceRenderHealth.vehicleDraws++;
        if(headlightsActive&&peerDistanceSq<300*300)drawHeadlightGlow(car,peerX,peerY,peerZ,peerYaw);
        if(Number(peer.brake)>.08)drawBrakeLights(car,peerX,peerY,peerZ,peerYaw);
      }catch(peerRenderError){
        if(!peer._renderErrorReported){
          peer._renderErrorReported=true;
          console.warn('Online peer render skipped; local race continues:',peer.id,peerRenderError);
        }
      }
    }
    if(cameraMode!=='driver'){
      const roadY=playerY+(currentCourse.id==='motegi'?.85:currentCourse.id==='suzuka'?.06:.48)+.03;
      const spin=advanceWheelSpin('player:'+String(p.id||p.car?.id),p.speed||0,wheelDelta);
      const visualSteerScale=.52*(1-.78*speedRatio);
      const steer=Math.max(-.52,Math.min(.52,(p.controls?.steer||0)*visualSteerScale));
      const playerLateralG=Math.max(-3,Math.min(3,Number(p.lateralG)||0));
      const playerLongitudinalAccel=Number(p.longitudinalAccel)||0;
      if(Number.isFinite(playerX)&&Number.isFinite(playerZ))
        drawVehicleWorld(p.car,playerX,roadY,playerZ,playerYaw,0,spin,steer,true,
          playerLateralG,playerLongitudinalAccel,false);
      else drawVehicle(p.car,playerProgress,p.lane||0,0,p.heading||0,spin,steer,null,true,
        playerLateralG,playerLongitudinalAccel,false);
      raceRenderHealth.vehicleDraws++;
      const playerWorldX=Number.isFinite(playerX)?playerX:here.pos[0],playerWorldZ=Number.isFinite(playerZ)?playerZ:here.pos[2];
      if(headlightsActive){
        const playerDx=playerWorldX-cameraSmooth.eye[0],playerDy=roadY-cameraSmooth.eye[1],playerDz=playerWorldZ-cameraSmooth.eye[2];
        if(playerDx*playerDx+playerDy*playerDy+playerDz*playerDz<300*300)
          drawHeadlightGlow(p.car,playerWorldX,roadY,playerWorldZ,playerYaw);
      }
      if(Number(p.controls?.brake)>.08)drawBrakeLights(p.car,playerWorldX,roadY,playerWorldZ,playerYaw);
    }
    else if(p.car){
      // Reconstruct the cockpit origin from the same helmet-eye offsets used by the
      // first-person camera. This keeps wheel, dash and pillars locked to the camera
      // through braking pitch and suspension movement without using the exterior chassis pose.
      const driverYaw=Math.atan2(camForwardX,camForwardZ);
      const driverBase=[
        cameraSmooth.eye[0]+camForwardX*.34,
        cameraSmooth.eye[1]-1.52,
        cameraSmooth.eye[2]+camForwardZ*.34
      ];
      const cockpit=getCockpitBuffer(p.car);
      bindInterleaved(cockpit.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,modelMatrix(driverBase,driverYaw));
      gl.drawArrays(gl.TRIANGLES,0,cockpit.count);
      drawCockpitDisplay(p,driverBase,driverYaw);
      gl.useProgram(program);
      // The cockpit-facing wheel axis is mirrored relative to the vehicle yaw basis.
      // Invert only this visual angle so the rendered rim turns the same way as the input.
      const wheelSteer=Math.max(-.62,Math.min(.62,-(Number(p.controls?.steer)||0)*.58));
      drawSteeringWheel(p.car,driverBase,driverYaw,wheelSteer);
    }
    raceRenderPerf.vehicleMs=performance.now()-vehicleDrawStarted;
    const effectsDrawStarted=performance.now();
    const playerBaseY=playerY+(currentCourse.id==='motegi'?.85:currentCourse.id==='suzuka'?.06:.48)+.03;
    updateAndDrawSkidMarks(p,playerBaseY,playerYaw,wheelDelta,playerX,playerZ);
    updateAndDrawSmoke(p,playerBaseY,playerYaw,wheelDelta,view,projection);
    try{drawOnlineNameTags(onlineNameTags,projection,view);}
    catch(nameTagError){console.warn('Online name-tag overlay skipped:',nameTagError);}
    raceRenderPerf.effectsMs=performance.now()-effectsDrawStarted;
    if(raceRenderHealth.roadDrawn)updateRaceRenderHealth('render-complete');
    window.GT500Performance?.setRenderStats?.(
      raceRenderHealth.vehicleDraws,1+(game.ai?.length||0),raceRenderHealth.trackedDrawCalls,0
    );
  }
  function buildShowroomStage(){
    if(showroomGround&&showroomPlatform)return;
    const ground=[],platform=[];
    pushQuad(ground,[-160,0,-160],[-160,0,160],[160,0,160],[160,0,-160],parseHex('#58645e'));
    // A low circular presentation plinth with a dark inset and a satin-metal outer ring.
    const segments=72,center=[0,.07,0];
    for(let i=0;i<segments;i++){
      const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments;
      const p=(r,t,y)=>[Math.cos(t)*r,y,Math.sin(t)*r];
      const innerA=p(5.35,a,.07),innerB=p(5.35,b,.07),outerA=p(5.62,a,.07),outerB=p(5.62,b,.07);
      pushTriangle(platform,center,innerB,innerA,parseHex('#313b43'));
      pushQuad(platform,innerA,innerB,outerB,outerA,parseHex('#7a898e'));
      const insetA=p(5.22,a,.071),insetB=p(5.22,b,.071);
      pushQuad(platform,insetA,innerA,innerB,insetB,parseHex('#3e4a51'));
      const stripeA=p(5.65,a,.072),stripeB=p(5.65,b,.072);
      const stripe2A=p(5.69,a,.072),stripe2B=p(5.69,b,.072);
      pushQuad(platform,outerA,outerB,stripe2B,stripe2A,parseHex('#58c6c0'));
    }
    const make=(data)=>{const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);return {buffer,count:data.length/10};};
    showroomGround=make(ground);showroomPlatform=make(platform);
  }
  function drawShowroomSky(now){
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
    if(skyProgram&&skyBuffer&&skyLoc&&skyLoc.position!==undefined&&skyLoc.time!==undefined){
      gl.useProgram(skyProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER,skyBuffer);
      gl.enableVertexAttribArray(skyLoc.position);gl.vertexAttribPointer(skyLoc.position,2,gl.FLOAT,false,0,0);
      gl.uniform1f(skyLoc.time,now*0.000035);
      gl.uniform1f(skyLoc.timeOfDay,sceneTimeOfDay);
      gl.uniform1f(skyLoc.trackStyle,0.0);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    }
    gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.useProgram(program);
  }
  function renderShowroomFrame(now){
    if(!showroomActive)return;
    const showroomUniforms=loc,projectionUniform=showroomUniforms?.projection;
    if(!rendererReady||!gl||gl.isContextLost?.()||!program||!showroomUniforms
      ||projectionUniform===undefined||showroomUniforms.view===undefined){showroomActive=false;showroomRaf=0;return;}
    if(!canvas?.isConnected){showroomRaf=requestAnimationFrame(renderShowroomFrame);return;}
    if(document.hidden){showroomLastFrame=now;showroomRaf=requestAnimationFrame(renderShowroomFrame);return;}
    if(now-showroomLastRender<33){showroomRaf=requestAnimationFrame(renderShowroomFrame);return;}
    showroomLastRender=now;
    const showroomDelta=showroomLastFrame?Math.min(.05,Math.max(0,(now-showroomLastFrame)/1000)):0;
    showroomLastFrame=now;
    if(!showroomDragging)showroomYaw+=showroomDelta*.12;
    const aspect=canvas.width/Math.max(1,canvas.height);
    const projection=perspective(39*Math.PI/180,aspect,.1,800);
    const view=lookAt([7.2,3.25,7.8],[0,.78,0]);
    activeProjection=projection;activeView=view;
    drawShowroomSky(now);
    gl.useProgram(program);
    gl.uniformMatrix4fv(projectionUniform,false,projection);gl.uniformMatrix4fv(showroomUniforms.view,false,view);
    const showroomLight=sceneSunLighting(sceneTimeOfDay);
    gl.uniform3f(loc.light,showroomLight.direction[0],showroomLight.direction[1],showroomLight.direction[2]);
    gl.uniform3f(loc.sunColor,showroomLight.sunColor[0],showroomLight.sunColor[1],showroomLight.sunColor[2]);
    gl.uniform3f(loc.fog,.70+showroomLight.warmth*.05,.79-showroomLight.warmth*.02,.85-showroomLight.warmth*.04);
    gl.uniform1f(loc.fogNear,110);gl.uniform1f(loc.fogFar,360);
    buildShowroomStage();
    const identity=IDENTITY_MATRIX;
    bindInterleaved(showroomGround.buffer,40,gl.FLOAT,false,24);
    gl.uniformMatrix4fv(loc.model,false,identity);gl.drawArrays(gl.TRIANGLES,0,showroomGround.count);
    bindInterleaved(showroomPlatform.buffer,40,gl.FLOAT,false,24);
    gl.uniformMatrix4fv(loc.model,false,identity);gl.drawArrays(gl.TRIANGLES,0,showroomPlatform.count);
    const car=showroomCar||window.GT500Cars?.[0];
    if(car){
      const yaw=showroomYaw;
      const baseY=.097;
      drawVehicleShadow(0,.027,0,yaw);
      const imported=getImportedVehicleMesh(car);
      if(imported){
        // Garage preview must use the exact same imported shell and surface materials
        // as the race renderer; do not fall back to the procedural legacy body.
        const position=[0,baseY,0];
        drawVehicleBody(imported,car,position,yaw,true);
        drawImportedVehicleWheels(car,position,yaw,0,0,true);
      }else{
        // No simplified replacement body: the setup panel shows which native GLBs remain to be imported.
      }
    }
    showroomRaf=requestAnimationFrame(renderShowroomFrame);
  }
  function setQuality(name='high'){
    graphicsQuality=Object.prototype.hasOwnProperty.call(QUALITY_RENDER_SCALE,name)?name:'high';
    adaptiveRenderScale=1;
    // Apply the selected anisotropic filtering to textures that were loaded earlier too.
    if(gl&&!gl.isContextLost?.())for(const state of liveryTextures.values()){
      if(state?.texture)applyLiveryTextureAnisotropy(state.texture);
    }
    if(resizeCanvas)resizeCanvas();
    return graphicsQuality;
  }
  function setAdaptiveScale(value=1){
    adaptiveRenderScale=Math.max(.52,Math.min(1,Number.isFinite(Number(value))?Number(value):1));
    if(resizeCanvas)resizeCanvas();
    return adaptiveRenderScale;
  }
  function startShowroom(car){
    showroomCar=car||showroomCar||window.GT500CarEntries?.[0]||null;
    try{
      if(!rendererReady||!gl||gl.isContextLost?.()){
        if(gl?.isContextLost?.())invalidateLostContextResources();
        resetFailedRendererInit();init();
      }
      showroomActive=true;
      // Restore the built-in manufacturer bodies before the first showroom frame.
      // This prevents a blank stage while IndexedDB/model parsing is still pending.
      const startFrame=()=>{
        if(!showroomActive||showroomRaf)return;
        showroomLastFrame=performance.now();
        showroomRaf=requestAnimationFrame(renderShowroomFrame);
      };
      restoreVehicleModels().then(startFrame).catch(error=>{
        console.warn('GT500 showroom model restore failed:',error);
        startFrame();
      });
    }catch(error){showroomActive=false;console.warn('3D showroom unavailable:',error);}
  }
  function stopShowroom(){
    showroomActive=false;
    if(showroomRaf)cancelAnimationFrame(showroomRaf);
    showroomRaf=0;showroomDragging=false;
  }
  window.GT500Race3D={loadCourse,sampleAt,sampleAICurve,projectPosition,render,prepareCars,exportCarGLB,setQuality,setAdaptiveScale,setTimeOfDay(hour=15.2){
    sceneTimeOfDay=clampSceneHour(hour);
    if(gl&&!gl.isContextLost?.()&&rendererReady){
      const textures=buildRacingEnvironmentTextures(sceneTimeOfDay);
      if(textures?.sharp&&textures?.soft){
        try{if(environmentTextureSharp)gl.deleteTexture(environmentTextureSharp);if(environmentTextureSoft)gl.deleteTexture(environmentTextureSoft);}catch{}
        environmentTextureSharp=textures.sharp;environmentTextureSoft=textures.soft;
        gl.useProgram(program);
        gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,environmentTextureSharp);
        gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,environmentTextureSoft);
        gl.uniform1i(loc.environmentSharp,1);gl.uniform1i(loc.environmentSoft,2);
        gl.uniform1f(loc.environmentEnabled,1);gl.activeTexture(gl.TEXTURE0);
      }
    }
    return sceneTimeOfDay;
  },startShowroom,stopShowroom,importVehicleModel,restoreVehicleModels,getVehicleModelStatus,getRenderDiagnostics(){return {...raceRenderHealth,perf:{...raceRenderPerf},contextLost:!!gl?.isContextLost?.(),rendererReady:!!rendererReady,roadBuffer:!!raceRenderHealth.roadBuffer,roadBufferBytes:Number(raceRenderHealth.roadBufferBytes)||0,roadVertices:Number(currentCourse?.roadOverlay?.count)||0,course:currentCourse?.id||'-'};},getRenderPerf(){return raceRenderPerf;},get mapPoints(){return currentCourse?.path||[];},get width(){return currentCourse?.width||14;},get length(){return currentCourse?.length||4563;},get ready(){return !!rendererReady&&!!gl&&!gl.isContextLost?.();}};
})();
