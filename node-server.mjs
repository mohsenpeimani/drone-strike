// سرور لابی بدون وابستگی برای اجرا روی هر سرور Node (نسخهٔ ۱۸ به بالا): node node-server.mjs
import http from 'node:http';
import crypto from 'node:crypto';
import { LobbyCore } from './core.mjs';

const PORT = process.env.PORT || 8787, core = new LobbyCore();
const server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Drone Strike lobby OK'); });

function frame(op, payload) {
  const len = payload.length; let h;
  if (len < 126) h = Buffer.from([0x80 | op, len]);
  else if (len < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(len, 2); }
  else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([h, payload]);
}
function parse(buf) {
  if (buf.length < 2) return null;
  const fin = !!(buf[0] & 0x80), op = buf[0] & 0x0f, masked = !!(buf[1] & 0x80); let len = buf[1] & 0x7f, off = 2;
  if (len === 126) { if (buf.length < 4) return null; len = buf.readUInt16BE(2); off = 4; }
  else if (len === 127) { if (buf.length < 10) return null; len = Number(buf.readBigUInt64BE(2)); off = 10; }
  if (len > 1048576) return { bad: true };
  const need = off + (masked ? 4 : 0) + len; if (buf.length < need) return null;
  let payload = buf.subarray(off + (masked ? 4 : 0), need);
  if (masked) { const m = buf.subarray(off, off + 4); payload = Buffer.from(payload.map((b, i) => b ^ m[i % 4])); }
  return { fin, op, payload, size: need };
}

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key']; if (!key) return socket.destroy();
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);
  const c = core.connect(o => { if (!socket.destroyed) socket.write(frame(1, Buffer.from(JSON.stringify(o)))); });
  let buf = Buffer.alloc(0), frag = [];
  const end = () => { core.close(c); socket.destroy(); };
  socket.on('data', d => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      const f = parse(buf); if (!f) break; if (f.bad) return end(); buf = buf.subarray(f.size);
      if (f.op === 8) { socket.write(frame(8, Buffer.alloc(0))); return end(); }
      if (f.op === 9) { socket.write(frame(10, f.payload)); continue; }
      if (f.op === 1 || f.op === 0) { frag.push(f.payload); if (f.fin) { core.message(c, Buffer.concat(frag).toString('utf8')); frag = []; } }
    }
  });
  socket.on('close', end); socket.on('error', end);
});
setInterval(() => core.sweep(), 30000).unref();
server.listen(PORT, () => console.log('Drone Strike lobby on :' + PORT));
