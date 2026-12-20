/* منطق لابی و تیم‌سازی DRONE STRIKE — مستقل از بستر (هم در Cloudflare Worker و هم در Node اجرا می‌شود) */
export const MAX_ONLINE = 3;      // حداکثر بازیکن آنلاین هم‌زمان
export const PARTY_MAX = 2;       // اندازهٔ تیم (میزبان + هم‌رزم)
const NAME_RE = /^[\p{L}\p{N}_\- ]{2,16}$/u;

export class LobbyCore {
  constructor() { this.clients = new Map(); this.n = 1; }
  connect(send) { const c = { id: 'p' + this.n++, name: null, send, party: null, invites: new Set(), last: Date.now(), closed: false }; this.clients.set(c.id, c); return c; }
  named() { return [...this.clients.values()].filter(c => c.name); }
  list() { return this.named().map(c => ({ id: c.id, name: c.name, party: c.party ? c.party.host : null })); }
  broadcastPlayers() { const l = this.list(); this.named().forEach(c => c.send({ t: 'players', list: l })); }
  info(p) { return { host: p.host, members: [...p.members].map(id => ({ id, name: this.clients.get(id) ? this.clients.get(id).name : '' })) }; }
  sendParty(p) { const i = this.info(p); p.members.forEach(id => { const x = this.clients.get(id); if (x) x.send({ t: 'party', party: i }); }); }

  message(c, raw) {
    if (c.closed || typeof raw !== 'string' || raw.length > 262144) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    c.last = Date.now();
    if (m.t === 'ping') return c.send({ t: 'pong' });
    if (m.t === 'hello') {
      if (c.name) return;
      const name = String(m.name || '').trim().replace(/\s+/g, ' ');
      if (!NAME_RE.test(name)) return c.send({ t: 'err', code: 'bad_name' });
      if (this.named().some(x => x.name.toLowerCase() === name.toLowerCase())) return c.send({ t: 'err', code: 'name_taken' });
      if (this.named().length >= MAX_ONLINE) return c.send({ t: 'err', code: 'full' });
      c.name = name; c.send({ t: 'welcome', id: c.id, name, max: MAX_ONLINE, players: this.list() }); return this.broadcastPlayers();
    }
    if (!c.name) return;
    const other = m.to ? this.clients.get(m.to) : null;
    switch (m.t) {
      case 'invite': {
        if (!other || !other.name || other === c || other.party) return c.send({ t: 'err', code: 'cannot_invite' });
        if (c.party && (c.party.host !== c.id || c.party.members.size >= PARTY_MAX)) return c.send({ t: 'err', code: 'cannot_invite' });
        other.invites.add(c.id); other.send({ t: 'invited', from: c.id, name: c.name }); return c.send({ t: 'info', code: 'invite_sent', to: other.id });
      }
      case 'accept': {
        if (!other || !c.invites.has(other.id) || c.party) return c.send({ t: 'err', code: 'invite_expired' });
        if (other.party && (other.party.host !== other.id || other.party.members.size >= PARTY_MAX)) return c.send({ t: 'err', code: 'invite_expired' });
        c.invites.clear(); const p = other.party || { host: other.id, members: new Set([other.id]) };
        p.members.add(c.id); other.party = p; c.party = p; this.sendParty(p); return this.broadcastPlayers();
      }
      case 'decline': { c.invites.delete(m.to); if (other) other.send({ t: 'declined', from: c.id, name: c.name, reason: String(m.reason || 'declined').slice(0, 20) }); return; }
      case 'leave': return this.leaveParty(c, 'left');
      case 'relay': {
        const p = c.party; if (!p) return;
        const out = { t: 'relay', from: c.id, d: m.d };
        if (m.to === '*') p.members.forEach(id => { if (id !== c.id) { const x = this.clients.get(id); if (x) x.send(out); } });
        else if (other && p.members.has(other.id)) other.send(out);
      }
    }
  }
  leaveParty(c, reason) {
    const p = c.party; if (!p) return; c.party = null; p.members.delete(c.id);
    c.send({ t: 'party', party: null, reason });
    if (p.host === c.id || p.members.size < 2) {                       // با رفتن میزبان یا نبودن حداقل دو نفر، تیم منحل می‌شود
      p.members.forEach(id => { const x = this.clients.get(id); if (x) { x.party = null; x.send({ t: 'party', party: null, reason: p.host === c.id ? 'host_left' : 'mate_left' }); } });
      p.members.clear();
    } else this.sendParty(p);
    this.broadcastPlayers();
  }
  close(c) {
    if (c.closed) return; c.closed = true; this.leaveParty(c, 'disconnect'); this.clients.delete(c.id);
    this.clients.forEach(x => x.invites.delete(c.id)); this.broadcastPlayers();
  }
  sweep(now = Date.now(), maxIdle = 60000) { this.clients.forEach(c => { if (now - c.last > maxIdle) this.close(c); }); }
}
