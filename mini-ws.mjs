import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';

const OPEN = 1;
const CLOSED = 3;

function makeFrame(opcode, payload = Buffer.alloc(0)) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  let header;
  if (body.length < 126) {
    header = Buffer.from([0x80 | opcode, body.length]);
  } else if (body.length <= 0xffff) {
    header = Buffer.alloc(4); header[0] = 0x80 | opcode; header[1] = 126; header.writeUInt16BE(body.length, 2);
  } else {
    header = Buffer.alloc(10); header[0] = 0x80 | opcode; header[1] = 127; header.writeBigUInt64BE(BigInt(body.length), 2);
  }
  return Buffer.concat([header, body]);
}

class Peer extends EventEmitter {
  constructor(socket, head, maxPayload) {
    super(); this.socket = socket; this.readyState = OPEN; this.maxPayload = maxPayload; this.buffer = Buffer.alloc(0);
    socket.on('data', chunk => this.#consume(chunk));
    socket.on('close', () => this.#closed());
    socket.on('end', () => this.#closed());
    socket.on('error', err => { this.emit('error', err); this.#closed(); });
    if (head?.length) this.#consume(head);
  }
  send(value) {
    if (this.readyState !== OPEN) return false;
    const data = Buffer.isBuffer(value) ? value : Buffer.from(String(value));
    if(data.length>this.maxPayload){
      this.close(1009,'Message too large');
      return false;
    }
    // A slow or stalled peer must not accumulate an unbounded outbound queue
    // when the host broadcasts frequent vehicle-state updates.
    if(this.socket.writableLength>this.maxPayload*8){
      this.socket.destroy();
      this.#closed();
      return false;
    }
    try{
      return this.socket.write(makeFrame(1,data));
    }catch(error){
      this.emit('error',error);
      this.#closed();
      return false;
    }
  }
  close(code = 1000, reason = '') {
    if (this.readyState !== OPEN) return;
    const msg = Buffer.from(String(reason));
    const body = Buffer.alloc(2 + Math.min(msg.length, 120));
    body.writeUInt16BE(code, 0);
    msg.copy(body, 2, 0, body.length - 2);
    try{
      if(!this.socket.destroyed&&this.socket.writable){
        this.socket.write(makeFrame(8,body));
        this.socket.end();
      }else{
        this.socket.destroy();
      }
    }catch{
      this.socket.destroy();
    }finally{
      this.#closed();
    }
  }
  #closed() { if (this.readyState === CLOSED) return; this.readyState = CLOSED; this.emit('close'); }
  #consume(chunk) {
    if (this.readyState !== OPEN) return;
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0], b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0, opcode = b0 & 0x0f, masked = (b1 & 0x80) !== 0;
      let length = b1 & 0x7f, offset = 2;
      if (length === 126) { if (this.buffer.length < 4) return; length = this.buffer.readUInt16BE(2); offset = 4; }
      else if (length === 127) { if (this.buffer.length < 10) return; const big = this.buffer.readBigUInt64BE(2); if (big > BigInt(this.maxPayload)) return this.close(1009, 'Message too large'); length = Number(big); offset = 10; }
      if (!masked) return this.close(1002, 'Client frames must be masked');
      if (length > this.maxPayload) return this.close(1009, 'Message too large');
      if (this.buffer.length < offset + 4 + length) return;
      const mask = this.buffer.subarray(offset, offset + 4); offset += 4;
      const payload = Buffer.from(this.buffer.subarray(offset, offset + length));
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      this.buffer = this.buffer.subarray(offset + length);
      if (opcode === 8) { if (this.readyState === OPEN) this.socket.write(makeFrame(8, payload)); this.socket.end(); this.#closed(); return; }
      if (opcode === 9) { this.socket.write(makeFrame(10, payload)); continue; }
      if (opcode === 10) continue;
      if (opcode === 1 && fin) { this.emit('message', payload); continue; }
      if (opcode === 2 || !fin || opcode === 0) return this.close(1003, 'Only complete text messages are supported');
      return this.close(1002, 'Unsupported frame');
    }
  }
}

export class WebSocketServer extends EventEmitter {
  constructor({ server, maxPayload = 16 * 1024 } = {}) {
    super(); this.maxPayload = maxPayload;
    server.on('upgrade', (req, socket, head) => {
      const key = req.headers['sec-websocket-key'];
      const upgrade = String(req.headers.upgrade || '').toLowerCase();
      if (!key || upgrade !== 'websocket') { socket.destroy(); return; }
      const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
      socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Accept: ${accept}`, '\r\n'].join('\r\n'));
      const peer = new Peer(socket, head, this.maxPayload);
      this.emit('connection', peer, req);
    });
  }
}
export const WebSocket = { OPEN, CLOSED };
