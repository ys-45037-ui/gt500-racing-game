import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from './mini-ws.mjs';
import crypto from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = __dirname;
const PORT = Number(process.env.PORT || 8080);
const MAX_PLAYERS = 15;
const rooms = new Map();
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream'
};

const server = http.createServer((req, res) => {
  let requestPath;
  try{
    requestPath=decodeURIComponent(new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname);
  }catch{
    res.writeHead(400,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
    res.end('Bad Request');
    return;
  }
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
const safeSend = (ws, payload) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload)); };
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
      const code = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
      const room = rooms.get(code);
      // Validate the destination before leaving the current room. A typo or a
      // full/racing room must not disconnect a player from their existing lobby.
      if (!room) { safeSend(ws, { type: 'error', message: 'そのルームコードは見つかりません。' }); return; }
      if (room.status === 'racing') { safeSend(ws, { type: 'error', message: 'このレースはすでに始まっています。' }); return; }
      if (ws.roomCode === code) {
        safeSend(ws, { type: 'room:joined', room: publicRoom(room), host: room.hostId === ws.playerId });
        return;
      }
      if (room.players.size >= MAX_PLAYERS) { safeSend(ws, { type: 'error', message: 'このルームは満員です（最大15人）。' }); return; }
      removePlayer(ws);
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
    if (msg.type === 'race:restart') {
      if (room.hostId !== ws.playerId) { safeSend(ws, { type: 'error', message: '再戦を開始できるのはホストだけです。' }); return; }
      if (room.status !== 'racing') { safeSend(ws, { type: 'error', message: '再戦できる状態ではありません。' }); return; }
      room.trackId = String(msg.trackId || room.trackId).slice(0, 24);
      // All room members already confirmed readiness for this race. Keep the
      // roster intact and tell every client to discard the previous race state.
      broadcastRoom(room, { type: 'race:started', room: publicRoom(room), startedAt: Date.now(), restart: true });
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
      const state = msg.state || {};
      // Preserve the full world pose sent by clients so remote cars are not
      // snapped back to the centerline when lateral motion or heading changes.
      const numberFields = ['x', 'y', 'z', 'vx', 'vz', 'angle', 'speed', 'lap', 'progress', 'lane', 'heading', 'headingWorld', 'finishTime', 'brake'];
      const clean = {};
      for (const key of numberFields) {
        const raw=state[key];
        if(raw===null||raw===undefined||raw==='')continue;
        const value = Number(raw);
        if (Number.isFinite(value)) clean[key] = Math.max(-100000, Math.min(100000, value));
      }
      clean.finished = state.finished === true;
      clean.timestamp = Date.now();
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
