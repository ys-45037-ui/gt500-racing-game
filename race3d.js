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
    for(const f of faces){ for(let i=0;i<6;i+=3){const a=v[f[i]],b=v[f[i+1]],c=v[f[i+2]];const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],ac=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];let n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];const d=Math.hypot(...n)||1;n=n.map(x=>x/d);for(const p of [a,b,c])parts.push(...p,...n,...col);}}
  }
  function pushQuad(data,a,b,c,d,color){
    const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],ac=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    let n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
    const len=Math.hypot(...n)||1;n=n.map(v=>v/len);
    for(const p of [a,b,c,a,c,d])data.push(p[0],p[1],p[2],n[0],n[1],n[2],...color);
  }
  function pushTriangle(data,a,b,c,color){
    const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],ac=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    let n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
    const len=Math.hypot(...n)||1;n=n.map(v=>v/len);
    data.push(a[0],a[1],a[2],n[0],n[1],n[2],...color,b[0],b[1],b[2],n[0],n[1],n[2],...color,c[0],c[1],c[2],n[0],n[1],n[2],...color);
  }
  function sectionShell(data,sections,color){
    const rings=sections.map(s=>[
      [-s.w*.5,s.bottom,s.z],[s.w*.5,s.bottom,s.z],[s.w*.5,s.shoulder,s.z],
      [s.tw*.5,s.top,s.z],[-s.tw*.5,s.top,s.z],[-s.w*.5,s.shoulder,s.z]
    ]);
    for(let i=0;i<rings.length-1;i++)for(let k=0;k<6;k++){
      const n=(k+1)%6;pushQuad(data,rings[i][k],rings[i+1][k],rings[i+1][n],rings[i][n],color);
    }
    for(let k=1;k<5;k++){pushTriangle(data,rings[0][0],rings[0][k],rings[0][k+1],color);pushTriangle(data,rings[rings.length-1][0],rings[rings.length-1][k+1],rings[rings.length-1][k],color);}
  }
  function cylinderX(data,cx,cy,cz,radius,width,color){
    const col=parseHex(color),segments=12,x0=cx-width*.5,x1=cx+width*.5;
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
  function buildTrackDetails(course){
    const pts=course.path,n=pts.length,half=course.width*.5;
    const lift=course.id==='motegi'?.85:.48,data=[];
    const red=parseHex('#b62f38'),white=parseHex('#e5e5dc'),line=parseHex('#f0eee2');
    let travelled=0;
    const offset=(p,dx,dz,distance)=>[p[0]+dx*distance,p[1]+lift+.035,p[2]+dz*distance];
    for(let i=0;i<n;i++){
      const prev=pts[(i+n-1)%n],a=pts[i],b=pts[(i+1)%n];
      const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1;
      const h1=Math.atan2(a[0]-prev[0],a[2]-prev[2]),h2=Math.atan2(dx,dz);
      const turn=Math.abs(Math.atan2(Math.sin(h2-h1),Math.cos(h2-h1)));
      const curvature=turn/Math.max(1,(len+Math.hypot(a[0]-prev[0],a[2]-prev[2]))*.5);
      const rx=dz/len,rz=-dx/len,color=(Math.floor(travelled/5.5)%2===0)?red:white;
      for(const side of [-1,1]){
        // Continuous painted edge line, with red/white rumble strips restricted to corner sections.
        if(curvature>.004){
          const innerA=offset(a,rx*side,rz*side,half-.14),innerB=offset(b,rx*side,rz*side,half-.14);
          const outerA=offset(a,rx*side,rz*side,half+.72),outerB=offset(b,rx*side,rz*side,half+.72);
          pushQuad(data,innerA,innerB,outerB,outerA,color);
        }
        const lineA=offset(a,rx*side,rz*side,half-.28),lineB=offset(b,rx*side,rz*side,half-.28);
        const lineA2=offset(a,rx*side,rz*side,half-.17),lineB2=offset(b,rx*side,rz*side,half-.17);
        pushQuad(data,lineA,lineB,lineB2,lineA2,line);
      }
      travelled+=len;
    }
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    return {buffer,count:data.length/10};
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
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    return {buffer,count:data.length/10};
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
    const key=car.id+'|'+car.color+'|'+car.accent;if(carBuffers.has(key))return carBuffers.get(key);
    const data=[],body=parseHex(car.color),accent=parseHex(car.accent);
    const dark=parseHex('#10161c'),glass=parseHex('#132633'),light=parseHex('#dce8e8'),tail=parseHex('#e4313c');
    // Low, wide multi-section shell: tapered nose, swollen wheel arches and cut-off diffuser.
    sectionShell(data,[
      {z:2.30,w:1.20,tw:.70,bottom:.40,shoulder:.59,top:.62},
      {z:1.86,w:1.64,tw:1.02,bottom:.38,shoulder:.69,top:.75},
      {z:1.08,w:1.92,tw:1.30,bottom:.38,shoulder:.74,top:.79},
      {z:-.82,w:1.96,tw:1.32,bottom:.38,shoulder:.73,top:.78},
      {z:-1.70,w:1.78,tw:1.10,bottom:.40,shoulder:.68,top:.72},
      {z:-2.28,w:1.48,tw:.82,bottom:.42,shoulder:.59,top:.61}
    ],body);
    // Cockpit canopy with sloped windscreen and rear window.
    sectionShell(data,[
      {z:1.02,w:1.12,tw:.72,bottom:.71,shoulder:.82,top:1.02},
      {z:.54,w:1.18,tw:.92,bottom:.72,shoulder:.86,top:1.24},
      {z:-.38,w:1.16,tw:.90,bottom:.71,shoulder:.84,top:1.22},
      {z:-.92,w:1.22,tw:.78,bottom:.68,shoulder:.79,top:.98}
    ],glass);
    // Roof cap and subtle accent panels.
    boxData(data,[0,1.245,-.02],[.78,.055,.55],car.accent);
    boxData(data,[0,.82,1.52],[.10,.035,.46],car.accent);
    boxData(data,[0,.79,-1.62],[.12,.035,.38],car.accent);
    // Front splitter, rear diffuser and GT wing.
    boxData(data,[0,.34,2.22],[2.22,.10,.42],'#111820');
    boxData(data,[0,.36,-2.15],[1.90,.15,.42],'#111820');
    boxData(data,[0,1.18,-2.23],[2.32,.12,.42],car.accent);
    for(const x of [-.72,.72])boxData(data,[x,.91,-2.13],[.10,.58,.13],'#252f37');
    // Wheel/tire assemblies with separate sidewall, rim and hub surfaces.
    for(const x of [-.99,.99])for(const z of [-1.40,1.38]){
      cylinderX(data,x,.38,z,.385,.34,'#080c10');
      cylinderX(data,x,.38,z,.285,.355,'#252e35');
      cylinderX(data,x,.38,z,.195,.37,'#aeb8bd');
      cylinderX(data,x,.38,z,.105,.385,'#5a6871');
    }
    // Mirrors, canards, headlamps, tail lamps and side skirts.
    for(const side of [-1,1]){
      boxData(data,[side*.72,.83,.78],[.30,.14,.28],car.accent);
      boxData(data,[side*.99,.49,1.92],[.38,.10,.36],car.accent);
      boxData(data,[side*.88,.34,-.10],[.18,.14,3.05],'#111820');
      boxData(data,[side*.57,.58,2.245],[.28,.105,.07],'#e4e9e8');
      boxData(data,[side*.66,.59,-2.245],[.30,.10,.07],'#e32e37');
      // Small aerodynamic fences below the rear diffuser.
      boxData(data,[side*.48,.27,-1.98],[.055,.22,.42],'#202a31');
    }
    // Hood and roof highlights make the team accent visible from chase camera distance.
    boxData(data,[0,.795,.92],[.16,.025,.95],car.accent);
    const arr=new Float32Array(data),buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);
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
    const pts=course.path,n=pts.length,halfWidth=course.width*.5,lift=course.id==='motegi'?.85:.48;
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
    if(!currentCourse.trackDetails)currentCourse.trackDetails=buildTrackDetails(currentCourse);
    if(!currentCourse.brakingBoards)currentCourse.brakingBoards=buildFujiBrakingBoards(currentCourse);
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
    const speedRatio=Math.min(1,Math.max(0,(p.speed||0)/93));
    let fov=68;
    if(cameraMode==='overview'){
      const viewHeight=currentCourse.id==='suzuka'?1650:1450;
      eye=[0,viewHeight,viewHeight*.62];target=[0,5,0];fogNear=950;fogFar=5200;fov=48;
    } else {
      const back=8.2+speedRatio*3.0,ahead=7.0+speedRatio*3.5;
      const fx=Math.sin(playerYaw),fz=Math.cos(playerYaw);
      const px=Number.isFinite(p.x)?p.x:here.pos[0],pz=Number.isFinite(p.z)?p.z:here.pos[2];
      eye=[px-fx*back,playerY+4.4+speedRatio*.75,pz-fz*back];
      target=[px+fx*ahead,playerY+1.05,pz+fz*ahead];fogNear=85;fogFar=620;fov=61+speedRatio*4;
    }
    const slip=Math.atan2(Math.sin(playerYaw-here.yaw),Math.cos(playerYaw-here.yaw));
    const bank=Math.max(-.14,Math.min(.14,slip*.16));
    const cameraUp=cameraMode==='overview'?[0,1,0]:[Math.cos(playerYaw)*bank,1,-Math.sin(playerYaw)*bank];
    if(!cameraSmooth || lastCameraMode!==cameraMode){cameraSmooth={eye:eye.slice(),target:target.slice()};lastCameraMode=cameraMode;}
    else {for(let i=0;i<3;i++){cameraSmooth.eye[i]+=(eye[i]-cameraSmooth.eye[i])*.16;cameraSmooth.target[i]+=(target[i]-cameraSmooth.target[i])*.16;}}
    const projection=perspective(fov*Math.PI/180,aspect,.2,12000), view=lookAt(cameraSmooth.eye,cameraSmooth.target,cameraUp);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);
    gl.uniformMatrix4fv(loc.projection,false,projection);gl.uniformMatrix4fv(loc.view,false,view);
    gl.uniform3f(loc.light,-.38,.91,.27);gl.uniform3f(loc.fog,.62,.72,.76);gl.uniform1f(loc.fogNear,fogNear);gl.uniform1f(loc.fogFar,fogFar);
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
    if(currentCourse.trackDetails){
      if(currentCourse.id==='motegi')gl.disable(gl.DEPTH_TEST);
      bindInterleaved(currentCourse.trackDetails.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));
      gl.drawArrays(gl.TRIANGLES,0,currentCourse.trackDetails.count);
      gl.enable(gl.DEPTH_TEST);
    }
    if(currentCourse.brakingBoards){
      gl.enable(gl.DEPTH_TEST);bindInterleaved(currentCourse.brakingBoards.buffer,40,gl.FLOAT,false,24);
      gl.uniformMatrix4fv(loc.model,false,new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));
      gl.drawArrays(gl.TRIANGLES,0,currentCourse.brakingBoards.count);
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
  window.GT500Race3D={loadCourse,sampleAt,projectPosition,render,get mapPoints(){return currentCourse?.path||[];},get width(){return currentCourse?.width||14;},get length(){return currentCourse?.length||4563;},get ready(){return !!gl;}};
})();
