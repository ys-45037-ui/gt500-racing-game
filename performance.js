/* Lightweight in-race performance diagnostics. Sampling uses fixed-size buffers. */
(() => {
  'use strict';
  const capacity=180;
  const spikeCapacity=16;
  const spikes={frame:new Float32Array(spikeCapacity),callback:new Float32Array(spikeCapacity),rafWait:new Float32Array(spikeCapacity),insideGap:new Float32Array(spikeCapacity),longTask:new Float32Array(spikeCapacity),sim:new Float32Array(spikeCapacity),render:new Float32Array(spikeCapacity),other:new Float32Array(spikeCapacity),progress:new Float32Array(spikeCapacity),cars:new Uint8Array(spikeCapacity),steps:new Uint8Array(spikeCapacity),heap:new Float32Array(spikeCapacity),gap:new Float32Array(spikeCapacity),buf:new Uint8Array(spikeCapacity),tex:new Uint8Array(spikeCapacity),store:new Uint8Array(spikeCapacity),upload:new Uint8Array(spikeCapacity)};
  let spikeCursor=0,spikeCount=0,lastSpikeAt=0,lastSpikeFrame=0,lastSpikeProgress=0,lastSpikeGap=0,maxFrame=0,lastCallbackMs=0;
  const resourceTotals={bufferCreate:0,textureCreate:0,bufferStore:0,textureUpload:0};
  const resourcePending={bufferCreate:0,textureCreate:0,bufferStore:0,textureUpload:0};
  let resourceTracking=false;
  let longTaskTracking=false,lastLongTaskDuration=0,lastLongTaskStart=0,lastLongTaskEnd=0;
  try{
    if(typeof PerformanceObserver!=='undefined'&&PerformanceObserver.supportedEntryTypes?.includes('longtask')){
      const observer=new PerformanceObserver(list=>{
        for(const entry of list.getEntries()){
          lastLongTaskDuration=Number(entry.duration)||0;
          lastLongTaskStart=Number(entry.startTime)||0;
          lastLongTaskEnd=lastLongTaskStart+lastLongTaskDuration;
        }
      });
      observer.observe({type:'longtask',buffered:true});
      longTaskTracking=true;
    }
  }catch(error){longTaskTracking=false;}
  const samples={
    frame:new Float32Array(capacity),
    simulation:new Float32Array(capacity),
    render:new Float32Array(capacity),
    other:new Float32Array(capacity),
    steps:new Uint8Array(capacity)
  };
  let cursor=0,count=0,enabled=new URLSearchParams(location.search).get('perf')==='1';
  let lastUi=0,gpuMs=NaN,gpuUpdatedAt=0,gpuTimerAvailable=false;
  let visibleCars=0,totalCars=0,sceneryDrawn=0,sceneryCulled=0;
  let renderScale=1,renderWidth=0,renderHeight=0;
  const panel=document.createElement('div');
  panel.id='gt500-performance-panel';
  panel.setAttribute('aria-live','off');
  Object.assign(panel.style,{
    position:'absolute',right:'12px',bottom:'12px',zIndex:'40',
    width:'min(330px,calc(100% - 24px))',maxHeight:'calc(100% - 24px)',
    overflow:'auto',padding:'9px 11px',
    background:'rgba(4,10,16,.90)',border:'1px solid rgba(130,165,180,.55)',
    borderRadius:'4px',color:'#e8f2f5',font:'11px/1.55 ui-monospace,SFMono-Regular,Consolas,monospace',
    whiteSpace:'pre-wrap',pointerEvents:'none',fontVariantNumeric:'tabular-nums',
    boxShadow:'0 4px 16px rgba(0,0,0,.28)',display:enabled?'block':'none'
  });
  panel.textContent='GT500 PERFORMANCE\n診断データを収集中…';
  let toggleButton=null;
  const ensureToggleButton=()=>{
    const controls=document.querySelector('#race-screen .race-controls');
    if(!controls)return null;
    toggleButton=document.getElementById('performance-toggle');
    if(!toggleButton){
      toggleButton=document.createElement('button');
      toggleButton.id='performance-toggle';
      toggleButton.type='button';
      toggleButton.className='btn btn-ghost';
      controls.insertBefore(toggleButton,controls.firstChild);
    }
    toggleButton.style.cssText='display:inline-flex!important;visibility:visible!important;opacity:1!important;position:relative;z-index:50;white-space:nowrap;pointer-events:auto;';
    toggleButton.textContent=enabled?'診断を閉じる':'診断表示';
    toggleButton.setAttribute('aria-expanded',String(enabled));
    // The button is present in index.html on normal loads, so always bind
    // its handler once instead of returning early for an existing element.
    if(toggleButton.dataset.performanceBound!=='1'){
      toggleButton.addEventListener('click',event=>{
        event.preventDefault();
        event.stopPropagation();
        setEnabled(!enabled);
      });
      toggleButton.dataset.performanceBound='1';
    }
    return toggleButton;
  };
  const mount=()=>{
    ensureToggleButton();
    const frame=document.querySelector('#race-screen .game-frame');
    if(frame&&panel.parentElement!==frame)frame.appendChild(panel);
  };
  mount();
  const fmt=value=>Number.isFinite(value)?value.toFixed(1)+' ms':'--';
  const percentileScratch=new Float32Array(capacity);
  function percentile(array,n,p){
    if(!n)return NaN;
    percentileScratch.set(array.subarray(0,n),0);
    percentileScratch.fill(Infinity,n);
    percentileScratch.sort();
    return percentileScratch[Math.min(n-1,Math.floor((n-1)*p))];
  }
  function recentSpikeLines(){
    const lines=['Recent spikes (ms):'];
    const n=Math.min(4,spikeCount);
    if(!n){lines.push('  none yet');return lines;}
    for(let age=0;age<n;age++){
      const i=(spikeCursor-1-age+spikeCapacity)%spikeCapacity;
      lines.push('  '+fmt(spikes.frame[i])+' sim '+spikes.sim[i].toFixed(1)+' draw '+spikes.render[i].toFixed(1)
        +' other '+spikes.other[i].toFixed(1)+' gap '+spikes.gap[i].toFixed(1)
        +' @'+(spikes.progress[i]*100).toFixed(1)+'% cars '+spikes.cars[i]+' steps '+spikes.steps[i]
        +' heap '+(spikes.heap[i]?spikes.heap[i].toFixed(1)+'MB':'--')
        +' cb '+spikes.callback[i].toFixed(1)+' wait '+spikes.rafWait[i].toFixed(1)
        +' inner '+spikes.insideGap[i].toFixed(1)+' LT '+(spikes.longTask[i]?spikes.longTask[i].toFixed(1):'--')
        +' B'+spikes.buf[i]+' T'+spikes.tex[i]+' S'+spikes.store[i]+' U'+spikes.upload[i]);
    }
    return lines;
  }
  function updatePanel(now){
    if(!enabled||now-lastUi<250)return;
    lastUi=now;mount();
    const frameAvg=percentile(samples.frame,count,.50);
    const frameP95=percentile(samples.frame,count,.95);
    const simAvg=percentile(samples.simulation,count,.50);
    const renderAvg=percentile(samples.render,count,.50);
    const otherAvg=percentile(samples.other,count,.50);
    const fps=Number.isFinite(frameAvg)&&frameAvg>0?1000/frameAvg:0;
    const steps=samples.steps[(cursor+capacity-1)%capacity]||0;
    const gpuLabel=!gpuTimerAvailable?'未対応'
      :now-gpuUpdatedAt<1500?fmt(gpuMs):'計測待ち';
    const scene=window.GT500Race3D?.getRenderDiagnostics?.();
    const heapBytes=performance.memory?.usedJSHeapSize;
    const heapLabel=Number.isFinite(heapBytes)?(heapBytes/1048576).toFixed(1)+'MB':'非対応';
    const sceneLabel=scene
      ?String(scene.course||'-')+' / '+String(scene.stage||'--')
      :'未取得';
    const roadLabel=scene
      ?String(scene.roadVertices||0)+'v / '+String(Math.round((scene.roadBufferBytes||0)/1024))+'KB'
        +' · '+(scene.roadBuffer?'GPU OK':'GPU NG')
        +' · '+(scene.roadDrawn?'描画済':'未描画')
      :'--';
    const sceneError=scene?.reason
      ?String(scene.reason).slice(0,68)
      :scene?.glError&&scene.glError!=='未計測'?'GL '+scene.glError:'';
    panel.textContent=[
      'GT500 PERFORMANCE  ·  ボタンまたはF3で切替',
      'FPS     '+(fps?fps.toFixed(1):'--')+'    Frame '+fmt(frameAvg),
      'P95     '+fmt(frameP95)+'    GPU '+gpuLabel,
      'CPU sim '+fmt(simAvg)+'    render '+fmt(renderAvg),
      'CPU other '+fmt(otherAvg)+'   sum~ '+fmt(simAvg+renderAvg+otherAvg),
      'Scene   '+sceneLabel,
      'Road    '+roadLabel,
      'Cars    '+(scene?scene.vehicleDraws:visibleCars)+' / '+totalCars,
      'Draws   '+sceneryDrawn+' tracked',
      'GL      '+(scene?.glError||'--')+(scene?.contextLost?' · CONTEXT LOST':''),
      'Detail  '+(sceneError||'--'),
      'Scale   '+renderScale.toFixed(2)+'x  '+renderWidth+'x'+renderHeight,
      'Physics '+steps+' fixed steps / frame',
      'SPIKES  '+spikeCount+'/'+spikeCapacity+'  max '+fmt(maxFrame),
      'Last    '+(lastSpikeAt?fmt(lastSpikeFrame)+' @ '+(lastSpikeProgress*100).toFixed(1)+'%':'なし')+'  wait '+fmt(lastSpikeGap),
      'Callback '+fmt(lastCallbackMs)+'  wait=frame-callback',
      'LongTask '+(longTaskTracking?(lastLongTaskDuration?lastLongTaskDuration.toFixed(1)+' ms':'none seen'):'未対応'),
      'Heap    '+heapLabel+'  (browser reported)',
      'GPUres  '+(resourceTracking?'tracked':'tracking unavailable')+'  B '+resourceTotals.bufferCreate+' T '+resourceTotals.textureCreate,
      'Uploads store '+resourceTotals.bufferStore+'  tex '+resourceTotals.textureUpload,
      ...recentSpikeLines()
    ].join('\n');
  }
  function setEnabled(value){
    enabled=!!value;
    panel.style.display=enabled?'block':'none';
    const button=ensureToggleButton();
    if(button){
      button.textContent=enabled?'診断を閉じる':'診断表示';
      button.setAttribute('aria-expanded',String(enabled));
    }
    if(enabled){
      mount();
      updatePanel(performance.now()+251);
    }
  }
  ensureToggleButton();
  if(enabled)setEnabled(true);
  window.addEventListener('keydown',event=>{
    if(event.key==='F3'&&!event.repeat){
      event.preventDefault();
      setEnabled(!enabled);
    }
  });
  window.GT500Performance={
    setEnabled,
    recordFrame(frameMs,simulationMs,renderMs,otherMs,steps,progress=0,cars=0,callbackMs=0,rafTimestamp=performance.now()){
      const at=cursor;
      samples.frame[at]=Math.max(0,Number(frameMs)||0);
      samples.simulation[at]=Math.max(0,Number(simulationMs)||0);
      samples.render[at]=Math.max(0,Number(renderMs)||0);
      samples.other[at]=Math.max(0,Number(otherMs)||0);
      samples.steps[at]=Math.max(0,Math.min(255,Number(steps)||0));
      cursor=(cursor+1)%capacity;count=Math.min(capacity,count+1);
      const accounted=simulationMs+renderMs+otherMs;
      const callback=Math.max(0,Number(callbackMs)||0);
      const rafWait=Math.max(0,frameMs-callback);
      const insideGap=Math.max(0,callback-accounted);
      const gap=rafWait;
      lastCallbackMs=callback;
      const ltStart=Number(rafTimestamp)-frameMs-2;
      const ltEnd=Number(rafTimestamp)+callback+2;
      const matchedLongTask=longTaskTracking&&lastLongTaskEnd>=ltStart&&lastLongTaskStart<=ltEnd?lastLongTaskDuration:0;
      if(frameMs>33.3){
        const s=spikeCursor;
        spikes.frame[s]=frameMs;spikes.sim[s]=simulationMs;spikes.render[s]=renderMs;spikes.other[s]=otherMs;
        spikes.progress[s]=Number(progress)||0;spikes.cars[s]=Math.max(0,Math.min(255,Number(cars)||0));spikes.steps[s]=Math.max(0,Math.min(255,Number(steps)||0));
        spikes.heap[s]=Number.isFinite(performance.memory?.usedJSHeapSize)?performance.memory.usedJSHeapSize/1048576:0;spikes.gap[s]=gap;
        spikes.callback[s]=callback;spikes.rafWait[s]=rafWait;spikes.insideGap[s]=insideGap;spikes.longTask[s]=matchedLongTask;
        spikes.buf[s]=Math.min(255,resourcePending.bufferCreate);spikes.tex[s]=Math.min(255,resourcePending.textureCreate);
        spikes.store[s]=Math.min(255,resourcePending.bufferStore);spikes.upload[s]=Math.min(255,resourcePending.textureUpload);
        spikeCursor=(s+1)%spikeCapacity;spikeCount=Math.min(spikeCapacity,spikeCount+1);
        lastSpikeAt=performance.now();lastSpikeFrame=frameMs;lastSpikeProgress=Number(progress)||0;lastSpikeGap=gap;maxFrame=Math.max(maxFrame,frameMs);
      }
      resourcePending.bufferCreate=0;resourcePending.textureCreate=0;resourcePending.bufferStore=0;resourcePending.textureUpload=0;
      updatePanel(performance.now());
    },
    recordResourceEvent(kind){
      if(!Object.prototype.hasOwnProperty.call(resourceTotals,kind))return;
      resourceTotals[kind]++;resourcePending[kind]++;
    },
    setResourceTracking(value){resourceTracking=!!value;},
    setGpuTimerAvailable(value){
      gpuTimerAvailable=!!value;
      if(!gpuTimerAvailable){gpuMs=NaN;gpuUpdatedAt=0;}
    },
    setGpuTime(value){
      if(Number.isFinite(value)&&value>=0){gpuMs=value;gpuUpdatedAt=performance.now();}
    },
    setRenderInfo(scale,width,height){
      renderScale=Number.isFinite(Number(scale))?Number(scale):1;
      renderWidth=Math.max(0,Number(width)||0);
      renderHeight=Math.max(0,Number(height)||0);
    },
    setRenderStats(visible,total,drawn,culled){
      visibleCars=Math.max(0,Number(visible)||0);
      totalCars=Math.max(0,Number(total)||0);
      sceneryDrawn=Math.max(0,Number(drawn)||0);
      sceneryCulled=Math.max(0,Number(culled)||0);
    }
  };
})();
