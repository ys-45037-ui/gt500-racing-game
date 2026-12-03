// Session telemetry recorder. Values are simulator outputs, not validated real-car measurements.
(() => {
  const columns=["time_s","lap","progress","x_m","y_m","z_m","speed_mps","speed_kmh","longitudinal_accel_mps2","lateral_accel_mps2","longitudinal_g","lateral_g","yaw_rate_rad_s","slip_angle_rad","tire_temp_c","tire_wear_ratio","tire_grip_ratio","draft_strength","throttle","brake","steer","handbrake","off_track"];
  const COLUMN_COUNT=columns.length,CHUNK_ROWS=2048;
  // Store fixed-width numeric rows instead of one heap object plus many strings
  // for every 50 ms sample. Formatting is delayed until the user exports CSV.
  const chunks=[];
  let sampleCount=0,writeChunk=null;
  const precision=[4,null,null,null,null,null,4,3,4,4,4,4,5,5,2,5,4,4,null,null,null,null,null];
  const safeNumber=(value,fallback=NaN)=>{
    if(value===null||value===undefined||value==='')return fallback;
    const number=Number(value);
    return Number.isFinite(number)?number:fallback;
  };
  function reset(){
    chunks.length=0;
    sampleCount=0;
    writeChunk=null;
  }
  function record(game,now){
    if(!game||!game.is3d||!game.raceActive)return;
    const p=game.player;if(!p)return;
    const vx=safeNumber(p.vx,0),vz=safeNumber(p.vz,0),heading=safeNumber(p.headingWorld,0);
    const forward=vx*Math.sin(heading)+vz*Math.cos(heading);
    const lateral=vx*Math.cos(heading)-vz*Math.sin(heading);
    const speed=Math.hypot(vx,vz),yawRate=safeNumber(p.yawRate,0);
    const controls=p.controls||{};
    const rowInChunk=sampleCount%CHUNK_ROWS;
    if(rowInChunk===0){
      writeChunk=new Float64Array(CHUNK_ROWS*COLUMN_COUNT);
      chunks.push(writeChunk);
    }
    const offset=rowInChunk*COLUMN_COUNT;
    writeChunk[offset]=safeNumber((now-game.started)/1000);
    writeChunk[offset+1]=safeNumber(p.lap);
    writeChunk[offset+2]=safeNumber(p.progress);
    writeChunk[offset+3]=safeNumber(p.x);
    writeChunk[offset+4]=safeNumber(p.y);
    writeChunk[offset+5]=safeNumber(p.z);
    writeChunk[offset+6]=speed;
    writeChunk[offset+7]=speed*3.6;
    const longitudinal=safeNumber(p.longitudinalAccel,0);
    const lateralAccel=speed*yawRate;
    writeChunk[offset+8]=longitudinal;
    writeChunk[offset+9]=lateralAccel;
    writeChunk[offset+10]=longitudinal/9.80665;
    writeChunk[offset+11]=lateralAccel/9.80665;
    writeChunk[offset+12]=yawRate;
    writeChunk[offset+13]=Math.atan2(lateral,Math.max(.01,Math.abs(forward)));
    writeChunk[offset+14]=safeNumber(p.tireTemp,70);
    writeChunk[offset+15]=safeNumber(p.tireWear,0);
    writeChunk[offset+16]=safeNumber(p.tireGrip,1);
    writeChunk[offset+17]=safeNumber(p.draftStrength,0);
    writeChunk[offset+18]=safeNumber(controls.throttle,0);
    writeChunk[offset+19]=safeNumber(controls.brake,0);
    writeChunk[offset+20]=safeNumber(controls.steer,0);
    writeChunk[offset+21]=safeNumber(controls.handbrake,0);
    writeChunk[offset+22]=safeNumber(p.offTrack,0);
    sampleCount++;
  }
  function formatValue(column,value){
    if(!Number.isFinite(value))return '';
    const digits=precision[column];
    return digits===null?String(value):value.toFixed(digits);
  }
  function exportCSV(){
    if(!sampleCount){alert("テレメトリー記録がありません。レースを走行してから保存してください。");return;}
    const parts=["\uFEFF",columns.join(",")];
    let lines=[];
    for(let row=0;row<sampleCount;row++){
      const chunk=chunks[Math.floor(row/CHUNK_ROWS)];
      const offset=(row%CHUNK_ROWS)*COLUMN_COUNT;
      const fields=new Array(COLUMN_COUNT);
      for(let column=0;column<COLUMN_COUNT;column++)
        fields[column]=formatValue(column,chunk[offset+column]);
      lines.push(fields.join(","));
      if(lines.length>=1024){
        parts.push("\r\n",lines.join("\r\n"));
        lines=[];
      }
    }
    if(lines.length)parts.push("\r\n",lines.join("\r\n"));
    const blob=new Blob(parts,{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="gt500-telemetry-"+new Date().toISOString().replace(/[:.]/g,"-")+".csv";
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  window.GT500Telemetry={reset,record,exportCSV,get sampleCount(){return sampleCount;}};
})();
