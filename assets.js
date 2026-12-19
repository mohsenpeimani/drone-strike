'use strict';
/* گرافیک رویه‌ای، صدا (WebAudio) و ذخیره‌سازی — بدون فایل خارجی */
const Store = {
  load(k, d) { try { const v = localStorage.getItem(k); return v ? Object.assign({}, d, JSON.parse(v)) : d; } catch (e) { return d; } },
  save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

const Sfx = (() => {
  let ac = null, noise = null;
  const api = { enabled: true };
  api.unlock = () => {
    if (!ac) {
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
  };
  const on = () => api.enabled && ac;
  function tone(f1, f2, dur, type, vol) {
    if (!on()) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur);
  }
  function burst(dur, vol, cutoff) {
    if (!on()) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(80, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t); s.stop(t + dur);
  }
  api.fire = () => { tone(520, 120, 0.18, 'sawtooth', 0.12); burst(0.15, 0.1, 2500); };
  api.boom = () => burst(0.7, 0.45, 900);
  api.hit = () => tone(180, 60, 0.15, 'square', 0.15);
  api.zap = () => tone(900, 700, 0.1, 'sawtooth', 0.04);
  api.empty = () => tone(140, 120, 0.08, 'square', 0.08);
  api.pick = () => { tone(500, 900, 0.12, 'triangle', 0.15); };
  api.win = () => { tone(440, 440, 0.15, 'triangle', 0.15); setTimeout(() => tone(660, 660, 0.25, 'triangle', 0.15), 160); };
  api.lose = () => tone(300, 50, 0.7, 'sawtooth', 0.15);
  return api;
})();

const Assets = (() => {
  function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

  function buildTerrain(M) {
    const c = document.createElement('canvas'); c.width = M.world.w; c.height = M.world.h;
    const g = c.getContext('2d'), r = rng(M.seed * 977);
    g.fillStyle = '#2c3126'; g.fillRect(0, 0, c.width, c.height);
    const cols = ['rgba(70,80,50,.16)', 'rgba(90,70,45,.14)', 'rgba(40,50,35,.18)', 'rgba(110,100,70,.10)'];
    for (let i = 0; i < 320; i++) {
      g.fillStyle = cols[i % 4]; g.beginPath();
      g.ellipse(r() * c.width, r() * c.height, 40 + r() * 140, 30 + r() * 90, r() * 3, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2;               // مزارع
    for (let i = 0; i < 26; i++) {
      const x = r() * c.width, y = r() * c.height, w = 90 + r() * 160, h = 60 + r() * 100;
      g.strokeRect(x, y, w, h); for (let k = 8; k < w; k += 16) { g.beginPath(); g.moveTo(x + k, y); g.lineTo(x + k, y + h); g.stroke(); }
    }
    (M.roads || []).forEach(p => {                                      // جاده‌ها
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = '#1c1e1a'; g.lineWidth = 50; path(g, p); g.stroke();
      g.strokeStyle = '#34372f'; g.lineWidth = 40; path(g, p); g.stroke();
      g.strokeStyle = 'rgba(200,190,120,.35)'; g.lineWidth = 2; g.setLineDash([18, 22]); path(g, p); g.stroke(); g.setLineDash([]);
    });
    for (let i = 0; i < 90; i++) {                                      // دهانهٔ انفجار
      const x = r() * c.width, y = r() * c.height, rr = 8 + r() * 26;
      const gr = g.createRadialGradient(x, y, 1, x, y, rr);
      gr.addColorStop(0, 'rgba(10,8,5,.75)'); gr.addColorStop(.7, 'rgba(25,20,14,.5)'); gr.addColorStop(1, 'rgba(25,20,14,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
    }
    M.obstacles.forEach(o => ruin(g, o, r));
    return c;
  }
  function path(g, p) { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); }
  function ruin(g, o, r) {
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(o.x + 8, o.y + 8, o.w, o.h);
    g.fillStyle = '#5b5a53'; g.fillRect(o.x, o.y, o.w, o.h);
    g.fillStyle = '#6d6b62'; g.fillRect(o.x + 4, o.y + 4, o.w - 8, o.h - 8);
    g.fillStyle = '#3f3e39'; g.fillRect(o.x + o.w * .5, o.y, o.w * .5, o.h * .45);
    for (let i = 0; i < 14; i++) { g.fillStyle = r() > .5 ? '#4a4943' : '#77746a'; g.fillRect(o.x - 6 + r() * (o.w + 6), o.y - 6 + r() * (o.h + 6), 5 + r() * 9, 4 + r() * 7); }
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 2; g.strokeRect(o.x, o.y, o.w, o.h);
  }

  function drawTarget(g, t, def, time) {
    g.save(); g.translate(t.x, t.y);
    if (t.dead) {                                                        // لاشه
      g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.ellipse(0, 0, def.r * 1.1, def.r * .9, 0, 0, 7); g.fill();
      g.fillStyle = '#1b1a18'; g.fillRect(-def.r * .6, -def.r * .45, def.r * 1.2, def.r * .9);
      g.restore(); return;
    }
    const f = t.flash > 0;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(4, 5, def.r, def.r * .8, 0, 0, 7); g.fill();
    switch (t.type) {
      case 'tank':
        g.rotate(t.dir || 0);
        g.fillStyle = f ? '#fff' : '#55603f'; g.fillRect(-24, -15, 48, 30);
        g.fillStyle = '#2b3022'; g.fillRect(-26, -18, 52, 6); g.fillRect(-26, 12, 52, 6);
        g.rotate((t.ang || 0) - (t.dir || 0)); g.fillStyle = f ? '#fff' : '#66724c'; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill();
        g.fillRect(0, -2.5, 30, 5); break;
      case 'truck':
        g.rotate(t.dir || 0);
        g.fillStyle = f ? '#fff' : '#6a6f57'; g.fillRect(-22, -11, 30, 22);
        g.fillStyle = f ? '#fff' : '#4b5240'; g.fillRect(8, -10, 14, 20);
        g.fillStyle = '#20241c'; g.fillRect(12, -8, 6, 16); g.fillRect(-20, -13, 8, 4); g.fillRect(-20, 9, 8, 4); g.fillRect(10, -13, 8, 4); g.fillRect(10, 9, 8, 4); break;
      case 'infantry':
        g.rotate(t.ang || 0); g.fillStyle = f ? '#fff' : '#4d5a3a'; g.beginPath(); g.ellipse(0, 0, 6, 8, 0, 0, 7); g.fill();
        g.fillStyle = '#2e3523'; g.beginPath(); g.arc(1, 0, 4.5, 0, 7); g.fill(); g.fillStyle = '#1d1f1a'; g.fillRect(2, 3, 15, 2.5); break;
      case 'saa':
        g.fillStyle = f ? '#fff' : '#3d3f38'; g.beginPath();
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; g.lineTo(Math.cos(a) * 30, Math.sin(a) * 30); } g.fill();
        g.strokeStyle = '#8a2b22'; g.lineWidth = 3; g.stroke(); g.rotate(t.ang || 0);
        g.fillStyle = f ? '#fff' : '#23251f'; g.fillRect(2, -12, 38, 6); g.fillRect(2, 6, 38, 6); g.fillRect(-14, -9, 16, 18);
        g.fillStyle = '#c0392b'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill(); break;
      case 'heli': {
        const dr = t.dir || 0;
        g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(16, 30, 30, 11, dr, 0, 7); g.fill();
        g.rotate(dr); g.fillStyle = f ? '#fff' : '#3e4739'; g.beginPath(); g.ellipse(0, 0, 26, 11, 0, 0, 7); g.fill();
        g.fillRect(-46, -2.5, 26, 5); g.fillRect(-50, -9, 4, 18);
        g.fillStyle = '#7aa5b0'; g.beginPath(); g.ellipse(14, 0, 9, 7, 0, 0, 7); g.fill();
        g.fillStyle = '#25291f'; g.fillRect(8, 11, 22, 3); g.fillRect(8, -14, 22, 3);
        g.rotate(time * 28); g.strokeStyle = 'rgba(210,215,200,.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-44, 0); g.lineTo(44, 0); g.moveTo(0, -44); g.lineTo(0, 44); g.stroke();
        g.fillStyle = 'rgba(210,215,200,.10)'; g.beginPath(); g.arc(0, 0, 44, 0, 7); g.fill(); break; }
      case 'bunker':
        g.fillStyle = f ? '#fff' : '#74726a'; g.beginPath();
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; g.lineTo(Math.cos(a) * 32, Math.sin(a) * 32); } g.fill();
        g.fillStyle = '#2a2925'; g.fillRect(-16, -5, 32, 10); g.strokeStyle = '#46453f'; g.lineWidth = 3; g.stroke(); break;
      case 'aa':
        g.fillStyle = f ? '#fff' : '#4d4f45'; g.beginPath(); g.arc(0, 0, 20, 0, 7); g.fill();
        g.rotate(t.ang || 0); g.fillStyle = f ? '#fff' : '#2c2e28'; g.fillRect(2, -9, 30, 5); g.fillRect(2, 4, 30, 5);
        g.fillStyle = '#8a2b22'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); break;
      case 'radar':
        g.fillStyle = f ? '#fff' : '#5f6258'; g.fillRect(-18, -18, 36, 36);
        g.rotate(time * 1.4); g.strokeStyle = f ? '#fff' : '#a9aca0'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 20, -1, 1); g.stroke();
        g.fillStyle = '#c9a227'; g.fillRect(-2, -2, 4, 4); break;
      case 'depot':
        for (let i = -1; i <= 1; i += 2) { g.fillStyle = f ? '#fff' : '#7b7f78'; g.beginPath(); g.arc(i * 14, 0, 15, 0, 7); g.fill();
          g.strokeStyle = '#3a3d38'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#a63b2c'; g.fillRect(i * 14 - 4, -3, 8, 6); } break;
    }
    g.restore();
    if (t.hp < t.max) {                                                  // نوار سلامت
      const w = Math.max(24, def.r * 2), x = t.x - w / 2, y = t.y - def.r - 14;
      g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x - 1, y - 1, w + 2, 7);
      g.fillStyle = '#d9382c'; g.fillRect(x, y, w * Math.max(0, t.hp / t.max), 5);
    }
  }

  function drawDrone(g, x, y, ang, time) {
    g.save(); g.translate(x + 14, y + 26); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(0, 0, 16, 11, 0, 0, 7); g.fill(); g.restore();
    g.save(); g.translate(x, y); g.rotate(ang);
    g.strokeStyle = '#1b1d19'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(-14, -14); g.lineTo(14, 14); g.moveTo(14, -14); g.lineTo(-14, 14); g.stroke();
    g.fillStyle = '#2d3128'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill();
    g.fillStyle = '#7ec850'; g.beginPath(); g.arc(5, 0, 3, 0, 7); g.fill();
    [[-14, -14], [14, -14], [-14, 14], [14, 14]].forEach((p, i) => {
      g.save(); g.translate(p[0], p[1]); g.rotate(time * 40 + i);
      g.strokeStyle = 'rgba(210,215,200,.75)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke();
      g.fillStyle = 'rgba(210,215,200,.12)'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); g.restore();
    });
    g.restore();
  }


  function drawThreat(g, e, time) {
    g.save(); g.translate(e.x + 10, e.y + 18); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 0, 9, 6, 0, 0, 7); g.fill(); g.restore();
    g.save(); g.translate(e.x, e.y); g.rotate(Math.atan2(e.vy, e.vx));
    g.strokeStyle = e.flash > 0 ? '#fff' : '#2a2a26'; g.lineWidth = 3; g.beginPath(); g.moveTo(-9, -9); g.lineTo(9, 9); g.moveTo(9, -9); g.lineTo(-9, 9); g.stroke();
    const gd = e.type === 'gdrone'; g.fillStyle = e.flash > 0 ? '#fff' : (gd ? '#3a4a5a' : '#6b3a2f'); g.beginPath(); g.arc(0, 0, gd ? 8 : 6, 0, 7); g.fill();
    g.fillStyle = gd ? '#ffb020' : (Math.sin(time * 14) > 0 ? '#ff3b2f' : '#802018'); g.beginPath(); g.arc(4, 0, 2.5, 0, 7); g.fill();
    [[-9, -9], [9, -9], [-9, 9], [9, 9]].forEach((p, i) => { g.save(); g.translate(p[0], p[1]); g.rotate(time * 45 + i);
      g.strokeStyle = 'rgba(210,215,200,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-6, 0); g.lineTo(6, 0); g.stroke(); g.restore(); });
    g.restore();
  }

  function drawBomber(g, x, y, ang, time) {
    g.save(); g.translate(x + 26, y + 40); g.rotate(ang); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 0, 44, 10, 0, 0, 7); g.fill(); g.restore();
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = '#4a5244'; g.beginPath(); g.ellipse(0, 0, 44, 8, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(8, -3); g.lineTo(-14, -52); g.lineTo(-24, -52); g.lineTo(-14, -3); g.fill();
    g.beginPath(); g.moveTo(8, 3); g.lineTo(-14, 52); g.lineTo(-24, 52); g.lineTo(-14, 3); g.fill();
    g.fillRect(-46, -14, 10, 3); g.fillRect(-46, 11, 10, 3); g.fillStyle = '#2d3128'; g.fillRect(-38, -4, 12, 8);
    [-24, 24].forEach(yy => { g.fillStyle = '#2d3128'; g.fillRect(-12, yy - 4, 18, 8); g.save(); g.translate(8, yy); g.rotate(time * 50); g.strokeStyle = 'rgba(210,215,200,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -9); g.lineTo(0, 9); g.stroke(); g.restore(); });
    g.fillStyle = '#7aa5b0'; g.beginPath(); g.ellipse(30, 0, 8, 4, 0, 0, 7); g.fill();
    g.restore();
  }
  function drawCommando(g, a, time) {
    g.save(); g.translate(a.x, a.y);
    if (a.land > 0) { g.fillStyle = 'rgba(230,230,210,.8)'; g.beginPath(); g.arc(0, -22 * a.land, 14, Math.PI, 0); g.fill(); g.strokeStyle = 'rgba(230,230,210,.6)'; g.beginPath(); g.moveTo(-14, -22 * a.land); g.lineTo(0, 0); g.lineTo(14, -22 * a.land); g.stroke(); }
    g.rotate(a.ang || 0); g.fillStyle = '#3d7a9a'; g.beginPath(); g.ellipse(0, 0, 5.5, 7.5, 0, 0, 7); g.fill();
    g.fillStyle = '#1f4a63'; g.beginPath(); g.arc(1, 0, 4, 0, 7); g.fill(); g.fillStyle = '#111'; g.fillRect(2, 3, 12, 2.5);
    if (a.plant) { g.fillStyle = Math.sin(time * 18) > 0 ? '#ff3b2f' : '#802018'; g.fillRect(9, -2, 4, 4); }
    g.restore();
  }
  return { buildTerrain, drawTarget, drawDrone, drawThreat, drawBomber, drawCommando };
})();
