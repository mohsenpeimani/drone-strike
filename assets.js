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
  api.snipe = () => { tone(1500, 260, 0.14, 'square', 0.07); burst(0.12, 0.08, 4000); };
  api.rocket = () => { tone(280, 950, 0.28, 'sawtooth', 0.05); burst(0.22, 0.06, 3200); };
  api.empty = () => tone(140, 120, 0.08, 'square', 0.08);
  api.pick = () => { tone(500, 900, 0.12, 'triangle', 0.15); };
  api.win = () => { tone(440, 440, 0.15, 'triangle', 0.15); setTimeout(() => tone(660, 660, 0.25, 'triangle', 0.15), 160); };
  api.lose = () => tone(300, 50, 0.7, 'sawtooth', 0.15);
  return api;
})();

const Assets = (() => {
  function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

  const RP = { // رنگ جاده‌ها
    desert: ['#6e5d38', '#8c7a4e'], mountain: ['#2a2824', '#3d3a34'], forest: ['#2a251c', '#3c3429'], def: ['#1c1e1a', '#34372f']
  };
  function paint(g, r, kind, W, H, x0, x1) {
    const aw = (x1 - x0) / W, ex = x0 ? 40 : 0, bw = x1 - x0 + ex + 40;
    const base = { land: '#5a6a3c', desert: '#b39a63', mountain: '#4a4a43', forest: '#243a1c', urban: '#2e3033' }[kind];
    g.fillStyle = base; g.fillRect(x0 - ex, 0, bw, H);
    const ell = (col, n, rx, ry) => { for (let i = 0; i < n * aw; i++) { g.fillStyle = col; g.beginPath(); g.ellipse(x0 + r() * (x1 - x0), r() * H, rx[0] + r() * rx[1], ry[0] + r() * ry[1], r() * 3, 0, 7); g.fill(); } };
    if (kind === 'urban') {
      const cw = 260, ch = 210, st = 64, roofs = ['#6f6a64', '#7a756d', '#5c6166', '#8a8378', '#4f5459', '#6a5f58'];
      for (let cy = 0; cy < H; cy += ch) for (let cx = x0 - (x0 % cw); cx < x1; cx += cw) {
        const bx = cx + st / 2, by = cy + st / 2, bw = cw - st, bh = ch - st;
        g.fillStyle = '#585a5d'; g.fillRect(bx - 6, by - 6, bw + 12, bh + 12);
        if (r() < 0.14) { g.fillStyle = '#3d5a35'; g.fillRect(bx, by, bw, bh); for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(25,55,25,.9)'; g.beginPath(); g.arc(bx + 12 + r() * (bw - 24), by + 12 + r() * (bh - 24), 7 + r() * 6, 0, 7); g.fill(); } continue; }
        const n = 2 + ((r() * 3) | 0), cwid = bw / n;
        for (let i = 0; i < n; i++) {
          const w = cwid - 8, h = bh * (0.55 + r() * 0.4), x = bx + i * cwid + 4, y = by + (bh - h) * r();
          g.fillStyle = 'rgba(0,0,0,.38)'; g.fillRect(x + 9, y + 11, w, h);
          g.fillStyle = roofs[(r() * roofs.length) | 0]; g.fillRect(x, y, w, h);
          g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + 5, y + 5, w - 10, h - 10);
          for (let k = 0; k < 3; k++) { g.fillStyle = 'rgba(190,190,185,.55)'; g.fillRect(x + 10 + r() * (w - 34), y + 10 + r() * (h - 28), 12, 9); }
          g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
        }
      }
      g.strokeStyle = 'rgba(210,200,120,.35)'; g.lineWidth = 3; g.setLineDash([22, 26]);
      for (let cy = 0; cy <= H; cy += ch) { g.beginPath(); g.moveTo(x0, cy); g.lineTo(x1, cy); g.stroke(); }
      for (let cx = x0 - (x0 % cw); cx <= x1; cx += cw) { g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, H); g.stroke(); }
      g.setLineDash([]);
    }
    if (kind === 'land') {
      ell('rgba(70,85,45,.18)', 260, [40, 140], [30, 90]); ell('rgba(95,80,50,.14)', 120, [40, 120], [30, 80]);
      g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 2;
      for (let i = 0; i < 22 * aw; i++) { const x = x0 + r() * (x1 - x0), y = r() * H, w = 90 + r() * 160, h = 60 + r() * 100; g.strokeRect(x, y, w, h); for (let k = 8; k < w; k += 16) { g.beginPath(); g.moveTo(x + k, y); g.lineTo(x + k, y + h); g.stroke(); } }
    } else if (kind === 'desert') {
      ell('rgba(204,172,115,.35)', 200, [80, 220], [30, 80]); ell('rgba(140,112,64,.28)', 160, [80, 200], [25, 60]);
      for (let i = 0; i < 700 * aw; i++) { g.fillStyle = 'rgba(80,62,38,.5)'; g.beginPath(); g.arc(x0 + r() * (x1 - x0), r() * H, 1.5 + r() * 3, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(120,96,56,.18)'; g.lineWidth = 2;
      for (let i = 0; i < 160 * aw; i++) { const x = x0 + r() * (x1 - x0), y = r() * H; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 40, y - 12, x + 90, y); g.stroke(); }
    } else if (kind === 'mountain') {
      ell('rgba(95,92,82,.3)', 220, [60, 200], [40, 120]); ell('rgba(32,32,28,.3)', 160, [50, 160], [30, 100]);
      for (let i = 0; i < 80 * aw; i++) { const x = x0 + r() * (x1 - x0), y = r() * H, a = r() * 3;
        g.strokeStyle = i % 2 ? 'rgba(25,25,22,.35)' : 'rgba(150,148,135,.25)'; g.lineWidth = 6 + r() * 22; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 120, y + Math.sin(a) * 60, x + Math.cos(a) * 240, y + Math.sin(a) * 40); g.stroke(); }
      ell('rgba(236,240,244,.45)', 60, [30, 90], [20, 50]);
      for (let i = 0; i < 260 * aw; i++) { g.fillStyle = 'rgba(30,52,30,.8)'; g.beginPath(); g.arc(x0 + r() * (x1 - x0), r() * H, 4 + r() * 5, 0, 7); g.fill(); }
    } else if (kind === 'forest') {
      ell('rgba(48,76,36,.35)', 220, [50, 170], [40, 120]); ell('rgba(14,26,10,.4)', 160, [50, 150], [40, 100]);
      const greens = ['#1c3014', '#2a4a1f', '#35592a', '#1f3a17'], n = Math.round(W * H / 1100 * aw);
      for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), y = r() * H, rad = 7 + r() * 9;
        g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(x + 3, y + 4, rad, 0, 7); g.fill();
        g.fillStyle = greens[(r() * 4) | 0]; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
        g.fillStyle = 'rgba(160,210,110,.18)'; g.beginPath(); g.arc(x - rad * .3, y - rad * .3, rad * .45, 0, 7); g.fill(); }
    }
  }
  function caveTerrain(M) {                                                 // ظاهر غار: سنگ یکدست + تالارها و دالان‌ها
    const cv = document.createElement('canvas'); cv.width = M.world.w; cv.height = M.world.h; const g = cv.getContext('2d');
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const blob = (x, y, R, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 11; i++) { const an = i / 11 * 6.283, d = R * (0.75 + r() * 0.45); g.lineTo(x + Math.cos(an) * d, y + Math.sin(an) * d); } g.fill(); };
    g.fillStyle = '#1b1512'; g.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 1400; i++) blob(r() * cv.width, r() * cv.height, 14 + r() * 40, ['#241c17', '#120e0c', '#2e231b'][i % 3]);
    const pts = [M.start, ...M.pickups, ...M.targets].sort((p, q) => p.x - q.x);
    const tunnels = M.tunnels || pts.slice(1).map((p, i) => [pts[i], p]);
    M.targets.forEach(t => { if (t.path) t.path.slice(1).forEach((p, i) => tunnels.push([{ x: t.path[i][0], y: t.path[i][1] }, { x: p[0], y: p[1] }])); });
    g.lineCap = 'round';
    [[M.tunnels ? 276 : 250, '#8a6a48'], [M.tunnels ? 250 : 210, '#4a3a2c']].forEach(([w, col]) => {
      g.strokeStyle = col; g.lineWidth = w; tunnels.forEach(([p, q]) => { g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); });
      if (!M.tunnels) pts.forEach(p => blob(p.x, p.y, w * 0.7, col)); });
    for (let i = 0; i < 2500; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.25)' : 'rgba(190,160,120,.16)'; g.fillRect(r() * cv.width, r() * cv.height, 3 + r() * 6, 3 + r() * 5); }
    M.obstacles.forEach(o => { const n = Math.ceil(Math.max(o.w, o.h) / 40);
      for (let i = 0; i < n * 3; i++) blob(o.x + r() * o.w, o.y + r() * o.h, 22 + r() * 14, i % 3 ? '#2a201a' : '#7a6048'); });
    return cv;
  }
  function buildTerrain(M, biome) {
    if (M.cave) return caveTerrain(M);
    if (M.sea) { const cv = document.createElement('canvas'); cv.width = M.world.w; cv.height = M.world.h; const g = cv.getContext('2d'); g.fillStyle = '#0f3a52'; g.fillRect(0, 0, cv.width, cv.height);
      for (let i = 0; i < 2000; i++) { g.fillStyle = ['rgba(40,110,130,.4)', 'rgba(5,25,40,.45)', 'rgba(150,140,100,.25)'][i % 3]; g.beginPath(); g.ellipse((i * 997) % cv.width, (i * 613) % cv.height, 6 + i % 45, 4 + i % 14, i % 6, 0, 7); g.fill(); }
      return cv; }
    if (M.ice) { const cv = document.createElement('canvas'); cv.width = M.world.w; cv.height = M.world.h; const g = cv.getContext('2d'); g.fillStyle = '#b9c8d6'; g.fillRect(0, 0, cv.width, cv.height);
      for (let i = 0; i < 2600; i++) { g.fillStyle = ['rgba(255,255,255,.5)', 'rgba(110,140,170,.25)', 'rgba(225,235,245,.6)'][i % 3]; g.beginPath(); g.ellipse((i * 997) % cv.width, (i * 613) % cv.height, 8 + i % 50, 3 + i % 11, 0.2, 0, 7); g.fill(); }
      M.wrecks.forEach(w => { g.fillStyle = '#2b2624'; g.fillRect(w.x - 28, w.y - 14, 56, 28); g.fillRect(w.x - 6, w.y - 34, 12, 68); }); return cv; }
    biome = biome || 'sea';
    const c = document.createElement('canvas'); c.width = M.world.w; c.height = M.world.h;
    const g = c.getContext('2d'), r = rng(M.seed * 977), W = c.width, H = c.height;
    const bands = biome === 'mixed' ? [['forest', 0, W * 0.34], ['desert', W * 0.34, W * 0.67], ['mountain', W * 0.67, W]] : [[biome === 'sea' ? 'land' : biome, 0, W]];
    bands.forEach(b => { g.save(); g.beginPath(); g.rect(b[1] - (b[1] ? 40 : 0), 0, b[2] - b[1] + (b[1] ? 40 : 0) + 40, H); g.clip(); paint(g, r, b[0], W, H, b[1], b[2]); g.restore(); });
    const rp = RP[biome] || RP.def;
    (M.roads || []).forEach(p => {
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = rp[0]; g.lineWidth = 50; path(g, p); g.stroke();
      g.strokeStyle = rp[1]; g.lineWidth = 40; path(g, p); g.stroke();
      g.strokeStyle = 'rgba(200,190,120,.30)'; g.lineWidth = 2; g.setLineDash([18, 22]); path(g, p); g.stroke(); g.setLineDash([]);
    });
    if (biome === 'sea') {
      const cy = x => coastY(M.world, x);
      g.lineJoin = 'round'; g.strokeStyle = 'rgba(205,190,140,.85)'; g.lineWidth = 46; g.beginPath(); for (let x = 0; x <= W; x += 30) { x ? g.lineTo(x, cy(x)) : g.moveTo(x, cy(x)); } g.stroke();
      const gr = g.createLinearGradient(0, H * 0.6, 0, H); gr.addColorStop(0, '#2a6f9a'); gr.addColorStop(1, '#0c2f4f');
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 30) g.lineTo(x, cy(x)); g.lineTo(W, H); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(190,225,245,.22)'; g.lineWidth = 2;
      for (let i = 0; i < 420; i++) { const x = r() * W, y = cy(x) + 30 + r() * (H - cy(x) - 30); if (y > H) continue; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14, y - 6, x + 30, y); g.stroke(); }
    }
    for (let i = 0; i < 90; i++) {
      const x = r() * W, y = r() * H, rr = 8 + r() * 26; if (biome === 'sea' && y > coastY(M.world, x) - 20) continue;
      const gr = g.createRadialGradient(x, y, 1, x, y, rr);
      gr.addColorStop(0, 'rgba(10,8,5,.7)'); gr.addColorStop(.7, 'rgba(25,20,14,.45)'); gr.addColorStop(1, 'rgba(25,20,14,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
    }
    M.obstacles.forEach(o => (biome === 'urban' ? building(g, o, r) : ruin(g, o, r)));
    return c;
  }
  function building(g, o, r) {
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(o.x + 14, o.y + 16, o.w, o.h);
    g.fillStyle = '#464b50'; g.fillRect(o.x, o.y, o.w, o.h); g.fillStyle = '#5b6168'; g.fillRect(o.x + 5, o.y + 5, o.w - 10, o.h - 10);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(o.x + o.w * 0.35, o.y + 5, o.w * 0.3, o.h - 10);
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(200,205,205,.6)'; g.fillRect(o.x + 10 + r() * (o.w - 34), o.y + 10 + r() * (o.h - 28), 14, 10); }
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 3; g.strokeRect(o.x, o.y, o.w, o.h);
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
      case 'adradar':
        g.fillStyle = f ? '#fff' : '#4f5348'; g.fillRect(-26, -26, 52, 52); g.fillStyle = '#2b2d27'; g.fillRect(-19, -19, 38, 38);
        g.rotate(time * 1.1); g.strokeStyle = f ? '#fff' : '#e6c040'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 27, -1.1, 1.1); g.stroke();
        g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(27, 0); g.stroke(); g.fillStyle = '#c0392b'; g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill(); break;
      case 'boat':
        g.rotate(t.dir || 0); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(-14, -6); g.lineTo(-40, -2); g.lineTo(-40, 2); g.lineTo(-14, 6); g.fill();
        g.fillStyle = f ? '#fff' : '#5c6470'; g.beginPath(); g.moveTo(-16, -8); g.lineTo(14, -8); g.lineTo(23, 0); g.lineTo(14, 8); g.lineTo(-16, 8); g.closePath(); g.fill();
        g.fillStyle = '#2f343b'; g.fillRect(-5, -4, 10, 8); g.rotate((t.ang || 0) - (t.dir || 0)); g.fillStyle = '#20242a'; g.fillRect(0, -1.5, 15, 3); break;
      case 'ship':
        g.rotate(t.dir || 0); g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(-40, -12); g.lineTo(-90, -4); g.lineTo(-90, 4); g.lineTo(-40, 12); g.fill();
        g.fillStyle = f ? '#fff' : '#59616b'; g.beginPath(); g.moveTo(-44, -14); g.lineTo(30, -14); g.lineTo(52, 0); g.lineTo(30, 14); g.lineTo(-44, 14); g.closePath(); g.fill();
        g.fillStyle = '#3a4048'; g.fillRect(-20, -9, 30, 18); g.fillStyle = '#7d858f'; g.fillRect(-12, -5, 14, 10); g.fillStyle = '#c0392b'; g.fillRect(-36, -3, 8, 6);
        g.rotate((t.ang || 0) - (t.dir || 0)); g.fillStyle = '#23272d'; g.beginPath(); g.arc(24, 0, 7, 0, 7); g.fill(); g.fillRect(24, -2, 22, 4); break;
      case 'sniper':
        g.rotate(t.ang || 0); g.fillStyle = f ? '#fff' : '#3f4a33'; g.beginPath(); g.ellipse(0, 0, 7, 9, 0, 0, 7); g.fill();
        g.fillStyle = '#2a3322'; g.beginPath(); g.arc(1, 0, 4.5, 0, 7); g.fill(); g.fillStyle = '#15170f'; g.fillRect(2, 2, 28, 2.2); g.fillStyle = '#c0392b'; g.fillRect(8, -2, 5, 2); break;
      case 'shieldgen':
        g.fillStyle = f ? '#fff' : '#3a4048'; g.beginPath(); for (let i = 0; i < 6; i++) { const q = i * Math.PI / 3; g.lineTo(Math.cos(q) * 27, Math.sin(q) * 27); } g.fill();
        g.fillStyle = '#1f242a'; g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill();
        g.fillStyle = 'rgba(95,168,255,' + (0.7 + 0.3 * Math.sin(time * 6)) + ')'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill();
        g.strokeStyle = 'rgba(95,168,255,.55)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 31 + Math.sin(time * 4) * 3, 0, 7); g.stroke(); break;
      case 'commander': {
        const dr = t.dir || 0; g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(26, 54, 62, 22, dr, 0, 7); g.fill();
        g.rotate(dr); g.scale(1.9, 1.9);
        g.fillStyle = f ? '#fff' : '#4a2f31'; g.beginPath(); g.ellipse(0, 0, 26, 11, 0, 0, 7); g.fill();
        g.fillRect(-46, -2.5, 26, 5); g.fillRect(-50, -9, 4, 18); g.fillStyle = f ? '#fff' : '#2a1a1c'; g.fillRect(-8, -19, 14, 38);
        g.fillStyle = '#7aa5b0'; g.beginPath(); g.ellipse(14, 0, 9, 7, 0, 0, 7); g.fill(); g.fillStyle = '#8a2b22'; g.fillRect(-4, -17, 9, 4); g.fillRect(-4, 13, 9, 4);
        if (t.shield) { g.fillStyle = 'rgba(95,168,255,.13)'; g.beginPath(); g.arc(0, 0, 36, 0, 7); g.fill(); g.strokeStyle = 'rgba(95,168,255,' + (0.55 + 0.25 * Math.sin(time * 5)) + ')'; g.lineWidth = 1.6; g.stroke(); }
        g.rotate(time * 24 - dr); g.strokeStyle = 'rgba(210,215,200,.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-46, 0); g.lineTo(46, 0); g.moveTo(0, -46); g.lineTo(0, 46); g.stroke();
        g.fillStyle = 'rgba(210,215,200,.09)'; g.beginPath(); g.arc(0, 0, 46, 0, 7); g.fill(); break; }
      case 'jammer':
        g.fillStyle = f ? '#fff' : '#3a3f46'; g.fillRect(-18, -18, 36, 36); g.fillStyle = '#23272d'; g.fillRect(-12, -12, 24, 24);
        g.strokeStyle = f ? '#fff' : '#d9a627'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -30); g.stroke();
        for (let i = 0; i < 3; i++) { g.strokeStyle = 'rgba(255,190,60,' + (0.55 - i * 0.15) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(0, -30, 8 + ((time * 14 + i * 9) % 28), -2.4, -0.7); g.stroke(); }
        g.fillStyle = '#c0392b'; g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill(); break;
      case 'satstation':
        g.fillStyle = f ? '#fff' : '#4a5058'; g.beginPath(); g.arc(0, 0, 27, 0, 7); g.fill(); g.fillStyle = '#2b3036'; g.beginPath(); g.arc(0, 0, 21, 0, 7); g.fill();
        g.rotate(time * 0.5); g.fillStyle = f ? '#fff' : '#c9d2d9'; g.beginPath(); g.ellipse(0, -6, 18, 9, 0, 0, 7); g.fill();
        g.strokeStyle = '#d8e2ea'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -6); g.lineTo(0, -24); g.stroke(); g.fillStyle = '#5fa8ff'; g.beginPath(); g.arc(0, -24, 3, 0, 7); g.fill(); break;
      case 'node': case 'aicore': {
        const q = t.type === 'node' ? 1 : 1.7; g.scale(q, q); g.fillStyle = f ? '#fff' : '#2a2740'; g.fillRect(-22, -22, 44, 44);
        g.strokeStyle = '#5fffe0'; g.lineWidth = 2; g.strokeRect(-14, -14, 28, 28); g.fillStyle = t.type === 'node' ? '#5fffe0' : '#ff3b6b'; g.beginPath(); g.arc(0, 0, 7 + Math.sin(time * 5) * 2, 0, 7); g.fill(); break; }
      case 'clone':
        g.rotate(t.dir || 0); g.strokeStyle = f ? '#fff' : '#ff3b6b'; g.lineWidth = 5; g.beginPath(); g.moveTo(-18, -18); g.lineTo(18, 18); g.moveTo(-18, 18); g.lineTo(18, -18); g.stroke();
        g.lineWidth = 2; [[-18, -18], [18, 18], [-18, 18], [18, -18]].forEach(p => { g.beginPath(); g.arc(p[0], p[1], 11, 0, 7); g.stroke(); });
        g.fillStyle = '#ff3b6b'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill(); break;
      case 'exit': break;
      case 'antenna': case 'antistealth':
        g.fillStyle = f ? '#fff' : '#45364f'; g.fillRect(-20, -20, 40, 40); g.fillStyle = '#c77dff'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill();
        g.strokeStyle = 'rgba(199,125,255,.6)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 24 + (time * 20) % 22, 0, 7); g.stroke(); break;
      case 'hunter':
        g.rotate(t.dir || 0); g.fillStyle = f ? '#fff' : '#2b1830'; g.beginPath(); g.moveTo(34, 0); g.lineTo(-24, -30); g.lineTo(-10, 0); g.lineTo(-24, 30); g.closePath(); g.fill();
        g.fillStyle = '#ff2fd0'; g.beginPath(); g.arc(4, 0, 5, 0, 7); g.fill(); break;
      case 'solar':
        g.fillStyle = f ? '#fff' : '#4d5258'; g.fillRect(-24, -24, 48, 48); g.fillStyle = '#2b2f34'; g.fillRect(-18, -18, 36, 36);
        g.rotate(time * 0.9); g.strokeStyle = f ? '#fff' : '#ffcc33'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 26, -1.2, 1.2); g.stroke(); g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(26, 0); g.stroke();
        g.rotate(-time * 0.9); g.fillStyle = '#ff4a3a'; g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill();
        if (t.lk > 0) { g.strokeStyle = 'rgba(255,70,50,.95)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 35, -1.57, -1.57 + t.lk * 6.283); g.stroke(); } break;
      case 'katyusha':
        if (t.up > 0) {
          g.rotate(t.ang || 0); g.fillStyle = f ? '#fff' : '#4b5240'; g.fillRect(-22, -14, 40, 28); g.fillStyle = '#2f3328'; g.fillRect(-22, -14, 12, 28);
          for (let k = 0; k < 3; k++) { g.fillStyle = '#1a1c16'; g.fillRect(-4, -11 + k * 8, 30, 4); g.fillStyle = '#d9a24a'; g.fillRect(26, -11 + k * 8, 4, 4); }
        } else {
          g.fillStyle = f ? '#fff' : '#3a3d42'; g.beginPath(); for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4 + Math.PI / 8; g.lineTo(Math.cos(q) * 28, Math.sin(q) * 28); } g.fill();
          g.strokeStyle = '#25272b'; g.lineWidth = 3; g.beginPath(); g.moveTo(-18, 0); g.lineTo(18, 0); g.moveTo(0, -18); g.lineTo(0, 18); g.stroke();
          g.strokeStyle = 'rgba(230,190,40,.85)'; g.lineWidth = 3; g.setLineDash([6, 6]); g.beginPath(); g.arc(0, 0, 22, 0, 7); g.stroke(); g.setLineDash([]);
        } break;
      case 'bunker':
        g.fillStyle = f ? '#fff' : '#74726a'; g.beginPath();
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; g.lineTo(Math.cos(a) * 32, Math.sin(a) * 32); } g.fill();
        g.fillStyle = '#2a2925'; g.fillRect(-16, -5, 32, 10); g.strokeStyle = '#46453f'; g.lineWidth = 3; g.stroke(); break;
      case 'friend': case 'aa':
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

  function drawDrone(g, x, y, ang, time, pal, alpha) {
    pal = pal || { body: '#2d3128', light: '#7ec850', arm: '#1b1d19' }; if (alpha !== undefined && alpha < 1) g.globalAlpha = alpha;
    g.save(); g.translate(x + 14, y + 26); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(0, 0, 16, 11, 0, 0, 7); g.fill(); g.restore();
    g.save(); g.translate(x, y); g.rotate(ang);
    g.strokeStyle = pal.arm; g.lineWidth = 4;
    g.beginPath(); g.moveTo(-14, -14); g.lineTo(14, 14); g.moveTo(14, -14); g.lineTo(-14, 14); g.stroke();
    g.fillStyle = pal.body; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill();
    g.fillStyle = pal.light; g.beginPath(); g.arc(5, 0, 3, 0, 7); g.fill();
    [[-14, -14], [14, -14], [-14, 14], [14, 14]].forEach((p, i) => {
      g.save(); g.translate(p[0], p[1]); g.rotate(time * 40 + i);
      g.strokeStyle = 'rgba(210,215,200,.75)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke();
      g.fillStyle = 'rgba(210,215,200,.12)'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); g.restore();
    });
    g.restore(); g.globalAlpha = 1;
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

  function drawAllyHeli(g, s, time) {
    const dr = s.dir || 0;
    g.save(); g.translate(s.x + 16, s.y + 30); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 0, 30, 11, dr, 0, 7); g.fill(); g.restore();
    g.save(); g.translate(s.x, s.y); g.rotate(dr); g.fillStyle = '#2f5f4a'; g.beginPath(); g.ellipse(0, 0, 26, 11, 0, 0, 7); g.fill();
    g.fillRect(-46, -2.5, 26, 5); g.fillRect(-50, -9, 4, 18); g.fillStyle = '#9fd6ff'; g.beginPath(); g.ellipse(14, 0, 9, 7, 0, 0, 7); g.fill();
    g.fillStyle = '#1d3a2d'; g.fillRect(8, 11, 22, 3); g.fillRect(8, -14, 22, 3); g.fillStyle = '#8dff6a'; g.fillRect(-8, -2, 5, 4);
    g.rotate(time * 28); g.strokeStyle = 'rgba(220,235,220,.85)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-44, 0); g.lineTo(44, 0); g.moveTo(0, -44); g.lineTo(0, 44); g.stroke();
    g.fillStyle = 'rgba(220,235,220,.10)'; g.beginPath(); g.arc(0, 0, 44, 0, 7); g.fill(); g.restore();
  }
  function drawAllyTank(g, t, time) {
    g.save(); g.translate(t.x, t.y);
    if (t.dead) { g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.ellipse(0, 0, 28, 20, 0, 0, 7); g.fill(); g.fillStyle = '#1b1a18'; g.fillRect(-20, -13, 40, 26); g.restore(); return; }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(4, 6, 28, 19, 0, 0, 7); g.fill();
    g.rotate(t.dir || 0); g.fillStyle = '#23302a'; g.fillRect(-26, -19, 52, 8); g.fillRect(-26, 11, 52, 8);
    g.fillStyle = t.flash > 0 ? '#fff' : '#3f6a5a'; g.fillRect(-23, -14, 46, 28);
    g.rotate((t.ang || 0) - (t.dir || 0)); g.fillStyle = '#4b7d6a'; g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill(); g.fillStyle = '#1d2b24'; g.fillRect(0, -2.5, 32, 5);
    g.fillStyle = '#e8f3d8'; g.beginPath(); g.arc(-2, 0, 3, 0, 7); g.fill();
    g.restore();
    if (t.hp < t.max) { const w = 46, x = t.x - w / 2, y = t.y - 34; g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x - 1, y - 1, w + 2, 7); g.fillStyle = '#7ec850'; g.fillRect(x, y, w * Math.max(0, t.hp / t.max), 5); }
  }
  function drawConvoy(g, c, time) {
    g.save(); g.translate(c.x, c.y);
    if (c.dead) { g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.ellipse(0, 0, 26, 15, 0, 0, 7); g.fill(); g.fillStyle = '#1b1a18'; g.fillRect(-18, -9, 36, 18); g.restore(); return; }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(4, 6, 26, 14, c.dir || 0, 0, 7); g.fill();
    g.rotate(c.dir || 0);
    g.fillStyle = '#3f7a62'; g.fillRect(-26, -12, 34, 24); g.fillStyle = '#2f5f4a'; g.fillRect(8, -11, 16, 22);
    g.fillStyle = '#9fd6ff'; g.fillRect(17, -8, 5, 16); g.fillStyle = '#20241c'; for (const yy of [-14, 10]) { g.fillRect(-22, yy, 9, 4); g.fillRect(10, yy, 9, 4); }
    g.fillStyle = '#e8f3d8'; g.beginPath(); for (let i = 0; i < 5; i++) { const q = -Math.PI / 2 + i * 1.2566; g.lineTo(Math.cos(q) * 6 - 10, Math.sin(q) * 6); const q2 = q + 0.6283; g.lineTo(Math.cos(q2) * 2.6 - 10, Math.sin(q2) * 2.6); } g.closePath(); g.fill();
    g.restore();
    if (c.hp < c.max) { const w = 40, x = c.x - w / 2, y = c.y - 26; g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x - 1, y - 1, w + 2, 7); g.fillStyle = '#7ec850'; g.fillRect(x, y, w * Math.max(0, c.hp / c.max), 5); }
  }
  return { buildTerrain, drawTarget, drawDrone, drawThreat, drawBomber, drawCommando, drawAllyHeli, drawConvoy, drawAllyTank };
})();
