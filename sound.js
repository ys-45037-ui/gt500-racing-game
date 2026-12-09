/* GT500 procedural audio - harmonic powertrain, intake, road, wind and tire layers. */
(() => {
  'use strict';
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  let context = null, master = null, compressor = null, engineBus = null, opponentBus = null;
  let muted = true, paused = false, lastUpdate = 0, previousGear = 1, previousThrottle = 0, lastOverrunAt = 0, suspendToken = 0;
  const nodes = {};
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
  const smooth = (param, value, time = .055) => {
    if (!param || !context || !Number.isFinite(value)) return;
    param.setTargetAtTime(value, context.currentTime, time);
  };
  function noiseBuffer() {
    const length = Math.max(1, Math.floor(context.sampleRate * 2));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      previous = previous * .18 + white * .82;
      data[i] = previous;
    }
    return buffer;
  }
  function noiseLayer(buffer, type, frequency, q, destination, gainValue) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = context.createGain();
    gain.gain.value = gainValue;
    source.connect(filter).connect(gain).connect(destination);
    source.start();
    return { source, filter, gain };
  }
  function oscillator(type, frequency, destination, gainValue) {
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.value = gainValue;
    osc.connect(gain).connect(destination);
    osc.start();
    return { osc, gain };
  }
  function build() {
    if (!AudioContextClass) throw new Error('このブラウザはWeb Audioに対応していません。');
    context = new AudioContextClass({ latencyHint: 'interactive' });
    master = context.createGain();
    master.gain.value = 0;
    compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -19;
    compressor.knee.value = 13;
    compressor.ratio.value = 3.2;
    compressor.attack.value = .012;
    compressor.release.value = .20;
    master.connect(compressor).connect(context.destination);

    engineBus = context.createGain();
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 2350;
    engineFilter.Q.value = .72;
    engineBus.connect(engineFilter).connect(master);

    nodes.primary = oscillator('sawtooth', 90, engineBus, .019);
    nodes.secondary = oscillator('triangle', 180, engineBus, .008);
    nodes.upper = oscillator('sawtooth', 270, engineBus, .0038);
    nodes.block = oscillator('sine', 45, engineBus, .010);
    nodes.turbo = oscillator('sine', 1050, engineBus, .0001);
    nodes.turbo.filter = context.createBiquadFilter();
    // The quiet turbine line is deliberately narrow and sits above the exhaust harmonics.
    nodes.turbo.gain.disconnect();
    nodes.turbo.gain.connect(nodes.turbo.filter);
    nodes.turbo.filter.type = 'bandpass';
    nodes.turbo.filter.frequency.value = 1700;
    nodes.turbo.filter.Q.value = 1.1;
    nodes.turbo.filter.connect(engineBus);

    const noise = noiseBuffer();
    nodes.exhaust = noiseLayer(noise, 'lowpass', 620, .65, engineBus, .010);
    nodes.intake = noiseLayer(noise, 'bandpass', 1450, .82, engineBus, .0001);
    nodes.road = noiseLayer(noise, 'lowpass', 560, .7, master, .0001);
    nodes.wind = noiseLayer(noise, 'highpass', 180, .65, master, .0001);
    nodes.tire = noiseLayer(noise, 'bandpass', 2050, 2.1, master, .0001);
    nodes.brake = noiseLayer(noise, 'bandpass', 3600, 3.0, master, .0001);
    nodes.gravel = noiseLayer(noise, 'lowpass', 290, .75, master, .0001);

    opponentBus = context.createGain();
    const opponentFilter = context.createBiquadFilter();
    opponentFilter.type = 'lowpass';
    opponentFilter.frequency.value = 1250;
    nodes.opponentPan = context.createStereoPanner();
    opponentBus.connect(opponentFilter).connect(nodes.opponentPan).connect(master);
    nodes.opponentLow = oscillator('sawtooth', 68, opponentBus, .0001);
    nodes.opponentHigh = oscillator('triangle', 136, opponentBus, .0001);
    nodes.opponentAir = noiseLayer(noise, 'lowpass', 540, .7, opponentBus, .0001);
  }
  function gearAndRpm(speedKmh, throttle) {
    const up = [78, 132, 185, 236, 284];
    const down = [68, 120, 172, 222, 270];
    let gear = previousGear;
    while (gear < 6 && speedKmh > up[gear - 1]) gear++;
    while (gear > 1 && speedKmh < down[gear - 2]) gear--;
    const lower = [0, 68, 120, 172, 222, 270][gear - 1];
    const upper = [82, 138, 191, 242, 291, 340][gear - 1];
    const ratio = clamp((speedKmh - lower) / Math.max(1, upper - lower), 0, 1);
    const rpm = 2750 + ratio * 5700 + throttle * (1 - ratio) * 850;
    return { gear, rpm: clamp(rpm, 2400, 8750), ratio };
  }
  function shiftTransient(upshift = true, rpm = 6500) {
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    const startHz = clamp(rpm / 38, 115, 245);
    const endHz = upshift ? startHz * .48 : startHz * 1.42;
    const duration = upshift ? .105 : .085;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(55,endHz), now + duration);
    filter.type = 'lowpass';
    filter.frequency.value = upshift ? 620 : 880;
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(upshift ? .024 : .019, now + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration + .025);
    osc.connect(filter).connect(gain).connect(engineBus);
    osc.start(now);
    osc.stop(now + duration + .04);
  }
  function exhaustOverrunTransient(rpm) {
    if (!context || context.state !== 'running' || !nodes.exhaust?.source?.buffer) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = nodes.exhaust.source.buffer;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(clamp(rpm*.19,720,1650),now);
    filter.Q.value = 1.35;
    gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(.010,now+.006);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.052);
    source.connect(filter).connect(gain).connect(engineBus);
    source.start(now);
    source.stop(now+.06);
  }
  function scheduleSuspend() {
    const token = ++suspendToken;
    setTimeout(() => {
      if (token === suspendToken && (muted || paused) && context?.state === 'running') {
        context.suspend().catch(() => {});
      }
    }, 180);
  }
  async function start() {
    if (!context) build();
    suspendToken++;
    paused = false;
    await context.resume();
    if (context.state !== 'running') {
      muted = true;
      smooth(master.gain, 0, .03);
      return false;
    }
    muted = false;
    smooth(master.gain, .76, .10);
    return true;
  }
  async function resume() {
    suspendToken++;
    paused = false;
    if (!context) return false;
    await context.resume();
    if (context.state !== 'running') {
      muted = true;
      smooth(master.gain, 0, .03);
      return false;
    }
    smooth(master.gain, muted ? 0 : .76, .10);
    return true;
  }
  function setMuted(value) {
    muted = !!value;
    if (context) {
      smooth(master.gain, muted || paused ? 0 : .76, .035);
      if (muted) scheduleSuspend();
    }
  }
  function pause() {
    paused = true;
    if (context) {
      smooth(master.gain, 0, .035);
      scheduleSuspend();
    }
  }
  function stop() {
    paused = false;
    muted = true;
    if (context) {
      smooth(master.gain, 0, .09);
      lastUpdate = 0;
      previousGear = 1;
      previousThrottle = 0;
      lastOverrunAt = 0;
      scheduleSuspend();
    }
  }
  function nearestOpponent(game, peers) {
    const player = game?.player;
    if (!player || !window.GT500Race3D) return null;
    const courseLength = window.GT500Race3D.length || 4563;
    let best = null;
    let bestDistance = 190;
    const consider = (vehicle, progress, x, z, speed, lane = 0) => {
      if (!Number.isFinite(progress)) return;
      const delta = ((progress - player.progress + 1.5) % 1) - .5;
      const along = delta * courseLength;
      const hasPosition = Number.isFinite(x) && Number.isFinite(z);
      const dx = hasPosition ? x - player.x : 0;
      const dz = hasPosition ? z - player.z : 0;
      const distance = Math.max(Math.abs(along), hasPosition ? Math.hypot(dx, dz) * .72 : 0);
      if (distance >= bestDistance) return;
      let side = clamp(Number(lane) / 8, -1, 1);
      if (hasPosition) {
        const yaw = Number.isFinite(player.headingWorld) ? player.headingWorld : 0;
        side = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, Math.hypot(dx, dz));
      }
      bestDistance = distance;
      best = { distance, pan: clamp(side, -1, 1), speed: Math.max(0, Number(speed) || 0) };
    };
    for (const ai of game.ai || []) {
      if (ai.finish || ai.hidden) continue;
      consider(ai, ai.progress, null, null, ai.speed, ai.lane);
    }
    if (peers && typeof peers.values === 'function') {
      for (const peer of peers.values()) {
        if (!peer || typeof peer !== 'object'
          || performance.now() - (Number(peer.received) || 0) > 3500) continue;
        consider(peer, peer.progress, peer.x, peer.z, peer.speed);
      }
    }
    return best;
  }
  function update(game, peers) {
    if (!context || context.state !== 'running' || muted || paused || !game?.is3d) return;
    const stamp = performance.now();
    if (stamp - lastUpdate < 28) return;
    lastUpdate = stamp;
    const p = game.player;
    if (!p) return;
    const speed = Math.max(0, Number(p.speed) || 0);
    const speedRatio = clamp(speed / 93, 0, 1);
    const speedKmh = speed * 3.6;
    const throttle = game.finished ? 0 : clamp(p.controls?.throttle, 0, 1);
    const brake = game.finished ? 0 : clamp(p.controls?.brake, 0, 1);
    const offTrack = clamp(p.offTrack, 0, 1);
    const yaw = Number(p.headingWorld) || 0;
    const forward = (Number(p.vx) || 0) * Math.sin(yaw) + (Number(p.vz) || 0) * Math.cos(yaw);
    const lateral = (Number(p.vx) || 0) * Math.cos(yaw) - (Number(p.vz) || 0) * Math.sin(yaw);
    const slip = clamp(Math.abs(Math.atan2(lateral, Math.max(1, Math.abs(forward)))), 0, 1.25);
    const { gear, rpm, ratio } = gearAndRpm(speedKmh, throttle);
    if (gear !== previousGear && speedKmh > 24 && !game.finished) {
      shiftTransient(gear > previousGear, rpm);
    }
    // A brief exhaust burble on a high-rpm throttle lift adds engine-braking character.
    if(previousThrottle-throttle>.34&&speedKmh>75&&rpm>5100
      &&stamp-lastOverrunAt>360&&!game.finished){
      exhaustOverrunTransient(rpm);
      lastOverrunAt=stamp;
    }
    previousGear = gear;
    previousThrottle = throttle;

    const firingHz = rpm / 30;
    smooth(nodes.primary.osc.frequency, firingHz);
    smooth(nodes.secondary.osc.frequency, firingHz * 2.01);
    smooth(nodes.upper.osc.frequency, firingHz * 3.02);
    smooth(nodes.block.osc.frequency, firingHz * .5);
    smooth(nodes.turbo.osc.frequency, 650 + rpm * .24 + throttle * 240);
    smooth(nodes.turbo.gain.gain, .001 + throttle * (.009 + speedRatio * .009));
    smooth(nodes.exhaust.gain.gain, .007 + throttle * .018 + ratio * .004);
    smooth(nodes.intake.gain.gain, .0005 + throttle * (.018 + speedRatio * .009));
    smooth(nodes.road.gain.gain, .002 + Math.pow(speedRatio, 1.7) * .013);
    smooth(nodes.wind.gain.gain, .0005 + Math.pow(speedRatio, 2.4) * .031);
    smooth(nodes.wind.filter.frequency, 420 + speedRatio * 3000);
    smooth(nodes.tire.filter.frequency, 1600 + slip * 1450);
    smooth(nodes.tire.gain.gain, Math.max(0, slip - .075) * .050 + (offTrack > .08 ? offTrack * .006 : 0));
    smooth(nodes.brake.gain.gain, brake * speedRatio * .014);
    smooth(nodes.gravel.gain.gain, offTrack * (.004 + speedRatio * .022));
    smooth(nodes.primary.gain.gain, .014 + throttle * .012);
    smooth(nodes.secondary.gain.gain, .006 + throttle * .004);
    smooth(nodes.upper.gain.gain, .0028 + throttle * .002);
    smooth(nodes.block.gain.gain, .008 + throttle * .003);
    smooth(nodes.exhaust.filter.frequency, 440 + ratio * 310);
    smooth(nodes.intake.filter.frequency, 800 + speedRatio * 1100 + throttle * 650);

    const other = nearestOpponent(game, peers);
    if (other) {
      const otherRpm = clamp(2750 + (other.speed / 93) * 5700, 2400, 8750);
      const proximity = Math.pow(clamp(1 - other.distance / 190, 0, 1), 1.55);
      smooth(nodes.opponentLow.osc.frequency, otherRpm / 30);
      smooth(nodes.opponentHigh.osc.frequency, otherRpm / 15);
      smooth(nodes.opponentLow.gain.gain, proximity * .010);
      smooth(nodes.opponentHigh.gain.gain, proximity * .004);
      smooth(nodes.opponentAir.gain.gain, proximity * .003);
      smooth(nodes.opponentPan.pan, other.pan);
    } else {
      smooth(nodes.opponentLow.gain.gain, 0);
      smooth(nodes.opponentHigh.gain.gain, 0);
      smooth(nodes.opponentAir.gain.gain, 0);
    }
  }
  window.GT500Sound = {
    start, resume, pause, stop, update, setMuted,
    isMuted: () => muted,
    get available() { return !!AudioContextClass; },
    get active() { return !!context && context.state === 'running' && !muted && !paused; }
  };
})();