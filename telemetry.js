// Session telemetry recorder. Values are simulator outputs, not validated real-car measurements.
(() => {
  const samples=[];
  const columns=["time_s","lap","progress","x_m","y_m","z_m","speed_mps","speed_kmh","longitudinal_accel_mps2","lateral_accel_mps2","longitudinal_g","lateral_g","yaw_rate_rad_s","slip_angle_rad","tire_temp_c","tire_wear_ratio","tire_grip_ratio","draft_strength","throttle","brake","steer","handbrake","off_track"];
  const esc=value=>{const s=String(value??"");return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
  function reset(){samples.length=0;}
  function record(game,now){
    if(!game||!game.is3d||!game.raceActive)return;
    const p=game.player;if(!p)return;
    const vx=Number(p.vx)||0,vz=Number(p.vz)||0,heading=Number(p.headingWorld)||0;
    const forward=vx*Math.sin(heading)+vz*Math.cos(heading);
    const lateral=vx*Math.cos(heading)-vz*Math.sin(heading);
    const speed=Math.hypot(vx,vz),controls=p.controls||{};
    const row={
      time_s:((now-game.started)/1000).toFixed(4),lap:p.lap,progress:p.progress,
      x_m:p.x,y_m:p.y??"",z_m:p.z,speed_mps:speed.toFixed(4),speed_kmh:(speed*3.6).toFixed(3),
      longitudinal_accel_mps2:(p.longitudinalAccel||0).toFixed(4),
      lateral_accel_mps2:(speed*(p.yawRate||0)).toFixed(4),
      longitudinal_g:((p.longitudinalAccel||0)/9.80665).toFixed(4),
      lateral_g:((speed*(p.yawRate||0))/9.80665).toFixed(4),
      yaw_rate_rad_s:(p.yawRate||0).toFixed(5),
      slip_angle_rad:Math.atan2(lateral,Math.max(.01,Math.abs(forward))).toFixed(5),
      tire_temp_c:(Number(p.tireTemp)||70).toFixed(2),tire_wear_ratio:(Number(p.tireWear)||0).toFixed(5),
      tire_grip_ratio:(Number(p.tireGrip)||1).toFixed(4),draft_strength:(Number(p.draftStrength)||0).toFixed(4),
      throttle:controls.throttle||0,brake:controls.brake||0,steer:controls.steer||0,
      handbrake:controls.handbrake||0,off_track:p.offTrack||0
    };
    samples.push(row);
  }
  function exportCSV(){
    if(!samples.length){alert("テレメトリー記録がありません。レースを走行してから保存してください。");return;}
    const csv=[columns.join(","),...samples.map(row=>columns.map(key=>esc(row[key])).join(","))].join("\r\n");
    const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="gt500-telemetry-"+new Date().toISOString().replace(/[:.]/g,"-")+".csv";
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  window.GT500Telemetry={reset,record,exportCSV,get sampleCount(){return samples.length;}};
})();