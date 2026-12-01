/* GT500 3D race renderer - WebGL only, no external libraries. */
(() => {
  'use strict';
  const COURSE_IDS = { 'course-a': 'motegi', 'course-b': 'suzuka', 'course-c': 'fuji' };
  const COURSE_WIDTHS = { motegi: 13.5, suzuka: 13, fuji: 18 };
  const COURSE_LENGTHS = { motegi: 4801.379, suzuka: 5807, fuji: 4563 };
  const cache = new Map();
  let canvas, gl, program, loc, courseBuffer, vertexCount = 0, currentCourse = null;
  let cameraSmooth = null, lastCameraMode = '';

  const VERT = `
    attribute vec3 aPosition; attribute vec3 aNormal; attribute vec4 aColor;
    uniform mat4 uProjection; uniform mat4 uView; uniform mat4 uModel;
    varying vec3 vNormal; varying vec3 vViewPosition; varying vec4 vColor;
    void main(){ vec4 world=uModel*vec4(aPosition,1.0);
      float hi=max(aColor.r,max(aColor.g,aColor.b));
      float lo=min(aColor.r,min(aColor.g,aColor.b));
      float chroma=hi-lo;
      float luminance=(aColor.r+aColor.g+aColor.b)/3.0;
      // Raise neutral mid-dark asphalt slightly to prevent nearby terrain/scenery z-fighting.
      if(chroma<0.105 && luminance>0.105 && luminance<0.48) world.y+=0.10;
      vec4 view=uView*world;
      vViewPosition=view.xyz; vNormal=normalize(mat3(uView*uModel)*aNormal);
      vColor=aColor; gl_Position=uProjection*view; }
  `;
  const FRAG = `
    precision mediump float; uniform vec3 uLightDirection; uniform vec3 uFogColor;
    uniform float uFogNear; uniform float uFogFar;
    varying vec3 vNormal; varying vec3 vViewPosition; varying vec4 vColor;
    void main(){ float diffuse=max(dot(normalize(vNormal),normalize(uLightDirection)),0.0);
      float light=0.52+0.48*diffuse; vec3 base=vColor.rgb*light;
      float fog=smoothstep(uFogNear,uFogFar,length(vViewPosition));
      gl_FragColor=vec4(mix(base,uFogColor,fog),vColor.a); }
  `;
  function compile(type, source) {
    const sh = gl.createShader(type); gl.shaderSource(sh, source); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'Shader compile failed');
    return sh;
  }
  function init() {
    canvas = document.getElementById('race-canvas');
    gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGLを利用できません。Chromeのハードウェアアクセラレーションを確認してください。');
    program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Shader link failed');
    gl.useProgram(program);
    loc = {
      pos: gl.getAttribLocation(program, 'aPosition'), normal: gl.getAttribLocation(program, 'aNormal'), color: gl.getAttribLocation(program, 'aColor'),
      projection: gl.getUniformLocation(program, 'uProjection'), view: gl.getUniformLocation(program, 'uView'), model: gl.getUniformLocation(program, 'uModel'),
      light: gl.getUniformLocation(program, 'uLightDirection'), fog: gl.getUniformLocation(program, 'uFogColor'),
      fogNear: gl.getUniformLocation(program, 'uFogNear'), fogFar: gl.getUniformLocation(program, 'uFogFar')
    };
    courseBuffer = gl.createBuffer(); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.clearColor(0.57, 0.70, 0.75, 1);
    const resize = () => {
      const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight), dpr = Math.min(window.devicePixelRatio || 1, 1.6);
      const W = Math.max(1, Math.floor(w * dpr)), H = Math.max(1, Math.floor(h * dpr));
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    new ResizeObserver(resize).observe(canvas); window.addEventListener('resize', resize); resize();
  }
  function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)*nf,-1, 0,0,2*far*near*nf,0]);
  }
  function lookAt(eye, target, up = [0,1,0]) {
    const sub = (a,b) => a.map((v,i)=>v-b[i]);
    const norm = a => { const n=Math.hypot(...a)||1; return a.map(v=>v/n); };
    const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
    const z=norm(sub(eye,target)), x=norm(cross(up,z)), y=cross(z,x);
    return new Float32Array([x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
  }
  function modelMatrix(p, yaw) {
    const c=Math.cos(yaw), s=Math.sin(yaw);
    return new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, p[0],p[1],p[2],1]);
  }
  function bindInterleaved(buffer, stride, colorType, normalized, colorOffset) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(loc.pos); gl.vertexAttribPointer(loc.pos,3,gl.FLOAT,false,stride,0);
    gl.enableVertexAttribArray(loc.normal); gl.vertexAttribPointer(loc.normal,3,gl.FLOAT,false,stride,12);
    gl.enableVertexAttribArray(loc.color); gl.vertexAttribPointer(loc.color,4,colorType,normalized,stride,colorOffset);
  }
  function parseHex(hex) { const h = String(hex || '#dddddd').replace('#',''); const n=parseInt(h.length===3?h.split('').map(x=>x+x).join(''):h,16)||0xffffff; return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255,1]; }
  function boxData(parts, center, size, color) {
    const [cx,cy,cz]=center, [sx,sy,sz]=size, col=parseHex(color);
    const v=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(p=>[cx+p[0]*sx/2,cy+p[1]*sy/2,cz+p[2]*sz/2]);
    const faces=[[0,2,1,0,3,2],[4,5,6,4,6,7],[0,1,5,0,5,4],[3,7,6,3,6,2],[0,4,7,0,7,3],[1,2,6,1,6,5]];
    for(const f of faces){ for(let i=0;i<6;i+=3){const a=v[f[i]],b=v[f[i+1]],c=v[f[i+2]];const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],ac=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];let n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];const d=Math.hypot(...n)||1;n=n.map(x=>x/d);for(const p of [a,b,c])parts.push([...p,...n,...col]);}}
  }
  function pushQuad(data,a,b,c,d,color){
    const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],ac=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    let n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
    const len=Math.hypot(...n)||1;n=n.map(v=>v/len);
    for(const p of [a,b,c,a,c,d])data.push(p[0],p[1],p[2],n[0],n[1],n[2],...color);
  }
  function buildOuterBarrier(course){
    if(course.id!=='motegi')return null;
    const pts=course.path,n=pts.length,offset=course.width*.5+4.2,data=[];
    const body=parseHex('#9aa3a7'),inside=parseHex('#7e898e'),top=parseHex('#8c969a'),post=parseHex('#858f94');
    const edge=pts.map((p,i)=>{
      const prev=pts[(i+n-1)%n],next=pts[(i+1)%n],dx=next[0]-prev[0],dz=next[2]-prev[2],len=Math.hypot(dx,dz)||1;
      const nx=-dz/len,nz=dx/len;
      return {x:p[0]+nx*offset,y:p[1],z:p[2]+nz*offset,nx,nz};
    });
    for(let i=0;i<n;i++){
      const a=edge[i],b=edge[(i+1)%n];
      const outerA=[a.x+a.nx*.16,a.y-.15,a.z+a.nz*.16],outerB=[b.x+b.nx*.16,b.y-.15,b.z+b.nz*.16];
      const innerA=[a.x-a.nx*.16,a.y-.15,a.z-a.nz*.16],innerB=[b.x-b.nx*.16,b.y-.15,b.z-b.nz*.16];
      const topOuterA=[outerA[0],a.y+1.05,outerA[2]],topOuterB=[outerB[0],b.y+1.05,outerB[2]];
      const topInnerA=[innerA[0],a.y+1.05,innerA[2]],topInnerB=[innerB[0],b.y+1.05,innerB[2]];
      pushQuad(data,outerA,outerB,topOuterB,topOuterA,body);
      pushQuad(data,innerB,innerA,topInnerA,topInnerB,inside);
      pushQuad(data,topOuterA,topOuterB,topInnerB,topInnerA,top);
      if(i%2===0)boxData(data,[a.x,a.y-.15,a.z],[.28,2.4,.28],post);
    }
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    return {buffer,count:data.length/10};
  }
  function buildStartGrid(course){
    const pts=course.path,p0=pts[0],p1=pts[1],dx=p1[0]-p0[0],dz=p1[2]-p0[2],len=Math.hypot(dx,dz)||1;
    const tx=dx/len,tz=dz/len,rx=tz,rz=-tx,data=[],white=parseHex('#f3f2e8'),black=parseHex('#20262a');
    const lift=(course.id==='motegi'?.85:.48)+.15,lineY=p0[1]+lift;
    const half=course.width*.46,tiles=16,tileWidth=half*2/tiles;
    for(let i=0;i<tiles;i++){
      const lateral=-half+(i+.5)*tileWidth,cx=p0[0]+rx*lateral,cz=p0[2]+rz*lateral;
      const c=[cx,lineY,cz],hw=tileWidth*.5,hl=.42,col=i%2?black:white,tileY=lineY-(i%2?.1:0);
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
      const center=[pos.pos[0]+right[0]*slot.lane,pos.pos[2]+right[1]*slot.lane],halfW=1.18,halfL=2.35,y=pos.pos[1]+lift+.015;
      const front=[center[0]+pos.tangent[0]*halfL,center[1]+pos.tangent[1]*halfL];
      const back=[center[0]-pos.tangent[0]*halfL,center[1]-pos.tangent[1]*halfL];
      const left=[center[0]-right[0]*halfW,center[1]-right[1]*halfW],rightPt=[center[0]+right[0]*halfW,center[1]+right[1]*halfW];
      const fl=[front[0]-right[0]*halfW,front[1]-right[1]*halfW],fr=[front[0]+right[0]*halfW,front[1]+right[1]*halfW];
      const bl=[back[0]-right[0]*halfW,back[1]-right[1]*halfW],br=[back[0]+right[0]*halfW,back[1]+right[1]*halfW];
      addLine(fl,fr,y,white);addLine(bl,br,y,white);addLine(fl,bl,y,white);addLine(fr,br,y,white);
    }
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    return {buffer,count:data.length/10};
  }
  const carBuffers = new Map();
  function getCarBuffer(car) {
    const key=car.id+'|'+car.color+'|'+car.accent; if(carBuffers.has(key)) return carBuffers.get(key);
    const data=[];
    boxData(data,[0,.57,0],[1.95,.48,4.45],car.color);
    boxData(data,[0,.72,1.48],[1.52,.19,1.25],car.color);
    boxData(data,[0,.74,-1.46],[1.62,.21,1.05],car.color);
    boxData(data,[0,.94,-.10],[1.30,.48,1.82],'#172b38');
    boxData(data,[0,.78,2.08],[2.25,.13,.28],car.accent);
    boxData(data,[0,.84,-2.26],[2.35,.15,.32],car.accent);
    boxData(data,[0,.37,-2.05],[1.72,.18,.45],'#111820');
    for(const x of [-.91,.91]) for(const z of [-1.42,1.42]) boxData(data,[x,.34,z],[.40,.66,.74],'#101317');
    const arr=new Float32Array(data.flat()), buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);
    const result={buffer,count:arr.length/10};carBuffers.set(key,result);return result;
  }
  async function loadCourse(trackId) {
    if (!gl) init();
    const id=COURSE_IDS[trackId] || trackId;
    if(cache.has(id)){currentCourse=cache.get(id);uploadCourse();return currentCourse;}
    const [meshResp,pathResp]=await Promise.all([
      fetch(`${id}_mesh.bin`), fetch('race_paths.json')
    ]);
    if(!meshResp.ok) throw new Error(`${id}の3Dコースメッシュを読み込めません (${meshResp.status})`);
    if(!pathResp.ok) throw new Error(`3D走行ラインを読み込めません (${pathResp.status})`);
    const [meshBytes,pathData]=await Promise.all([meshResp.arrayBuffer(),pathResp.json()]);
    const path=pathData.courses[id]; if(!path || path.length<100) throw new Error(`${id}の走行ラインデータがありません。`);
    const c={id,meshBytes,vertexCount:meshBytes.byteLength/28,path,width:COURSE_WIDTHS[id],length:COURSE_LENGTHS[id]};
    if(!Number.isInteger(c.vertexCount)) throw new Error('3Dメッシュのデータ形式が不正です。');
    cache.set(id,c);currentCourse=c;uploadCourse();return c;
  }
  function buildRoadOverlay(course){
    const pts=course.path,n=pts.length,halfWidth=course.width*(course.id==='motegi'?.49:.42),lift=course.id==='motegi'?.85:.48;
    const data=[],color=[.27,.29,.31,1];
    const edges=pts.map((p,i)=>{
      const prev=pts[(i+n-1)%n],next=pts[(i+1)%n];
      const dx=next[0]-prev[0],dz=next[2]-prev[2],len=Math.hypot(dx,dz)||1;
      const rx=dz/len,rz=-dx/len;
      return {
        left:[p[0]-rx*halfWidth,p[1]+lift,p[2]-rz*halfWidth],
        right:[p[0]+rx*halfWidth,p[1]+lift,p[2]+rz*halfWidth]
      };
    });
    const vertex=p=>data.push(p[0],p[1],p[2],0,1,0,...color);
    for(let i=0;i<n;i++){
      const a=edges[i],b=edges[(i+1)%n];
      vertex(a.left);vertex(a.right);vertex(b.left);
      vertex(a.right);vertex(b.right);vertex(b.left);
    }
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    return {buffer,count:data.length/10};
  }
  function uploadCourse(){
    gl.bindBuffer(gl.ARRAY_BUFFER,courseBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(currentCourse.meshBytes),gl.STATIC_DRAW);
    vertexCount=currentCourse.vertexCount;
    if(!currentCourse.roadOverlay)currentCourse.roadOverlay=buildRoadOverlay(currentCourse);
    if(!currentCourse.outerBarrier)currentCourse.outerBarrier=buildOuterBarrier(currentCourse);
    if(!currentCourse.startGrid)currentCourse.startGrid=buildStartGrid(currentCourse);
    cameraSmooth=null;lastCameraMode='';
  }
  function sampleAt(progress) {
    const pts=currentCourse.path,n=pts.length,p=((progress%1)+1)%1*n, i=Math.floor(p),t=p-i,a=pts[i],b=pts[(i+1)%n];
    const pos=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
    const dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz)||1;
    return {pos,tangent:[dx/d,dz/d],yaw:Math.atan2(dx,dz)};
  }
  function offsetPosition(progress,lane=0) {
    const s=sampleAt(progress), right=[s.tangent[1],-s.tangent[0]];
    return [s.pos[0]+right[0]*lane,s.pos[1],s.pos[2]+right[1]*lane];
  }
  function projectPosition(x,z) {
    const pts=currentCourse.path,n=pts.length;
    let bestDistance=Infinity,bestProgress=0,bestLane=0,bestY=0;
    for(let i=0;i<n;i++){
      const a=pts[i],b=pts[(i+1)%n],dx=b[0]-a[0],dz=b[2]-a[2];
      const len2=dx*dx+dz*dz||1;
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/len2));
      const px=a[0]+dx*t,pz=a[2]+dz*t,ex=x-px,ez=z-pz,distance=Math.hypot(ex,ez);
      if(distance<bestDistance){
        const len=Math.sqrt(len2),rightX=dz/len,rightZ=-dx/len;
        bestDistance=distance;bestProgress=(i+t)/n;bestLane=ex*rightX+ez*rightZ;bestY=a[1]+(b[1]-a[1])*t;
      }
    }
    return {progress:bestProgress,lane:bestLane,distance:bestDistance,y:bestY};
  }
  function drawVehicleWorld(car,x,y,z,yaw,extraHeight=0) {
    const mesh=getCarBuffer(car);bindInterleaved(mesh.buffer,40,gl.FLOAT,false,24);
    gl.uniformMatrix4fv(loc.model,false,modelMatrix([x,y+extraHeight,z],yaw));gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  }
  function drawVehicle(car, progress, lane, extraHeight=0, headingOffset=0) {
    const s=sampleAt(progress), p=offsetPosition(progress,lane);p[1]+=extraHeight;
    const mesh=getCarBuffer(car);bindInterleaved(mesh.buffer,40,gl.FLOAT,false,24);
    gl.uniformMatrix4fv(loc.model,false,modelMatrix(p,s.yaw+headingOffset));gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  }
  function render(game, peers, cameraMode) {
    if(!gl||!currentCourse||!game)return;
    const p=game.player, here=sampleAt(p.progress), playerY=Number.isFinite(p.x)&&Number.isFinite(p.z)?projectPosition(p.x,p.z).y:here.pos[1], aspect=canvas.width/Math.max(1,canvas.height);
    const playerYaw=Number.isFinite(p.headingWorld)?p.headingWorld:here.yaw;
    let eye,target,fogNear,fogFar;
    if(cameraMode==='overview'){
      const viewHeight=currentCourse.id==='suzuka'?1650:1450;
      eye=[0,viewHeight,viewHeight*.62];target=[0,5,0];fogNear=950;fogFar=5200;
    } else {
      const back=13, ahead=10;
      const fx=Math.sin(playerYaw),fz=Math.cos(playerYaw);
      const px=Number.isFinite(p.x)?p.x:here.pos[0],pz=Number.isFinite(p.z)?p.z:here.pos[2];
      eye=[px-fx*back,playerY+6.4,pz-fz*back];
      target=[px+fx*ahead,playerY+1.5,pz+fz*ahead];fogNear=90;fogFar=620;
    }
    if(!cameraSmooth || lastCameraMode!==cameraMode){cameraSmooth={eye:eye.slice(),target:target.slice()};lastCameraMode=cameraMode;}
    else {for(let i=0;i<3;i++){cameraSmooth.eye[i]+=(eye[i]-cameraSmooth.eye[i])*.16;cameraSmooth.target[i]+=(target[i]-cameraSmooth.target[i])*.16;}}
    const projection=perspective((cameraMode==='overview'?48:68)*Math.PI/180,aspect,.2,12000), view=lookAt(cameraSmooth.eye,cameraSmooth.target);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);
    gl.uniformMatrix4fv(loc.projection,false,projection);gl.uniformMatrix4fv(loc.view,false,view);
    gl.uniform3f(loc.light,-.32,.88,.36);gl.uniform3f(loc.fog,.57,.70,.75);gl.uniform1f(loc.fogNear,fogNear);gl.uniform1f(loc.fogFar,fogFar);
    bindInterleaved(courseBuffer,28,gl.UNSIGNED_BYTE,true,24);gl.uniformMatrix4fv(loc.model,false,new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));gl.drawArrays(gl.TRIANGLES,0,vertexCount);
    // Draw a dedicated asphalt ribbon along the racing centerline so terrain cannot hide the road.
    if(currentCourse.roadOverlay){
      // At Motegi's start straight, scenery geometry intrudes into the asphalt ribbon.
      // Draw only this course's road overlay above intersecting scenery so the racing surface stays visible.
      if(currentCourse.id==='motegi')gl.disable(gl.DEPTH_TEST);
      bindInterleaved(currentCourse.roadOverlay.buffer,40,gl.FLOAT,false,24);
      gl.drawArrays(gl.TRIANGLES,0,currentCourse.roadOverlay.count);
      if(currentCourse.id==='motegi')gl.enable(gl.DEPTH_TEST);
    }
    // Motegi's outside barrier is supported below ground level so it no longer appears to float.
    if(currentCourse.outerBarrier){
      gl.enable(gl.DEPTH_TEST);bindInterleaved(currentCourse.outerBarrier.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));
      gl.drawArrays(gl.TRIANGLES,0,currentCourse.outerBarrier.count);
    }
    if(currentCourse.startGrid){
      gl.enable(gl.DEPTH_TEST);bindInterleaved(currentCourse.startGrid.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));
      gl.drawArrays(gl.TRIANGLES,0,currentCourse.startGrid.count);
    }
    // AI cars
    for(const a of game.ai){if(a.finish&&a.hidden)continue;drawVehicle(a.car,a.progress,a.lane||0,.20);}
    // Remote online players use normalized lap progress + lateral offset.
    if(peers&&typeof peers.values==='function') for(const peer of peers.values()){
      if(performance.now()-(peer.received||0)>4500 || !Number.isFinite(peer.progress))continue;
      const car=(window.GT500Cars||[]).find(c=>c.id===peer.carId)||window.GT500Cars?.[0];if(car){if(Number.isFinite(peer.x)&&Number.isFinite(peer.z))drawVehicleWorld(car,peer.x,projectPosition(peer.x,peer.z).y,peer.z,Number.isFinite(peer.headingWorld)?peer.headingWorld:sampleAt(peer.progress).yaw,.24);else drawVehicle(car,peer.progress,Number(peer.lane)||0,.24,Number(peer.heading)||0);}
    }
    if(Number.isFinite(p.x)&&Number.isFinite(p.z))drawVehicleWorld(p.car,p.x,playerY,p.z,playerYaw,.28);else drawVehicle(p.car,p.progress,p.lane||0,.28,p.heading||0);
  }
  window.GT500Race3D={loadCourse,sampleAt,projectPosition,render,get width(){return currentCourse?.width||14;},get length(){return currentCourse?.length||4563;},get ready(){return !!gl;}};
})();
