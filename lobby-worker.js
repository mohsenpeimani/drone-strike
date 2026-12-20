// Cloudflare Worker + Durable Object برای لابی DRONE STRIKE
import { LobbyCore } from './lobby-core.mjs';

export class Lobby {
  constructor(state, env) { this.core = new LobbyCore(); }
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Drone Strike lobby: WebSocket expected', { status: 426 });
    const pair = new WebSocketPair(), client = pair[0], server = pair[1];
    server.accept();
    const c = this.core.connect(o => { try { server.send(JSON.stringify(o)); } catch (e) {} });
    server.addEventListener('message', e => this.core.message(c, typeof e.data === 'string' ? e.data : ''));
    const end = () => this.core.close(c);
    server.addEventListener('close', end); server.addEventListener('error', end);
    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws') return env.LOBBY.get(env.LOBBY.idFromName('main')).fetch(request);
    return new Response('Drone Strike lobby OK', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
};
