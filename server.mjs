import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from './mini-ws.mjs';
import crypto from 'node:crypto';
import { brotliCompress, inflateRawSync, constants as zlibConstants } from 'node:zlib';
import { promisify } from 'node:util';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = __dirname;
const PORT = Number(process.env.PORT || 8080);
const MAX_PLAYERS = 15;
const rooms = new Map();
const brotliCompressAsync = promisify(brotliCompress);
const VEHICLE_MAKERS = ['honda','toyota','nissan'];
const MAX_VEHICLE_GLB_BYTES = 50 * 1024 * 1024;
// The free Render plan has no persistent disk. Keep temporary server-shared
// models under /tmp; each browser also keeps its own imported GLB in IndexedDB.
const VEHICLE_MODEL_DIR = process.env.GT500_VEHICLE_MODEL_DIR
  || (process.env.RENDER ? path.join('/tmp','gt500-vehicle-models') : path.join(__dirname,'data','gt500-vehicle-models'));
const vehicleModelFile = maker => path.join(VEHICLE_MODEL_DIR, maker + '.glb.br');
const BUNDLED_VEHICLE_ARCHIVE=path.join(PUBLIC,'assets','vehicles','gt500-standard-bodies.zip');
let bundledVehicleArchivePromise=null;
const bundledVehicleModelCache=new Map();
async function getBundledVehicleModel(maker){
  if(!VEHICLE_MAKERS.includes(maker))return null;
  if(bundledVehicleModelCache.has(maker))return bundledVehicleModelCache.get(maker);
  const pending=(async()=>{
    try{
      if(!bundledVehicleArchivePromise){
        bundledVehicleArchivePromise=fs.promises.readFile(BUNDLED_VEHICLE_ARCHIVE);
      }
      const archive=await bundledVehicleArchivePromise;
      const minimum=Math.max(0,archive.length-65557);
      let end=-1;
      for(let offset=archive.length-22;offset>=minimum;offset--){
        if(archive.readUInt32LE(offset)===0x06054b50){end=offset;break;}
      }
      if(end<0)throw new Error('Bundled vehicle ZIP directory was not found');
      const entryCount=archive.readUInt16LE(end+10);
      let directoryOffset=archive.readUInt32LE(end+16),found=null;
      for(let entry=0;entry<entryCount;entry++){
        if(directoryOffset+46>archive.length||archive.readUInt32LE(directoryOffset)!==0x02014b50)
          throw new Error('Bundled vehicle ZIP directory is invalid');
        const method=archive.readUInt16LE(directoryOffset+10);
        const compressedSize=archive.readUInt32LE(directoryOffset+20);
        const uncompressedSize=archive.readUInt32LE(directoryOffset+24);
        const nameLength=archive.readUInt16LE(directoryOffset+28);
        const extraLength=archive.readUInt16LE(directoryOffset+30);
        const commentLength=archive.readUInt16LE(directoryOffset+32);
        const localOffset=archive.readUInt32LE(directoryOffset+42);
        const name=archive.toString('utf8',directoryOffset+46,directoryOffset+46+nameLength);
        if(name===maker+'.glb'){found={method,compressedSize,uncompressedSize,localOffset};break;}
        directoryOffset+=46+nameLength+extraLength+commentLength;
      }
      if(!found)throw new Error('Bundled '+maker+' GLB is missing from archive');
      const local=found.localOffset;
      if(local+30>archive.length||archive.readUInt32LE(local)!==0x04034b50)
        throw new Error('Bundled '+maker+' GLB entry is invalid');
      const localNameLength=archive.readUInt16LE(local+26);
      const localExtraLength=archive.readUInt16LE(local+28);
      const dataStart=local+30+localNameLength+localExtraLength;
      const dataEnd=dataStart+found.compressedSize;
      if(dataEnd>archive.length)throw new Error('Bundled '+maker+' GLB data is truncated');
      const compressed=archive.subarray(dataStart,dataEnd);
      const bytes=found.method===0?Buffer.from(compressed)
        :found.method===8?inflateRawSync(compressed):null;
      if(!bytes||bytes.length!==found.uncompressedSize)throw new Error('Bundled '+maker+' GLB compression is unsupported or corrupt');
      validateVehicleGlb(bytes);
      const brotli=await brotliCompressAsync(bytes,{params:{
        [zlibConstants.BROTLI_PARAM_QUALITY]:5,
        [zlibConstants.BROTLI_PARAM_MODE]:zlibConstants.BROTLI_MODE_GENERIC
      }});
      return {bytes:brotli,sourceBytes:bytes.length};
    }catch(error){
      console.warn('Bundled GT500 '+maker+' model unavailable:',error.message);
      if(error.code==='ENOENT')bundledVehicleArchivePromise=null;
      return null;
    }
  })();
  bundledVehicleModelCache.set(maker,pending);
  const result=await pending;
  if(!result)bundledVehicleModelCache.delete(maker);
  return result;
}
const sendJson = (res,status,payload,headers={}) => {
  const body=Buffer.from(JSON.stringify(payload));
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':body.length,
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});
  res.end(body);
};
function validateVehicleGlb(bytes){
  if(!Buffer.isBuffer(bytes)||bytes.length<28||bytes.length>MAX_VEHICLE_GLB_BYTES)
    throw new Error('GLB file size is invalid');
  if(bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)
    throw new Error('GLB 2.0 header is invalid');
  const jsonLength=bytes.readUInt32LE(12),jsonType=bytes.readUInt32LE(16);
  if(jsonType!==0x4e4f534a||20+jsonLength+8>bytes.length)throw new Error('GLB JSON chunk is invalid');
  const json=JSON.parse(bytes.toString('utf8',20,20+jsonLength).replace(/\\0+$/,''));
  const primitive=json.meshes?.[0]?.primitives?.[0];
  const position=json.accessors?.[primitive?.attributes?.POSITION];
  const normal=json.accessors?.[primitive?.attributes?.NORMAL];
  const indices=json.accessors?.[primitive?.indices];
  if(!position||!normal||!indices||position.type!=='VEC3'||normal.type!=='VEC3'||indices.type!=='SCALAR'
    ||position.count<3||position.count>1000000||normal.count!==position.count
    ||indices.count<3||indices.count>6000000||indices.count%3!==0)
    throw new Error('GLB must contain one supported POSITION/NORMAL/indices mesh');
  return {vertices:position.count,triangles:indices.count/3};
}
async function handleVehicleModelApi(req,res,url){
  if(url.pathname==='/api/vehicle-models'&&req.method==='GET'){
    const models=[];
    const bundledArchiveExists=await fs.promises.stat(BUNDLED_VEHICLE_ARCHIVE).then(stat=>stat.isFile()).catch(()=>false);
    for(const maker of VEHICLE_MAKERS){
      try{
        const stat=await fs.promises.stat(vehicleModelFile(maker));
        models.push({maker,available:stat.isFile()||bundledArchiveExists,sizeBytes:stat.size,source:stat.isFile()?'shared':bundledArchiveExists?'bundled':'none'});
      }catch{models.push({maker,available:bundledArchiveExists,sizeBytes:0,source:bundledArchiveExists?'bundled':'none'});}
    }
    sendJson(res,200,{
      models,
      storage:{persistent:false,scope:'active-server-instance',
        retention:'Temporary only. Files are lost on restart, redeploy, or free-instance spin-down.',
        browserCopies:'Imported models are stored separately in each browser IndexedDB.'}
    });
    return true;
  }
  const parts=url.pathname.split('/');
  const maker=parts.length===4&&parts[1]==='api'&&parts[2]==='vehicle-models'?parts[3]:'';
  if(!VEHICLE_MAKERS.includes(maker))return false;
  const filePath=vehicleModelFile(maker);
  if(req.method==='GET'||req.method==='HEAD'){
    let stat=null,bundled=null;
    try{stat=await fs.promises.stat(filePath);}catch{}
    if(!stat?.isFile())bundled=await getBundledVehicleModel(maker);
    if(!stat?.isFile()&&!bundled){sendJson(res,404,{error:'shared-model-not-installed',maker});return true;}
    const size=stat?.size||bundled.bytes.length;
    const etag=stat
      ?'"'+stat.size.toString(16)+'-'+Math.floor(stat.mtimeMs).toString(16)+'"'
      :'"bundled-'+maker+'-'+bundled.sourceBytes.toString(16)+'"';
    if(req.headers['if-none-match']===etag){res.writeHead(304,{'ETag':etag,'Cache-Control':'public, max-age=31536000, immutable'});res.end();return true;}
    res.writeHead(200,{
      'Content-Type':'model/gltf-binary','Content-Encoding':'br','Vary':'Accept-Encoding',
      'Content-Length':size,'ETag':etag,'X-GT500-Model-Source':bundled?'bundled':'shared',
      'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'
    });
    if(req.method==='HEAD'){res.end();return true;}
    if(bundled){res.end(bundled.bytes);return true;}
    const stream=fs.createReadStream(filePath);
    stream.on('error',error=>{console.error('Shared vehicle model stream failed:',error);res.destroy(error);});
    res.on('close',()=>{if(!stream.destroyed)stream.destroy();});
    stream.pipe(res);
    return true;
  }
  if(req.method!=='PUT'){
    sendJson(res,405,{error:'method-not-allowed'},{Allow:'GET, HEAD, PUT'});
    return true;
  }
  const origin=req.headers.origin;
  if(origin){
    try{if(new URL(origin).host!==(req.headers.host||'')){sendJson(res,403,{error:'same-origin-required'});return true;}}
    catch{sendJson(res,403,{error:'invalid-origin'});return true;}
  }
  const fetchSite=req.headers['sec-fetch-site'];
  if(fetchSite&&fetchSite!=='same-origin'&&fetchSite!=='none'){
    sendJson(res,403,{error:'same-origin-required'});return true;
  }
  const contentLength=Number(req.headers['content-length'])||0;
  if(contentLength>MAX_VEHICLE_GLB_BYTES){sendJson(res,413,{error:'glb-too-large'});req.resume();return true;}
  const chunks=[];let total=0;
  try{
    for await(const chunk of req){
      total+=chunk.length;
      if(total>MAX_VEHICLE_GLB_BYTES){
        sendJson(res,413,{error:'glb-too-large'});
        req.destroy();
        return true;
      }
      chunks.push(chunk);
    }
    const bytes=Buffer.concat(chunks,total);
    if(!bytes.length){sendJson(res,400,{error:'empty-upload'});return true;}
    const geometry=validateVehicleGlb(bytes);
    await fs.promises.mkdir(VEHICLE_MODEL_DIR,{recursive:true});
    const compressed=await brotliCompressAsync(bytes,{params:{
      [zlibConstants.BROTLI_PARAM_QUALITY]:5,
      [zlibConstants.BROTLI_PARAM_MODE]:zlibConstants.BROTLI_MODE_GENERIC
    }});
    // First valid upload becomes the shared default; later visitors cannot replace it.
    const tempPath=filePath+'.'+crypto.randomUUID()+'.tmp';
    try{
      await fs.promises.writeFile(tempPath,compressed,{flag:'wx'});
      try{await fs.promises.link(tempPath,filePath);}
      catch(error){
        if(error.code==='EEXIST'){sendJson(res,409,{error:'shared-model-already-installed',maker});return true;}
        throw error;
      }
    }finally{
      try{await fs.promises.unlink(tempPath);}catch{}
    }
    sendJson(res,201,{ok:true,maker,persistent:false,retention:'temporary-active-instance',
      storedBytes:compressed.length,sourceBytes:bytes.length,
      vertices:geometry.vertices,triangles:geometry.triangles});
    console.log('Shared GT500 vehicle model installed:',maker,bytes.length,'bytes →',compressed.length,'bytes');
    return true;
  }catch(error){
    console.warn('Shared GT500 vehicle model upload rejected:',maker,error);
    sendJson(res,400,{error:'invalid-or-unavailable-model',message:error.message});
    return true;
  }
}
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream'
};

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try{if(await handleVehicleModelApi(req,res,requestUrl))return;}
  catch(error){console.error('Vehicle model API failed:',error);if(!res.headersSent)sendJson(res,500,{error:'vehicle-model-api-failed'});else res.destroy(error);return;}
  const requestPath = decodeURIComponent(requestUrl.pathname);
  const relative = requestPath === '/' ? 'index.html' : requestPath.replace(/^\/+/, '');
  const filePath = path.resolve(PUBLIC, relative);
  if (!filePath.startsWith(PUBLIC + path.sep) && filePath !== path.join(PUBLIC, 'index.html')) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.stat(filePath, (statError, stat) => {
    if (statError || !stat.isFile()) { res.writeHead(404); res.end('Not found'); return; }
    const isBrotliVehicle=filePath.endsWith('.glb.br');
    res.writeHead(200, {
      'Content-Type': isBrotliVehicle?'model/gltf-binary':(contentTypes[path.extname(filePath)] || 'application/octet-stream'),
      ...(isBrotliVehicle?{'Content-Encoding':'br','Vary':'Accept-Encoding'}:{}),
      'Content-Length': stat.size,
      'Cache-Control': isBrotliVehicle?'public, max-age=31536000, immutable'
        :['.html', '.js', '.json'].includes(path.extname(filePath)) ? 'no-cache' : 'public, max-age=300, stale-while-revalidate=86400',
      'X-Content-Type-Options': 'nosniff'
    });
    // Stream large binary course files with backpressure instead of loading each
    // complete file into the Node.js heap for every connecting player.
    const stream=fs.createReadStream(filePath);
    stream.on('error', error => {
      console.error('Static file stream failed:', filePath, error);
      if(!res.headersSent){res.writeHead(404);res.end('Not found');}
      else res.destroy(error);
    });
    res.on('close',()=>{if(!stream.destroyed)stream.destroy();});
    stream.pipe(res);
  });
});

