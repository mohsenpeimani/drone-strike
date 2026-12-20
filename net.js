'use strict';
/* لایهٔ شبکه و لابی بازی آنلاین: اتصال WebSocket به سرور لابی، فهرست بازیکنان، دعوت و تیم */
const Net = (() => {
  const api = { on: false, status: 'off', err: '', id: null, name: '', players: [], party: null, handlers: {} };
  let ws = null, pingT = null;
  const emit = (k, ...a) => { if (api.handlers[k]) api.handlers[k](...a); };
  const ERR = { bad_name: 'نام باید ۲ تا ۱۶ حرف/عدد باشد.', name_taken: 'این نام کاربری در حال استفاده است.', full: 'ظرفیت بازیکنان آنلاین (۳ نفر) پر است.', cannot_invite: 'امکان دعوت این بازیکن نیست.', invite_expired: 'دعوت منقضی شده است.' };

  api.normalizeUrl = u => {
    u = (u || '').trim(); if (!u) return '';
    if (/^https?:\/\//i.test(u)) u = u.replace(/^http/i, 'ws');
    if (!/^wss?:\/\//i.test(u)) u = 'wss://' + u;
    try { const x = new URL(u); if (x.pathname === '/' || x.pathname === '') x.pathname = '/ws'; return x.toString(); } catch (e) { return ''; }
  };
  api.validName = n => /^[\p{L}\p{N}_\- ]{2,16}$/u.test((n || '').trim());
  api.role = () => (api.party ? (api.party.host === api.id ? 'host' : 'guest') : 'solo');
  api.mates = () => (api.party ? api.party.members.filter(m => m.id !== api.id) : []);
  api.send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  api.relay = (to, d) => api.send({ t: 'relay', to, d });
  api.invite = id => api.send({ t: 'invite', to: id });
  api.accept = id => api.send({ t: 'accept', to: id });
  api.decline = (id, reason) => api.send({ t: 'decline', to: id, reason });
  api.leave = () => api.send({ t: 'leave' });

  api.connect = (url, name) => {
    api.disconnect(true); api.name = (name || '').trim().replace(/\s+/g, ' '); api.err = '';
    const u = api.normalizeUrl(url);
    if (!u) { api.status = 'error'; api.err = 'آدرس سرور معتبر نیست.'; emit('change'); return; }
    api.on = true; api.status = 'connecting'; emit('change');
    try { ws = new WebSocket(u); } catch (e) { api.on = false; api.status = 'error'; api.err = 'اتصال ممکن نشد.'; emit('change'); return; }
    const mine = ws;
    ws.onopen = () => { api.send({ t: 'hello', name: api.name }); pingT = setInterval(() => api.send({ t: 'ping' }), 15000); };
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      switch (m.t) {
        case 'welcome': api.id = m.id; api.players = m.players; api.status = 'online'; api.err = ''; emit('change'); break;
        case 'players': api.players = m.list; emit('change'); break;
        case 'party': { const prev = api.party; api.party = m.party; emit('party', prev, m.party, m.reason); emit('change'); break; }
        case 'invited': emit('invited', m.from, m.name); break;
        case 'declined': emit('declined', m.name, m.reason); break;
        case 'info': emit('info', m.code); break;
        case 'relay': emit('relay', m.from, m.d); break;
        case 'err': {
          api.err = ERR[m.code] || m.code;
          if (m.code === 'bad_name' || m.code === 'name_taken' || m.code === 'full') { api.disconnect(); api.status = 'error'; api.on = false; }
          emit('change'); break;
        }
      }
    };
    ws.onclose = () => {
      if (ws !== mine) return; clearInterval(pingT); ws = null;
      const wasOnline = api.status === 'online' || api.status === 'connecting'; const hadParty = !!api.party;
      api.party = null; api.players = []; api.id = null; api.on = false;
      if (wasOnline && !api.err) { api.status = 'error'; api.err = 'ارتباط با سرور قطع شد.'; } else if (api.status !== 'error') api.status = 'off';
      if (hadParty) emit('party', { host: '?', members: [] }, null, 'disconnect');
      emit('change');
    };
    ws.onerror = () => { if (ws === mine && api.status === 'connecting') { api.err = 'اتصال به سرور برقرار نشد.'; } };
  };
  api.disconnect = silent => {
    clearInterval(pingT); const w = ws; ws = null;
    if (w) { w.onclose = null; try { w.close(); } catch (e) {} }
    const hadParty = !!api.party; api.party = null; api.players = []; api.id = null; api.on = false;
    if (!silent) { api.status = 'off'; if (hadParty) emit('party', { host: '?', members: [] }, null, 'disconnect'); emit('change'); }
  };
  return api;
})();
