/* Lightweight in-race performance diagnostics. Sampling uses fixed-size buffers. */
(() => {
  'use strict';
  const capacity=180;
  const spikeCapacity=16;
  const spikes={frame:new Float32Array(spikeCapacity),callback:new Float32Array(spikeCapacity),dispatch:new Float32Array(spikeCapacity),prep:new Float32Array(spikeCapacity),network:new Float32Array(spikeCapacity),rafWait:new Float32Array(spikeCapacity),insideGap:new Float32Array(spikeCapacity),longTask:new Float32Array(spikeCapacity),loafDuration:new Float32Array(spikeCapacity),loafBlocking:new Float32Array(spikeCapacity),loafScript:new Array(spikeCapacity).fill(''),intervalStart:new Float64Array(spikeCapacity),intervalEnd:new Float64Array(spikeCapacity),callbackStart:new Float64Array(spikeCapacity),callbackEnd:new Float64Array(spikeCapacity),sim:new Float32Array(spikeCapacity),render:new Float32Array(spikeCapacity),other:new Float32Array(spikeCapacity),setup:new Float32Array(spikeCapacity),health:new Float32Array(spikeCapacity),camera:new Float32Array(spikeCapacity),glPrep:new Float32Array(spikeCapacity),course:new Float32Array(spikeCapacity),vehicle:new Float32Array(spikeCapacity),effects:new Float32Array(spikeCapacity),appPre:new Float32Array(spikeCapacity),appRender:new Float32Array(spikeCapacity),cockpit:new Float32Array(spikeCapacity),hud:new Float32Array(spikeCapacity),minimap:new Float32Array(spikeCapacity),progress:new Float32Array(spikeCapacity),cars:new Uint8Array(spikeCapacity),steps:new Uint8Array(spikeCapacity),chunks:new Uint8Array(spikeCapacity),drawCalls:new Uint8Array(spikeCapacity),heap:new Float32Array(spikeCapacity),gap:new Float32Array(spikeCapacity),buf:new Uint8Array(spikeCapacity),tex:new Uint8Array(spikeCapacity),store:new Uint8Array(spikeCapacity),upload:new Uint8Array(spikeCapacity)};
  let spikeCursor=0,spikeCount=0,lastSpikeAt=0,lastSpikeFrame=0,lastSpikeProgress=0,lastSpikeGap=0,maxFrame=0,lastCallbackMs=0;
  const longTaskStarts=new Float64Array(32),longTaskEnds=new Float64Array(32),longTaskDurations=new Float32Array(32);
  const loafStarts=new Float64Array(16),loafEnds=new Float64Array(16),loafDurations=new Float32Array(16),loafBlocking=new Float32Array(16),loafScripts=new Array(16).fill('');
  let longTaskCursor=0,longTaskCount=0,loafCursor=0,loafCount=0;
  const resourceTotals={bufferCreate:0,textureCreate:0,bufferStore:0,textureUpload:0};
  const resourcePending={bufferCreate:0,textureCreate:0,bufferStore:0,textureUpload:0};
  let resourceTracking=false;
  let longTaskTracking=false,lastLongTaskDuration=0,lastLongTaskStart=0,lastLongTaskEnd=0;
  let lastLongTaskDetails='--',lastLongTaskHeap='--';
  let lastLoafDuration=0,lastLoafBlocking=0,lastLoafScript='--',lastLoafPhases='--',lastLoafScriptDetail='--',lastLoafStart=0,lastLoafEnd=0;
  let lastLoafLongTasks='--',lastLoafFirstUI='--',lastLoafFirstUITime=0,lastLoafGameCallbacks='--',lastLoafEventSummary='--';
  function correlateLongTask(start,end,duration){
    for(let age=0;age<spikeCount;age++){
      const index=(spikeCursor-1-age+spikeCapacity)%spikeCapacity;
      const overlapsFrame=end>=spikes.intervalStart[index]&&start<=spikes.intervalEnd[index];
      const overlapsCallback=end>=spikes.callbackStart[index]&&start<=spikes.callbackEnd[index];
      if(overlapsFrame||overlapsCallback)spikes.longTask[index]=Math.max(spikes.longTask[index],duration);
    }
  }
  function correlateLoafToAllGameFrames(start,end,renderStart){
    const preRenderEnd=renderStart>start?renderStart:end;
    let overlapFrames=0,overlapCallbacks=0,preRenderCallbacks=0;
    let callbackSum=0,maxCallback=0,maxCallbackDt=0,maxGameRender=0;
    let nearestBefore=Infinity,nearestAfter=Infinity;
    for(let age=0;age<count;age++){
      const index=(cursor-1-age+capacity)%capacity;
      const frameEnd=samples.timestamp[index];
      const frameStart=frameEnd-Math.max(0,samples.frame[index]);
      if(frameEnd>=start&&frameStart<=end)overlapFrames++;
      const cbStart=samples.callbackStart[index],cbEnd=samples.callbackEnd[index];
      if(!(cbEnd>cbStart))continue;
      if(cbEnd>=start&&cbStart<=end)overlapCallbacks++;
      if(cbEnd>=start&&cbStart<=preRenderEnd){
        preRenderCallbacks++;
        callbackSum+=samples.callback[index];
        if(samples.callback[index]>=maxCallback){maxCallback=samples.callback[index];maxCallbackDt=samples.frame[index];maxGameRender=samples.render[index];}
      }
      if(cbEnd<=start)nearestBefore=Math.min(nearestBefore,start-cbEnd);
      if(cbStart>=preRenderEnd)nearestAfter=Math.min(nearestAfter,cbStart-preRenderEnd);
    }
    const fmt=value=>Number.isFinite(value)?value.toFixed(1):'--';
    lastLoafGameCallbacks='frames '+overlapFrames+' callbacks '+overlapCallbacks
      +' preRenderCallbacks '+preRenderCallbacks+' preRenderCBsum '+fmt(callbackSum)+'ms maxCB '+fmt(maxCallback)+'ms'
      +' (dt '+fmt(maxCallbackDt)+', gameDraw '+fmt(maxGameRender)+')'
      +' nearestOutside pre-render before/after '+fmt(nearestBefore)+'/'+fmt(nearestAfter)+'ms';
  }
  const eventCapacity=64;
  const eventStarts=new Float64Array(eventCapacity),eventDurations=new Float32Array(eventCapacity);
  const eventProcessingStarts=new Float64Array(eventCapacity),eventProcessingEnds=new Float64Array(eventCapacity);
  const eventNames=new Array(eventCapacity).fill('');
  const eventInteractions=new Float64Array(eventCapacity);
  let eventCursor=0,eventCount=0,eventTracking=false;
  function refreshLastLoafEventSummary(){
    if(!(lastLoafEnd>lastLoafStart))return;
    let inWindow=0,bestIndex=-1,bestDelta=Infinity;
    for(let age=0;age<eventCount;age++){
      const index=(eventCursor-1-age+eventCapacity)%eventCapacity;
      const eventStart=eventStarts[index];
      if(eventStart>=lastLoafStart-5&&eventStart<=lastLoafEnd+250)inWindow++;
      if(lastLoafFirstUITime>0){
        const delta=Math.abs(eventStart-lastLoafFirstUITime);
        if(delta<bestDelta){bestDelta=delta;bestIndex=index;}
      }
    }
    if(bestIndex>=0&&bestDelta<=5){
      const delay=Math.max(0,eventProcessingStarts[bestIndex]-eventStarts[bestIndex]);
      const handler=Math.max(0,eventProcessingEnds[bestIndex]-eventProcessingStarts[bestIndex]);
      lastLoafEventSummary='firstUI match '+eventNames[bestIndex]+' Δ'+bestDelta.toFixed(1)+'ms'
        +' inputDelay '+delay.toFixed(1)+'ms handler '+handler.toFixed(1)+'ms total '+eventDurations[bestIndex].toFixed(1)+'ms'
        +' interaction '+(eventInteractions[bestIndex]||0)+'; windowEntries '+inWindow+' (threshold ≥16ms)';
    }else{
      lastLoafEventSummary='firstUI match unavailable; windowEntries '+inWindow
        +' (threshold ≥16ms; '+(eventTracking?'observing':'unsupported')+')';
    }
  }
  function refreshLastLoafLongTaskOverlap(){
    if(!(lastLoafEnd>lastLoafStart))return;
    let overlapCount=0,overlapMax=0;
    for(let age=0;age<longTaskCount;age++){
      const index=(longTaskCursor-1-age+longTaskStarts.length)%longTaskStarts.length;
      if(longTaskEnds[index]>=lastLoafStart&&longTaskStarts[index]<=lastLoafEnd){
        overlapCount++;
        overlapMax=Math.max(overlapMax,longTaskDurations[index]);
      }
    }
    lastLoafLongTasks=overlapCount?overlapCount+' task(s), max '+overlapMax.toFixed(1)+'ms':'none recorded in LoAF interval';
  }
  function correlateLoAF(start,end,duration,blocking,script){
    for(let age=0;age<spikeCount;age++){
      const index=(spikeCursor-1-age+spikeCapacity)%spikeCapacity;
      if(end>=spikes.intervalStart[index]&&start<=spikes.intervalEnd[index]){
        if(duration>=spikes.loafDuration[index]){
          spikes.loafDuration[index]=duration;
          spikes.loafBlocking[index]=blocking;
          spikes.loafScript[index]=script;
        }
      }
    }
  }
  function loafScriptLabel(entry){
    const scripts=Array.isArray(entry.scripts)?entry.scripts:[];
    if(!scripts.length)return 'no script attribution';
    let best=null;
    for(const item of scripts){
      if(!best||(Number(item.duration)||0)>(Number(best.duration)||0))best=item;
    }
    if(!best)return 'no script attribution';
    const source=String(best.sourceURL||'').split(/[?#]/)[0].split('/').pop();
    const fn=String(best.sourceFunctionName||best.functionName||'');
    const invoker=String(best.invoker||'');
    const invokerType=String(best.invokerType||'');
    const windowAttribution=String(best.windowAttribution||'');
    return [source||'source n/a',fn,invoker?'via '+invoker:'',invokerType,windowAttribution].filter(Boolean).join(' · ').slice(0,120);
  }
  function loafScriptDetails(entry){
    const start=Number(entry.startTime)||0;
    const scripts=Array.isArray(entry.scripts)?entry.scripts.slice():[];
    scripts.sort((a,b)=>(Number(b.duration)||0)-(Number(a.duration)||0));
    if(!scripts.length)return 'no script timings';
    return scripts.slice(0,3).map(item=>{
      const source=String(item.sourceURL||'').split(/[?#]/)[0].split('/').pop()||'source n/a';
      const fn=String(item.sourceFunctionName||item.functionName||'');
      const duration=Number(item.duration)||0;
      const offset=(Number(item.executionStart)||start)-start;
      const forced=Number(item.forcedStyleAndLayoutDuration)||0;
      const pause=Number(item.pauseDuration)||0;
      const char=Number.isFinite(Number(item.sourceCharPosition))?Number(item.sourceCharPosition):null;
      return source+(fn?' '+fn:'')+' '+duration.toFixed(1)+'ms @+'+offset.toFixed(1)
        +'ms'+(forced>0?' forcedLayout '+forced.toFixed(1)+'ms':'')+(pause>0?' pause '+pause.toFixed(1)+'ms':'')
        +(char!==null?' char#'+char:'');
    }).join(' | ').slice(0,260);
  }
  function worstLoafSpikeLine(){
    let best=-1,bestDuration=0;
    for(let age=0;age<spikeCount;age++){
      const index=(spikeCursor-1-age+spikeCapacity)%spikeCapacity;
      if(spikes.loafDuration[index]>bestDuration){best=index;bestDuration=spikes.loafDuration[index];}
    }
    if(best<0)return 'no correlated spike retained';
    return 'dt '+spikes.frame[best].toFixed(1)+' cb '+spikes.callback[best].toFixed(1)
      +' wait '+spikes.rafWait[best].toFixed(1)+' sim '+spikes.sim[best].toFixed(1)
      +' draw '+spikes.render[best].toFixed(1)+' appPre/3D '+spikes.appPre[best].toFixed(1)+'/'+spikes.appRender[best].toFixed(1)
      +' cockpit/hud/map '+spikes.cockpit[best].toFixed(1)+'/'+spikes.hud[best].toFixed(1)+'/'+spikes.minimap[best].toFixed(1)
      +' 3D(set/health/cam/gl/course/car/fx) '+spikes.setup[best].toFixed(1)+'/'+spikes.health[best].toFixed(1)+'/'+spikes.camera[best].toFixed(1)+'/'+spikes.glPrep[best].toFixed(1)+'/'+spikes.course[best].toFixed(1)+'/'+spikes.vehicle[best].toFixed(1)+'/'+spikes.effects[best].toFixed(1);
  }
  try{
    if(typeof PerformanceObserver!=='undefined'&&PerformanceObserver.supportedEntryTypes?.includes('longtask')){
      const observer=new PerformanceObserver(list=>{
        for(const entry of list.getEntries()){
          const duration=Number(entry.duration)||0;
          const start=Number(entry.startTime)||0,end=start+duration;
          lastLongTaskDuration=duration;lastLongTaskStart=start;lastLongTaskEnd=end;
          const attribution=Array.from(entry.attribution||[]).map(item=>[
            item.containerType,item.containerName,item.containerSrc,item.containerId
          ].filter(value=>value!==undefined&&value!==null&&String(value)!=='').join(':')).filter(Boolean).join(' | ');
          lastLongTaskDetails=String(entry.name||'unknown')+(attribution?' · '+attribution:' · container attribution unavailable');
          const heapBefore=heapBeforeTask(start),heapAtObserver=Number(performance.memory?.usedJSHeapSize);
          lastLongTaskHeap=Number.isFinite(heapBefore)&&Number.isFinite(heapAtObserver)
            ?(heapBefore/1048576).toFixed(1)+' → '+(heapAtObserver/1048576).toFixed(1)+'MB (pre-task → observer, '+(performance.now()-end).toFixed(0)+'ms observer delay)'
            :'heap sample unavailable';
          const index=longTaskCursor;
          longTaskStarts[index]=start;longTaskEnds[index]=end;longTaskDurations[index]=duration;
          longTaskCursor=(index+1)%longTaskStarts.length;longTaskCount=Math.min(longTaskStarts.length,longTaskCount+1);
          correlateLongTask(start,end,duration);
          refreshLastLoafLongTaskOverlap();
        }
        lastUi=0;
        updatePanel(performance.now());
      });
      observer.observe({type:'longtask',buffered:true});
      longTaskTracking=true;
    }
  }catch(error){longTaskTracking=false;}
  let loafTracking=false;
  try{
    if(typeof PerformanceObserver!=='undefined'&&PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')){
      const observer=new PerformanceObserver(list=>{
        for(const entry of list.getEntries()){
          const start=Number(entry.startTime)||0,duration=Number(entry.duration)||0,end=start+duration;
          const blocking=Math.max(0,Number(entry.blockingDuration)||0);
          const script=loafScriptLabel(entry);
          lastLoafDuration=duration;lastLoafBlocking=blocking;lastLoafScript=script;lastLoafScriptDetail=loafScriptDetails(entry);lastLoafStart=start;lastLoafEnd=end;
          const firstUI=Number(entry.firstUIEventTimestamp);
          lastLoafFirstUITime=Number.isFinite(firstUI)&&firstUI>0?firstUI:0;
          lastLoafFirstUI=lastLoafFirstUITime
            ?(firstUI-start>=0?'+':'')+(firstUI-start).toFixed(1)+'ms queued from LoAF start'
            :'no UI event / unavailable';
          refreshLastLoafLongTaskOverlap();
          refreshLastLoafEventSummary();
          const renderStart=Number(entry.renderStart),layoutStart=Number(entry.styleAndLayoutStart);
          correlateLoafToAllGameFrames(start,end,renderStart);
          const paintTime=Number(entry.paintTime),presentationTime=Number(entry.presentationTime);
          const phase=(value)=>Number.isFinite(value)&&value>=0?value.toFixed(1):'--';
          lastLoafPhases='pre-render elapsed '+phase(renderStart>0?renderStart-start:NaN)
            +' render '+phase(renderStart>0?end-renderStart:NaN)
            +' pre-layout '+phase(renderStart>0&&layoutStart>0?layoutStart-renderStart:NaN)
            +' style/layout '+phase(layoutStart>0?end-layoutStart:NaN)
            +' paint@ '+phase(paintTime>0?paintTime-start:NaN)
            +' present@* '+phase(presentationTime>0?presentationTime-start:NaN)
            +' paint→present* '+phase(presentationTime>0&&paintTime>0?presentationTime-paintTime:NaN);
          const index=loafCursor;
          loafStarts[index]=start;loafEnds[index]=end;loafDurations[index]=duration;loafBlocking[index]=blocking;loafScripts[index]=script;
          loafCursor=(index+1)%loafStarts.length;loafCount=Math.min(loafStarts.length,loafCount+1);
          correlateLoAF(start,end,duration,blocking,script);
        }
        lastUi=0;
        updatePanel(performance.now());
      });
      observer.observe({type:'long-animation-frame',buffered:true});
      loafTracking=true;
    }
  }catch(error){loafTracking=false;}
  try{
    if(typeof PerformanceObserver!=='undefined'&&PerformanceObserver.supportedEntryTypes?.includes('event')){
      const observer=new PerformanceObserver(list=>{
        for(const entry of list.getEntries()){
          const index=eventCursor;
          eventStarts[index]=Number(entry.startTime)||0;
          eventProcessingStarts[index]=Number(entry.processingStart)||0;
          eventProcessingEnds[index]=Number(entry.processingEnd)||0;
          eventDurations[index]=Number(entry.duration)||0;
          eventNames[index]=String(entry.name||'event');
          eventInteractions[index]=Number(entry.interactionId)||0;
          eventCursor=(index+1)%eventCapacity;
          eventCount=Math.min(eventCapacity,eventCount+1);
        }
        refreshLastLoafEventSummary();
        lastUi=0;
        updatePanel(performance.now());
      });
      observer.observe({type:'event',buffered:true,durationThreshold:16});
      eventTracking=true;
    }
  }catch(error){eventTracking=false;}
  const samples={
    frame:new Float32Array(capacity),callback:new Float32Array(capacity),prep:new Float32Array(capacity),network:new Float32Array(capacity),
    simulation:new Float32Array(capacity),render:new Float32Array(capacity),other:new Float32Array(capacity),steps:new Uint8Array(capacity),
    timestamp:new Float64Array(capacity),callbackStart:new Float64Array(capacity),callbackEnd:new Float64Array(capacity),
    appPre:new Float32Array(capacity),appRender:new Float32Array(capacity),cockpit:new Float32Array(capacity),hud:new Float32Array(capacity),minimap:new Float32Array(capacity),
    heap:new Float64Array(capacity)
  };
  let cursor=0,count=0,enabled=new URLSearchParams(location.search).get('perf')==='1';
  function heapBeforeTask(taskStart){
    let bestTime=-Infinity,bestHeap=NaN;
    for(let age=0;age<count;age++){
      const index=(cursor-1-age+capacity)%capacity;
      const timestamp=samples.timestamp[index],heap=samples.heap[index];
      if(timestamp<=taskStart&&timestamp>bestTime&&Number.isFinite(heap)){
        bestTime=timestamp;bestHeap=heap;
      }
    }
    return bestHeap;
  }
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
  function cadenceSummary(){
    const bins=[
      {label:'8.3',target:8.33,tolerance:1.6,count:0},
      {label:'16.7',target:16.67,tolerance:2.8,count:0},
      {label:'25',target:25,tolerance:3.0,count:0},
      {label:'33.3',target:33.33,tolerance:3.8,count:0},
      {label:'50',target:50,tolerance:5.0,count:0},
      {label:'66.7',target:66.67,tolerance:6.0,count:0},
      {label:'100',target:100,tolerance:9.0,count:0}
    ];
    let other=0;
    for(let age=0;age<count;age++){
      const index=(cursor-1-age+capacity)%capacity;
      const dt=samples.frame[index];
      let best=-1,bestDelta=Infinity;
      for(let i=0;i<bins.length;i++){
        const delta=Math.abs(dt-bins[i].target);
        if(delta<bestDelta&&delta<=bins[i].tolerance){best=i;bestDelta=delta;}
      }
      if(best>=0)bins[best].count++;else other++;
    }
    return bins.filter(bin=>bin.count).map(bin=>bin.label+':'+bin.count).concat(other?['other:'+other]:[]).join(' ');
  }
  function recentSpikeLines(){
    const lines=['Recent spikes (ms):'];
    const n=Math.min(4,spikeCount);
    if(!n){lines.push('  none yet');return lines;}
    for(let age=0;age<n;age++){
      const i=(spikeCursor-1-age+spikeCapacity)%spikeCapacity;
      lines.push('  dt '+spikes.frame[i].toFixed(1)+' cb '+spikes.callback[i].toFixed(1)
        +' prep '+spikes.prep[i].toFixed(1)+' sim '+spikes.sim[i].toFixed(1)+' draw '+spikes.render[i].toFixed(1)
        +' other '+spikes.other[i].toFixed(1)+' net '+spikes.network[i].toFixed(1)+' inner '+spikes.insideGap[i].toFixed(1)
        +' set/h/cam/gl/c/v/f '+spikes.setup[i].toFixed(1)+'/'+spikes.health[i].toFixed(1)+'/'+spikes.camera[i].toFixed(1)+'/'+spikes.glPrep[i].toFixed(1)+'/'+spikes.course[i].toFixed(1)+'/'+spikes.vehicle[i].toFixed(1)+'/'+spikes.effects[i].toFixed(1)
        +' pre/app/cock/hud/map '+spikes.appPre[i].toFixed(1)+'/'+spikes.appRender[i].toFixed(1)+'/'+spikes.cockpit[i].toFixed(1)+'/'+spikes.hud[i].toFixed(1)+'/'+spikes.minimap[i].toFixed(1)
        +' wait '+spikes.rafWait[i].toFixed(1)+' dispatch '+spikes.dispatch[i].toFixed(2)+' LT '+(spikes.longTask[i]?spikes.longTask[i].toFixed(1):'--')
        +' LoAF '+(spikes.loafDuration[i]?spikes.loafDuration[i].toFixed(1)+'/'+spikes.loafBlocking[i].toFixed(1)+'ms':'--')
        +' ['+(spikes.loafScript[i]||'no script attribution')+']'
        +' ch '+spikes.chunks[i]+' dc '+spikes.drawCalls[i]
        +' @'+(spikes.progress[i]*100).toFixed(1)+'% cars '+spikes.cars[i]+' steps '+spikes.steps[i]
        +' heap '+(spikes.heap[i]?spikes.heap[i].toFixed(1)+'MB':'--')
        +' B'+spikes.buf[i]+' T'+spikes.tex[i]+' S'+spikes.store[i]+' U'+spikes.upload[i]);
    }
    return lines;
  }
  function updatePanel(now){
    if(!enabled||now-lastUi<250)return;
    lastUi=now;mount();
    const frameAvg=percentile(samples.frame,count,.50);
    const frameP95=percentile(samples.frame,count,.95);
    const callbackP95=percentile(samples.callback,count,.95);
    const callbackAvg=percentile(samples.callback,count,.50);
    const prepAvg=percentile(samples.prep,count,.50);
    const networkAvg=percentile(samples.network,count,.50);
    const simAvg=percentile(samples.simulation,count,.50);
    const renderAvg=percentile(samples.render,count,.50);
    const otherAvg=percentile(samples.other,count,.50);
    const fps=Number.isFinite(frameAvg)&&frameAvg>0?1000/frameAvg:0;
    const cadence=cadenceSummary();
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
      'P95 dt  '+fmt(frameP95)+'  CB P95 '+fmt(callbackP95)+'  GPU '+gpuLabel,
      'RAF dt bins (last '+count+') '+(cadence||'collecting'),
      'CPU sim '+fmt(simAvg)+'    render '+fmt(renderAvg),
      'CPU other '+fmt(otherAvg)+'   sum~ '+fmt(simAvg+renderAvg+otherAvg+networkAvg+prepAvg),
      'CB median '+fmt(callbackAvg)+'  prep '+fmt(prepAvg)+' net '+fmt(networkAvg),
      'Scene   '+sceneLabel,
      'Road    '+roadLabel,
      'Cars    '+(scene?scene.vehicleDraws:visibleCars)+' / '+totalCars,
      'Draws   '+sceneryDrawn+' tracked',
      'GL      '+(scene?.glError||'--')+(scene?.contextLost?' · CONTEXT LOST':''),
      'Detail  '+(sceneError||'--'),
      'Scale   '+renderScale.toFixed(2)+'x  '+renderWidth+'x'+renderHeight,
      'Physics '+steps+' fixed steps / frame',
      'SPIKES  '+spikeCount+'/'+spikeCapacity+'  max '+fmt(maxFrame),
      'Last    '+(lastSpikeAt?'dt '+fmt(lastSpikeFrame)+' / cb '+fmt(lastCallbackMs)+' @ '+(lastSpikeProgress*100).toFixed(1)+'%':'なし'),
      'Callback '+fmt(lastCallbackMs)+'  pre-callback gap=frame-callback',
      'LongTask '+(longTaskTracking?(lastLongTaskDuration?lastLongTaskDuration.toFixed(1)+' ms · '+Math.max(0,now-lastLongTaskEnd).toFixed(0)+'ms ago':'none seen'):'未対応')
        +'  LoAF '+(loafTracking?'監視中':'未対応'),
      'LT detail '+lastLongTaskDetails,
      'LT heap   '+lastLongTaskHeap,
      'LoAF last '+(lastLoafDuration?lastLoafDuration.toFixed(1)+' / '+lastLoafBlocking.toFixed(1)+'ms · '+Math.max(0,now-lastLoafEnd).toFixed(0)+'ms ago · '+lastLoafScript:'none seen'),
      'LoAF scripts '+lastLoafScriptDetail,
      'LoAF tasks '+lastLoafLongTasks,
      'LoAF first UI queued '+lastLoafFirstUI,
      'LoAF EventTiming '+lastLoafEventSummary,
      'LoAF game timeline '+lastLoafGameCallbacks,
      'LoAF phases '+lastLoafPhases,
      'Present timing * implementation-defined; see paint→present*',
      'LoAF linked frame '+worstLoafSpikeLine(),
      'Heap    '+heapLabel+'  (heap deltas are hints, not direct GC events)',
      'Page    '+document.visibilityState+' / focus '+(document.hasFocus()?'yes':'no'),
      'GPUres  '+(resourceTracking?'tracked':'tracking unavailable')+'  B '+resourceTotals.bufferCreate+' T '+resourceTotals.textureCreate,
      'Uploads store '+resourceTotals.bufferStore+'  tex '+resourceTotals.textureUpload,
      'Stages setup '+fmt(scene?.perf?.setupMs)+' camera '+fmt(scene?.perf?.cameraMs)+' GLprep '+fmt(scene?.perf?.glPrepMs)+' course '+fmt(scene?.perf?.courseMs)+' cars '+fmt(scene?.perf?.vehicleMs)+' fx '+fmt(scene?.perf?.effectsMs),
      'Scenery chunks '+(scene?.perf?.sceneryChunksDrawn??'--')+'/'+(scene?.perf?.sceneryChunksTested??'--')+' draw calls '+(scene?.perf?.sceneryDrawCalls??'--'),
      'Course parts (last slow frame) '+(scene?.perf?.lastCourseSpike?["main","terrain","runoff","pit","roadChk","road","barrier","grid","details","boards","region","suzuka"].map((k,i)=>k+' '+fmt([scene.perf.lastCourseSpike.mainMeshMs,scene.perf.lastCourseSpike.terrainMs,scene.perf.lastCourseSpike.runoffMs,scene.perf.lastCourseSpike.motegiSceneryMs,scene.perf.lastCourseSpike.roadValidationMs,scene.perf.lastCourseSpike.roadSurfaceMs,scene.perf.lastCourseSpike.barrierMs,scene.perf.lastCourseSpike.startGridMs,scene.perf.lastCourseSpike.trackDetailsMs,scene.perf.lastCourseSpike.brakingBoardsMs,scene.perf.lastCourseSpike.regionalSceneryMs,scene.perf.lastCourseSpike.suzukaSceneryMs][i])).join('  '):'--'),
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
    recordFrame(frameMs,simulationMs,renderMs,otherMs,steps,progress=0,cars=0,callbackMs=0,rafTimestamp=performance.now(),prepMs=0,networkMs=0,callbackStart=performance.now(),setupMs=0,healthMs=0,cameraMs=0,glPrepMs=0,courseMs=0,vehicleMs=0,effectsMs=0,chunksDrawn=0,drawCalls=0,appPreMs=0,appRenderMs=0,cockpitMs=0,hudMs=0,minimapMs=0){
      const at=cursor;
      samples.frame[at]=Math.max(0,Number(frameMs)||0);
      samples.callback[at]=Math.max(0,Number(callbackMs)||0);
      samples.prep[at]=Math.max(0,Number(prepMs)||0);
      samples.network[at]=Math.max(0,Number(networkMs)||0);
      samples.simulation[at]=Math.max(0,Number(simulationMs)||0);
      samples.render[at]=Math.max(0,Number(renderMs)||0);
      samples.other[at]=Math.max(0,Number(otherMs)||0);
      samples.steps[at]=Math.max(0,Math.min(255,Number(steps)||0));
      samples.timestamp[at]=Number(rafTimestamp)||performance.now();
      const heapNow=Number(performance.memory?.usedJSHeapSize);
      samples.heap[at]=Number.isFinite(heapNow)?heapNow:NaN;
      cursor=(cursor+1)%capacity;count=Math.min(capacity,count+1);
      const accounted=simulationMs+renderMs+otherMs+prepMs+networkMs;
      const callback=Math.max(0,Number(callbackMs)||0);
      const rafWait=Math.max(0,frameMs-callback);
      const insideGap=Math.max(0,callback-accounted);
      const gap=rafWait;
      const cbStart=Number(callbackStart)||performance.now();
      const rafStamp=Number(rafTimestamp)||cbStart;
      const cbEnd=cbStart+callback;
      samples.callbackStart[at]=cbStart;samples.callbackEnd[at]=cbEnd;
      samples.appPre[at]=Math.max(0,Number(appPreMs)||0);samples.appRender[at]=Math.max(0,Number(appRenderMs)||0);
      samples.cockpit[at]=Math.max(0,Number(cockpitMs)||0);samples.hud[at]=Math.max(0,Number(hudMs)||0);samples.minimap[at]=Math.max(0,Number(minimapMs)||0);
      const rafDispatchLag=Math.max(0,cbStart-rafStamp);
      const frameStart=rafStamp-Math.max(0,Number(frameMs)||0);
      let matchedLongTask=0,matchedLoafDuration=0,matchedLoafBlocking=0,matchedLoafScript='';
      for(let age=0;age<loafCount;age++){
        const li=(loafCursor-1-age+loafStarts.length)%loafStarts.length;
        if(loafEnds[li]>=frameStart&&loafStarts[li]<=Number(rafTimestamp)&&loafDurations[li]>=matchedLoafDuration){
          matchedLoafDuration=loafDurations[li];matchedLoafBlocking=loafBlocking[li];matchedLoafScript=loafScripts[li];
        }
      }
      for(let age=0;age<longTaskCount;age++){
        const li=(longTaskCursor-1-age+longTaskStarts.length)%longTaskStarts.length;
        const overlapsFrame=longTaskEnds[li]>=frameStart&&longTaskStarts[li]<=Number(rafTimestamp);
        const overlapsCallback=longTaskEnds[li]>=cbStart&&longTaskStarts[li]<=cbEnd;
        if(overlapsFrame||overlapsCallback)matchedLongTask=Math.max(matchedLongTask,longTaskDurations[li]);
      }
      lastCallbackMs=callback;
      if(frameMs>33.3||callback>33.3||matchedLongTask>50){
        const s=spikeCursor;
        spikes.frame[s]=frameMs;spikes.callback[s]=callback;spikes.dispatch[s]=rafDispatchLag;spikes.prep[s]=prepMs;spikes.network[s]=networkMs;
        spikes.intervalStart[s]=frameStart;spikes.intervalEnd[s]=Number(rafTimestamp);
        spikes.callbackStart[s]=cbStart;spikes.callbackEnd[s]=cbEnd;
        spikes.sim[s]=simulationMs;spikes.render[s]=renderMs;spikes.other[s]=otherMs;
        spikes.setup[s]=Math.max(0,Number(setupMs)||0);spikes.health[s]=Math.max(0,Number(healthMs)||0);
        spikes.camera[s]=Math.max(0,Number(cameraMs)||0);spikes.glPrep[s]=Math.max(0,Number(glPrepMs)||0);
        spikes.course[s]=Math.max(0,Number(courseMs)||0);spikes.vehicle[s]=Math.max(0,Number(vehicleMs)||0);
        spikes.effects[s]=Math.max(0,Number(effectsMs)||0);spikes.chunks[s]=Math.max(0,Math.min(255,Number(chunksDrawn)||0));
        spikes.drawCalls[s]=Math.max(0,Math.min(255,Number(drawCalls)||0));
        spikes.appPre[s]=Math.max(0,Number(appPreMs)||0);spikes.appRender[s]=Math.max(0,Number(appRenderMs)||0);spikes.cockpit[s]=Math.max(0,Number(cockpitMs)||0);
        spikes.hud[s]=Math.max(0,Number(hudMs)||0);spikes.minimap[s]=Math.max(0,Number(minimapMs)||0);
        spikes.progress[s]=Number(progress)||0;spikes.cars[s]=Math.max(0,Math.min(255,Number(cars)||0));spikes.steps[s]=Math.max(0,Math.min(255,Number(steps)||0));
        spikes.heap[s]=Number.isFinite(performance.memory?.usedJSHeapSize)?performance.memory.usedJSHeapSize/1048576:0;spikes.gap[s]=gap;
        spikes.callback[s]=callback;spikes.rafWait[s]=rafWait;spikes.insideGap[s]=insideGap;spikes.longTask[s]=matchedLongTask;
        spikes.loafDuration[s]=matchedLoafDuration;spikes.loafBlocking[s]=matchedLoafBlocking;spikes.loafScript[s]=matchedLoafScript;
        spikes.buf[s]=Math.min(255,resourcePending.bufferCreate);spikes.tex[s]=Math.min(255,resourcePending.textureCreate);
        spikes.store[s]=Math.min(255,resourcePending.bufferStore);spikes.upload[s]=Math.min(255,resourcePending.textureUpload);
        spikeCursor=(s+1)%spikeCapacity;spikeCount=Math.min(spikeCapacity,spikeCount+1);
        lastSpikeAt=performance.now();lastSpikeFrame=Math.max(frameMs,callback);lastSpikeProgress=Number(progress)||0;lastSpikeGap=gap;maxFrame=Math.max(maxFrame,frameMs,callback);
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