const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });
const safeSend = (ws, payload) => {
  if (ws.readyState !== WebSocket.OPEN) return false;
  // Drop superseded pose updates when one receiver is falling behind. Room and
  // race-control messages are still delivered; the next pose packet is fresher.
  if (payload?.type === 'player:state' && Number(ws.socket?.writableLength) > 65536) return false;
  try { ws.send(JSON.stringify(payload)); return true; }
  catch (error) {
    console.warn('WebSocket send skipped for a closed/slow peer:', error?.message || error);
    try { ws.close(1011, 'Send failed'); } catch {}
    return false;
  }
};
const publicRoom = (room) => ({
  code: room.code,
  hostId: room.hostId,
  trackId: room.trackId,
  status: room.status,
  players: [...room.players.values()].map(p => ({
    id: p.id, name: p.name, carId: p.carId, ready: p.ready,
    isHost: p.id === room.hostId
  }))
});
const broadcastRoom = (room, payload, exceptId = null) => {
  for (const p of room.players.values()) if (p.id !== exceptId) safeSend(p.ws, payload);
};
const sendRoomUpdate = (room) => broadcastRoom(room, { type: 'room:update', room: publicRoom(room) });
const removePlayer = (ws) => {
  const roomCode = ws.roomCode;
  if (!roomCode) return;
  const room = rooms.get(roomCode);
  if (!room) return;
  room.players.delete(ws.playerId);
  ws.roomCode = null;
  if (room.players.size === 0) rooms.delete(roomCode);
  else {
    if (room.hostId === ws.playerId) room.hostId = room.players.keys().next().value;
    sendRoomUpdate(room);
    broadcastRoom(room, { type: 'player:left', playerId: ws.playerId });
  }
};
const makeRoomCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({ length: 5 }, () => chars[crypto.randomInt(chars.length)]).join(''); } while (rooms.has(code));
  return code;
};

wss.on('connection', (ws) => {
  ws.playerId = crypto.randomUUID();
  ws.roomCode = null;
  ws.lastStateMessageAt = 0;
  safeSend(ws, { type: 'connected', playerId: ws.playerId });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { safeSend(ws, { type: 'error', message: '通信データを読み取れませんでした。' }); return; }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'room:create') {
      removePlayer(ws);
      const code = makeRoomCode();
      const room = {
        code,
        hostId: ws.playerId,
        trackId: String(msg.trackId || 'course-a').slice(0, 24),
        status: 'lobby',
        players: new Map()
      };
      const player = {
        id: ws.playerId, ws,
        name: String(msg.name || 'Player').slice(0, 18),
        carId: String(msg.carId || 'au-toms').slice(0, 24),
        ready: false
      };
      room.players.set(player.id, player);
      rooms.set(code, room);
      ws.roomCode = code;
      safeSend(ws, { type: 'room:created', room: publicRoom(room), host: true });
      return;
    }

    if (msg.type === 'room:join') {
      removePlayer(ws);
      const code = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
      const room = rooms.get(code);
      if (!room) { safeSend(ws, { type: 'error', message: 'そのルームコードは見つかりません。' }); return; }
      if (room.players.size >= MAX_PLAYERS) { safeSend(ws, { type: 'error', message: 'このルームは満員です（最大15人）。' }); return; }
      if (room.status === 'racing') { safeSend(ws, { type: 'error', message: 'このレースはすでに始まっています。' }); return; }
      const player = {
        id: ws.playerId, ws,
        name: String(msg.name || 'Player').slice(0, 18),
        carId: String(msg.carId || 'au-toms').slice(0, 24),
        ready: false
      };
      room.players.set(player.id, player);
      ws.roomCode = code;
      safeSend(ws, { type: 'room:joined', room: publicRoom(room), host: false });
      broadcastRoom(room, { type: 'player:joined', player: { id: player.id, name: player.name, carId: player.carId } }, player.id);
      sendRoomUpdate(room);
      return;
    }

    const room = ws.roomCode ? rooms.get(ws.roomCode) : null;
    if (!room) { safeSend(ws, { type: 'error', message: '先にオンラインルームへ接続してください。' }); return; }
    const player = room.players.get(ws.playerId);
    if (!player) return;

    if (msg.type === 'player:profile') {
      const nextName = String(msg.name || player.name).slice(0, 18);
      const nextCarId = String(msg.carId || player.carId).slice(0, 24);
      if (nextName !== player.name || nextCarId !== player.carId) player.ready = false;
      player.name = nextName;
      player.carId = nextCarId;
      sendRoomUpdate(room);
      return;
    }
    if (msg.type === 'player:ready') {
      if (room.status !== 'lobby') { safeSend(ws, { type: 'error', message: 'レース開始後は準備状態を変更できません。' }); return; }
      player.ready = msg.ready === true;
      sendRoomUpdate(room);
      return;
    }
    if (msg.type === 'race:start') {
      if (room.hostId !== ws.playerId) { safeSend(ws, { type: 'error', message: 'レースを開始できるのはホストだけです。' }); return; }
      if (room.status !== 'lobby') { safeSend(ws, { type: 'error', message: 'このルームではレースを開始できません。' }); return; }
      const players = [...room.players.values()];
      if (!players.length || !players.every(entry => entry.ready === true)) {
        const readyCount = players.filter(entry => entry.ready === true).length;
        safeSend(ws, { type: 'error', message: `参加者全員の準備完了が必要です（${readyCount}/${players.length}人）。` });
        return;
      }
      room.trackId = String(msg.trackId || room.trackId).slice(0, 24);
      room.status = 'racing';
      broadcastRoom(room, { type: 'race:started', room: publicRoom(room), startedAt: Date.now() });
      return;
    }
    if (msg.type === 'race:finish') {
      const result = msg.result || {};
      const time = Number(result.time);
      const lap = Number(result.lap);
      broadcastRoom(room, {
        type: 'race:finish',
        playerId: ws.playerId,
        player: { name: player.name, carId: player.carId },
        result: {
          time: Number.isFinite(time) ? Math.max(0, Math.min(3600000, time)) : null,
          lap: Number.isFinite(lap) ? Math.max(0, Math.min(1000, Math.floor(lap))) : null
        }
      }, ws.playerId);
      return;
    }
    if (msg.type === 'player:state') {
      const now = Date.now();
      // The game sends at 20 Hz. Ignore bursts/retries instead of letting one
      // browser flood every other participant or grow their message queues.
      if (now - (ws.lastStateMessageAt || 0) < 30) return;
      ws.lastStateMessageAt = now;
      const state = msg.state;
      if (!state || typeof state !== 'object' || Array.isArray(state)) return;
      // Accept only finite numeric pose fields with field-specific physical limits.
      // This keeps malformed or extreme network values out of physics and rendering.
      const limits = {
        x: [-20000, 20000], y: [-500, 500], z: [-20000, 20000],
        vx: [-160, 160], vz: [-160, 160], angle: [-20, 20],
        speed: [0, 160], lap: [0, 1000], progress: [-2, 2],
        lane: [-30, 30], heading: [-20, 20], headingWorld: [-10000, 10000],
        finishTime: [0, 3600000], brake: [0, 1], throttle: [0, 1], steer: [-1, 1]
      };
      const clean = {};
      for (const [key, [min, max]] of Object.entries(limits)) {
        const value = state[key];
        if (typeof value !== 'number' || !Number.isFinite(value)) continue;
        clean[key] = Math.max(min, Math.min(max, value));
      }
      if (!Number.isFinite(clean.progress)
        && !(Number.isFinite(clean.x) && Number.isFinite(clean.z))) return;
      if (Number.isFinite(clean.lap)) clean.lap = Math.floor(clean.lap);
      clean.finished = state.finished === true;
      clean.timestamp = now;
      clean.id = ws.playerId;
      clean.name = player.name;
      clean.carId = player.carId;
      broadcastRoom(room, { type: 'player:state', state: clean }, ws.playerId);
      return;
    }
    if (msg.type === 'room:leave') {
      removePlayer(ws);
      safeSend(ws, { type: 'room:left' });
    }
  });

  ws.on('close', () => removePlayer(ws));
  ws.on('error', () => removePlayer(ws));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`GT500 Online Racer prototype listening on :${PORT}`);
});
