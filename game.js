'use strict';
/* موتور بازی DRONE STRIKE — مرحله A (هستهٔ قابل‌بازی) */
(() => {
  const $ = id => document.getElementById(id);
  const cv = $('game'), ctx = cv.getContext('2d');
  const fa = n => Math.round(n).toLocaleString('fa-IR');
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const SETTINGS = Store.load('ds_settings', { sound: true, diff: 'normal', biome: 'random', name: '', server: '', ew: true });
  const SAVE = Store.load('ds_save', { best: {}, unlocked: 1, credits: 0, owned: ['striker'], drone: 'striker', up: { hp: 0, speed: 0, ammo: 0 } });
  if (SAVE.best.m12 && SAVE.unlocked < 13) SAVE.unlocked = 13; if (SAVE.best.m13 && SAVE.unlocked < 14) SAVE.unlocked = 14; if (SAVE.best.m14 && SAVE.unlocked < 15) SAVE.unlocked = 15; if (SAVE.best.m15 && SAVE.unlocked < 16) SAVE.unlocked = 16; if (SAVE.best.m16 && SAVE.unlocked < 17) SAVE.unlocked = 17; if (SAVE.best.m17 && SAVE.unlocked < 18) SAVE.unlocked = 18; if (SAVE.best.m18 && SAVE.unlocked < 19) SAVE.unlocked = 19; if (SAVE.best.m19 && SAVE.unlocked < 20) SAVE.unlocked = 20; if (SAVE.best.m20 && SAVE.unlocked < 21) SAVE.unlocked = 21;   // بازیکنانی که قبلاً مأموریت ۱۲ را برده‌اند
  const DEFAULT_SERVER = 'wss://drone-strike.mohsenpeimani890.workers.dev';
  if (!SETTINGS.server || /drone-strike-lobby/.test(SETTINGS.server)) SETTINGS.server = DEFAULT_SERVER;
  { const q = new URLSearchParams(location.search).get('server'); if (q) SETTINGS.server = q; }
  Sfx.enabled = SETTINGS.sound; ['helper', 'support', 'helperN', 'laser', 'stealth', 'tank'].forEach(k => { SAVE.up[k] = SAVE.up[k] || 0; }); SAVE.color = SAVE.color || 0;

  let W = 1, H = 1, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2); W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }
  window.addEventListener('resize', resize); resize();

  let mode = 'menu', G = null, zoomOn = false, zoomCur = 1;
  const aim = { x: 0, y: -140 };
  let weapon = 'missile';
  const input = { joy: { id: null, ox: 0, oy: 0, x: 0, y: 0 }, aim: { id: null, lx: 0, ly: 0, t: 0, moved: 0 }, fire: false, keys: {} };

  const baseZoom = () => clamp(H / 560, 0.6, 1.5);
  const zoomTarget = () => baseZoom() * (zoomOn ? 1.7 : 1);

  /* ---------- شروع / پایان ---------- */
  let curMi = 0;
  const saveAll = () => { Store.save('ds_save', SAVE); Store.save('ds_settings', SETTINGS); };
  function calcStat() {
    const d = DRONES[SAVE.drone] || DRONES.striker, u = SAVE.up;
    return { hp: d.hp + u.hp * UPG.hp.per, speed: d.speed + u.speed * UPG.speed.per, ammoBonus: d.ammo + u.ammo * UPG.ammo.per, blast: d.blast, laser: 40 + u.laser * 8, stealthCharges: 2 + u.stealth, stealthDur: 6 + 1.5 * u.stealth, diff: DIFF[SETTINGS.diff] || DIFF.normal };
  }
  const WEATHERS = ['clear', 'clear', 'fog', 'wind'];
  let prep = null, planTool = 'art';
  function seaAdapt(M, hitO) {                                              // بیابان→دریا: همه چیز زمینی روی ساحل، قایق و ناو در آب
    const WW = M.world.w, HH = M.world.h, cy = x => coastY(M.world, x), rnd = a => (Math.random() * 2 - 1) * a;
    const waterY = (xa, xb, gap) => { let mc = 0; for (let x = xa; x <= xb; x += 20) mc = Math.max(mc, cy(x)); mc = Math.max(mc, cy(xb)); return Math.min(HH - 45, mc + gap + Math.random() * Math.max(10, HH - mc - gap - 90)); };
    M.obstacles = M.obstacles.filter(o => o.y + o.h < cy(o.x + o.w / 2) - 40);
    M.pickups.forEach(p => { p.y = Math.min(p.y, cy(p.x) - 60); });
    M.targets.forEach(t => {
      const def = TARGET_TYPES[t.type]; if (def.air) return;
      if (t.type === 'truck' && t.path) {
        const x0 = t.path[0][0], x1 = t.path[t.path.length - 1][0], y = waterY(Math.min(x0, x1), Math.max(x0, x1), 90);
        t.type = 'boat'; t.path = [[x0, y], [x1, y]]; t.x = x0; t.y = y; return;
      }
      if (t.path) {                                                         // مسیر زمینی: نقاط میانی هم از ساحل دور بمانند
        const out = [];
        for (let a = 0; a < t.path.length - 1; a++) { const p = t.path[a], q = t.path[a + 1], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 120));
          for (let s = a ? 1 : 0; s <= n; s++) { const x = p[0] + (q[0] - p[0]) * s / n, y = p[1] + (q[1] - p[1]) * s / n; out.push([x, Math.min(y, cy(x) - 70)]); } }
        t.path = out.concat(out.slice(1, -1).reverse()); t.x = t.path[0][0]; t.y = t.path[0][1]; return;
      }
      if (t.y > cy(t.x) - 60) for (let k = 0; k < 30; k++) { const x = clamp(t.x + rnd(90), 40, WW - 40), y = cy(x) - 70 - Math.random() * 200; if (!hitO(x, y, def.r)) { t.x = x; t.y = y; break; } }
    });
    const n = M.id >= 5 ? 2 : 1;
    for (let i = 0; i < n; i++) { const x = WW * (0.35 + 0.5 * Math.random()), y = waterY(x - 160, x + 160, 110); M.targets.push({ type: 'ship', x: x - 160, y, path: [[x - 160, y], [x + 160, y]] }); }
  }
  function urbanAdd(M, keepOut) {                                          // نقشهٔ شهری: ساختمان‌های اضافه (سنگر و مانع)
    const WW = M.world.w, HH = M.world.h, cw = 260, ch = 210, added = []; let n = 0;
    const ov = (a, b) => a.x < b.x + b.w + 14 && a.x + a.w + 14 > b.x && a.y < b.y + b.h + 14 && a.y + a.h + 14 > b.y;
    for (let cy = 0; cy + ch <= HH && n < 34; cy += ch) for (let cx = 0; cx + cw <= WW && n < 34; cx += cw) {
      if (Math.random() > 0.55) continue;
      const w = 90 + Math.random() * 80, h = 70 + Math.random() * 50, o = { x: Math.round(cx + 40 + Math.random() * (cw - 80 - w)), y: Math.round(cy + 40 + Math.random() * (ch - 80 - h)), w: Math.round(w), h: Math.round(h) };
      if (keepOut(o.x, o.y, o.w, o.h) || M.obstacles.concat(added).some(b => ov(o, b)) || Math.hypot(o.x + o.w / 2 - M.start.x, o.y + o.h / 2 - M.start.y) < 160) continue;
      added.push(o); n++;
    }
    M.obstacles = M.obstacles.concat(added);
  }
  function vary(M0, biome) {                                                       // میدان جنگ متغیر: چیدمان و آب‌وهوا هر بار فرق می‌کند
    const M = JSON.parse(JSON.stringify(M0)), WW = M.world.w, HH = M.world.h, rnd = a => (Math.random() * 2 - 1) * a;
    const hitO = (x, y, r) => M.obstacles.some(o => x > o.x - r && x < o.x + o.w + r && y > o.y - r && y < o.y + o.h + r);
    const pts = t => { if (!t.path) return [[t.x, t.y]]; const o = []; for (let a = 0; a < t.path.length - 1; a++) { const p = t.path[a], q = t.path[a + 1], n = Math.max(2, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 12)); for (let s = 0; s <= n; s++) o.push([p[0] + (q[0] - p[0]) * s / n, p[1] + (q[1] - p[1]) * s / n]); } return o; };
    M.seed = 1 + Math.floor(Math.random() * 1e6);
    M.targets.forEach(t => {
      const def = TARGET_TYPES[t.type], j = t.type === 'infantry' ? 28 : 70;
      if (t.path) {
        const dx = rnd(j), dy = rnd(j), np = t.path.map(p => [clamp(p[0] + dx, 40, WW - 40), clamp(p[1] + dy, 40, HH - 40)]);
        if (def.air || !pts({ path: np }).some(p => hitO(p[0], p[1], def.r))) { t.path = np; t.x = np[0][0]; t.y = np[0][1]; }
      } else for (let k = 0; k < 15; k++) { const x = clamp(t.x + rnd(j), 40, WW - 40), y = clamp(t.y + rnd(j), 40, HH - 40); if (def.air || !hitO(x, y, def.r)) { t.x = x; t.y = y; break; } }
    });
    M.pickups.forEach(p => { for (let k = 0; k < 15; k++) { const x = clamp(p.x + rnd(50), 40, WW - 40), y = clamp(p.y + rnd(50), 40, HH - 40); if (!hitO(x, y, 14)) { p.x = x; p.y = y; break; } } });
    const cvPts = []; if (M.convoy) for (let a = 0; a < M.convoy.path.length - 1; a++) { const p = M.convoy.path[a], q = M.convoy.path[a + 1], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 25); for (let s = 0; s <= n; s++) cvPts.push([p[0] + (q[0] - p[0]) * s / n, p[1] + (q[1] - p[1]) * s / n]); }
    const keepOut = (x, y, w, h) => cvPts.some(p => p[0] > x - 45 && p[0] < x + w + 45 && p[1] > y - 45 && p[1] < y + h + 45) || M.targets.some(t => { const def = TARGET_TYPES[t.type]; return !def.air && pts(t).some(p => p[0] > x - def.r - 4 && p[0] < x + w + def.r + 4 && p[1] > y - def.r - 4 && p[1] < y + h + def.r + 4); }) ||
      M.pickups.some(p => p.x > x - 16 && p.x < x + w + 16 && p.y > y - 16 && p.y < y + h + 16);
    if (biome === 'sea') { seaAdapt(M, () => false); M.obstacles = M.obstacles.filter(o => !keepOut(o.x, o.y, o.w, o.h)); }
    const onLand = (x, y, w, h) => biome !== 'sea' || y + h < coastY(M.world, x + w / 2) - 40;
    M.obstacles.forEach(o => { for (let k = 0; k < 10; k++) { const nx = clamp(o.x + rnd(50), 0, WW - o.w), ny = clamp(o.y + rnd(50), 0, HH - o.h); if (onLand(nx, ny, o.w, o.h) && !keepOut(nx, ny, o.w, o.h)) { o.x = nx; o.y = ny; break; } } });
    if (biome === 'urban') urbanAdd(M, keepOut);
    return M;
  }
  function start(mi = curMi) {
    if (Net.role() === 'guest') return;
    curMi = mi; const bl = Object.keys(BIOME), bm = MISSIONS[mi].biome ? MISSIONS[mi].biome : SETTINGS.biome && BIOME[SETTINGS.biome] ? SETTINGS.biome : bl[Math.floor(Math.random() * bl.length)];
    const V = MISSIONS[mi].tunnels || MISSIONS[mi].lone || MISSIONS[mi].spy || MISSIONS[mi].mole || MISSIONS[mi].angel || MISSIONS[mi].finale || MISSIONS[mi].sea ? JSON.parse(JSON.stringify(MISSIONS[mi])) : vary(MISSIONS[mi], bm), wl = mi === 0 ? ['clear', 'clear', 'wind'] : WEATHERS;
    prep = { mi, M: V, biome: bm, night: Math.random() < 0.4, weather: wl[Math.floor(Math.random() * wl.length)], plan: {} };
    if (V.cave || V.lone || V.mole || V.angel || V.finale || V.sea) { prep.weather = 'clear'; prep.night = false; }
    if (V.support) openPlan(); else launch();
  }
  function relaunch() { if (prep) launch(); else start(); }
  function launch() {
    const M = prep.M, mi = prep.mi, st = calcStat(), T = Math.round(M.time * st.diff.time), bonus = SAVE.up.support || 0, ms = M.support;
    const hs = []; if (SAVE.up.helper > 0) hs.push(HELP_DMG[SAVE.up.helper]); if (SAVE.up.helper > 0) for (let i = 0; i < SAVE.up.helperN; i++) hs.push(HELP_DMG[SAVE.up.helper]); for (let i = 0; i < (M.squadron || 0); i++) hs.push(HELP_DMG[2]);
    G = {
      M, mi, stat: st, weather: prep.weather, biome: prep.biome, night: prep.night, rangeMul: prep.weather === 'fog' ? 0.75 : 1, wind: { x: 0, y: 0 }, windA: Math.random() * 6.28,
      timeTotal: T, time: T, ammo: Math.ceil((M.ammo + st.ammoBonus) * st.diff.ammo), ammoCap: Math.ceil((M.maxAmmo + st.ammoBonus) * st.diff.ammo),
      score: 0, shots: 0, hits: 0, kills: 0, t: 0, shake: 0, hitFlash: 0, ending: null,
      drone: { x: M.start.x, y: M.start.y, vx: 0, vy: 0, hp: st.hp, cd: 0, dead: false },
      targets: M.targets.map(t => { const d = TARGET_TYPES[t.type]; return { ...t, hp: d.hp, max: d.hp, dead: false, ang: 0, dir: 0, wp: 1, cd: 0.5 + Math.random(), flash: 0, smoke: 0, hcd: 3 }; }),
      pickups: M.pickups.map(p => ({ ...p, taken: false })),
      missiles: [], bullets: [], parts: [], threats: [], tracers: [], energy: 100, overheat: false, idle: 0, zap: 0, burst: 0, beam: null, beamOn: false,
      helpers: hs.map((dmg, i) => ({ x: M.start.x, y: M.start.y, a: i * 6.283 / hs.length, cd: 0.5 + i * 0.1, dmg, rad: 55 + i * 8 })),
      spawns: (M.spawns || []).map(s => ({ ...s, t: s.first })), events: (M.events || []).map(e => ({ ...e, done: false })),
      sup: ms ? { art: ms.art + bonus, bomb: ms.bomb + bonus, cmd: ms.cmd + bonus, heli: (ms.heli || 0) + bonus } : { art: 0, bomb: 0, cmd: 0, heli: 0 },
      plan: { ...prep.plan }, sched: [], marks: [], planes: [], allies: [], gunships: [], flares: [], flareLeft: 3, flareCd: 0, det: 0, detected: false, nextIntercept: 20, supCd: 0, alert: null,
      terrain: Assets.buildTerrain(M, prep.biome), status: 'شناسایی منطقه'
    };
    if (M.walls) { const w = M.walls.map(o => ({ ...o, bx: o.x, by: o.y })); G.M = { ...M, obstacles: M.obstacles.concat(w) }; G.walls = w; }
    G.bat = 100; G.noise = 0; G.rock = null; G.hitCd = 0; G.esc = null; G.seen = new Set(); G.last = { x: M.start.x, y: M.start.y }; G.shotN = 0;
    ['hudL', 'hudR', 'mini'].forEach(id => { $(id).style.visibility = M.lone ? 'hidden' : ''; }); $('game').style.transform = '';
    G.lone = M.lone ? { x: 2600, y: 1000, tx: 1400, ty: 1000, warm: 100, got: [0, 0, 0], wait: null, beep: 0, heart: 0 } : null;
    $('btnFire').textContent = M.spy ? 'گزارش' : 'شلیک'; G.spy = null;
    if (M.spy) {
      const E = (type, x, y, kind, real, path) => ({ type, x, y, kind, real, path, wp: 1, id: 0, dead: false, ang: 0, dir: 0, flash: 0, smoke: 0, hp: 1, max: 1 });
      const pick = (kind, type, pts) => { const k = Math.floor(Math.random() * pts.length); return pts.map((p, i) => E(type, p[0], p[1], kind, i === k)); };
      const sam = pts => { const a = pick('sam', 'saa', pts); return a; };
      G.spy = { sorties: 5, phase: 0, det: 0, strike: null, held: false, boom: null, left: 45,
        list: [...sam([[900, 450], [1200, 700]]), ...sam([[1100, 1400], [800, 1250]]), ...pick('depot', 'aicore', [[1700, 350], [2300, 950], [1800, 1500]])],
        guards: [[[600, 700], [1500, 700]], [[1400, 1150], [700, 1100]], [[2000, 600], [2000, 1300]], [[2500, 400], [1600, 900]]].map(p => E('tank', p[0][0], p[0][1], 'guard', false, p)) };
    }
    const oc = document.getElementById('code'); if (oc) oc.remove();
    if (M.mole) $('btnFire').textContent = 'عمل';
    const ot = document.getElementById('ending'); if (ot) ot.remove();
    G.fin = M.finale ? { act: 1, px: 2450, go: false, trail: [], armed: [-9, -9, -9], hits: 0, safe: 0, mx: -99, my: 0, choice: null, wait: 0 } : null;
    G.angel = null;
    if (M.angel) {
      $('btnFire').textContent = 'آژیر';
      G.angel = { x: 260, y: 1250, tx: 260, ty: 1250, mode: 'prone', hp: 100, seen: 0, kit: false, medUsed: false, lure: 0, cool: 0, heli: null,
        guards: M.guards.map(p => ({ path: p, x: p[0][0], y: p[0][1], wp: 1, ang: 0 })) };
      const bar = document.createElement('div'); bar.id = 'code';
      bar.style.cssText = 'position:absolute;bottom:12px;left:42%;transform:translateX(-50%);z-index:20;display:flex;gap:6px';
      [['go', 'برو'], ['prone', 'دراز بکش'], ['hide', 'پنهان']].forEach(([m, label]) => {
        const b = document.createElement('button'); b.textContent = label; b.style.cssText = 'position:static;width:auto;height:auto;font:inherit;font-size:14px;padding:10px 12px;border-radius:10px;background:#000b;color:#fff;border:2px solid #6a8f4f';
        b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); const A = G.angel; if (!A) return; A.mode = m;
          if (m === 'go') { A.tx = G.drone.x; A.ty = G.drone.y; }
          if (m === 'hide') { const q = G.M.bushes.reduce((a, c) => Math.hypot(c[0] - A.x, c[1] - A.y) < Math.hypot(a[0] - A.x, a[1] - A.y) ? c : a); A.tx = q[0]; A.ty = q[1]; } };
        bar.appendChild(b); });
      bar.style.pointerEvents = 'auto'; $('btnFire').parentElement.appendChild(bar);
    }
    G.mole = M.mole ? { sus: 0, plant: null, done: [0, 0, 0], held: false, fuse: null, blown: false, codeT: 20, code: null, tail: { x: 2000, y: 800 },
      guards: M.guards.map(p => ({ path: p, x: p[0][0], y: p[0][1], wp: 1, ang: 0, dir: 0, flash: 0, smoke: 0, hp: 1, max: 1, type: 'tank' })) } : null;
    G.sea = null;
    if (M.sea) {
      $('btnFire').textContent = 'مین';
      G.sea = { o2: 100, mines: 15, drop: [], held: false, ping: 0, cool: 0, done: [0, 0, 0], hit: M.seamines.map(() => 0), lx: 1600, ly: 800, bx: 1900, by: 500 };
      buttons([['سونار', () => { const S = G.sea; if (S && S.cool <= 0) { S.ping = 3; S.cool = 7; S.lx = G.drone.x; S.ly = G.drone.y; Sfx.pick(); } }]]);
    }
    G.use = { laser: 0, missile: 0, shots: 0 }; G.resist = null; G.adaptT = 30; G.next = null;
    G.pilots = []; G.beams = []; G.evq = null; G.mp = false; G.n0 = G.targets.length; G.convoy = []; G.cvLen = 0; if (M.convoy) cvInit(G);
    G.drone.stealth = 0; G.drone.linkLoss = 0; G.stLeft = st.stealthCharges; G.stDur = st.stealthDur; G.rockets = []; G.solarMarks = []; G.solarLk = 0; G.pitsOpen = false; G.reveal = 0; G.mapJam = 0; G.satState = 'idle'; G.satDown = false; G.ewOff = false; G.atank = null;
    G.ewT = { map: M.ew && M.ew.map ? M.ew.map.every * 0.7 : 0, link: M.ew && M.ew.link ? M.ew.link.every * 0.8 : 0 }; G.satT = M.ew && M.ew.sat ? M.ew.sat.first : 0;
    if (SAVE.up.tank > 0) { const L = SAVE.up.tank, hpT = [220, 300, 380][L - 1]; G.atank = { x: M.start.x - 90, y: M.start.y + 70, hp: hpT, max: hpT, lvl: L, dead: false, ang: 0, dir: 0, cd: 1.5, r: 26, flash: 0, vx: 0, vy: 0 }; }
    const mates = Net.role() === 'host' ? Net.mates() : [];
    if (mates.length) { G.mp = true; G.helpers = []; G.evq = []; mates.forEach((m, i) => G.pilots.push(newPilot(m.id, m.name, st, M, i))); sendStart(); }
    const mc = $('mini'); mc.width = 120; mc.height = Math.round(120 * M.world.h / M.world.w);
    G.alert = { text: G.M.sea ? 'مکان: اعماق دریا' : G.M.lone ? 'ارتباط قطع شد…' : G.M.cave ? 'مکان: غار زیرزمینی' : 'مکان: ' + BIOME[prep.biome].name + ' — ' + (prep.night ? 'شب' : 'روز') + ' — ' + WEATHER[prep.weather].name, t: 4 };
    aim.x = 0; aim.y = -140; zoomOn = false; $('btnZoom').classList.remove('down'); zoomCur = zoomTarget();
    input.fire = false; input.joy.id = null; input.aim.id = null; $('joyBase').hidden = true;
    setMode('play');
  }

  /* ---------- طرح عملیات قبل از حمله ---------- */
  const SUPNAME = { art: 'توپخانه', bomb: 'بمب‌افکن', cmd: 'کماندو', heli: 'هلیکوپتر' }, SUPICON = { art: 'ت', bomb: 'ب', cmd: 'ک', heli: 'ه' };
  const SUPKINDS = ['art', 'bomb', 'cmd', 'heli'], SUPCOL = { art: '#ffaa3c', bomb: '#ff5050', cmd: '#5ac8ff', heli: '#9cff7a' }, SUPRGB = { art: '255,170,60', bomb: '255,80,80', cmd: '90,200,255', heli: '156,255,122' };
  const charges = k => (prep.M.support[k] || 0) + (SAVE.up.support || 0);
  function openPlan() {
    setMode('plan'); const M = prep.M, cvp = $('planMap'), s = Math.min((W - 230) / M.world.w, (H - 70) / M.world.h);
    cvp.width = Math.round(M.world.w * s); cvp.height = Math.round(M.world.h * s); cvp.style.width = cvp.width + 'px'; cvp.style.height = cvp.height + 'px';
    $('planTitle').textContent = M.name; $('planWeather').textContent = 'مکان: ' + BIOME[prep.biome].name + ' — ' + (prep.night ? 'شب' : 'روز') + ' — ' + WEATHER[prep.weather].name + ' (' + WEATHER[prep.weather].note + ')';
    SUPKINDS.forEach(k => { const b = document.querySelector('[data-tool="' + k + '"]'); b.textContent = SUPNAME[k] + ' ×' + fa(charges(k)) + (prep.plan[k] ? ' ★' : ''); b.classList.toggle('sel', planTool === k); });
    drawPlan();
  }
  function drawPlan() {
    const M = prep.M, cvp = $('planMap'), c = cvp.getContext('2d'), s = cvp.width / M.world.w;
    c.fillStyle = '#2c3126'; c.fillRect(0, 0, cvp.width, cvp.height);
    if (prep.biome === 'sea') { c.fillStyle = '#1d4d73'; c.beginPath(); c.moveTo(0, cvp.height); for (let x = 0; x <= M.world.w; x += 60) c.lineTo(x * s, coastY(M.world, x) * s); c.lineTo(cvp.width, cvp.height); c.closePath(); c.fill(); }
    c.strokeStyle = '#1c1e1a'; c.lineWidth = Math.max(2, 40 * s); (M.roads || []).forEach(p => { c.beginPath(); c.moveTo(p[0] * s, p[1] * s); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i] * s, p[i + 1] * s); c.stroke(); });
    c.fillStyle = '#77746a'; M.obstacles.forEach(o => c.fillRect(o.x * s, o.y * s, Math.max(2, o.w * s), Math.max(2, o.h * s)));
    c.setLineDash([4, 4]); c.strokeStyle = 'rgba(95,208,255,.5)'; c.lineWidth = 1;
    M.targets.forEach(t => { if (t.path && TARGET_TYPES[t.type].air) { c.beginPath(); c.moveTo(t.path[0][0] * s, t.path[0][1] * s); t.path.forEach(p => c.lineTo(p[0] * s, p[1] * s)); c.stroke(); } }); c.setLineDash([]);
    const col = { aa: '#ff9a2f', saa: '#ff9a2f', heli: '#5fd0ff', infantry: '#ff7b6b', commander: '#d94fff', shieldgen: '#5fa8ff', solar: '#ffcc33', katyusha: '#ff7733', antistealth: '#c77dff', hunter: '#ff2fd0' };
    M.targets.forEach(t => { c.fillStyle = col[t.type] || '#ff3b2f'; const r = t.type === 'infantry' ? 2 : 3.5; c.fillRect(t.x * s - r, t.y * s - r, r * 2, r * 2); });
    c.fillStyle = '#e6d36a'; M.pickups.forEach(p => c.fillRect(p.x * s - 2, p.y * s - 2, 4, 4));
    if (M.convoy) { const cp = M.convoy.path, en = cp[cp.length - 1]; c.strokeStyle = 'rgba(120,255,140,.8)'; c.lineWidth = 3; c.beginPath(); cp.forEach((p, i) => (i ? c.lineTo(p[0] * s, p[1] * s) : c.moveTo(p[0] * s, p[1] * s))); c.stroke(); c.beginPath(); c.arc(en[0] * s, en[1] * s, 9, 0, 7); c.stroke(); }
    c.fillStyle = '#8dff6a'; c.beginPath(); c.arc(M.start.x * s, M.start.y * s, 5, 0, 7); c.fill();
    c.font = 'bold 13px Tahoma'; c.textAlign = 'center'; c.textBaseline = 'middle';
    SUPKINDS.forEach(k => { const p = prep.plan[k]; if (!p) return; const cc = SUPCOL[k];
      c.strokeStyle = cc; c.lineWidth = 2; if (k === 'bomb') { c.setLineDash([6, 5]); c.beginPath(); c.moveTo(0, p.y * s); c.lineTo(cvp.width, p.y * s); c.stroke(); c.setLineDash([]); }
      c.fillStyle = 'rgba(0,0,0,.7)'; c.beginPath(); c.arc(p.x * s, p.y * s, 10, 0, 7); c.fill(); c.stroke(); c.fillStyle = cc; c.fillText(SUPICON[k], p.x * s, p.y * s + 1); });
  }
  $('planMap').addEventListener('pointerdown', e => {
    if (mode !== 'plan') return; const M = prep.M, r = $('planMap').getBoundingClientRect();
    prep.plan[planTool] = { x: clamp((e.clientX - r.left) / r.width * M.world.w, 0, M.world.w), y: clamp((e.clientY - r.top) / r.height * M.world.h, 0, M.world.h), ang: 0 };
    openPlan();
  });
  document.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => { planTool = b.dataset.tool; openPlan(); }));
  $('btnPlanClear').addEventListener('click', () => { prep.plan = {}; openPlan(); });
  $('btnPlanStart').addEventListener('click', () => { Sfx.unlock(); launch(); });
  $('btnPlanBack').addEventListener('click', () => setMode('missions'));

  const SCREENS = { online: 'onlineScreen', plan: 'planScreen', menu: 'menu', missions: 'missionScreen', hangar: 'hangarScreen', settings: 'settingsScreen', pause: 'pauseScreen', end: 'endScreen' };
  function setMode(m) {
    mode = m;
    Object.keys(SCREENS).forEach(k => { $(SCREENS[k]).hidden = k !== m; });
    const playing = m === 'play' || m === 'pause';
    $('hud').hidden = !playing; $('controls').hidden = m !== 'play';
    const snd = 'صدا: ' + (Sfx.enabled ? 'روشن' : 'خاموش');
    $('soundSet').textContent = $('soundPause').textContent = snd;
    $('diffBtn').textContent = 'سختی: ' + DIFF[SETTINGS.diff].name;
    $('ewBtn').textContent = 'اختلال‌های جنگ الکترونیک: ' + (SETTINGS.ew ? 'روشن' : 'خاموش');
    $('biomeBtn').textContent = 'مکان نبرد: ' + (BIOME[SETTINGS.biome] ? BIOME[SETTINGS.biome].name : 'تصادفی');
    if (m === 'menu') $('bestLine').textContent = 'اعتبار: ' + fa(SAVE.credits) + ' — مأموریت‌های بازشده: ' + fa(SAVE.unlocked) + ' از ' + fa(MISSIONS.length);
    const gst = Net.role() === 'guest'; $('diffBtn').disabled = $('biomeBtn').disabled = $('ewBtn').disabled = gst; if (gst) { $('diffBtn').textContent += ' (میزبان)'; $('biomeBtn').textContent += ' (میزبان)'; }
    if (m === 'online') renderOnline();
    if (m === 'missions') renderMissions();
    if (m === 'hangar') renderHangar();
  }
  function renderMissions() {
    const guest = Net.role() === 'guest'; $('missionNote').textContent = guest ? 'در بازی آنلاین، مأموریت و تنظیمات را میزبان انتخاب می‌کند؛ منتظر بمانید.' : (Net.role() === 'host' ? 'هم‌رزم شما: ' + Net.mates().map(m => m.name).join('، ') + ' — تنظیمات بازی بر اساس شماست.' : '');
    $('missionList').innerHTML = MISSIONS.map((m, i) => {
      const lock = i >= SAVE.unlocked, b = SAVE.best['m' + m.id];
      return '<div class="card' + (lock ? ' lock' : '') + '"><b>' + m.name + '</b><p>' + m.brief + '</p><small>' +
        (lock ? 'قفل — مأموریت قبلی را کامل کنید' : b ? 'بهترین: ' + fa(b.score) + ' — رتبه ' + b.rank : 'هنوز انجام نشده') + '</small>' +
        (lock || guest ? '' : '<button class="mid" data-m="' + i + '">شروع</button>') + '</div>';
    }).join('');
  }
  function renderHangar() {
    $('credits').textContent = 'اعتبار: ' + fa(SAVE.credits);
    $('droneList').innerHTML = Object.keys(DRONES).map(k => {
      const d = DRONES[k], own = SAVE.owned.includes(k), sel = SAVE.drone === k;
      return '<div class="card' + (sel ? ' sel' : '') + '"><b>' + d.name + '</b><small>سلامت ' + fa(d.hp) + ' · سرعت ' + fa(d.speed) + ' · مهمات +' + fa(d.ammo) + ' · انفجار ' + fa(d.blast * 100) + '٪</small>' +
        '<button class="mid" data-d="' + k + '"' + (sel || (!own && SAVE.credits < d.cost) ? ' disabled' : '') + '>' + (sel ? 'انتخاب‌شده' : own ? 'انتخاب' : 'خرید — ' + fa(d.cost)) + '</button></div>';
    }).join('');
    $('colorList').innerHTML = PALETTES.map((p, i) => '<button class="mid colbtn' + (SAVE.color === i ? ' sel' : '') + '" data-c="' + i + '"><i style="background:' + p.light + '"></i>' + p.name + '</button>').join('');
    $('upgList').innerHTML = Object.keys(UPG).map(k => {
      const lv = SAVE.up[k] || 0, mx = UPG[k].max || UPG_MAX, max = lv >= mx, cost = upgCost(lv) * (UPG[k].mult || 1);
      return '<div class="card"><b>' + UPG[k].name + '</b>' + (UPG[k].desc ? '<p>' + UPG[k].desc + '</p>' : '') + '<small>سطح ' + fa(lv) + ' از ' + fa(mx) + '</small>' +
        '<button class="mid" data-u="' + k + '"' + (max || SAVE.credits < cost ? ' disabled' : '') + '>' + (max ? 'حداکثر' : 'ارتقا — ' + fa(cost)) + '</button></div>';
    }).join('');
  }
  function finish(win, reason) {
    const g = G; if (g.ending) return;
    g.ending = { win, reason, t: win ? 1.4 : 1.6 };
    win ? Sfx.win() : Sfx.lose();
  }
  function showEnd() {
    const g = G, e = g.ending, acc = g.shots ? g.hits / g.shots : 0, key = 'm' + g.M.id;
    let bonus = 0, rank = '—';
    if (e.win) {
      const tf = teamFrac(g); bonus = Math.round(g.time * 5 + acc * 500 + tf * g.stat.hp * 2 + cvBonus(g));
      const q = 0.45 * acc + 0.35 * (g.time / g.timeTotal) + 0.2 * tf;
      rank = q >= 0.75 ? 'S' : q >= 0.6 ? 'A' : q >= 0.45 ? 'B' : 'C';
    }
    const total = g.score + bonus, earn = e.win ? total : Math.floor(g.score * 0.5), hasNext = e.win && g.mi + 1 < MISSIONS.length;
    SAVE.credits += earn;
    if (e.win) {
      const b = SAVE.best[key]; if (!b || total > b.score) SAVE.best[key] = { score: total, rank };
      if (hasNext && SAVE.unlocked < g.mi + 2) SAVE.unlocked = g.mi + 2;
    }
    saveAll();
    $('endTitle').textContent = e.win ? 'مأموریت موفق' : 'مأموریت ناموفق';
    $('endTitle').className = e.win ? 'ok' : 'bad';
    $('endReason').textContent = e.reason + (hasNext ? ' مأموریت بعدی باز شد.' : '');
    const rows = (g.convoy.length ? [['کامیون‌های سالم', fa(g.convoy.filter(c => !c.dead).length) + ' از ' + fa(g.convoy.length)]] : []).concat([
      ['اهداف نابود‌شده', fa(g.kills) + ' از ' + fa(g.targets.length)], ['دقت شلیک', fa(acc * 100) + '٪'],
      ['زمان باقی‌مانده', fmt(Math.max(0, g.time))], ['امتیاز پایه', fa(g.score)], ['پاداش', fa(bonus)],
      ['امتیاز کل', fa(total)], ['رتبه', rank], ['اعتبار کسب‌شده', fa(earn)]
    ]);
    $('endStats').innerHTML = rows.map(r => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
    $('endNote').textContent = g.mp ? 'نتیجه برای هر دو بازیکن مشترک است.' : ''; $('btnAgain').hidden = false;
    if (g.mp && Net.party) Net.relay('*', { t: 'end', win: e.win, reason: $('endReason').textContent, rows, earn });
    $('btnNext').hidden = !hasNext;
    setMode('end');
  }
  const teamFrac = g => { const a = [[g.drone.hp, g.stat.hp]].concat(g.pilots.map(p => [p.drone.hp, p.stat.hp])); return a.reduce((s, x) => s + clamp(x[0] / x[1], 0, 1), 0) / a.length; };
  const fmt = s => fa(Math.floor(s / 60)) + ':' + fa(Math.floor(s % 60)).padStart(2, '۰');

  /* ---------- ورودی ---------- */
  const touch = $('touch');
  touch.addEventListener('contextmenu', e => e.preventDefault());
  touch.addEventListener('pointerdown', e => {
    if (mode !== 'play') return; e.preventDefault(); Sfx.unlock();
    if (e.clientX < W * 0.42 && input.joy.id === null) {
      input.joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
      const b = $('joyBase'); b.hidden = false; b.style.left = e.clientX + 'px'; b.style.top = e.clientY + 'px'; $('joyKnob').style.transform = 'translate(-50%,-50%)';
    } else if (input.aim.id === null) {
      input.aim = { id: e.pointerId, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: 0 };
    } else return;
    touch.setPointerCapture(e.pointerId);
  });
  touch.addEventListener('pointermove', e => {
    if (e.pointerId === input.joy.id) {
      input.joy.x = e.clientX; input.joy.y = e.clientY;
      const dx = e.clientX - input.joy.ox, dy = e.clientY - input.joy.oy, L = Math.hypot(dx, dy) || 1, k = Math.min(1, 55 / L);
      $('joyKnob').style.transform = 'translate(calc(-50% + ' + dx * k + 'px),calc(-50% + ' + dy * k + 'px))';
    } else if (e.pointerId === input.aim.id) {
      const a = input.aim, dx = e.clientX - a.lx, dy = e.clientY - a.ly; a.lx = e.clientX; a.ly = e.clientY; a.moved += Math.abs(dx) + Math.abs(dy);
      aim.x += dx * 1.3; aim.y += dy * 1.3; clampAim();
    }
  });
  function endPointer(e) {
    if (e.pointerId === input.joy.id) { input.joy.id = null; $('joyBase').hidden = true; }
    else if (e.pointerId === input.aim.id) {
      const a = input.aim; input.aim.id = null;
      if (e.type === 'pointerup' && performance.now() - a.t < 260 && a.moved < 14 && mode === 'play') {   // لمس کوتاه = هدف‌گیری + شلیک
        const z = zoomCur, c = cam(z);
        aim.x = (c.x + e.clientX / z - G.drone.x) * z; aim.y = (c.y + e.clientY / z - G.drone.y) * z; clampAim(); if (G.guest) guestCmd({ c: 'tap', ax: aim.x / zoomCur, ay: aim.y / zoomCur, w: weapon }); else if (weapon === 'laser') G.burst = 0.45; else tryFire();
      }
    }
  }
  touch.addEventListener('pointerup', endPointer); touch.addEventListener('pointercancel', endPointer);
  function clampAim() { const R = Math.min(W, H) * 0.4, L = Math.hypot(aim.x, aim.y); if (L > R) { aim.x *= R / L; aim.y *= R / L; } }

  const hold = (el, on) => {
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sfx.unlock(); el.setPointerCapture(e.pointerId); on(true); });
    ['pointerup', 'pointercancel'].forEach(t => el.addEventListener(t, () => on(false)));
  };
  hold($('btnFire'), v => { input.fire = v; $('btnFire').classList.toggle('down', v); });
  $('btnZoom').addEventListener('click', () => { zoomOn = !zoomOn; $('btnZoom').classList.toggle('down', zoomOn); });
  function setWeapon(w) { weapon = w; $('btnWeapon').textContent = w === 'laser' ? 'لیزر' : 'موشک'; $('btnWeapon').classList.toggle('down', w === 'laser'); }
  $('btnWeapon').addEventListener('click', () => setWeapon(weapon === 'laser' ? 'missile' : 'laser'));
  $('btnArt').addEventListener('click', () => useSupport('art')); $('btnBomb').addEventListener('click', () => useSupport('bomb')); $('btnCmd').addEventListener('click', () => useSupport('cmd')); $('btnHeli').addEventListener('click', () => useSupport('heli')); $('btnFlare').addEventListener('click', () => useFlare()); $('btnStealth').addEventListener('click', () => useStealth());
  $('btnPause').addEventListener('click', () => pause(true));
  $('btnRestart').addEventListener('click', () => { Sfx.unlock(); relaunch(); });
  $('btnResume').addEventListener('click', () => { if (mode === 'pause') setMode('play'); else $('pauseScreen').hidden = true; });
  $('btnRestart2').addEventListener('click', () => relaunch()); $('btnAgain').addEventListener('click', () => start());
  $('btnNext').addEventListener('click', () => start(curMi + 1));
  $('btnMenu').addEventListener('click', () => { if (G && G.mp) { Net.leave(); G = null; } setMode('menu'); }); $('btnMenu2').addEventListener('click', () => setMode(Net.party ? 'online' : 'menu'));
  $('btnMissions').addEventListener('click', () => { Sfx.unlock(); setMode('missions'); });
  $('btnHangar').addEventListener('click', () => setMode('hangar')); $('btnSettings').addEventListener('click', () => setMode('settings'));
  document.querySelectorAll('.back').forEach(b => b.addEventListener('click', () => setMode('menu')));
  $('btnOnline').addEventListener('click', () => setMode('online'));
  const toggleSound = () => { Sfx.enabled = !Sfx.enabled; SETTINGS.sound = Sfx.enabled; saveAll(); Sfx.unlock(); setMode(mode); };
  $('soundSet').addEventListener('click', toggleSound); $('soundPause').addEventListener('click', toggleSound);
  $('diffBtn').addEventListener('click', () => { const ks = Object.keys(DIFF); SETTINGS.diff = ks[(ks.indexOf(SETTINGS.diff) + 1) % ks.length]; saveAll(); setMode(mode); });
  $('ewBtn').addEventListener('click', () => { SETTINGS.ew = !SETTINGS.ew; saveAll(); setMode(mode); });
  $('biomeBtn').addEventListener('click', () => { const ks = ['random', ...Object.keys(BIOME)]; SETTINGS.biome = ks[(ks.indexOf(SETTINGS.biome) + 1) % ks.length]; saveAll(); setMode(mode); });
  $('missionList').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (b) { Sfx.unlock(); start(+b.dataset.m); } });
  $('hangarScreen').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.d) { const d = DRONES[b.dataset.d]; if (!SAVE.owned.includes(b.dataset.d)) { if (SAVE.credits < d.cost) return; SAVE.credits -= d.cost; SAVE.owned.push(b.dataset.d); } SAVE.drone = b.dataset.d; }
    else if (b.dataset.u) { const k = b.dataset.u, c = upgCost(SAVE.up[k] || 0) * (UPG[k].mult || 1); if ((SAVE.up[k] || 0) >= (UPG[k].max || UPG_MAX) || SAVE.credits < c) return; SAVE.credits -= c; SAVE.up[k] = (SAVE.up[k] || 0) + 1; }
    else if (b.dataset.c !== undefined) SAVE.color = +b.dataset.c;
    else return;
    saveAll(); renderHangar();
  });
  function pause(manual) {
    if (mode !== 'play') return;
    if (G && G.mp) { if (manual) { $('btnRestart2').hidden = !!G.guest; $('pauseScreen').hidden = false; } return; }
    { input.fire = false; input.joy.id = null; input.aim.id = null; $('joyBase').hidden = true; setMode('pause'); } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('blur', pause);
  window.addEventListener('keydown', e => {
    input.keys[e.key] = true;
    if (e.key === 'p' || e.key === 'Escape') { mode === 'play' ? pause(true) : mode === 'pause' && setMode('play'); }
    if (e.key === 'z') $('btnZoom').click();
    if (e.key === 'x') $('btnWeapon').click();
    if (e.key === '1') useSupport('art'); if (e.key === '2') useSupport('bomb'); if (e.key === '3') useSupport('cmd'); if (e.key === '4') useSupport('heli'); if (e.key === 'f') useFlare(); if (e.key === 'g') useStealth();
  });
  window.addEventListener('keyup', e => { input.keys[e.key] = false; });

  /* ---------- منطق ---------- */
  const pipCv = document.createElement('canvas');
  function camDrone() { const g = G; if (!g.drone.dead) return g.drone; const m = g.guest ? g.mates.find(x => !x.dead) : (g.pilots.find(p => !p.drone.dead) || {}).drone; return m || g.drone; }
  function cam(z) {
    const d = camDrone(), M = G.M;
    return { x: clamp(d.x - W / (2 * z), 0, Math.max(0, M.world.w - W / z)), y: clamp(d.y - H / (2 * z), 0, Math.max(0, M.world.h - H / z)) };
  }
  function blocked(x, y) { const o = G.M.obstacles; for (let i = 0; i < o.length; i++) if (x > o[i].x && x < o[i].x + o[i].w && y > o[i].y && y < o[i].y + o[i].h) return true; return false; }
  function spawn(p) { const a = G.parts; if (a.length < 280 || p.k === 'fire') a.push(p); }

  const dronesAlive = g => { const a = []; if (!g.drone.dead) a.push(g.drone); g.pilots.forEach(p => { if (!p.drone.dead) a.push(p.drone); }); return a; };
  const nearestDrone = (g, x, y) => { let b = g.drone, bd = 1e18; dronesAlive(g).forEach(d => { const s = (d.x - x) * (d.x - x) + (d.y - y) * (d.y - y); if (s < bd) { bd = s; b = d; } }); return b; };
  const pickDrone = g => { const a = dronesAlive(g); return a.length ? a[Math.floor(Math.random() * a.length)] : g.drone; };
  function newPilot(id, name, st, M, idx) {
    return { id, name, stat: st, drone: { x: M.start.x, y: M.start.y + 55 * (idx + 1), vx: 0, vy: 0, hp: st.hp, cd: 0, dead: false },
      ammo: Math.ceil((M.ammo + st.ammoBonus) * st.diff.ammo), ammoCap: Math.ceil((M.maxAmmo + st.ammoBonus) * st.diff.ammo), energy: 100, overheat: false, idle: 0, zap: 0, burst: 0, beamOn: false,
      flareLeft: 3, flareCd: 0, stLeft: st.stealthCharges || 2, stDur: st.stealthDur || 6, col: 0, tx: M.start.x, ty: M.start.y, in: { jx: 0, jy: 0, fire: false, weapon: 'missile', ax: 0, ay: -140 } };
  }
  function designate(g, d, ax, ay) {                                       // جهت‌یاب لیزری: قفل روی هدف و پیش‌بینی حرکت؛ شلیک فقط با فرمان بازیکن
    let best = null, bd = 60;
    g.targets.forEach(t => { if (t.dead) return; const s = Math.hypot(t.x - ax, t.y - ay) - TARGET_TYPES[t.type].r; if (s < bd) { bd = s; best = t; } });
    if (!best) return null;
    const def = TARGET_TYPES[best.type]; let px = best.x, py = best.y;
    if (best.path && !def.chase && def.speed) { const tof = Math.hypot(best.x - d.x, best.y - d.y) / 620; px += Math.cos(best.dir || 0) * def.speed * tof; py += Math.sin(best.dir || 0) * def.speed * tof; }
    return { t: best, x: px, y: py };
  }
  function fireMissile(o, tx, ty) {
    const g = G, d = o.drone; if (g.ending || d.dead || d.cd > 0) return false;
    if (o.ammo <= 0) { if (o === g) Sfx.empty(); d.cd = 0.4; return false; }
    const dz = designate(g, d, tx, ty); if (dz) { tx = clamp(dz.x, 0, g.M.world.w); ty = clamp(dz.y, 0, g.M.world.h); }
    o.ammo--; g.shots++; d.cd = 0.45; g.missiles.push({ x: d.x, y: d.y, tx, ty, blast: o === g ? g.stat.blast : o.stat.blast }); if (o === g) Sfx.fire(); return true;
  }
  function tryFire() {
    const g = G; if (!g || g.guest || mode !== 'play' || g.drone.linkLoss > 0) return;
    const d = g.drone, z = zoomCur, M = g.M;
    fireMissile(g, clamp(d.x + aim.x / z, 0, M.world.w), clamp(d.y + aim.y / z, 0, M.world.h));
  }
  function explode(x, y, r, dmg, byPlayer, quiet) {
    const g = G; let hit = false;
    g.targets.forEach(t => {
      if (t.dead) return; const def = TARGET_TYPES[t.type], dd = Math.hypot(t.x - x, t.y - y);
      if (dd < r + def.r * 0.6) { const f = 1 - clamp((dd - def.r * 0.3) / (r + def.r), 0, 1) * 0.6; t.hp -= dmg * f * (def.air ? 0.35 : 1) * shieldMul(t) * (byPlayer ? resist('missile') : 1); t.flash = 0.12; hit = true; if (t.hp <= 0) kill(t); }
    });
    g.threats.forEach(e => { const dd = Math.hypot(e.x - x, e.y - y); if (dmg > 0 && dd < r + 12) { hit = true; dmgThreat(e, dmg * 0.35 * (1 - clamp(dd / (r + 12), 0, 1) * 0.5)); } });
    if (byPlayer && hit) g.hits++;
    if (g.evq) g.evq.push([Math.round(x), Math.round(y), r, quiet ? 1 : 0]);
    explodeFx(x, y, r, quiet);
  }
  function explodeFx(x, y, r, quiet) {
    const g = G;
    const n = r > 100 ? 34 : r > 60 ? 18 : 9;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 40 + Math.random() * r * 2; spawn({ k: 'fire', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.4, max: 0.8, r: 5 + Math.random() * 9 }); }
    for (let i = 0; i < (r > 60 ? 10 : 4); i++) spawn({ k: 'smoke', x: x + (Math.random() - .5) * 30, y: y + (Math.random() - .5) * 30, vx: (Math.random() - .5) * 30, vy: -10 - Math.random() * 25, life: 1.2 + Math.random(), max: 2.2, r: 10 + Math.random() * 14 });
    for (let i = 0; i < (r > 60 ? 12 : 5); i++) { const a = Math.random() * 6.28, s = 120 + Math.random() * 260; spawn({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3 + Math.random() * 0.3, max: 0.6, r: 2 }); }
    g.shake = Math.max(g.shake, quiet ? 2.5 : r > 100 ? 12 : 6); if (!quiet) Sfx.boom();
  }
  function kill(t) {
    const g = G, def = TARGET_TYPES[t.type]; t.dead = true; g.kills++; g.score += def.score;
    if (t.type === 'aicore') {                                              // فاز آخر: کپی پهپاد با سلامت و سرعت خودتان
      const hp = g.stat.hp * 8; TARGET_TYPES.clone.speed = g.stat.speed * 0.75;
      g.targets.push({ type: 'clone', x: t.x, y: t.y, sx: t.x, sy: t.y, hp, max: hp, dead: false, ang: Math.PI, dir: Math.PI, wp: 1, cd: 2, flash: 0, smoke: 0, hcd: 5 });
      g.alert = { text: 'کپی پهپاد شما بیدار شد!', t: 4 };
    }
    for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, s = 40 + Math.random() * 80; spawn({ k: 'fire', x: t.x, y: t.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35, max: 0.35, r: 4 + Math.random() * 5 }); }
    if (def.boss) { for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, s = 60 + Math.random() * 220; spawn({ k: 'fire', x: t.x, y: t.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.5, max: 1, r: 8 + Math.random() * 12 }); } g.shake = Math.max(g.shake, 16); g.alert = { text: 'فرماندهٔ هوایی سرنگون شد!', t: 4 }; }
    if (def.explodes) setTimeout(() => { if (G === g && !g.ending) explode(t.x, t.y, 130, 80, false); }, 120);
  }


  const LASER = { dps: 32, drain: 30, regen: 18 }, HELP_DMG = [0, 4, 7, 11];
  const segDist = (px, py, x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1, u = clamp(((px - x1) * dx + (py - y1) * dy) / L2, 0, 1); return Math.hypot(px - x1 - u * dx, py - y1 - u * dy); };
  const shieldMul = t => { const d = TARGET_TYPES[t.type]; if (d.boss && G.targets.some(x => x.type === 'shieldgen' && !x.dead)) return 0.2; if (d.underground && !(t.up > 0)) return 0.15; if (d.hunter && t.cloak) return 0.15; if (t.type === 'aicore' && G.targets.some(x => x.type === 'node' && !x.dead)) return 0.15; if (t.type === 'solar' && G.targets.some(x => x.type === 'antistealth' && !x.dead)) return 0.15; return 1; };   // پرتابگر زیرزمینی تا بیرون نیامده زرهی است   // باس تا وقتی ژنراتور سپر زنده است فقط ۲۰٪ آسیب می‌بیند
  function dmgTarget(t, a) { t.hp -= a * shieldMul(t); t.flash = 0.06; if (t.hp <= 0 && !t.dead) kill(t); }
  function dmgThreat(e, a) { e.hp -= a; e.flash = 0.06; if (e.hp <= 0 && !e.dead) { e.dead = true; G.score += THREAT_TYPES[e.type].score; explode(e.x, e.y, 30, 0, false); } }

  const inTunnel = (x, y, R = 125) => G.M.tunnels.some(([a, b]) => { const dx = b.x - a.x, dy = b.y - a.y, k = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(x - a.x - dx * k, y - a.y - dy * k) < R; });
  function losClear(x1, y1, x2, y2) {
    if (G.M.tunnels) { const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 30); for (let i = 1; i < n; i++) if (!inTunnel(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n, 140)) return false; }                                       // دید مستقیم رادار؛ ساختمان‌ها مانع‌اند
    const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 30));
    for (let i = 1; i < n; i++) if (blocked(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n)) return false;
    return true;
  }
  /* ---------- جنگ الکترونیک، استتار، تانک کمکی ---------- */
  const alerted = g => g.detected || g.reveal > 0;
  const friendsAlive = g => convoyAlive(g).concat(g.atank && !g.atank.dead ? [g.atank] : []);
  function useStealth(o) {
    const g = G; if (!g || mode !== 'play') return; if (g.guest) return guestCmd({ c: 'stealth' });
    o = o || g; const d = o.drone; if (g.ending || d.dead || d.linkLoss > 0 || d.stealth > 0 || o.stLeft <= 0) return;
    o.stLeft--; d.stealth = o.stDur; if (o === g) { Sfx.pick(); g.alert = { text: 'استتار فعال شد — از رادار، ماهواره و موشک‌های دشمن پنهان هستید', t: 2.2 }; }
  }
  function updateEW(dt) {
    const g = G, M = g.M, ew = M.ew; g.reveal = Math.max(0, g.reveal - dt); g.mapJam = Math.max(0, g.mapJam - dt);
    if (!ew || !SETTINGS.ew || g.ending || g.ewOff) return;
    const ewSrc = M.ewSource || (M.jammers ? 'jammer' : null);
    if (ewSrc && !g.targets.some(t => t.type === ewSrc && !t.dead)) { g.ewOff = true; g.mapJam = 0; g.satState = 'idle'; g.alert = { text: 'منبع اختلال‌های الکترونیکی نابود شد — اختلال‌ها پایان یافت', t: 4 }; return; }
    const rnd = (a, b) => a + Math.random() * (b - a);
    if (ew.map) { g.ewT.map -= dt; if (g.ewT.map <= 0) { g.ewT.map = ew.map.every * rnd(0.7, 1.3); g.mapJam = rnd(ew.map.dur[0], ew.map.dur[1]); g.alert = { text: 'هشدار: اختلال الکترونیک — نقشه محو شد', t: 2.5 }; Sfx.hit(); } }
    if (ew.link) { g.ewT.link -= dt; if (g.ewT.link <= 0) { g.ewT.link = ew.link.every * rnd(0.7, 1.3); const a = dronesAlive(g); if (a.length) { const v = a[Math.floor(Math.random() * a.length)]; v.linkLoss = rnd(ew.link.dur[0], ew.link.dur[1]); g.alert = { text: 'هشدار: ارتباط پهپاد با اپراتور قطع شد!', t: 2.5 }; Sfx.hit(); } } }
    if (ew.sat && !g.satDown) {
      const sts = g.targets.filter(t => t.type === 'satstation');
      if (sts.length && sts.every(t => t.dead)) { g.satDown = true; g.satState = 'idle'; g.alert = { text: 'ایستگاه‌های ماهواره نابود شدند — ماهواره از کار افتاد', t: 4 }; return; }
      g.satT -= dt;
      if (g.satState === 'idle' && g.satT <= 0) { g.satState = 'scan'; g.satT = ew.sat.scan; g.alert = { text: 'هشدار: ماهوارهٔ دشمن در حال اسکن است — استتار کنید!', t: 3 }; Sfx.hit(); }
      else if (g.satState === 'scan' && g.satT <= 0) {
        const exp = dronesAlive(g).filter(d => !(d.stealth > 0));
        if (exp.length) {
          g.reveal = ew.sat.reveal; g.alert = { text: 'هشدار: موقعیت شما برای دشمن ارسال شد!', t: 3.5 }; const v = exp[Math.floor(Math.random() * exp.length)];
          for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283; g.threats.push({ type: 'edrone', x: clamp(v.x + Math.cos(a) * 650, 20, M.world.w - 20), y: clamp(v.y + Math.sin(a) * 650, 20, M.world.h - 20), vx: 0, vy: 0, hp: THREAT_TYPES.edrone.hp, flash: 0, dead: false }); }
        } else g.alert = { text: 'اسکن ماهواره ناکام ماند — استتار موفق بود', t: 3 };
        g.satState = 'idle'; g.satT = ew.sat.every * rnd(0.8, 1.2);
      }
    }
  }
  function updateATank(dt) {
    const g = G, t = g.atank; if (!t || t.dead) return;
    if (t.hp <= 0) { t.dead = true; explode(t.x, t.y, 55, 0, false); g.alert = { text: 'تانک کمکی نابود شد!', t: 3 }; return; }
    t.flash = Math.max(0, t.flash - dt); const M = g.M, a = dronesAlive(g); if (!a.length) return;
    let f = a[0], bd = 1e18; a.forEach(d => { const s = Math.hypot(d.x - t.x, d.y - t.y); if (s < bd) { bd = s; f = d; } });
    const dx = f.x - t.x, dy = f.y - t.y, L = Math.hypot(dx, dy);
    if (L > 150) { const sp = (60 + t.lvl * 8) * dt; t.x += dx / L * sp; t.y += dy / L * sp; t.dir = Math.atan2(dy, dx); }
    t.x = clamp(t.x, 30, M.world.w - 30); let ymax = M.world.h - 30; if (g.biome === 'sea') ymax = Math.min(ymax, coastY(M.world, t.x) - 45); t.y = clamp(t.y, 30, ymax);
    t.cd -= dt; let best = null, bd2 = 400;
    g.targets.forEach(e => { if (e.dead || TARGET_TYPES[e.type].air) return; const s = Math.hypot(e.x - t.x, e.y - t.y); if (s < bd2) { bd2 = s; best = e; } });
    if (best) {
      let da = Math.atan2(best.y - t.y, best.x - t.x) - t.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); t.ang += da * Math.min(1, dt * 4);
      if (t.cd <= 0 && !g.ending) {
        t.cd = 2.4 / (1 + 0.1 * t.lvl); const def = TARGET_TYPES[best.type], tof = bd2 / 620; let px = best.x, py = best.y;
        if (best.path && def.speed) { px += Math.cos(best.dir || 0) * def.speed * tof; py += Math.sin(best.dir || 0) * def.speed * tof; }
        g.missiles.push({ x: t.x, y: t.y, tx: px, ty: py, blast: 0.6, dmg: [34, 44, 56][t.lvl - 1], ally: true }); Sfx.fire();
      }
    }
  }

  /* ---------- کاروان خودی (مأموریت اسکورت) ---------- */
  function cvAt(g, s) {
    const p = g.M.convoy.path, cum = g.cvCum; s = clamp(s, 0, g.cvLen); let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
    return { x: p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, y: p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t, dir: Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]) };
  }
  function cvInit(g) {
    const cv = g.M.convoy, p = cv.path; g.cvCum = [0];
    for (let i = 1; i < p.length; i++) g.cvCum.push(g.cvCum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    g.cvLen = g.cvCum[g.cvCum.length - 1];
    for (let i = 0; i < cv.trucks; i++) { const c = { s: 330 - i * 90, hp: cv.hp, max: cv.hp, dead: false, arrived: false, vx: 0, vy: 0 }; Object.assign(c, cvAt(g, c.s)); g.convoy.push(c); }
  }
  const convoyAlive = g => g.convoy.filter(c => !c.dead && !c.arrived);
  const convoyLost = g => g.convoy.filter(c => !c.dead).length < g.M.convoy.minAlive;
  const convoyDone = g => { const a = g.convoy.filter(c => !c.dead); return a.length > 0 && a.every(c => c.arrived); };
  const cvBonus = g => g.convoy.filter(c => !c.dead).length * 300;
  const cvProgress = g => g.guest ? (g.cvp || 0) : (g.convoy.length ? clamp(Math.max(0, ...g.convoy.filter(c => !c.dead).map(c => c.s)) / g.cvLen, 0, 1) : 0);
  function victim(g, x, y) { let b = null, bd = 1e18; dronesAlive(g).forEach(d => { if (d.stealth > 0) return; const s = Math.hypot(d.x - x, d.y - y); if (s < bd) { bd = s; b = d; } }); if (!b) { b = nearestDrone(g, x, y); bd = 1e18; } friendsAlive(g).forEach(c => { const s = Math.hypot(c.x - x, c.y - y); if (s < bd) { bd = s; b = c; } }); return b; }
  function updateConvoy(dt) {
    const g = G; if (!g.convoy.length) return; const sp = g.M.convoy.speed;
    g.convoy.forEach(c => {
      if (c.dead) return;
      if (c.hp <= 0) { c.dead = true; c.vx = c.vy = 0; explode(c.x, c.y, 45, 0, false); g.alert = { text: 'هشدار: یک کامیون کاروان نابود شد!', t: 3 }; return; }
      if (c.arrived) return;
      c.s += sp * dt; const q = cvAt(g, c.s); c.x = q.x; c.y = q.y; c.dir = q.dir; c.vx = Math.cos(q.dir) * sp; c.vy = Math.sin(q.dir) * sp;
      if (c.s >= g.cvLen) { c.arrived = true; c.vx = c.vy = 0; }
    });
  }
  function useFlare(o) {
    const g = G; if (!g || mode !== 'play') return; if (g.guest) return guestCmd({ c: 'flare' });
    o = o || g; if (g.ending || o.drone.dead || o.drone.linkLoss > 0 || o.flareLeft <= 0 || o.flareCd > 0) return;
    o.flareLeft--; o.flareCd = 1.2; const d = o.drone;
    for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283; g.flares.push({ x: d.x, y: d.y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, t: 3 }); }
    if (o === g) Sfx.pick();
  }
  function bossGun(t, def) { const ph = t.phase || 1; return Object.assign({}, def.gun, { burst: [3, 3, 5][ph - 1], cd: def.gun.cd / (1 + 0.25 * (ph - 1)), spread: ph === 3 ? 0.7 : 0.5 }); }
  function bossStep(t, def) {                                              // باس: سه فاز؛ از فاز ۲ پهپاد رها می‌کند
    const g = G, dt = 1 / 60, frac = t.hp / t.max, ph = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    t.shield = g.targets.some(x => x.type === 'shieldgen' && !x.dead);
    if (ph !== (t.phase || 1)) { g.alert = { text: 'هشدار: فرماندهٔ هوایی وارد فاز ' + fa(ph) + ' شد!', t: 3.5 }; Sfx.hit(); g.shake = Math.max(g.shake, 10); }
    t.phase = ph;
  }
  function bossSpawn(t, dt) {
    const g = G, M = g.M, ph = t.phase || 1; if (ph < 2 || g.ending) return;
    t.spT = (t.spT === undefined ? 4 : t.spT) - dt;
    if (t.spT > 0) return; t.spT = (ph === 2 ? 9 : 6) / g.stat.diff.rate;
    const n = ph === 2 ? 2 : 3;
    for (let i = 0; i < n && g.threats.filter(e => !e.dead).length < 8; i++) { const a = Math.random() * 6.283; g.threats.push({ type: 'edrone', x: clamp(t.x + Math.cos(a) * 60, 20, M.world.w - 20), y: clamp(t.y + Math.sin(a) * 60, 20, M.world.h - 20), vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, hp: THREAT_TYPES.edrone.hp, flash: 0, dead: false }); }
  }
  /* ---------- رادار سولار و موشک‌باران کاتیوشا ---------- */
  function blastDrones(x, y, r, dmg) {
    const g = G, df = g.stat.diff;
    dronesAlive(g).forEach(d => { const s = Math.hypot(d.x - x, d.y - y); if (s < r + 14) { d.hp -= dmg * df.dmg * (1 - Math.min(1, s / (r + 14)) * 0.5); if (d === g.drone) { g.hitFlash = 1; g.shake = Math.max(g.shake, 7); Sfx.hit(); } } });
    friendsAlive(g).forEach(c => { if (Math.hypot(c.x - x, c.y - y) < r + (c.r || 18)) { c.hp -= dmg * 0.8; c.flash = 0.1; } });
  }
  function solarFire(fx, fy) {
    const g = G, pits = g.targets.filter(p => p.type === 'katyusha' && !p.dead);
    g.solarMarks.push({ x: fx, y: fy, t: 3.6, max: 3.6 });
    g.alert = { text: 'هشدار: رادار سولار موقعیت دقیق شما را یافت — موشک‌باران کاتیوشا! فرار کنید', t: 3.5 }; Sfx.hit();
    pits.forEach((p, k) => {
      p.up = 5.5;
      for (let i = 0; i < 6; i++) g.sched.push({ t: 0.9 + k * 0.3 + i * 0.18, run: () => {
        if (p.dead) return; const a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * 120;
        g.rockets.push({ x0: p.x, y0: p.y, x1: clamp(fx + Math.cos(a) * rr, 0, g.M.world.w), y1: clamp(fy + Math.sin(a) * rr, 0, g.M.world.h), t: 0, dur: 2.2 + Math.random() * 0.4 }); if (i % 3 === 0) Sfx.rocket();
      } });
    });
  }
  function solarStep(t, sd, dt) {                                           // رادار سولار: قفل دقیق موقعیت؛ حرکت سریع، استتار و ساختمان قفل را کند یا قطع می‌کنند
    const g = G; t.sc = Math.max(0, (t.sc || 0) - dt);
    let tgt = null, bd = 1e18;
    dronesAlive(g).forEach(d => { if (d.stealth > 0) return; const s = Math.hypot(d.x - t.x, d.y - t.y); if (s < sd.range * g.rangeMul && s < bd && losClear(t.x, t.y, d.x, d.y)) { bd = s; tgt = d; } });
    if (t.sc > 0 || g.ending || !tgt) { t.lk = Math.max(0, (t.lk || 0) - dt * (tgt ? 0.5 : 0.4)); g.solarLk = Math.max(g.solarLk, t.lk); return; }
    const spd = Math.hypot(tgt.vx, tgt.vy), rate = (0.55 - 0.33 * Math.min(1, spd / 150)) * (g.reveal > 0 ? 3 : 1);
    const was = t.lk || 0; t.lk = was + rate * dt;
    if (was < 0.5 && t.lk >= 0.5 && !g.alert) g.alert = { text: 'هشدار: رادار سولار در حال قفل‌کردن موقعیت شماست — حرکت کنید یا استتار کنید', t: 2.5 };
    if (t.lk >= 1) { t.lk = 0; t.sc = sd.cd / g.stat.diff.rate; solarFire(tgt.x, tgt.y); }
    g.solarLk = Math.max(g.solarLk, t.lk);
  }
  function updateRockets(dt) {
    const g = G; g.solarMarks = g.solarMarks.filter(m => (m.t -= dt) > 0);
    for (let i = g.rockets.length - 1; i >= 0; i--) {
      const r = g.rockets[i]; r.t += dt; const p = Math.min(1, r.t / r.dur);
      spawn({ k: 'smoke', x: r.x0 + (r.x1 - r.x0) * p, y: r.y0 + (r.y1 - r.y0) * p - Math.sin(p * Math.PI) * 140, vx: 0, vy: 0, life: 0.6, max: 0.6, r: 5 });
      if (r.t >= r.dur) { g.rockets.splice(i, 1); explode(r.x1, r.y1, 50, 0, false, Math.random() < 0.6); blastDrones(r.x1, r.y1, 50, 14); }
    }
  }
  function sniperStep(t, sn, d, dist, dt) {                                 // تک‌تیرانداز: نشانه‌روی لیزری، سپس شلیک دقیق به محل نقطهٔ لیزر
    const g = G;
    if (t.scd > 0) { t.scd -= dt; t.sa = 0; return; }
    if (dist < sn.range * g.rangeMul && !g.ending && losClear(t.x, t.y, d.x, d.y)) {
      if (!t.sa) { t.lx = d.x; t.ly = d.y; t.sa = 0.001; }
      t.sa += dt; const q = Math.min(1, dt * sn.track); t.lx += (d.x - t.lx) * q; t.ly += (d.y - t.ly) * q;
      g.sniperLines.push({ x1: t.x, y1: t.y, x2: t.lx, y2: t.ly, p: Math.min(1, t.sa / sn.aim) });
      if (t.sa >= sn.aim) {
        const a = Math.atan2(t.ly - t.y, t.lx - t.x), ex = t.x + Math.cos(a) * sn.range, ey = t.y + Math.sin(a) * sn.range;
        dronesAlive(g).forEach(dd => { if (segDist(dd.x, dd.y, t.x, t.y, ex, ey) < 18 && losClear(t.x, t.y, dd.x, dd.y)) { dd.hp -= sn.dmg * g.stat.diff.dmg; if (dd === g.drone) { g.hitFlash = 1; g.shake = Math.max(g.shake, 6); Sfx.hit(); } } });
        g.tracers.push({ x1: t.x, y1: t.y, x2: ex, y2: ey, life: 0.12 }); Sfx.snipe();
        t.scd = sn.cd / (g.stat.diff.rate * (alerted(g) ? 1.35 : 1)); t.sa = 0;
      }
    } else t.sa = Math.max(0, (t.sa || 0) - dt * 2);
  }
  function updateMind(dt) {                                                 // مأموریت ۱۴: دیوارهای متحرک و زره سازگارشونده
    const g = G;
    if (g.walls) {
      const cyc = g.t % 16, odd = Math.floor(g.t / 16) % 2, q = Math.min(1, cyc / 1.5), k = odd ? q : (g.t < 16 ? 0 : 1 - q);
      g.walls.forEach(w => { w.x = w.bx + w.ax * k; w.y = w.by + w.ay * k; });
      if (cyc > 13 && cyc - dt <= 13) g.alert = { text: 'هشدار: دیوارها تا ۳ ثانیهٔ دیگر جابه‌جا می‌شوند', t: 2.5 };
    }
    if (!g.M.adapt) return;
    if (g.beamOn) g.use.laser += dt;
    g.use.missile += (g.shots - g.use.shots) * 0.9; g.use.shots = g.shots; g.adaptT -= dt;
    if (g.adaptT <= 4 && !g.next && g.use.laser + g.use.missile > 0) { g.next = g.use.laser > g.use.missile ? 'laser' : 'missile'; g.alert = { text: 'هوش مصنوعی در حال ساخت زره ضد' + (g.next === 'laser' ? 'لیزر' : 'موشک') + ' است — سلاح را عوض کنید', t: 4 }; }
    if (g.adaptT <= 0) { g.resist = g.next; g.next = null; g.adaptT = 30; g.use.laser = 0; g.use.missile = 0; }
  }
  function updateCave(dt) {
    const g = G, d = g.drone;
    if (!g.M.tunnels) return;
    g.hitCd -= dt;
    const moved = Math.hypot(d.x - g.last.x, d.y - g.last.y) / Math.max(dt, 0.001);
    if (!inTunnel(d.x, d.y)) {                                                // برخورد با دیواره
      d.x = g.last.x; d.y = g.last.y;
      if (g.hitCd <= 0) { d.hp -= 8; g.hitCd = 0.7; g.noise += 12; g.alert = { text: 'برخورد با دیواره!', t: 1 }; Sfx.hit(); }
    } else g.last = { x: d.x, y: d.y };
    const ch = g.M.chargers.some(c => Math.hypot(d.x - c.x, d.y - c.y) < 90);
    g.bat = clamp(g.bat + dt * (ch ? 20 : -(0.7 + (moved > 40 ? 0.8 : 0))), 0, 100);
    if (g.bat <= 0) d.hp -= 8 * dt;
    g.noise = clamp(g.noise + (g.beamOn ? 14 : 0) * dt + (g.shots - g.shotN) * 22 + (moved > 130 ? 8 : -6) * dt, 0, 100); g.shotN = g.shots;
    if (!g.rock && (g.noise >= 100 || (g.esc !== null && Math.random() < dt * 0.5))) { g.rock = { x: d.x, y: d.y, t: 1.5 }; g.noise = Math.min(g.noise, 45); g.alert = { text: 'سقف ترک خورد — کنار بروید!', t: 1.5 }; }
    if (g.rock && (g.rock.t -= dt) <= 0) { if (Math.hypot(d.x - g.rock.x, d.y - g.rock.y) < 100) d.hp -= 30; Sfx.hit(); g.rock = null; }
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) g.seen.add((Math.floor(d.x / 100) + i) + ',' + (Math.floor(d.y / 100) + j));
    const core = g.targets.find(t => t.type === 'aicore'), exit = g.targets.find(t => t.type === 'exit');
    if (core.dead && g.esc === null) { g.esc = 60; g.alert = { text: 'تونل دارد می‌ریزد! ۶۰ ثانیه تا ورودی', t: 4 }; }
    if (g.esc !== null) { g.esc -= dt; if (Math.hypot(d.x - exit.x, d.y - exit.y) < 130) exit.dead = true; else if (g.esc <= 0) d.hp = 0; }
  }
  function updateLone(dt) {
    const g = G, d = g.drone, L = g.lone;
    if (!L) return;
    g.helpers = [];
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), warm = g.M.wrecks.some(w => dist(w, d) < 110);
    const speed = dist(d, g.last) / Math.max(dt, 0.001);
    L.warm = clamp(L.warm + dt * (warm ? 25 : g.beamOn ? 2 : -1.8), 0, 100);
    const f = 0.55 + 0.45 * L.warm / 100; d.x = g.last.x + (d.x - g.last.x) * f; d.y = g.last.y + (d.y - g.last.y) * f; g.last = { x: d.x, y: d.y };
    g.bat = clamp(g.bat + dt * (warm ? 9 : g.beamOn ? -6 : -0.6), 0, 100);
    if (L.warm <= 0 || g.bat <= 0) d.hp -= 6 * dt;
    // شکارچی: فلر > گرمای لیزر/سرعت > گشت‌زنی (کنار آتش دیده نمی‌شوید)
    const fl = g.flares[g.flares.length - 1], seen = !warm && d.stealth <= 0 && (dist(L, d) < 260 || ((g.beamOn || speed > 130) && dist(L, d) < 1000) || L.wait !== null);
    if (fl) { L.tx = fl.x; L.ty = fl.y; } else if (seen) { L.tx = d.x; L.ty = d.y; }
    else if (Math.hypot(L.tx - L.x, L.ty - L.y) < 40) { L.tx = clamp(d.x + (Math.random() - 0.5) * 1400, 0, g.M.world.w); L.ty = clamp(d.y + (Math.random() - 0.5) * 1400, 0, g.M.world.h); }
    const a = Math.atan2(L.ty - L.y, L.tx - L.x), v = (L.wait !== null ? 115 : seen ? 100 : 65) * dt; L.x += Math.cos(a) * v; L.y += Math.sin(a) * v;
    const near = dist(L, d);
    if (near < 70 && !warm) d.hp -= 25 * dt;
    if (near < 450 && (L.heart -= dt) <= 0) { L.heart = 0.25 + near / 600; Sfx.empty(); }
    $('game').style.transform = near < 300 ? 'translate(' + (Math.random() - 0.5) * (300 - near) / 30 + 'px,' + (Math.random() - 0.5) * (300 - near) / 30 + 'px)' : '';
    let best = 1e9;
    g.M.beacons.forEach((b, i) => {
      if (L.got[i] >= 4) return;
      const q = dist(b, d); best = Math.min(best, q);
      if (q < 90) { L.got[i] += dt; if (L.got[i] >= 4) g.alert = { text: 'فرستنده روشن شد', t: 2 }; }
    });
    if (best < 1e9 && (L.beep -= dt) <= 0) { L.beep = clamp(best / 700, 0.15, 2.5); Sfx.pick(); }
    if (best === 1e9 && L.wait === null) { L.wait = 90; g.alert = { text: 'سیگنال ارسال شد. دوام بیاورید… او هم شنید.', t: 4 }; }
    if (L.wait !== null && (L.wait -= dt) <= 0) g.targets[0].dead = true;
  }
  function updateSpy(dt) {
    const g = G, d = g.drone, S = g.spy;
    if (!S) return;
    g.helpers = [];
    const dist = o => Math.hypot(o.x - d.x, o.y - d.y), say = (text, t = 3) => { g.alert = { text, t }; };
    const move = (o, v) => { if (!o.path || o.dead) return; const p = o.path[o.wp], a = Math.atan2(p[1] - o.y, p[0] - o.x); o.ang = o.dir = a; o.x += Math.cos(a) * v * dt; o.y += Math.sin(a) * v * dt; if (Math.hypot(p[0] - o.x, p[1] - o.y) < 10) o.wp = (o.wp + 1) % o.path.length; };
    S.guards.forEach(o => move(o, 70)); S.list.forEach(o => move(o, 45));
    const seen = d.stealth <= 0 && S.guards.some(o => dist(o) < 190);
    S.det = clamp(S.det + dt * (seen ? 28 : S.strike && d.stealth <= 0 ? 5 : -7), 0, 100);
    if (S.det >= 100) { d.hp -= 14 * dt; say('لو رفتید! فرار کنید یا استتار بزنید', 0.5); }
    let near = null;
    S.list.forEach(o => { if (o.dead) return; const q = dist(o); if (q < 260) { o.id = Math.min(3, o.id + dt); if (!near || q < dist(near)) near = o; } });
    const press = g.spyPress && !S.held; S.held = g.spyPress;
    if (press && !S.strike) {
      if (!near || near.id < 3) say('هنوز هدفی شناسایی نشده؛ نزدیک بمانید', 2);
      else { S.strike = { o: near, t: 10 }; S.sorties--; say('جنگنده در راه است؛ هدف را در دید نگه دارید', 3); }
    }
    const k = S.strike;
    if (k) {
      if (dist(k.o) > 340) { S.strike = null; say('تماس با هدف قطع شد؛ سورتی هدر رفت'); }
      else if ((k.t -= dt) <= 0) {
        S.strike = null; const o = k.o;
        if (o.kind !== 'sam' && S.phase === 0) say('پدافند فعال بود؛ جنگنده مجبور به بازگشت شد');
        else { o.dead = true; S.boom = { x: o.x, y: o.y, t: 1.5 }; Sfx.boom();
          if (o.real) say('هدف تأیید و منهدم شد');
          else if (o.kind === 'car') { d.hp = 0; say('غیرنظامی‌ها هدف قرار گرفتند؛ عملیات شکست خورد', 5); }
          else say('ماکت بود! اطلاعات غلط فرستادید');
          if (o.real && o.kind === 'car') g.targets[0].dead = true;
        }
      }
    }
    if (S.boom && (S.boom.t -= dt) <= 0) S.boom = null;
    const left = kind => S.list.filter(o => o.kind === kind && o.real && !o.dead).length;
    if (S.phase === 0 && !left('sam')) { S.phase = 1; S.list = S.list.filter(o => o.kind !== 'sam'); say('آسمان باز شد. انبار واقعی را پیدا کنید', 4); }
    if (S.phase === 1 && !left('depot')) {
      S.phase = 2; const real = Math.floor(Math.random() * 3);
      S.list = [350, 900, 1450].map((y, i) => ({ type: 'tank', kind: 'car', real: i === real, x: 2500, y, path: [[2500, y], [900, y]], wp: 1, id: 0, dead: false, ang: 0, dir: 0, flash: 0, smoke: 0, hp: 1, max: 1 }));
      say('فرمانده سوار یکی از سه خودرو شد! ۴۵ ثانیه', 4);
    }
    if (S.phase === 2 && !g.targets[0].dead) { S.left -= dt; if (S.left <= 0) { d.hp = 0; say('فرمانده فرار کرد', 5); } }
    if (S.sorties <= 0 && !S.strike && !g.targets[0].dead) { d.hp = 0; say('سورتی پرواز تمام شد', 5); }
  }
  function askCode(S) {
    const sym = ['▲', '●', '■'], seq = [0, 1, 2].map(() => sym[Math.floor(Math.random() * 3)]), el = document.createElement('div');
    el.id = 'code'; el.style.cssText = 'position:absolute;top:64px;left:50%;transform:translateX(-50%);z-index:20;background:#000c;color:#fff;padding:8px;border-radius:10px;text-align:center;font-size:22px;direction:ltr';
    const t = document.createElement('div'); t.textContent = 'برج: ' + seq.join(' '); el.appendChild(t);
    setTimeout(() => { t.textContent = '؟ ؟ ؟'; }, 2000);
    sym.forEach(s => { const b = document.createElement('button'); b.textContent = s; b.style.cssText = 'position:static;font-size:26px;width:56px;height:46px;margin:4px';
      b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); const c = S.code; if (!c) return;
        if (s !== c.seq[c.i]) { S.sus += 35; S.code = null; el.remove(); } else if (++c.i === 3) { S.code = null; el.remove(); } };
      el.appendChild(b); });
    el.style.pointerEvents = 'auto'; $('btnFire').parentElement.appendChild(el);
    S.code = { seq, i: 0, t: 8, el };
  }
  function updateMole(dt) {
    const g = G, d = g.drone, S = g.mole;
    if (!S) return;
    g.helpers = [];
    const dist = o => Math.hypot(o.x - d.x, o.y - d.y), say = (text, t = 3) => { g.alert = { text, t }; };
    const speed = Math.hypot(d.x - g.last.x, d.y - g.last.y) / Math.max(dt, 0.001); g.last = { x: d.x, y: d.y };
    const off = Math.min(...g.M.route.slice(1).map((b, i) => { const a = g.M.route[i], dx = b[0] - a[0], dy = b[1] - a[1], k = clamp(((d.x - a[0]) * dx + (d.y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(d.x - a[0] - dx * k, d.y - a[1] - dy * k); }));
    let watched = false;
    S.guards.forEach(o => {
      const p = o.path[o.wp], a = Math.atan2(p[1] - o.y, p[0] - o.x); o.ang = o.dir = a; o.x += Math.cos(a) * 60 * dt; o.y += Math.sin(a) * 60 * dt; if (Math.hypot(p[0] - o.x, p[1] - o.y) < 10) o.wp = 1 - o.wp;
      const rel = Math.atan2(d.y - o.y, d.x - o.x) - a; if (dist(o) < 260 && Math.cos(rel) > 0.75) watched = true;
      if (S.blown && dist(o) < 280) d.hp -= 9 * dt;
    });
    const T = S.tail, ta = Math.atan2(d.y - T.y, d.x - T.x); T.dir = ta;
    if (S.blown || dist(T) > 200) { const v = (S.blown ? 125 : 80) * dt; T.x += Math.cos(ta) * v; T.y += Math.sin(ta) * v; }
    if (S.blown) { if (dist(T) < 90) d.hp -= 18 * dt; if (dist(g.M.start) < 130) g.targets[0].dead = true; return; }
    const near = dist(T) < 260, fast = speed > g.stat.speed * 0.75, odd = off > 100;
    S.sus = clamp(S.sus + dt * ((fast ? 18 : 0) + (odd ? (near ? 14 : 8) : 0) + (watched && S.plant ? 55 : 0) || -5), 0, 100);
    S.warn = watched && S.plant ? 'نگهبان شما را می‌بیند!' : fast ? 'آرام‌تر!' : odd ? 'خارج از مسیر' : '';
    const press = g.spyPress && !S.held; S.held = g.spyPress;
    const i = g.M.sites.findIndex((s, n) => !S.done[n] && dist(s) < 90);
    if (press && i >= 0 && !S.plant) S.plant = { i, t: 3 };
    if (S.plant) {
      if (dist(g.M.sites[S.plant.i]) >= 90) S.plant = null;
      else if ((S.plant.t -= dt) <= 0) { S.done[S.plant.i] = 1; S.plant = null; if (S.fuse === null) S.fuse = 90; say('بمب کار گذاشته شد'); }
    }
    if (!S.code && (S.codeT -= dt) <= 0) { askCode(S); S.codeT = 35; }
    if (S.code && (S.code.t -= dt) <= 0) { S.code.el.remove(); S.code = null; S.sus += 35; say('رمز دیر شد!'); }
    const all = S.done.every(Boolean);
    if (S.fuse !== null) { S.fuse -= dt; if (all) S.fuse = Math.min(S.fuse, 5); }
    const early = S.sus >= 100 || (S.fuse !== null && S.fuse <= 0 && !all);
    if (early) { d.hp = 0; say('هویت شما پیش از پایان کار لو رفت', 5); }
    else if (all && S.fuse <= 0) { S.blown = true; Sfx.boom(); d.hp *= 0.5; say('انفجار! لو رفتید، به ورودی فرار کنید', 5); }
    if ((S.blown || early) && S.code) { S.code.el.remove(); S.code = null; }
  }
  function updateAngel(dt) {
    const g = G, d = g.drone, A = g.angel;
    if (!A) return;
    g.helpers = [];
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), say = (text, t = 3) => { g.alert = { text, t }; }, fail = text => { d.hp = 0; say(text, 5); };
    const step = (o, tx, ty, v) => { const q = Math.hypot(tx - o.x, ty - o.y); if (q < 6) return true; const k = Math.min(1, v * dt / q); o.ang = Math.atan2(ty - o.y, tx - o.x); o.x += (tx - o.x) * k; o.y += (ty - o.y) * k; return false; };
    if (A.mode !== 'prone') step(A, A.tx, A.ty, 60 * (0.5 + A.hp / 200));
    A.hp -= 0.45 * dt;
    const bush = A.mode === 'hide' && g.M.bushes.some(b => Math.hypot(b[0] - A.x, b[1] - A.y) < 40);
    A.cool -= dt; A.lure -= dt;
    if (g.spyPress && A.cool <= 0) { A.lure = 5; A.cool = 12; A.lx = d.x; A.ly = d.y; Sfx.hit(); say('آژیر: گشتی‌ها به سمت شما می‌آیند', 2); }
    let seen = false;
    A.guards.forEach(o => {
      if (A.lure > 0 && Math.hypot(A.lx - o.x, A.ly - o.y) < 420) step(o, A.lx, A.ly, 75);
      else if (A.heli && dist(o, g.M.lz) < 900 && dist(o, g.M.lz) > 230) step(o, g.M.lz.x, g.M.lz.y, 28);
      else if (step(o, o.path[o.wp][0], o.path[o.wp][1], 48)) o.wp = 1 - o.wp;
      if (!bush && dist(o, A) < (A.mode === 'prone' ? 60 : 170)) seen = true;
      if (dist(o, d) < 150 && d.stealth <= 0) d.hp -= 6 * dt;
    });
    A.seen = clamp(A.seen + dt * (seen ? 40 : -12), 0, 100);
    if (A.seen >= 100) fail('خلبان اسیر شد');
    else if (A.hp <= 0) fail('خلبان از خونریزی از پا درآمد');
    else if (g.M.mines.some(m => Math.hypot(m[0] - A.x, m[1] - A.y) < 28)) { Sfx.boom(); fail('خلبان روی مین رفت'); }
    if (!A.medUsed && !A.kit && dist(d, g.M.med) < 60) { A.kit = true; say('امداد برداشته شد؛ به خلبان برسانید'); }
    if (A.kit && dist(d, A) < 60) { A.kit = false; A.medUsed = true; A.hp = 100; say('خونریزی بند آمد'); }
    if (!A.heli && dist(A, g.M.lz) < 550) { A.heli = { t: 20, wait: 30 }; say('بالگرد در راه است؛ گشتی‌ها هم شنیدند', 4); }
    const h = A.heli;
    if (h) { if (h.t > 0) h.t -= dt; else { h.wait -= dt; if (dist(A, g.M.lz) < 90) g.targets[0].dead = true; else if (h.wait <= 0) fail('بالگرد بدون خلبان رفت'); } }
  }
  function buttons(list) {
    const bar = document.createElement('div'); bar.id = 'code'; bar.style.cssText = 'position:absolute;bottom:12px;left:42%;transform:translateX(-50%);z-index:20;display:flex;gap:6px;pointer-events:auto';
    list.forEach(([label, fn]) => { const b = document.createElement('button'); b.textContent = label; b.style.cssText = 'position:static;width:auto;height:auto;font:inherit;font-size:14px;padding:10px 12px;border-radius:10px;background:#000c;color:#fff;border:2px solid #6a8f4f';
      b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); fn(b); }; bar.appendChild(b); });
    $('btnFire').parentElement.appendChild(bar);
  }
  function updateFinale(dt) {
    const g = G, d = g.drone, F = g.fin;
    if (!F) return;
    g.helpers = [];
    const say = (text, t = 3) => { g.alert = { text, t }; }, of = type => g.targets.filter(t => t.type === type);
    if (of('friend').some(t => !t.dead && t.hp < t.max - 40)) { d.hp = 0; say('به نیروی خودی آسیب زدید', 5); }
    if (F.act === 1) {
      d.x = Math.min(d.x, 1290);
      if (of('antenna').every(t => t.dead)) { F.act = 2; of('friend').forEach(t => { t.dead = true; }); say('پرده دوم: خاموشی. وارد تونل شوید', 4); }
    }
    if (F.act >= 2 && d.x > 1300 && d.x < 2300 && Math.abs(d.y - 450) > 120) { d.y = 450 + Math.sign(d.y - 450) * 120; d.hp -= 10 * dt; }
    if (F.act === 2 && d.x > 2320) { F.act = 3; say('پرده سوم: همرزم. دکمه را وقتی نور خاموش است بزنید', 4);
      buttons([['همرزم: برو', b => { F.go = !F.go; b.textContent = F.go ? 'همرزم: بایست' : 'همرزم: برو'; }]]); }
    if (F.act === 3) {
      d.x = Math.min(d.x, 2890);
      F.lit = g.t % 5 < 2.2; F.soon = !F.lit && g.t % 5 > 4.2;
      if (F.go) { F.px += 55 * dt; if (F.lit && g.t % 5 > 0.4 && F.px > 2520 && F.px < 2840) { d.hp = 0; say('نورافکن همرزم را دید', 5); } }
      if (F.px >= 2880) { F.act = 4; document.getElementById('code').remove(); say('در باز شد. پرده چهارم: آینه', 4); }
    }
    if (F.act === 4) {
      F.trail.push({ x: d.x, y: d.y, t: g.t });
      while (F.trail.length > 1 && F.trail[1].t <= g.t - 4) F.trail.shift();
      const m = F.trail[0]; F.safe -= dt;
      if (F.hits < 3 && m.t <= g.t - 3.9) { F.mx = m.x; F.my = m.y; if (Math.hypot(d.x - m.x, d.y - m.y) < 45) d.hp -= 20 * dt; }
      g.M.traps.forEach((q, i) => {
        const age = g.t - F.armed[i], on = age > 2 && age < 6, near = (x, y) => Math.hypot(x - q[0], y - q[1]) < 80;
        if (near(d.x, d.y) && age > 7) F.armed[i] = g.t;
        if (on && near(d.x, d.y)) d.hp -= 25 * dt;
        if (on && F.hits < 3 && F.safe <= 0 && near(F.mx, F.my)) { F.hits++; F.safe = 5; Sfx.boom(); say('آینه آسیب دید: ' + F.hits + ' از ۳'); }
      });
      if (F.hits >= 3 && d.x > 3950 && !F.choice) { F.choice = 'ask'; say('هسته اینجاست. انتخاب کنید', 5);
        const pick = c => { F.choice = c; F.wait = 5; document.getElementById('code').remove();
          const el = document.createElement('div'); el.id = 'ending'; el.textContent = c === 'die' ? 'پهپاد شما هسته را نابود کرد و دیگر برنگشت. همرزمتان زنده ماند و آسمان آرام شد.' : 'زنده برگشتید. اما در عمق زمین، چراغ هسته دوباره روشن شد…';
          el.style.cssText = 'position:fixed;top:30%;left:10%;right:10%;z-index:99;background:#000e;color:#fff;padding:16px;border-radius:12px;text-align:center;direction:rtl;pointer-events:none';
          document.body.appendChild(el); setTimeout(() => el.remove(), 9000); };
        buttons([['فدا کردن پهپاد', () => pick('die')], ['فرار', () => pick('run')]]); }
      if (F.wait > 0 && (F.wait -= dt) <= 0) g.targets[0].dead = true;
    }
  }
  const flow = (x, y) => [42, 32 * Math.sin(x / 330)];
  function updateSea(dt) {
    const g = G, d = g.drone, S = g.sea;
    if (!S) return;
    g.helpers = [];
    const say = (text, t = 3) => { g.alert = { text, t }; }, near = (p, x, y, r) => Math.hypot(p[0] - x, p[1] - y) < r;
    const own = Math.hypot(d.x - g.last.x, d.y - g.last.y) / Math.max(dt, 0.001);          // سرعت خود پهپاد، بدون جریان
    if (!g.M.wrecks.some(w => near(w, d.x, d.y, 100))) { const [u, v] = flow(d.x, d.y); d.x = clamp(d.x + u * dt, 20, g.M.world.w - 20); d.y = clamp(d.y + v * dt, 20, g.M.world.h - 20); }
    g.last = { x: d.x, y: d.y };
    S.ping -= dt; S.cool -= dt;
    S.o2 = clamp(S.o2 + dt * (g.M.bubbles.some(b => near(b, d.x, d.y, 80)) ? 22 : -1.1), 0, 100);
    if (S.o2 <= 0) d.hp -= 9 * dt;
    g.M.seamines.forEach((m, i) => { if (!S.hit[i] && near(m, d.x, d.y, 40)) { S.hit[i] = 1; d.hp -= 35; Sfx.boom(); say('برخورد با مین دریایی', 2); } });
    const press = g.spyPress && !S.held; S.held = g.spyPress;
    if (press && S.mines > 0) { S.mines--; S.drop.push({ x: d.x, y: d.y, t: 40 }); }
    S.drop.forEach(m => {
      const [u, v] = flow(m.x, m.y); m.x += u * 1.6 * dt; m.y += v * 1.6 * dt; m.t -= dt;
      g.M.parts.forEach((p, i) => { if (m.t > 0 && !S.done[i] && near(p, m.x, m.y, 75)) { S.done[i] = 1; m.t = 0; Sfx.boom(); say('بخشی از پایگاه منهدم شد'); } });
    });
    S.drop = S.drop.filter(m => m.t > 0 && m.x < g.M.world.w);
    const all = S.done.every(Boolean), dist = Math.hypot(d.x - S.bx, d.y - S.by);
    if (own > 50 && dist < 380) { S.lx = d.x; S.ly = d.y; }                                 // فقط صدا را می‌شنود
    const a = Math.atan2(S.ly - S.by, S.lx - S.bx), gap = Math.hypot(S.lx - S.bx, S.ly - S.by);
    if (gap > 20) { S.bx += Math.cos(a) * (all ? 95 : 75) * dt; S.by += Math.sin(a) * (all ? 95 : 75) * dt; } else { S.lx = 400 + Math.random() * 1900; S.ly = 150 + Math.random() * 1300; }
    if (dist < 80) d.hp -= 22 * dt;
    if (dist < 400 && g.t % 1.2 < dt) { Sfx.empty(); say('زیردریایی نزدیک است — بی‌حرکت بمانید', 1); }
    if (!all && S.mines <= 0 && !S.drop.length) { d.hp = 0; say('مین تمام شد', 5); }
    if (all && Math.hypot(d.x - g.M.start.x, d.y - g.M.start.y) < 130) g.targets[0].dead = true;
  }
  const resist = w => G.resist === w ? 0.35 : 1;
  function updateTargets(dt) {
    const g = G, M = g.M, df = g.stat.diff; let alive = 0, danger = false, seen = false; g.sniperLines = []; g.solarLk = 0; g.pitsOpen = g.targets.some(t => t.type === 'solar') && !g.targets.some(t => t.type === 'solar' && !t.dead);
    if (M.hunter && !g.targets.some(t => t.type === 'hunter') && !g.targets.some(t => t.type === 'solar' && !t.dead)) {   // فاز ۳
      const def = TARGET_TYPES.hunter, x = M.world.w - 200, y = M.world.h / 2;
      g.targets.push({ type: 'hunter', x, y, sx: x, sy: y, hp: def.hp, max: def.hp, dead: false, ang: Math.PI, dir: Math.PI, wp: 1, cd: 1, flash: 0, smoke: 0, hcd: 4, ct: 0 });
      g.alert = { text: 'فاز نهایی: پهپاد شکارچی وارد میدان شد!', t: 4 }; Sfx.hit();
    }
    g.targets.forEach(t => { if (t.type === 'exit') return;
      const def = TARGET_TYPES[t.type]; t.flash = Math.max(0, t.flash - dt);
      if (t.dead) {
        if (def.smoke === false) return;
        t.smoke -= dt; if (t.smoke <= 0) { t.smoke = 0.25 + Math.random() * 0.3; spawn({ k: 'smoke', x: t.x, y: t.y, vx: 5, vy: -22, life: 1.6, max: 1.6, r: 9 }); }
        return;
      }
      alive++;
      if (def.antiStealth) dronesAlive(g).forEach(q => { if (q.stealth > 0 && Math.hypot(q.x - t.x, q.y - t.y) < def.antiStealth) { q.stealth = 0; if (q === g.drone) g.alert = { text: 'برج ضداستتار استتار شما را شکست!', t: 2.5 }; } });
      if (def.hunter) {                                                       // ۳ ثانیه پنهان، ۴ ثانیه آشکار
        const was = t.cloak; t.ct = (t.ct || 0) + dt; t.cloak = t.ct % 7 < 3;
        if (was && !t.cloak) { t.cd = 0.8; g.alert = { text: 'شکارچی آشکار شد — شلیک کنید و جاخالی بدهید!', t: 1.5 }; }
      }
      let d = nearestDrone(g, t.x, t.y), spd = Math.hypot(d.vx, d.vy), dx = d.x - t.x, dy = d.y - t.y, dist = Math.hypot(dx, dy), want = Math.atan2(dy, dx);
      if (def.detect && dist < def.detect.range && spd > def.detect.speed && !(d.stealth > 0) && losClear(t.x, t.y, d.x, d.y)) seen = true;
      if ((g.convoy.length || g.atank) && def.gun && !def.antiair) {                      // دشمن به کامیون‌های کاروان هم شلیک می‌کند
        let cv = null, cd = 1e9; friendsAlive(g).forEach(c => { const s = Math.hypot(c.x - t.x, c.y - t.y); if (s < cd) { cd = s; cv = c; } });
        if (cv && cd < dist && cd < def.gun.range * 1.1) { d = cv; dx = cv.x - t.x; dy = cv.y - t.y; dist = cd; want = Math.atan2(dy, dx); }
      }
      if (def.chase && dist < def.chase && !(d.stealth > 0)) {                                  // هلیکوپتر: درگیری و چرخش دور پهپاد
        const sg = Math.sin(g.t * 0.4) > 0 ? 1 : -1, mv = dist > (def.hold ? def.hold[1] : 330) ? 1.3 : dist < (def.hold ? def.hold[0] : 230) ? -1 : 0;
        t.x = clamp(t.x + Math.cos(want) * def.speed * mv * dt - Math.sin(want) * sg * 35 * dt, 30, M.world.w - 30);
        t.y = clamp(t.y + Math.sin(want) * def.speed * mv * dt + Math.cos(want) * sg * 35 * dt, 30, M.world.h - 30); t.dir = want;
      } else if (t.path) {
        const p = t.path[t.wp], mx = p[0] - t.x, my = p[1] - t.y, ml = Math.hypot(mx, my), stp = def.speed * dt;
        if (ml <= stp) t.wp = (t.wp + 1) % t.path.length; else { t.x += mx / ml * stp; t.y += my / ml * stp; t.dir = Math.atan2(my, mx); }
      }
      if (def.gun || t.type === 'tank') { let da = want - t.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); t.ang += da * Math.min(1, dt * (def.turret || 5)); }
      if (def.sniper) sniperStep(t, def.sniper, d, d.stealth > 0 ? 1e9 : dist, dt);
      if (def.underground) { if (g.pitsOpen) t.up = 1e3; else t.up = Math.max(0, (t.up || 0) - dt); }
      if (def.solar) solarStep(t, def.solar, dt);
      if (def.boss) { bossStep(t, def); bossSpawn(t, dt); }
      const gn = t.cloak || (g.M.tunnels && g.noise < 30 && Math.hypot(g.drone.x - t.x, g.drone.y - t.y) > 230) ? null : def.boss ? bossGun(t, def) : def.gun;
      if (gn && !(d.stealth > 0) && dist < gn.range * g.rangeMul * (alerted(g) ? 1.15 : 1)) {
        if (def.danger) danger = true; t.cd -= dt;
        if (t.cd <= 0 && !g.ending) {
          t.cd = gn.cd / (df.rate * (alerted(g) ? 1.35 : 1));
          for (let n = 0; n < (gn.burst || 1); n++) { let a0 = t.ang; if (gn.lead) { const tf = dist / gn.speed * gn.lead; a0 = Math.atan2(d.y + d.vy * tf - t.y, d.x + d.vx * tf - t.x); } const a = a0 + (Math.random() - 0.5) * gn.spread; g.bullets.push({ x: t.x + Math.cos(a) * (def.r + 6), y: t.y + Math.sin(a) * (def.r + 6), vx: Math.cos(a) * gn.speed, vy: Math.sin(a) * gn.speed, life: 2.2, dmg: gn.dmg, air: !!gn.air }); }
        }
      }
      const hm = t.cloak ? null : def.homing ? Object.assign({}, def.homing, g.M.hm) : (g.M.aaHoming && t.type === 'aa' ? { cd: 9, dmg: 20, speed: 200, life: 4, turn: 2, salvo: 1 } : null);
      if (hm && !(d.stealth > 0) && dist < (gn ? gn.range * g.rangeMul : 400) + 80) {
        t.hcd -= dt;
        if (t.hcd <= 0 && !g.ending) {
          t.hcd = hm.cd / (df.rate * (alerted(g) ? 1.6 : 1)); const ns = def.boss ? (t.phase || 1) : (hm.salvo || 1);
          for (let n = 0; n < ns; n++) { const a = t.ang + (n - (ns - 1) / 2) * 0.35; g.bullets.push({ x: t.x + Math.cos(a) * 34, y: t.y + Math.sin(a) * 34, vx: Math.cos(a) * hm.speed, vy: Math.sin(a) * hm.speed, life: hm.life, dmg: hm.dmg, homing: hm.speed, turn: hm.turn || 1.6 }); }
        }
      }
    });
    g.det = seen ? Math.min(1, g.det + dt * 0.6) : Math.max(0, g.det - dt * 0.35);
    if (!g.detected && g.det >= 1) { g.detected = true; if (!g.ending) { g.alert = { text: 'هشدار: رادار ضدپهپاد شما را ردیابی کرد!', t: 3 }; Sfx.hit(); } }
    else if (g.detected && g.det <= 0.3) g.detected = false;
    return { alive, danger };
  }

  function updateThreats(dt) {
    const g = G, M = g.M, d = pickDrone(g);
    g.spawns.forEach(s => {
      s.t -= dt;
      if (s.t <= 0 && !g.ending) {
        s.t = s.every / g.stat.diff.rate;
        if (g.threats.filter(e => e.type === s.type && !e.dead).length < s.max) {
          const a = Math.random() * 6.283;
          g.threats.push({ type: s.type, x: clamp(d.x + Math.cos(a) * 700, 20, M.world.w - 20), y: clamp(d.y + Math.sin(a) * 700, 20, M.world.h - 20), vx: 0, vy: 0, hp: THREAT_TYPES[s.type].hp, flash: 0, dead: false });
        }
      }
    });
    if (alerted(g) && g.t >= g.nextIntercept && !g.ending) {
      g.nextIntercept = g.t + 12 / g.stat.diff.rate;
      if (g.threats.filter(e => !e.dead).length < 5) { const a = Math.random() * 6.283; g.threats.push({ type: 'edrone', x: clamp(d.x + Math.cos(a) * 650, 20, M.world.w - 20), y: clamp(d.y + Math.sin(a) * 650, 20, M.world.h - 20), vx: 0, vy: 0, hp: THREAT_TYPES.edrone.hp, flash: 0, dead: false }); }
    }
    for (let i = g.threats.length - 1; i >= 0; i--) {
      const e = g.threats[i], def = THREAT_TYPES[e.type]; e.flash = Math.max(0, e.flash - dt);
      if (e.dead) { g.threats.splice(i, 1); continue; }
      const d2 = victim(g, e.x, e.y), dx = d2.x - e.x, dy = d2.y - e.y, L = Math.hypot(dx, dy) || 1, q = Math.min(1, dt * 2.5);
      let tx = dx / L, ty = dy / L; if (d2.stealth > 0) { tx = 0; ty = 0; }
      if (def.keep) { if (L < def.keep - 40) { tx = -tx; ty = -ty; } else if (L < def.keep + 40) { const ox = -ty; ty = tx; tx = ox; } }
      e.vx += (tx * def.speed - e.vx) * q; e.vy += (ty * def.speed - e.vy) * q; e.x += e.vx * dt; e.y += e.vy * dt;
      if (def.keep && L < 420 && !g.ending && !(d2.stealth > 0)) {
        e.cd = (e.cd === undefined ? 1 : e.cd) - dt;
        if (e.cd <= 0) { e.cd = def.gun.cd / g.stat.diff.rate; const base = Math.atan2(dy, dx); for (let n = 0; n < def.gun.burst; n++) { const a = base + (Math.random() - 0.5) * def.gun.spread * 2; g.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * def.gun.speed, vy: Math.sin(a) * def.gun.speed, life: 1.6, dmg: def.gun.dmg, air: true }); } }
      }
      if (!def.keep && L < 22 && !g.ending && !(d2.stealth > 0)) { e.dead = true; d2.hp -= def.dmg * g.stat.diff.dmg; if (d2 === g.drone) { g.hitFlash = 1; g.shake = Math.max(g.shake, 8); Sfx.hit(); } explode(e.x, e.y, 40, 0, false); }
    }
  }

  function laserStep(o, ax, ay, dt) {
    const g = G, d = o.drone, lsr = (o === g ? g.stat : o.stat).laser || 40;
    if (o.beamOn && !d.dead) {
      let hit = false; g.beams.push({ x1: d.x, y1: d.y, x2: ax, y2: ay }); o.energy -= LASER.drain * dt; o.idle = 0.5;
      g.targets.forEach(t => { if (!t.dead && segDist(t.x, t.y, d.x, d.y, ax, ay) < TARGET_TYPES[t.type].r + 5) { hit = true; dmgTarget(t, lsr * dt * resist('laser')); } });
      g.threats.forEach(e => { if (!e.dead && segDist(e.x, e.y, d.x, d.y, ax, ay) < THREAT_TYPES[e.type].r + 6) { hit = true; dmgThreat(e, lsr * dt * 2); } });
      for (let i = g.bullets.length - 1; i >= 0; i--) { const b = g.bullets[i]; if (b.homing && segDist(b.x, b.y, d.x, d.y, ax, ay) < 12) { spawn({ k: 'spark', x: b.x, y: b.y, vx: 60, vy: -60, life: 0.3, max: 0.3, r: 3 }); g.bullets.splice(i, 1); } }
      g.shots += dt / 0.5; if (hit) { g.hits += dt / 0.5; spawn({ k: 'spark', x: ax, y: ay, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, life: 0.25, max: 0.25, r: 2 }); }
      o.zap -= dt; if (o.zap <= 0) { o.zap = 0.12; if (o === g) Sfx.zap(); }
      if (o.energy <= 0) { o.energy = 0; o.overheat = true; }
    } else { o.idle -= dt; if (o.idle <= 0) o.energy = Math.min(100, o.energy + LASER.regen * dt); }
  }
  const AUTO = { range: 230, dps: 9 };
  function autoLaser(o, dt) {                                               // لیزر خودکار کمکی کم‌توان روی پهپاد
    const g = G, d = o.drone; if (d.dead || g.ending) return;
    let best = null, bd = AUTO.range;
    g.threats.forEach(e => { if (e.dead) return; const s = Math.hypot(e.x - d.x, e.y - d.y); if (s < bd) { bd = s; best = { th: e, x: e.x, y: e.y }; } });
    if (!best) g.targets.forEach(t => { if (t.dead) return; const s = Math.hypot(t.x - d.x, t.y - d.y) - TARGET_TYPES[t.type].r * 0.5; if (s < bd) { bd = s; best = { t, x: t.x, y: t.y }; } });
    if (!best) return;
    g.beams.push({ x1: d.x, y1: d.y, x2: best.x, y2: best.y, a: 1 });
    if (best.t) dmgTarget(best.t, AUTO.dps * dt); else dmgThreat(best.th, AUTO.dps * dt * 2);
  }
  function updatePilots(dt) {
    const g = G, M = g.M;
    g.pilots.forEach(p => {
      const d = p.drone, k = p.in; d.cd = Math.max(0, d.cd - dt); p.flareCd = Math.max(0, p.flareCd - dt); d.stealth = Math.max(0, (d.stealth || 0) - dt); const lk = d.linkLoss > 0; if (lk) d.linkLoss -= dt;
      p.tx = clamp(d.x + k.ax, 0, M.world.w); p.ty = clamp(d.y + k.ay, 0, M.world.h); p.beamOn = false;
      if (d.dead) return;
      let jx = lk ? 0 : k.jx, jy = lk ? 0 : k.jy; const L = Math.hypot(jx, jy); if (L > 1) { jx /= L; jy /= L; }
      const ease = Math.min(1, dt * 6); d.vx += (jx * p.stat.speed - d.vx) * ease; d.vy += (jy * p.stat.speed - d.vy) * ease;
      d.x = clamp(d.x + (d.vx + g.wind.x) * dt, 20, M.world.w - 20); d.y = clamp(d.y + (d.vy + g.wind.y) * dt, 20, M.world.h - 20);
      p.burst = Math.max(0, p.burst - dt);
      if (k.weapon === 'laser') { if (p.overheat && p.energy >= 30) p.overheat = false; if (((k.fire || p.burst > 0) && !lk) && !p.overheat && p.energy > 0 && !g.ending) p.beamOn = true; }
      else if (k.fire && !lk) fireMissile(p, p.tx, p.ty);
    });
  }
  function updateWeapons(dt) {
    const g = G, d = g.drone, M = g.M, z = zoomCur;
    g.tracers = g.tracers.filter(tr => (tr.life -= dt) > 0);
    const hax = clamp(d.x + aim.x / z, 0, M.world.w), hay = clamp(d.y + aim.y / z, 0, M.world.h);
    g.beams = []; laserStep(g, hax, hay, dt); g.pilots.forEach(p => laserStep(p, p.tx, p.ty, dt));
    autoLaser(g, dt); g.pilots.forEach(p => autoLaser(p, dt));
    g.helpers.forEach(h => {                                                  // پهپاد کمکی و اسکادران
      const q = Math.min(1, dt * 5); h.a += dt * 1.6; h.x += (d.x + Math.cos(h.a) * h.rad - h.x) * q; h.y += (d.y + Math.sin(h.a) * h.rad - h.y) * q; h.cd -= dt;
      if (h.cd <= 0 && !g.ending) {
        let best = null, bd = 300;
        g.threats.forEach(e => { if (e.dead) return; const s = Math.hypot(e.x - h.x, e.y - h.y) - 100; if (s < bd) { bd = s; best = { x: e.x, y: e.y, th: e }; } });
        if (!best) g.targets.forEach(t => { if (t.dead) return; const s = Math.hypot(t.x - h.x, t.y - h.y); if (s < bd) { bd = s; best = { x: t.x, y: t.y, t }; } });
        if (best) { h.cd = 0.35; g.tracers.push({ x1: h.x, y1: h.y, x2: best.x, y2: best.y, life: 0.07 }); if (best.t) dmgTarget(best.t, h.dmg); else dmgThreat(best.th, h.dmg * 1.5); }
      }
    });
  }

  /* ---------- پشتیبانی: توپخانه، بمب‌افکن، کماندو ---------- */
  function useSupport(kind, at) {
    const g = G; if (!g || mode !== 'play' || g.ending || !g.M.support) return;
    const d = g.drone, z = zoomCur, M = g.M;
    if (g.guest) { if (g.sup[kind] > 0) guestCmd({ c: 'sup', k: kind, x: clamp(d.x + aim.x / z, 0, M.world.w), y: clamp(d.y + aim.y / z, 0, M.world.h), ang: Math.atan2(aim.y, aim.x) }); return; }
    if (g.sup[kind] <= 0 || g.supCd > 0 || (!at && g.drone.linkLoss > 0)) return;
    let p = g.plan[kind]; const planned = !!p;
    if (planned) g.plan[kind] = null; else if (at) p = { x: at.x, y: at.y, ang: at.ang || 0 }; else p = { x: clamp(d.x + aim.x / z, 0, M.world.w), y: clamp(d.y + aim.y / z, 0, M.world.h), ang: Math.atan2(aim.y, aim.x) };
    if (kind === 'bomb' && planned) p = { x: p.x, y: p.y, ang: 0 };
    g.sup[kind]--; g.supCd = 0.8; const delay = planned ? 0.5 : 2.2;
    g.marks.push({ kind, x: p.x, y: p.y, ang: p.ang || 0, t: delay, max: delay });
    g.sched.push({ t: delay, run: () => SUPFX[kind](p, planned) });
    g.alert = { text: SUPNAME[kind] + (planned ? ': اجرای طرح از پیش‌تعیین‌شده' : ': درخواست شد، منتظر بمانید'), t: 2.2 }; Sfx.pick();
  }
  const SUPFX = {
    art(p, pl) { const g = G; for (let i = 0; i < 8; i++) { const a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * (pl ? 70 : 100); g.sched.push({ t: i * 0.3, run: () => explode(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr, 70, 70 * (pl ? 1.25 : 1), false, i % 2 === 1) }); } },
    bomb(p, pl) {
      const g = G, L = 1500, n = 28, dur = 2.4, c = Math.cos(p.ang), s = Math.sin(p.ang), sx = p.x - c * L / 2, sy = p.y - s * L / 2;
      g.planes.push({ sx, sy, c, s, L, t: 0, dur, ang: p.ang });
      for (let i = 0; i < n; i++) g.sched.push({ t: i / (n - 1) * dur, run: () => explode(sx + c * L * i / (n - 1), sy + s * L * i / (n - 1), 48, 60 * (pl ? 1.2 : 1), false, i % 5 !== 0) });
    },
    heli(p, pl) { const g = G, M = g.M; for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283 + i * 3.1; g.gunships.push({ x: clamp(p.x + Math.cos(a) * 900, 0, M.world.w), y: clamp(p.y + Math.sin(a) * 900, 0, M.world.h), cx: p.x, cy: p.y, orb: i * 3.14, life: 22, cd: 0.3, pl, dir: 0 }); } },
    cmd(p, pl) { const g = G; for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; g.allies.push({ x: p.x + Math.cos(a) * 18, y: p.y + Math.sin(a) * 18, tgt: null, t: 0, life: 28, pl, cd: 0, ang: 0, land: 0.8, plant: false }); } }
  };
  function updateSupport(dt) {
    const g = G; g.supCd = Math.max(0, g.supCd - dt);
    if (g.alert) { g.alert.t -= dt; if (g.alert.t <= 0) g.alert = null; }
    g.marks = g.marks.filter(m => (m.t -= dt) > 0);
    for (let i = g.sched.length - 1; i >= 0; i--) { const s = g.sched[i]; if (!s) continue; s.t -= dt; if (s.t <= 0) { g.sched.splice(i, 1); s.run(); } }
    g.planes = g.planes.filter(p => (p.t += dt) < p.dur + 0.6);
    g.allies = g.allies.filter(a => (a.life -= dt) > 0 && !a.gone);
    g.allies.forEach(a => {
      if (a.land > 0) { a.land -= dt; return; }
      if (a.tgt && a.tgt.dead) { a.tgt = null; a.plant = false; a.t = 0; }
      if (!a.tgt) { let best = null, bd = 900; g.targets.forEach(t => { if (t.dead || TARGET_TYPES[t.type].air || TARGET_TYPES[t.type].naval) return; const s = Math.hypot(t.x - a.x, t.y - a.y); if (s < bd) { bd = s; best = t; } }); a.tgt = best; if (!best) { a.gone = true; return; } }
      const t = a.tgt, def = TARGET_TYPES[t.type], dx = t.x - a.x, dy = t.y - a.y, L = Math.hypot(dx, dy) || 1; a.ang = Math.atan2(dy, dx);
      const soft = def.hp <= 60, stop = soft ? 110 : def.r + 14;
      if (L > stop) { const sp = 95 * dt; a.x += dx / L * sp; a.y += dy / L * sp; }
      else if (soft) { a.cd -= dt; if (a.cd <= 0) { a.cd = 0.25; g.tracers.push({ x1: a.x, y1: a.y, x2: t.x, y2: t.y, life: 0.06 }); dmgTarget(t, a.pl ? 7 : 5); } }
      else { a.plant = true; a.t += dt; if (a.t >= 1.6) { a.t = 0; a.plant = false; explode(t.x, t.y, 60, a.pl ? 160 : 130, false); a.tgt = null; } }
    });
    g.flareCd = Math.max(0, g.flareCd - dt); g.flares.forEach(f => { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.97; f.vy *= 0.97; }); g.flares = g.flares.filter(f => (f.t -= dt) > 0);
    g.gunships = g.gunships.filter(s => (s.life -= dt) > -2.5);
    g.gunships.forEach(s => {
      if (s.life > 0) {
        const dd = Math.hypot(s.cx - s.x, s.cy - s.y); let tx = s.cx, ty = s.cy, sp = 260;
        if (dd < 170) { s.orb += dt * 0.7; tx = s.cx + Math.cos(s.orb) * 120; ty = s.cy + Math.sin(s.orb) * 120; sp = 170; }
        const mx = tx - s.x, my = ty - s.y, ml = Math.hypot(mx, my) || 1, st = Math.min(ml, sp * dt); s.x += mx / ml * st; s.y += my / ml * st; s.dir = Math.atan2(my, mx);
        s.cd -= dt;
        if (s.cd <= 0) {
          let best = null, bd = 420;
          g.threats.forEach(e => { if (e.dead) return; const q = Math.hypot(e.x - s.x, e.y - s.y); if (q < bd) { bd = q; best = { th: e, x: e.x, y: e.y }; } });
          g.targets.forEach(t => { if (t.dead) return; const q = Math.hypot(t.x - s.x, t.y - s.y); if (q < bd) { bd = q; best = { t, x: t.x, y: t.y }; } });
          if (best) {
            s.cd = 0.2; const ref = best.t || best.th; if (s.lkRef === ref) s.lkT = Math.min(2, (s.lkT || 0) + 0.2); else { s.lkRef = ref; s.lkT = 0; } s.lt = s.lkT / 2;   // قفل و زوم خودکار: هرچه روی یک هدف بمانند قدرتشان تا ۲ برابر می‌شود
            g.tracers.push({ x1: s.x, y1: s.y, x2: best.x, y2: best.y, life: 0.06 }); const dm = 6 * (s.pl ? 1.25 : 1) * (1 + s.lt); if (best.t) dmgTarget(best.t, dm); else dmgThreat(best.th, dm * 1.5);
          } else { s.cd = 0.3; s.lkRef = null; s.lkT = 0; s.lt = 0; }
        }
      } else { s.x += Math.cos(s.dir || 0) * 300 * dt; s.y += Math.sin(s.dir || 0) * 300 * dt; }
    });
    if (g.weather === 'wind') { g.windA += dt * 0.12; g.wind.x = Math.cos(g.windA) * 42; g.wind.y = Math.sin(g.windA) * 42; }
    g.events.forEach(ev => {
      if (!ev.done && g.t >= ev.at && !g.ending) {
        ev.done = true; const def = TARGET_TYPES[ev.type], p0 = ev.path[0];
        g.targets.push({ type: ev.type, path: ev.path, x: p0[0], y: p0[1], hp: def.hp, max: def.hp, dead: false, ang: 0, dir: 0, wp: 1, cd: 1, flash: 0, smoke: 0, hcd: 3 });
        g.alert = { text: 'هشدار: تقویت دشمن — ' + def.name + '!', t: 3.5 }; Sfx.hit();
      }
    });
  }

  function drawFx(c, g) {
    g.solarMarks.forEach(m => { const k = m.t / m.max; c.strokeStyle = 'rgba(255,60,40,' + (0.5 + 0.4 * Math.sin(g.t * 14)) + ')'; c.lineWidth = 3; c.beginPath(); c.arc(m.x, m.y, 130 - 40 * (1 - k), 0, 7); c.stroke(); c.beginPath(); c.arc(m.x, m.y, 8, 0, 7); c.stroke(); c.font = 'bold 12px Tahoma'; c.textAlign = 'center'; c.textBaseline = 'bottom'; c.fillStyle = '#ff7a66'; c.fillText('نقطهٔ موشک‌باران', m.x, m.y - 136); });
    g.rockets.forEach(r => { const p = Math.min(1, r.t / r.dur), gx = r.x0 + (r.x1 - r.x0) * p, gy = r.y0 + (r.y1 - r.y0) * p, h = Math.sin(p * Math.PI) * 140; c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.arc(gx, gy, 3, 0, 7); c.fill(); c.fillStyle = '#ffd37a'; c.beginPath(); c.arc(gx, gy - h, 3.5, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,180,90,.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(gx, gy - h); c.lineTo(gx - (r.x1 - r.x0) * 0.04, gy - h - (r.y1 - r.y0) * 0.04 + 6); c.stroke(); });
    g.helpers.forEach(h => { c.save(); c.translate(h.x, h.y); c.scale(0.55, 0.55); Assets.drawDrone(c, 0, 0, h.a, g.t, PALETTES[SAVE.color || 0]); c.restore(); });
    g.allies.forEach(a => Assets.drawCommando(c, a, g.t));
    g.gunships.forEach(s => Assets.drawAllyHeli(c, s, g.t));
    g.gunships.forEach(s => {
      const ref = s.lkRef, tx = ref ? ref.x : s.tx, ty = ref ? ref.y : s.ty; if (!(s.lt > 0) || tx === undefined || (ref && ref.dead)) return;
      const r = 46 - 26 * s.lt; c.strokeStyle = 'rgba(255,90,70,.95)'; c.lineWidth = 2; c.beginPath(); c.arc(tx, ty, r, 0, 7); c.stroke();
      for (let k = 0; k < 4; k++) { const a = k * 1.5708 + g.t * 1.5; c.beginPath(); c.moveTo(tx + Math.cos(a) * (r - 6), ty + Math.sin(a) * (r - 6)); c.lineTo(tx + Math.cos(a) * (r + 8), ty + Math.sin(a) * (r + 8)); c.stroke(); }
    });
    if (g.satState === 'scan') [g.drone].concat(g.guest ? g.mates : g.pilots.map(p => p.drone)).forEach(dd => { if (dd.dead || dd.stealth > 0 || dd.cloak) return; const p = 1 - g.satT / 4; c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2; c.beginPath(); c.arc(dd.x, dd.y, 40 + 140 * ((g.t * 0.8) % 1), 0, 7); c.stroke(); c.strokeStyle = 'rgba(255,90,70,.85)'; c.beginPath(); c.arc(dd.x, dd.y, 36, -1.57, -1.57 + p * 6.28); c.stroke(); });
    g.flares.forEach(f => { c.fillStyle = 'rgba(255,240,160,.95)'; c.beginPath(); c.arc(f.x, f.y, 5, 0, 7); c.fill(); c.fillStyle = 'rgba(255,200,80,.25)'; c.beginPath(); c.arc(f.x, f.y, 14, 0, 7); c.fill(); });
    g.marks.forEach(m => {
      const k = m.t / m.max, col = SUPRGB[m.kind]; c.strokeStyle = 'rgba(' + col + ',.9)'; c.lineWidth = 2;
      if (m.kind === 'bomb') { const cs = Math.cos(m.ang), sn = Math.sin(m.ang); c.setLineDash([12, 10]); c.beginPath(); c.moveTo(m.x - cs * 750, m.y - sn * 750); c.lineTo(m.x + cs * 750, m.y + sn * 750); c.stroke(); c.setLineDash([]); }
      else { c.beginPath(); c.arc(m.x, m.y, 20 + 60 * k, 0, 7); c.stroke(); c.beginPath(); c.arc(m.x, m.y, 4, 0, 7); c.stroke(); }
    });
    c.font = 'bold 12px Tahoma'; c.textAlign = 'center'; c.textBaseline = 'middle';
    SUPKINDS.forEach(kd => { const p = g.plan[kd]; if (!p) return; const cc = SUPCOL[kd];
      c.strokeStyle = cc; c.lineWidth = 2; c.setLineDash([5, 5]); c.beginPath(); c.arc(p.x, p.y, 16, 0, 7); c.stroke(); c.setLineDash([]); c.fillStyle = cc; c.fillText(SUPICON[kd], p.x, p.y + 1); });
    g.planes.forEach(p => { const u = p.t / p.dur; Assets.drawBomber(c, p.sx + p.c * p.L * u, p.sy + p.s * p.L * u, p.ang, g.t); });
    c.lineCap = 'round';
    g.tracers.forEach(t => { c.strokeStyle = 'rgba(255,230,120,.9)'; c.lineWidth = 2; c.beginPath(); c.moveTo(t.x1, t.y1); c.lineTo(t.x2, t.y2); c.stroke(); });
    g.sniperLines.forEach(s => { c.strokeStyle = 'rgba(255,40,40,' + (0.25 + 0.65 * s.p) + ')'; c.lineWidth = 1 + 2 * s.p; c.beginPath(); c.moveTo(s.x1, s.y1); c.lineTo(s.x2, s.y2); c.stroke(); c.fillStyle = 'rgba(255,60,60,.9)'; c.beginPath(); c.arc(s.x2, s.y2, 3 + 4 * s.p, 0, 7); c.fill(); });
    g.beams.forEach(b => { if (b.a) { c.strokeStyle = 'rgba(120,230,255,.85)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(b.x1, b.y1); c.lineTo(b.x2, b.y2); c.stroke(); return; } const w = 3 + Math.sin(g.t * 60) * 1.2;
      c.strokeStyle = 'rgba(255,60,60,.35)'; c.lineWidth = w * 3; c.beginPath(); c.moveTo(b.x1, b.y1); c.lineTo(b.x2, b.y2); c.stroke();
      c.strokeStyle = '#ffb0b0'; c.lineWidth = w; c.beginPath(); c.moveTo(b.x1, b.y1); c.lineTo(b.x2, b.y2); c.stroke(); });
  }

  function update(dt) {
    const g = G, d = g.drone, M = g.M, k = input.keys; g.t += dt;
    if (!g.ending) g.time -= dt;
    d.cd = Math.max(0, d.cd - dt); g.shake *= Math.pow(0.02, dt); g.hitFlash = Math.max(0, g.hitFlash - dt * 3);
    zoomCur += (zoomTarget() - zoomCur) * Math.min(1, dt * 8);

    // حرکت
    let jx = 0, jy = 0; const j = input.joy;
    if (j.id !== null) { const dx = j.x - j.ox, dy = j.y - j.oy, L = Math.hypot(dx, dy); if (L > 6) { const q = Math.min(1, L / 55) / L; jx = dx * q; jy = dy * q; } }
    if (k.a || k.ArrowLeft) jx -= 1; if (k.d || k.ArrowRight) jx += 1; if (k.w || k.ArrowUp) jy -= 1; if (k.s || k.ArrowDown) jy += 1;
    const L = Math.hypot(jx, jy); if (L > 1) { jx /= L; jy /= L; }
    if (d.dead || d.linkLoss > 0) { jx = 0; jy = 0; } if (d.linkLoss > 0) d.linkLoss -= dt; d.stealth = Math.max(0, (d.stealth || 0) - dt);
    const sp = g.stat.speed, ease = Math.min(1, dt * 6);
    d.vx += (jx * sp - d.vx) * ease; d.vy += (jy * sp - d.vy) * ease;
    d.x = clamp(d.x + (d.vx + g.wind.x) * dt, 20, M.world.w - 20); d.y = clamp(d.y + (d.vy + g.wind.y) * dt, 20, M.world.h - 20);
    if (k.j) aim.x -= 300 * dt; if (k.l) aim.x += 300 * dt; if (k.i) aim.y -= 300 * dt; if (k.k) aim.y += 300 * dt; clampAim();
    const fireHeld = (input.fire || k[' ']) && !g.ending && !d.dead && !(d.linkLoss > 0); g.burst = d.linkLoss > 0 ? 0 : Math.max(0, g.burst - dt); g.beamOn = false;
    if (g.M.spy || g.M.mole || g.M.angel || g.M.sea) g.spyPress = fireHeld; else if (weapon === 'laser') { if (g.overheat && g.energy >= 30) g.overheat = false; if ((fireHeld || g.burst > 0) && !g.overheat && g.energy > 0) g.beamOn = true; }
    else if (fireHeld) tryFire();

    updatePilots(dt);

    // موشک‌ها
    for (let i = g.missiles.length - 1; i >= 0; i--) {
      const m = g.missiles[i], dx = m.tx - m.x, dy = m.ty - m.y, dist = Math.hypot(dx, dy), step = 620 * dt;
      spawn({ k: 'smoke', x: m.x, y: m.y, vx: 0, vy: 0, life: 0.5, max: 0.5, r: 4 });
      if (dist <= step) { explode(m.tx, m.ty, 75 * (m.blast || g.stat.blast), (m.dmg || 60), !m.ally); g.missiles.splice(i, 1); }
      else { m.x += dx / dist * step; m.y += dy / dist * step; }
    }

    // اهداف، تهدیدها، سلاح‌ها
    updateMind(dt); updateCave(dt); updateLone(dt); updateSpy(dt); updateMole(dt); updateAngel(dt); updateFinale(dt); updateSea(dt); const R = updateTargets(dt); if (G.M.escape) R.alive = G.targets.some(t => t.type === 'exit' && !t.dead) ? 1 : 0; const alive = R.alive, danger = R.danger;
    updateThreats(dt); updateWeapons(dt); updateSupport(dt); updateConvoy(dt); updateEW(dt); updateATank(dt); updateRockets(dt);

    // گلوله‌های دشمن
    for (let i = g.bullets.length - 1; i >= 0; i--) {
      const b = g.bullets[i]; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.homing) {
        const dn = nearestDrone(g, b.x, b.y); let gx = dn.x, gy = dn.y, bd = 500, steer = !(dn.stealth > 0); g.flares.forEach(f => { const s = Math.hypot(f.x - b.x, f.y - b.y); if (s < bd) { bd = s; gx = f.x; gy = f.y; steer = true; } });
        if (steer) { const tr = b.turn || 1.6, ta = Math.atan2(gy - b.y, gx - b.x); let ca = Math.atan2(b.vy, b.vx); const da = Math.atan2(Math.sin(ta - ca), Math.cos(ta - ca));
          ca += clamp(da, -tr * dt, tr * dt); b.vx = Math.cos(ca) * b.homing; b.vy = Math.sin(ca) * b.homing; }
        for (const f of g.flares) if (Math.hypot(f.x - b.x, f.y - b.y) < 18) { b.life = 0; f.t = Math.min(f.t, 0.3); for (let q = 0; q < 5; q++) spawn({ k: 'spark', x: b.x, y: b.y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200, life: 0.3, max: 0.3, r: 3 }); break; }
      }
      let rm = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > M.world.w || b.y > M.world.h;
      if (!rm && !b.air && blocked(b.x, b.y)) { rm = true; for (let s = 0; s < 4; s++) spawn({ k: 'spark', x: b.x, y: b.y, vx: (Math.random() - .5) * 160, vy: (Math.random() - .5) * 160, life: 0.25, max: 0.25, r: 2 }); }
      else if (!rm) { for (const dd of dronesAlive(g)) if (Math.hypot(b.x - dd.x, b.y - dd.y) < 17) { rm = true; dd.hp -= (b.dmg || 7) * g.stat.diff.dmg; if (dd === g.drone) { g.hitFlash = 1; g.shake = Math.max(g.shake, 5); Sfx.hit(); } break; }
        if (!rm) for (const cv of friendsAlive(g)) if (Math.hypot(b.x - cv.x, b.y - cv.y) < (cv.r || 20)) { rm = true; cv.hp -= (b.dmg || 7) * g.stat.diff.dmg * 0.8; cv.flash = 0.1; break; } }
      if (rm) g.bullets.splice(i, 1);
    }

    // مهمات
    g.pickups.forEach(p => {
      if (p.taken) return;
      if (!d.dead && Math.hypot(p.x - d.x, p.y - d.y) < 32) { p.taken = true; g.ammo = Math.min(g.ammoCap, g.ammo + 6); Sfx.pick(); return; }
      for (const q of g.pilots) if (!q.drone.dead && Math.hypot(p.x - q.drone.x, p.y - q.drone.y) < 32) { p.taken = true; q.ammo = Math.min(q.ammoCap, q.ammo + 6); return; }
    });

    // ذرات
    for (let i = g.parts.length - 1; i >= 0; i--) {
      const p = g.parts[i]; p.life -= dt; if (p.life <= 0) { g.parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; if (p.k !== 'smoke') { p.vx *= 0.96; p.vy *= 0.96; }
    }

    // وضعیت
    g.status = g.ending ? (g.ending.win ? 'عملیات تکمیل شد' : 'عملیات شکست خورد') : g.rockets.length ? 'هشدار: موشک‌باران کاتیوشا — از نقطهٔ قرمز دور شوید!' : g.bullets.some(b => b.homing) ? 'هشدار: موشک هدایت‌شونده! (فلر یا لیزر)' : g.sniperLines.length ? 'هشدار: لیزر تک‌تیرانداز! حرکت کنید' : danger ? 'هشدار: آتش دشمن!' : g.threats.length ? 'هشدار: پهپاد مهاجم!' : alive <= 2 ? 'آخرین اهداف' : 'در حال انجام عملیات';
    if (g.weather === 'wind') g.status += ' — باد ' + ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][((Math.round(g.windA / 0.7854) % 8) + 8) % 8];
    else if (g.weather !== 'clear') g.status += ' — ' + WEATHER[g.weather].name;
    if (g.night) g.status += ' — شب';
    if (g.alert) g.status = g.alert.text;
    if (!g.ending) {
      const all = [g.drone].concat(g.pilots.map(p => p.drone));
      all.forEach(x => { if (x.hp <= 0 && !x.dead) { x.hp = 0; x.dead = true; explode(x.x, x.y, 60, 0, false); } });
      if (all.every(x => x.dead)) finish(false, g.pilots.length ? 'همهٔ پهپادها سرنگون شدند.' : 'پهپاد سرنگون شد.');
      else if (g.convoy.length && convoyLost(g)) finish(false, 'کاروان نابود شد.');
      else if (g.convoy.length && convoyDone(g)) finish(true, 'کاروان به مقصد رسید.');
      else if (alive === 0 && !g.convoy.length) finish(true, 'تمام اهداف نابود شدند.');
      else if (g.time <= 0) { g.time = 0; finish(false, 'زمان مأموریت تمام شد.'); }
    } else { g.ending.t -= dt; if (g.ending.t <= 0) showEnd(); }
  }

  /* ---------- رسم ---------- */
  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0b0f0a'; ctx.fillRect(0, 0, cv.width, cv.height);
    if (!G) return;
    const g = G, d = camDrone(), z = zoomCur, c = cam(z), time = g.t;
    const sx = (Math.random() - .5) * g.shake, sy = (Math.random() - .5) * g.shake;
    ctx.setTransform(DPR * z, 0, 0, DPR * z, (-c.x * z + sx) * DPR, (-c.y * z + sy) * DPR);
    ctx.drawImage(g.terrain, 0, 0);
    const vx0 = c.x - 60, vy0 = c.y - 60, vx1 = c.x + W / z + 60, vy1 = c.y + H / z + 60;
    const vis = o => o.x > vx0 && o.x < vx1 && o.y > vy0 && o.y < vy1;
    g.pickups.forEach(p => { if (p.taken || !vis(p)) return; ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(p.x - 11, p.y - 7, 24, 18);
      ctx.fillStyle = '#6b7f3a'; ctx.fillRect(p.x - 12, p.y - 10, 24, 18); ctx.fillStyle = '#e6d36a'; ctx.fillRect(p.x - 8, p.y - 2, 16, 3); ctx.fillStyle = '#d9d9c8'; ctx.fillRect(p.x - 2, p.y - 8, 4, 14); });
    { const bs = g.targets.find(t => TARGET_TYPES[t.type].boss && !t.dead);
      if (bs) g.targets.forEach(s2 => { if (s2.type === 'shieldgen' && !s2.dead) { ctx.strokeStyle = 'rgba(95,168,255,.38)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]); ctx.beginPath(); ctx.moveTo(s2.x, s2.y); ctx.lineTo(bs.x, bs.y); ctx.stroke(); ctx.setLineDash([]); } }); }
    g.targets.forEach(t => { const df2 = TARGET_TYPES[t.type]; if (t.dead || !df2.detect || Math.hypot(t.x - d.x, t.y - d.y) > df2.detect.range + 250) return;
      ctx.strokeStyle = alerted(g) ? 'rgba(255,70,50,.55)' : 'rgba(255,200,60,.30)'; ctx.lineWidth = 2; ctx.setLineDash([10, 10]); ctx.beginPath(); ctx.arc(t.x, t.y, df2.detect.range, 0, 7); ctx.stroke(); ctx.setLineDash([]); });
    if (g.atank) Assets.drawAllyTank(ctx, g.atank, time);
    if (g.M.convoy) {
      const cp = g.M.convoy.path, e = cp[cp.length - 1];
      ctx.strokeStyle = 'rgba(120,255,140,.35)'; ctx.lineWidth = 6; ctx.setLineDash([16, 14]); ctx.beginPath(); cp.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(120,255,140,.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e[0], e[1], 46, 0, 7); ctx.stroke();
      ctx.font = 'bold 14px Tahoma'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = '#9dff9d'; ctx.fillText('مقصد', e[0], e[1] - 54);
      g.convoy.forEach(c => Assets.drawConvoy(ctx, c, time));
    }
    g.targets.forEach(t => { if (t.dead && vis(t)) Assets.drawTarget(ctx, t, TARGET_TYPES[t.type], time); });
    g.targets.forEach(t => { if (!t.dead && !TARGET_TYPES[t.type].air && vis(t)) Assets.drawTarget(ctx, t, TARGET_TYPES[t.type], time); });
    g.parts.forEach(p => { if (p.k !== 'smoke') return; const a = p.life / p.max; ctx.globalAlpha = a * 0.45; ctx.fillStyle = '#555'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (2 - a), 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1;
    g.missiles.forEach(m => { ctx.fillStyle = '#ffd37a'; ctx.beginPath(); ctx.arc(m.x, m.y, 4, 0, 7); ctx.fill(); });
    drawPilots(g, time);
    g.bullets.forEach(b => { ctx.fillStyle = b.homing ? '#ffb020' : '#ff6a3d'; ctx.beginPath(); ctx.arc(b.x, b.y, b.homing ? 5 : 3, 0, 7); ctx.fill(); });
    drawFx(ctx, g);
    g.targets.forEach(t => { if (!t.dead && TARGET_TYPES[t.type].air && vis(t)) { ctx.save(); if (t.cloak) ctx.globalAlpha = 0.18; Assets.drawTarget(ctx, t, TARGET_TYPES[t.type], time); ctx.restore(); } });
    g.threats.forEach(e => { if (!e.dead) Assets.drawThreat(ctx, e, time); });
    ctx.globalCompositeOperation = 'lighter';
    (g.walls || []).forEach(w => { ctx.fillStyle = '#5a4636'; ctx.fillRect(w.x, w.y, w.w, w.h); ctx.strokeStyle = '#c77dff'; ctx.lineWidth = 3; ctx.strokeRect(w.x, w.y, w.w, w.h); });
    g.parts.forEach(p => { if (p.k === 'smoke') return; const a = p.life / p.max; ctx.globalAlpha = Math.min(1, a * 1.3);
      ctx.fillStyle = p.k === 'fire' ? (a > .5 ? '#ffd060' : '#ff6a20') : '#ffe9a0'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (p.k === 'fire' ? a + .3 : 1), 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    let pipOk = false;                                                       // پنجرهٔ زوم خودکار هلیکوپتر جنگی روی هدف قفل‌شده
    { const gs = g.gunships.find(s => s.life > 0 && s.lt > 0.05 && ((s.lkRef && !s.lkRef.dead) || s.tx !== undefined));
      if (gs) { const tx = gs.lkRef ? gs.lkRef.x : gs.tx, ty = gs.lkRef ? gs.lkRef.y : gs.ty, sxp = (tx - c.x) * z * DPR, syp = (ty - c.y) * z * DPR, S = 64 * DPR;
        if (sxp > S / 2 && syp > S / 2 && sxp < cv.width - S / 2 && syp < cv.height - S / 2) { const P = Math.round(120 * DPR); pipCv.width = P; pipCv.height = P; pipCv.getContext('2d').drawImage(cv, sxp - S / 2, syp - S / 2, S, S, 0, 0, P, P); pipOk = true; } } }
    // ضربدر هدف‌گیری (مختصات صفحه)
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    {
      const px = (d.x - c.x) * z, py = (d.y - c.y) * z;
      if (g.spy) {
            const S = g.spy, at = o => [(o.x - c.x) * z, (o.y - c.y) * z]; ctx.textAlign = 'center'; ctx.font = '13px sans-serif';
            [...S.guards, ...S.list].forEach(o => { const [x, y] = at(o); ctx.save(); ctx.translate(x, y); ctx.scale(z, z); ctx.translate(-o.x, -o.y); if (!o.dead) Assets.drawTarget(ctx, o, TARGET_TYPES[o.type], g.t); ctx.restore();
              if (o.dead) return;
              ctx.strokeStyle = o.kind === 'guard' ? 'rgba(255,60,60,.5)' : '#6cf'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, (o.kind === 'guard' ? 190 : 40) * z, 0, 6.283 * (o.kind === 'guard' ? 1 : o.id / 3)); ctx.stroke();
              if (o.id >= 3) { ctx.fillStyle = o.real ? '#ff8' : '#fff'; ctx.fillText(o.real ? (o.kind === 'car' ? 'فرمانده' : 'هدف واقعی') : (o.kind === 'car' ? 'غیرنظامی' : 'ماکت'), x, y - 46 * z); } });
            if (S.strike) { const [x, y] = at(S.strike.o), px2 = x - S.strike.t * 90 * z; ctx.strokeStyle = '#ff4a3a'; ctx.beginPath(); ctx.arc(x, y, (30 + S.strike.t * 5) * z, 0, 7); ctx.stroke(); ctx.fillStyle = '#dde'; ctx.beginPath(); ctx.moveTo(px2 + 24, y - 60); ctx.lineTo(px2 - 18, y - 76); ctx.lineTo(px2 - 18, y - 44); ctx.fill(); }
            if (S.boom) { const [x, y] = at(S.boom); ctx.fillStyle = 'rgba(255,150,40,' + S.boom.t / 1.5 + ')'; ctx.beginPath(); ctx.arc(x, y, (2 - S.boom.t) * 90 * z, 0, 7); ctx.fill(); }
            ctx.fillStyle = '#fff'; ctx.font = '14px sans-serif'; ctx.fillText('سورتی ' + S.sorties + '  |  ردیابی ' + Math.round(S.det) + '٪' + (S.strike ? '  |  بمباران ' + Math.ceil(S.strike.t) : '') + (S.phase === 2 ? '  |  فرصت ' + Math.ceil(S.left) : ''), W / 2, 48);
          }
          if (g.mole) {
          const S = g.mole, at = o => [(o.x - c.x) * z, (o.y - c.y) * z], unit = (o, type) => { const [x, y] = at(o); ctx.save(); ctx.translate(x, y); ctx.scale(z, z); ctx.translate(-o.x, -o.y); Assets.drawTarget(ctx, { flash: 0, smoke: 0, hp: 1, max: 1, ang: 0, dir: 0, ...o, type }, TARGET_TYPES[type], g.t); ctx.restore(); };
          ctx.textAlign = 'center'; ctx.font = '14px sans-serif';
          if (!S.blown) { ctx.setLineDash([14, 12]); ctx.strokeStyle = '#3cf'; ctx.lineWidth = 4; ctx.beginPath(); g.M.route.forEach(p => ctx.lineTo((p[0] - c.x) * z, (p[1] - c.y) * z)); ctx.stroke(); ctx.setLineDash([]); }
          g.M.sites.forEach((s, i) => { const [x, y] = at(s); unit(s, s.type); ctx.strokeStyle = S.done[i] ? '#6f6' : '#fc3'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 90 * z, 0, 7); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillText(s.name, x, y - 50 * z); });
          S.guards.forEach(o => { const [x, y] = at(o); ctx.fillStyle = 'rgba(255,60,60,.22)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 260 * z, o.ang - 0.72, o.ang + 0.72); ctx.fill(); unit(o, 'tank'); });
          { const [x, y] = at(S.tail); ctx.save(); ctx.translate(x, y); ctx.scale(z * 0.8, z * 0.8); Assets.drawDrone(ctx, 0, 0, S.tail.dir || 0, g.t, PALETTES[1]); ctx.restore(); ctx.fillStyle = '#f66'; ctx.fillText('مظنون', x, y - 30); }
          ctx.fillStyle = '#fff'; ctx.fillText((S.blown ? 'فرار!' : 'سوءظن ' + Math.round(S.sus) + '٪') + (S.fuse !== null && !S.blown ? '  |  بمب ' + Math.ceil(S.fuse) : '') + (S.plant ? '  |  کارگذاری ' + Math.ceil(S.plant.t) : '') + (S.warn && !S.blown ? '  |  ' + S.warn : ''), W / 2, 48);
        }
        if (g.angel) {
          const A = g.angel, dot = (x, y, r, col, fill) => { ctx.beginPath(); ctx.arc((x - c.x) * z, (y - c.y) * z, r * z, 0, 7); ctx.fillStyle = ctx.strokeStyle = col; ctx.lineWidth = 3; fill ? ctx.fill() : ctx.stroke(); };
          const text = (s, x, y) => { ctx.fillStyle = '#fff'; ctx.fillText(s, (x - c.x) * z, (y - c.y) * z); };
          ctx.textAlign = 'center'; ctx.font = '14px sans-serif';
          g.M.bushes.forEach(b => { dot(b[0], b[1], 40, 'rgba(30,90,35,.85)', true); });
          g.M.mines.forEach(m => { if (Math.hypot(m[0] - g.drone.x, m[1] - g.drone.y) < 200) { dot(m[0], m[1], 10, '#f33', true); dot(m[0], m[1], 28, '#f33'); } });
          A.guards.forEach(o => { dot(o.x, o.y, 170, 'rgba(255,60,60,.45)'); dot(o.x, o.y, 14, '#b22', true); });
          dot(g.M.lz.x, g.M.lz.y, 90, '#fff'); text('H', g.M.lz.x, g.M.lz.y);
          if (!A.medUsed && !A.kit) { dot(g.M.med.x, g.M.med.y, 22, '#fff', true); dot(g.M.med.x, g.M.med.y, 10, '#e22', true); text('امداد', g.M.med.x, g.M.med.y - 32); }
          if (A.mode !== 'prone') dot(A.tx, A.ty, 14, '#6cf');
          dot(A.x, A.y, A.mode === 'prone' ? 10 : 15, '#4cf', true); text('خلبان ' + Math.ceil(A.hp) + '٪', A.x, A.y - 24);
          ctx.fillText((A.seen > 0 ? 'دیده شدن ' + Math.round(A.seen) + '٪  ' : '') + (A.kit ? '| امداد همراه شماست  ' : '') + (A.heli ? '| بالگرد: ' + (A.heli.t > 0 ? 'رسیدن ' + Math.ceil(A.heli.t) : 'انتظار ' + Math.ceil(A.heli.wait)) : ''), W / 2, 48);
        }
        if (g.fin) {
          const F = g.fin, X = x => (x - c.x) * z, Y = y => (y - c.y) * z;
          const box = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(X(x), Y(y), w * z, h * z); };
          const dot = (x, y, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(x), Y(y), r * z, 0, 7); ctx.fill(); };
          box(1300, 0, 1000, 320, '#1b1512'); box(1300, 580, 1000, 320, '#1b1512');
          if (F.act === 1) box(1300, 320, 24, 260, '#c33');
          if (F.act === 3) { box(2900, 0, 30, 900, '#889'); box(2520, 300, 320, 300, F.lit ? 'rgba(255,240,140,.55)' : F.soon ? 'rgba(255,240,140,.2)' : 'rgba(0,0,0,.25)'); dot(F.px, 450, 15, '#4cf'); }
          if (F.act === 4) { g.M.traps.forEach((q, i) => { const a = g.t - F.armed[i]; dot(q[0], q[1], 80, a > 2 && a < 6 ? 'rgba(80,200,255,.6)' : a <= 2 ? 'rgba(255,200,60,.4)' : 'rgba(255,255,255,.15)'); });
            if (F.hits < 3 && F.mx > 0) { ctx.save(); ctx.translate(X(F.mx), Y(F.my)); ctx.scale(z, z); Assets.drawDrone(ctx, 0, 0, 0, g.t, PALETTES[1]); ctx.restore(); dot(F.mx, F.my, 8, '#f36'); } dot(4050, 450, 40, '#f36'); }
          if (F.act === 2 && g.drone.x > 1300) { const gr = ctx.createRadialGradient(X(g.drone.x), Y(g.drone.y), 60 * z, X(g.drone.x), Y(g.drone.y), 220 * z); gr.addColorStop(0, 'rgba(0,0,4,0)'); gr.addColorStop(1, 'rgba(0,0,4,.94)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }
        }
        if (g.sea) {
          const S = g.sea, d = g.drone, X = x => (x - c.x) * z, Y = y => (y - c.y) * z;
          const dot = (x, y, r, col, line) => { ctx.beginPath(); ctx.arc(X(x), Y(y), r * z, 0, 7); ctx.fillStyle = ctx.strokeStyle = col; ctx.lineWidth = 3; line ? ctx.stroke() : ctx.fill(); };
          g.M.wrecks.forEach(w => { dot(w[0], w[1], 100, 'rgba(150,120,90,.6)', true); dot(w[0], w[1], 40, '#5a4a3a'); });
          g.M.parts.forEach((p, i) => { dot(p[0], p[1], 55, S.done[i] ? '#333' : '#8a3a5a'); dot(p[0], p[1], 75, S.done[i] ? '#6f6' : '#fc3', true); });
          g.M.seamines.forEach((m, i) => { if (!S.hit[i]) { dot(m[0], m[1], 18, '#222'); dot(m[0], m[1], 24, '#f44', true); } });
          ctx.save(); ctx.translate(X(S.bx), Y(S.by)); ctx.rotate(Math.atan2(S.ly - S.by, S.lx - S.bx)); ctx.fillStyle = '#3a4650'; ctx.beginPath(); ctx.ellipse(0, 0, 120 * z, 36 * z, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#f33'; ctx.fillRect(80 * z, -5 * z, 12 * z, 10 * z); ctx.restore();
          const vis = S.ping > 0 ? Math.min(1, S.ping) : 0, gr = ctx.createRadialGradient(X(d.x), Y(d.y), 70 * z, X(d.x), Y(d.y), 200 * z);
          gr.addColorStop(0, 'rgba(0,8,20,0)'); gr.addColorStop(1, 'rgba(0,8,20,' + (0.96 - 0.8 * vis) + ')'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
          g.M.bubbles.forEach(b => dot(b[0], b[1], 80, 'rgba(150,230,255,.55)', true));
          let mx = d.x, my = d.y; for (let i = 0; i < 24; i++) { const [u, v] = flow(mx, my); mx += u * 0.8; my += v * 0.8; dot(mx, my, 4, 'rgba(255,255,255,.45)'); }
          S.drop.forEach(m => dot(m.x, m.y, 12, '#fc3'));
          ctx.fillStyle = '#fff'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('اکسیژن ' + Math.round(S.o2) + '٪  |  مین ' + S.mines + '  |  ' + (S.done.every(Boolean) ? 'برگردید به نقطهٔ شروع' : 'پایگاه ' + S.done.filter(Boolean).length + ' از ۳'), W / 2, 48);
        }
        if (g.M.dark) { const gr = ctx.createRadialGradient(px, py, 110 * z * (g.M.tunnels ? 0.4 + g.bat / 170 : 1), px, py, 310 * z * (g.M.tunnels ? 0.4 + g.bat / 170 : 1)); gr.addColorStop(0, 'rgba(0,0,4,0)'); gr.addColorStop(1, 'rgba(0,0,4,.95)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
          if (g.lone) {
            const L = g.lone, at = o => [(o.x - c.x) * z, (o.y - c.y) * z];
            g.M.wrecks.forEach(w => { const [x, y] = at(w), gr = ctx.createRadialGradient(x, y, 2, x, y, (60 + Math.random() * 8) * z); gr.addColorStop(0, 'rgba(255,170,60,.9)'); gr.addColorStop(1, 'rgba(255,90,20,0)'); ctx.fillStyle = gr; ctx.fillRect(x - 70 * z, y - 70 * z, 140 * z, 140 * z); });
            const [hx, hy] = at(L); ctx.fillStyle = '#ff1e1e'; [-9, 9].forEach(o => { ctx.beginPath(); ctx.arc(hx + o * z, hy, 4 * z, 0, 7); ctx.fill(); });
            g.M.beacons.forEach((b, i) => { if (Math.hypot(b.x - g.drone.x, b.y - g.drone.y) > 200) return; const [x, y] = at(b); ctx.strokeStyle = L.got[i] >= 4 ? '#6f6' : '#6cf'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 90 * z, 0, 6.283 * (L.got[i] >= 4 ? 1 : 0.15 + L.got[i] / 5)); ctx.stroke(); });
            ctx.fillStyle = 'rgba(230,240,255,.6)'; for (let i = 0; i < 160; i++) ctx.fillRect((i * 97 + g.t * 420) % W, (i * 53 + g.t * 150) % H, 3, 2);
            if (L.wait !== null) { ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('نجات: ' + Math.ceil(L.wait), W / 2, 48); }
          }
          if (g.M.tunnels) {
            const dot = (x, y, r, col) => { ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc((x - c.x) * z, (y - c.y) * z, r * z, 0, 7); ctx.stroke(); };
            g.M.chargers.forEach(q => dot(q.x, q.y, 90, 'rgba(100,255,140,.5)')); dot(g.M.start.x, g.M.start.y, 130, 'rgba(120,200,255,.6)');
            if (g.rock) dot(g.rock.x, g.rock.y, 100, '#ff4a3a');
            ctx.fillStyle = '#fff'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('باتری ' + Math.round(g.bat) + '٪  |  صدا ' + Math.round(g.noise) + '٪' + (g.esc !== null ? '  |  فرار: ' + Math.ceil(g.esc) : ''), W / 2, 48);
          }
          ctx.fillStyle = '#ff8a4a'; g.bullets.forEach(b => { ctx.beginPath(); ctx.arc((b.x - c.x) * z, (b.y - c.y) * z, b.homing ? 4 : 2.5, 0, 7); ctx.fill(); }); }
        else if (g.night) { const gr = ctx.createRadialGradient(px, py, 130 * z, px, py, 330 * z); gr.addColorStop(0, 'rgba(2,6,14,0)'); gr.addColorStop(1, 'rgba(2,6,14,.86)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }
      if (g.weather === 'fog') { const gr = ctx.createRadialGradient(px, py, 170 * z, px, py, 420 * z); gr.addColorStop(0, 'rgba(185,195,190,0)'); gr.addColorStop(1, 'rgba(185,195,190,.82)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }
      if (g.weather === 'wind' && g.biome === 'desert') { ctx.fillStyle = 'rgba(205,160,80,.16)'; ctx.fillRect(0, 0, W, H); }
    }
    if (pipOk) { const P = 120, x0 = 14, y0 = H - 140; ctx.save(); ctx.beginPath(); ctx.arc(x0 + P / 2, y0 + P / 2, P / 2, 0, 7); ctx.clip(); ctx.drawImage(pipCv, x0, y0, P, P); ctx.restore();
      ctx.strokeStyle = '#ff5a46'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x0 + P / 2, y0 + P / 2, P / 2, 0, 7); ctx.stroke(); ctx.fillStyle = '#ff9a8a'; ctx.font = 'bold 11px Tahoma'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText('زوم خودکار هلیکوپتر', x0 + P / 2, y0 - 2); }
    if (g.drone.dead) return;
    const M = g.M, me = g.drone, ax = clamp(me.x + aim.x / z, 0, M.world.w), ay = clamp(me.y + aim.y / z, 0, M.world.h);
    const rx = (ax - c.x) * z, ry = (ay - c.y) * z, dx = (me.x - c.x) * z, dy = (me.y - c.y) * z;
    const dz = weapon === 'missile' ? designate(g, me, ax, ay) : null;
    const px2 = dz ? (dz.t.x - c.x) * z : rx, py2 = dz ? (dz.t.y - c.y) * z : ry;
    ctx.strokeStyle = dz ? '#ff3b2f' : '#8dff6a'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 1.2; ctx.globalAlpha = .85;
    ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(px2, py2); ctx.stroke();                         // پرتوی لیزری جهت‌یاب
    ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px2, py2, dz ? 22 + Math.sin(g.t * 10) * 2 : 17, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(px2, py2, 3, 0, 7); ctx.fill();
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(v => { ctx.beginPath(); ctx.moveTo(px2 + v[0] * 11, py2 + v[1] * 11); ctx.lineTo(px2 + v[0] * 24, py2 + v[1] * 24); ctx.stroke(); });
    if (dz) {
      const lx2 = (dz.x - c.x) * z, ly2 = (dz.y - c.y) * z; if (Math.hypot(lx2 - px2, ly2 - py2) > 8) ctx.strokeRect(lx2 - 5, ly2 - 5, 10, 10);
      ctx.font = 'bold 12px Tahoma'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText('قفل: ' + TARGET_TYPES[dz.t.type].name, px2, py2 - 28);
    }
    ctx.globalAlpha = 1;
  }

  function drawPilots(g, time) {
    const list = [{ x: g.drone.x, y: g.drone.y, ang: Math.atan2(aim.y, aim.x), dead: g.drone.dead, col: SAVE.color, cloak: g.drone.stealth > 0 }];
    if (g.guest) g.mates.forEach(m => list.push({ x: m.x, y: m.y, ang: m.ang, dead: m.dead, name: m.name, mate: true, col: m.col, cloak: m.cloak }));
    else g.pilots.forEach(p => list.push({ x: p.drone.x, y: p.drone.y, ang: Math.atan2(p.in.ay, p.in.ax), dead: p.drone.dead, name: p.name, mate: true, col: p.col, cloak: p.drone.stealth > 0 }));
    list.forEach(o => {
      if (o.dead) return; Assets.drawDrone(ctx, o.x, o.y, o.ang, time, PALETTES[o.col || 0], o.cloak ? 0.35 : 1);
      if (o.mate) { ctx.strokeStyle = 'rgba(95,208,255,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x, o.y, 22, 0, 7); ctx.stroke(); ctx.font = 'bold 13px Tahoma'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = '#9fe3ff'; ctx.fillText(o.name, o.x, o.y - 26); }
    });
  }

  /* ---------- HUD ---------- */
  let hudT = 0;
  function hud(dt) {
    hudT -= dt; if (hudT > 0 || !G) return; hudT = 0.1; const g = G; $('btnRestart').hidden = !!g.guest;
    $('hHp').style.width = clamp(g.drone.hp / g.stat.hp * 100, 0, 100) + '%';
    $('hHpTxt').textContent = fa(g.drone.hp); $('hAmmo').textContent = fa(g.ammo); $('hScore').textContent = fa(g.score);
    $('hLeft').textContent = fa(g.targets.filter(t => !t.dead).length); $('hTime').textContent = fmt(Math.max(0, g.time));
    $('hStatus').textContent = g.status; $('hStatus').className = g.status.startsWith('هشدار') || g.alert ? 'warn' : '';
    $('supBar').hidden = !g.M.support; SUPKINDS.forEach(k => { const b = $({ art: 'btnArt', bomb: 'btnBomb', cmd: 'btnCmd', heli: 'btnHeli' }[k]); b.textContent = SUPNAME[k] + ' ' + fa(g.sup[k]) + (g.plan[k] ? ' ★' : ''); b.classList.toggle('off', g.sup[k] <= 0); });
    $('hTime').classList.toggle('warn', g.time < 30); drawMini(); $('hEn').style.width = g.energy + '%'; $('hEn').style.background = g.overheat ? '#ff6a4d' : '#5fd0ff'; $('hDet').style.width = g.det * 100 + '%'; $('hDet').style.background = alerted(g) ? '#ff3b2f' : '#ffb020'; $('btnFlare').textContent = 'فلر ' + fa(g.flareLeft);
    { const sb = $('btnStealth'), act = g.drone.stealth > 0; sb.textContent = act ? 'استتار ' + fa(Math.ceil(g.drone.stealth)) : 'استتار ' + fa(g.stLeft); sb.classList.toggle('down', act); sb.classList.toggle('off', !act && g.stLeft <= 0); }
    $('linkLoss').hidden = !(g.guest ? g.linkSelf : g.drone.linkLoss > 0) || !!g.ending;
    { const sc2 = $('solChip'), v = g.solarLk > 0.04; sc2.hidden = !v; if (v) $('hSol').textContent = fa(Math.round(g.solarLk * 100)) + '٪'; }
    { const sc = $('satChip'), show = g.satState === 'scan' || g.reveal > 0; sc.hidden = !show; if (show) $('hSat').textContent = g.satState === 'scan' ? 'اسکن ' + fa(Math.ceil(g.satT)) : 'افشا ' + fa(Math.ceil(g.reveal)); }
    $('cvChip').hidden = !g.M.convoy; if (g.M.convoy) $('hCv').textContent = fa(g.convoy.filter(c => !c.dead).length) + '/' + fa(g.convoy.length) + ' — ' + fa(cvProgress(g) * 100) + '٪';
    { const boss = g.targets.find(t => TARGET_TYPES[t.type].boss && !t.dead); $('bossBar').hidden = !boss;
      if (boss) { const sh = g.targets.some(x => x.type === 'shieldgen' && !x.dead); $('bossHp').style.width = Math.max(0, boss.hp / boss.max * 100) + '%'; $('bossHp').style.background = sh ? '#5fa8ff' : '#ff4a3a'; $('bossName').textContent = TARGET_TYPES[boss.type].name + (sh ? ' — سپر فعال' : ' — بدون سپر!') + (boss.phase ? ' — فاز ' + fa(boss.phase) : ''); } } $('fx').classList.toggle('hit', g.hitFlash > 0.1);
  }

  function drawMini() {
    const g = G, mc = $('mini'), c = mc.getContext('2d'), sx = mc.width / g.M.world.w, sy = mc.height / g.M.world.h, z = zoomCur, cm = cam(z);
    c.clearRect(0, 0, mc.width, mc.height); c.fillStyle = 'rgba(25,34,20,.9)'; c.fillRect(0, 0, mc.width, mc.height);
    if (g.mapJam > 0) { for (let i = 0; i < 70; i++) { c.fillStyle = 'rgba(' + (120 + Math.random() * 120 | 0) + ',' + (120 + Math.random() * 120 | 0) + ',' + (120 + Math.random() * 120 | 0) + ',.5)'; c.fillRect(Math.random() * mc.width, Math.random() * mc.height, 8 + Math.random() * 40, 1 + Math.random() * 3); } c.fillStyle = '#ff6a4d'; c.font = 'bold 12px Tahoma'; c.textAlign = 'center'; c.fillText('اختلال — بدون سیگنال', mc.width / 2, mc.height / 2 + 4); return; }
    if (g.biome === 'sea') { c.fillStyle = 'rgba(30,70,110,.95)'; c.beginPath(); c.moveTo(0, mc.height); for (let x = 0; x <= g.M.world.w; x += 60) c.lineTo(x * sx, coastY(g.M.world, x) * sy); c.lineTo(mc.width, mc.height); c.closePath(); c.fill(); }
    c.fillStyle = '#6b6a60'; g.M.obstacles.forEach(o => c.fillRect(o.x * sx, o.y * sy, Math.max(2, o.w * sx), Math.max(2, o.h * sy)));
    c.fillStyle = '#e6d36a'; g.pickups.forEach(p => { if (!p.taken) c.fillRect(p.x * sx - 1, p.y * sy - 1, 3, 3); });
    if (g.M.convoy) { const cp = g.M.convoy.path, en = cp[cp.length - 1]; c.strokeStyle = 'rgba(120,255,140,.55)'; c.lineWidth = 1.5; c.beginPath(); cp.forEach((p, i) => (i ? c.lineTo(p[0] * sx, p[1] * sy) : c.moveTo(p[0] * sx, p[1] * sy))); c.stroke(); c.strokeStyle = '#9dff9d'; c.beginPath(); c.arc(en[0] * sx, en[1] * sy, 4, 0, 7); c.stroke(); c.fillStyle = '#7dff9d'; g.convoy.forEach(k => { if (!k.dead) c.fillRect(k.x * sx - 2, k.y * sy - 2, 5, 5); }); }
    g.targets.forEach(t => { if (t.dead || (g.M.dark && Math.hypot(t.x - g.drone.x, t.y - g.drone.y) > 600)) return; c.fillStyle = { aa: '#ff9a2f', saa: '#ff9a2f', heli: '#5fd0ff', infantry: '#ff7b6b', commander: '#d94fff', shieldgen: '#5fa8ff', solar: '#ffcc33', katyusha: '#ff7733', antistealth: '#c77dff', hunter: '#ff2fd0' }[t.type] || '#ff3b2f'; c.fillRect(t.x * sx - 2, t.y * sy - 2, 4, 4); });
    c.fillStyle = '#ffd24a'; g.threats.forEach(e => { if (!e.dead) c.fillRect(e.x * sx - 1, e.y * sy - 1, 3, 3); });
    if (g.M.tunnels) { c.fillStyle = '#000'; for (let x = 0; x < g.M.world.w; x += 100) for (let y = 0; y < g.M.world.h; y += 100) if (!g.seen.has(x / 100 + ',' + y / 100)) c.fillRect(x * sx, y * sy, 100 * sx + 1, 100 * sy + 1); }
    c.fillStyle = '#8dff6a'; c.beginPath(); c.arc(g.drone.x * sx, g.drone.y * sy, 3, 0, 7); c.fill();
    if (g.atank && !g.atank.dead) { c.fillStyle = '#7dff9d'; c.fillRect(g.atank.x * sx - 2, g.atank.y * sy - 2, 5, 5); }
    c.fillStyle = '#5fd0ff'; (g.guest ? g.mates : g.pilots.map(p => ({ x: p.drone.x, y: p.drone.y, dead: p.drone.dead }))).forEach(m => { if (!m.dead) { c.beginPath(); c.arc(m.x * sx, m.y * sy, 3, 0, 7); c.fill(); } });
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1; c.strokeRect(cm.x * sx, cm.y * sy, W / z * sx, H / z * sy);
  }

  /* ---------- بازی آنلاین هم‌کاری ---------- */
  const r1 = v => Math.round(v), r2 = v => Math.round(v * 100) / 100, num = (v, a, b, d) => { v = +v; return isFinite(v) ? clamp(v, a, b) : d; };
  let snapAcc = 0, inAcc = 0, pendingInvite = null, toastT = 0;
  const toast = txt => { const t = $('toast'); t.textContent = txt; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200); };

  function sendStart() {                                                    // میزبان: ارسال تنظیمات مأموریت (بر اساس بازیکن اول) به هم‌رزمان
    const g = G, m = prep.M;
    Net.relay('*', { t: 'start', mi: prep.mi, M: m, biome: prep.biome, night: prep.night, weather: prep.weather, diff: SETTINGS.diff, T: g.timeTotal,
      host: { id: Net.id, name: Net.name }, plan: prep.plan, pilots: g.pilots.map(p => ({ id: p.id, name: p.name })) });
  }
  const pilotRow = (id, o, d, ax, ay) => [id, r1(d.x), r1(d.y), r1(d.vx), r1(d.vy), r1(d.hp), d.dead ? 1 : 0, r1(ax), r1(ay), o.ammo, r1(o.energy), o.overheat ? 1 : 0, o.flareLeft, o.beamOn ? 1 : 0, r2(d.stealth > 0 ? d.stealth : 0), o.stLeft, d.linkLoss > 0 ? 1 : 0, (o === G ? SAVE.color : o.col) || 0];
  function sendSnap() {
    const g = G, z = zoomCur, pl = [pilotRow(Net.id, g, g.drone, aim.x / z, aim.y / z)];
    g.pilots.forEach(p => pl.push(pilotRow(p.id, p, p.drone, p.in.ax, p.in.ay)));
    Net.relay('*', { t: 'snap', tt: r2(g.t), tm: r1(g.time * 10) / 10, sc: g.score, kl: g.kills, st: g.status, dt: r2(g.det), dd: alerted(g) ? 1 : 0, wx: r1(g.wind.x), wy: r1(g.wind.y), al: g.alert ? g.alert.text : '',
      sup: g.sup, pn: g.plan, ex: g.evq.splice(0), pl, bp: ((g.targets.find(t => TARGET_TYPES[t.type].boss) || {}).phase) || 1,
      ew: [r2(g.mapJam), g.satState === 'scan' ? 1 : 0, r2(g.satT), r2(g.reveal)], atk: g.atank ? [r1(g.atank.x), r1(g.atank.y), r1(g.atank.hp), g.atank.max, r2(g.atank.ang), r2(g.atank.dir), g.atank.dead ? 1 : 0] : null,
      cv: g.convoy.map(c => [r1(c.x), r1(c.y), r1(c.hp), c.max, c.dead ? 1 : 0, c.arrived ? 1 : 0, r2(c.dir || 0)]), cp: r2(cvProgress(g)),
      tg: g.targets.map(t => [r1(t.x), r1(t.y), r1(t.hp), t.dead ? 1 : 0, r2(t.ang), r2(t.dir), t.flash > 0 ? 1 : 0, t.up > 0 ? r1(Math.min(t.up, 99)) : 0]),
      sk: r2(g.solarLk), sm: g.solarMarks.map(m => [r1(m.x), r1(m.y), r2(m.t), r2(m.max)]), rk: g.rockets.map(r => [r1(r.x0), r1(r.y0), r1(r.x1), r1(r.y1), r2(r.t), r2(r.dur)]), ext: g.targets.slice(g.n0).map(t => [t.type, t.max, r1(t.x), r1(t.y)]),
      th: g.threats.map(e => [e.type, r1(e.x), r1(e.y), r1(e.vx), r1(e.vy), r1(e.hp), e.flash > 0 ? 1 : 0]),
      bu: g.bullets.map(b => [r1(b.x), r1(b.y), r1(b.vx), r1(b.vy), b.homing ? 1 : 0, b.air ? 1 : 0]), mi: g.missiles.map(m => [r1(m.x), r1(m.y), r1(m.tx), r1(m.ty)]),
      fl: g.flares.map(f => [r1(f.x), r1(f.y)]), ally: g.allies.map(a => [r1(a.x), r1(a.y), r2(a.ang || 0), r2(Math.max(0, a.land)), a.plant ? 1 : 0]),
      gs: g.gunships.map(s => [r1(s.x), r1(s.y), r2(s.dir || 0), s.lkRef ? r1(s.lkRef.x) : 0, s.lkRef ? r1(s.lkRef.y) : 0, r2(s.lt || 0)]), pln: g.planes.map(p => [r1(p.sx), r1(p.sy), r2(p.c), r2(p.s), p.L, r2(p.t), p.dur, r2(p.ang)]),
      mk: g.marks.map(m => [m.kind, r1(m.x), r1(m.y), r2(m.ang), r2(m.t), r2(m.max)]), tr: g.tracers.map(t => [r1(t.x1), r1(t.y1), r1(t.x2), r1(t.y2)]),
      bm: g.beams.map(b => [r1(b.x1), r1(b.y1), r1(b.x2), r1(b.y2), b.a ? 1 : 0]), sl: g.sniperLines.map(s => [r1(s.x1), r1(s.y1), r1(s.x2), r1(s.y2), r2(s.p)]), pk: g.pickups.map(p => p.taken ? 1 : 0).join('') });
  }
  function pilotById(id) { return G && G.pilots && G.pilots.find(p => p.id === id); }
  function onRelay(from, d) {
    if (!d || typeof d.t !== 'string') return;
    if (d.t === 'start' && Net.role() === 'guest') return guestStart(d);
    if (d.t === 'snap') return applySnap(d);
    if (d.t === 'end') return guestEnd(d);
    const p = pilotById(from); if (!p || !G || G.guest) return;
    if (d.t === 'in') p.in = { jx: num(d.jx, -1.5, 1.5, 0), jy: num(d.jy, -1.5, 1.5, 0), fire: !!d.fire, weapon: d.w === 'laser' ? 'laser' : 'missile', ax: num(d.ax, -700, 700, 0), ay: num(d.ay, -700, 700, -140) };
    else if (d.t === 'ready') {
      const st = { hp: num(d.hp, 40, 400, 100), speed: num(d.speed, 100, 450, 230), ammoBonus: num(d.ab, 0, 30, 0), blast: num(d.blast, 0.8, 1.4, 1), laser: num(d.ls, 20, 140, 40), diff: G.stat.diff };
      p.col = num(d.col, 0, 3, 0) | 0; p.stLeft = num(d.sc, 0, 8, 2); p.stDur = num(d.sd, 3, 14, 6);
      p.stat = st; p.drone.hp = st.hp; p.ammo = Math.ceil((G.M.ammo + st.ammoBonus) * st.diff.ammo); p.ammoCap = Math.ceil((G.M.maxAmmo + st.ammoBonus) * st.diff.ammo);
    } else if (d.t === 'cmd') {
      if (p.drone.linkLoss > 0 || p.drone.dead) return;
      if (d.c === 'stealth') return useStealth(p);
      if (d.c === 'tap') { p.in.ax = num(d.ax, -700, 700, 0); p.in.ay = num(d.ay, -700, 700, 0); if (d.w === 'laser') p.burst = 0.45; else fireMissile(p, clamp(p.drone.x + p.in.ax, 0, G.M.world.w), clamp(p.drone.y + p.in.ay, 0, G.M.world.h)); }
      else if (d.c === 'flare') useFlare(p);
      else if (d.c === 'sup' && SUPKINDS.includes(d.k)) useSupport(d.k, { x: num(d.x, 0, G.M.world.w, 0), y: num(d.y, 0, G.M.world.h, 0), ang: num(d.ang, -7, 7, 0) });
    }
  }
  const guestCmd = c => { if (G && G.guest) Net.relay(G.hostId, Object.assign({ t: 'cmd' }, c)); };

  function guestStart(m) {                                                  // هم‌رزم: ساخت نمای بازی از روی تنظیمات میزبان
    const M = m.M, st = calcStat(), diff = DIFF[m.diff] || DIFF.normal, idx = Math.max(0, m.pilots.findIndex(p => p.id === Net.id)), names = { [m.host.id]: m.host.name };
    m.pilots.forEach(p => { names[p.id] = p.name; });
    prep = null; curMi = m.mi; $('pauseScreen').hidden = true;
    G = {
      guest: true, mp: true, hostId: m.host.id, names, M, mi: m.mi, stat: { hp: st.hp, speed: st.speed, ammoBonus: st.ammoBonus, blast: st.blast, diff },
      weather: m.weather, biome: m.biome, night: m.night, rangeMul: 1, wind: { x: 0, y: 0 }, windA: 0, timeTotal: m.T, time: m.T, ammo: 0, ammoCap: 0,
      score: 0, shots: 0, hits: 0, kills: 0, t: 0, shake: 0, hitFlash: 0, ending: null,
      drone: { x: M.start.x, y: M.start.y + 55 * (idx + 1), vx: 0, vy: 0, hp: st.hp, cd: 0, dead: false, stealth: 0, linkLoss: 0 },
      rockets: [], solarMarks: [], solarLk: 0, mapJam: 0, satState: 'idle', satT: 0, reveal: 0, stLeft: 0, linkSelf: false, atank: null,
      targets: M.targets.map(t => { const d = TARGET_TYPES[t.type]; return { ...t, hp: d.hp, max: d.hp, dead: false, ang: 0, dir: 0, flash: 0, smoke: 0, sx: t.x, sy: t.y }; }),
      pickups: M.pickups.map(p => ({ ...p, taken: false })),
      missiles: [], bullets: [], parts: [], threats: [], tracers: [], beams: [], sniperLines: [], convoy: [], cvp: 0, helpers: [], allies: [], gunships: [], flares: [], marks: [], planes: [], sched: [], pilots: [], mates: [],
      energy: 100, overheat: false, flareLeft: 3, det: 0, detected: false, supCd: 0, alert: null, zapT: 0, beamSelf: false,
      sup: { art: 0, bomb: 0, cmd: 0, heli: 0 }, plan: m.plan || {}, terrain: Assets.buildTerrain(M, m.biome), status: '', n0: M.targets.length
    };
    const mc = $('mini'); mc.width = 120; mc.height = Math.round(120 * M.world.h / M.world.w);
    aim.x = 0; aim.y = -140; zoomOn = false; $('btnZoom').classList.remove('down'); zoomCur = zoomTarget();
    input.fire = false; input.joy.id = null; input.aim.id = null; $('joyBase').hidden = true;
    setMode('play'); Net.relay(m.host.id, { t: 'ready', hp: st.hp, speed: st.speed, ab: st.ammoBonus, blast: st.blast, ls: st.laser, col: SAVE.color, sc: st.stealthCharges, sd: st.stealthDur });
    G.alert = { text: 'به تیم ' + m.host.name + ' پیوستید — تنظیمات بازی از میزبان است', t: 3 };
  }
  function applySnap(s) {
    const g = G; if (!g || !g.guest || g.ending) return;
    g.t = s.tt; g.time = s.tm; g.score = s.sc; g.kills = s.kl; g.status = s.st; g.det = s.dt; g.detected = !!s.dd; g.wind = { x: s.wx, y: s.wy };
    g.solarLk = s.sk || 0; g.solarMarks = (s.sm || []).map(r => ({ x: r[0], y: r[1], t: r[2], max: r[3] })); g.rockets = (s.rk || []).map(r => ({ x0: r[0], y0: r[1], x1: r[2], y1: r[3], t: r[4], dur: r[5] }));
    g.alert = s.al ? { text: s.al, t: 1 } : null; g.sup = s.sup; g.plan = s.pn || {};
    s.ex.forEach(e => explodeFx(e[0], e[1], e[2], !!e[3]));
    s.pl.forEach(row => {
      if (row[0] === Net.id) {
        const d = g.drone, hp0 = d.hp, ex = row[1] - d.x, ey = row[2] - d.y;
        if (Math.hypot(ex, ey) > 150) { d.x = row[1]; d.y = row[2]; } else { d.x += ex * 0.2; d.y += ey * 0.2; }
        d.hp = row[5]; d.dead = !!row[6];
        if (d.hp < hp0 - 0.5) { g.hitFlash = 1; g.shake = Math.max(g.shake, 5); Sfx.hit(); }
        if (row[9] < g.ammo) Sfx.fire();
        g.ammo = row[9]; g.energy = row[10]; g.overheat = !!row[11]; g.flareLeft = row[12]; g.beamSelf = !!row[13]; d.stealth = row[14]; g.stLeft = row[15]; g.linkSelf = row[16] > 0;
      } else {
        let m = g.mates.find(x => x.id === row[0]);
        if (!m) { m = { id: row[0], name: g.names[row[0]] || '', x: row[1], y: row[2], sx: row[1], sy: row[2], ang: 0, dead: false }; g.mates.push(m); }
        m.sx = row[1]; m.sy = row[2]; m.dead = !!row[6]; m.ang = Math.atan2(row[8], row[7]); m.cloak = row[14] > 0; m.col = row[17];
      }
    });
    g.mates = g.mates.filter(m => s.pl.some(r => r[0] === m.id));
    s.ext.forEach((e, i) => { if (!g.targets[g.n0 + i]) g.targets.push({ type: e[0], x: e[2], y: e[3], sx: e[2], sy: e[3], hp: e[1], max: e[1], dead: false, ang: 0, dir: 0, flash: 0, smoke: 0 }); });
    s.tg.forEach((r, i) => {
      const t = g.targets[i]; if (!t) return; t.sx = r[0]; t.sy = r[1]; t.hp = r[2]; t.ang = r[4]; t.dir = r[5]; t.up = r[7] || 0; if (r[6]) t.flash = 0.06;
      if (r[3] && !t.dead) { t.dead = true; t.x = r[0]; t.y = r[1]; for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28, sp = 40 + Math.random() * 80; spawn({ k: 'fire', x: t.x, y: t.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35, max: 0.35, r: 4 + Math.random() * 5 }); } }
      else if (!r[3]) t.dead = false;
    });
    { const up = g.targets.some(x => x.type === 'shieldgen' && !x.dead); g.targets.forEach(t => { if (TARGET_TYPES[t.type].boss) { t.shield = up; t.phase = s.bp || 1; } }); }
    g.threats = s.th.map(r => ({ type: r[0], x: r[1], y: r[2], vx: r[3], vy: r[4], hp: r[5], flash: r[6] ? 0.06 : 0, dead: false }));
    g.bullets = s.bu.map(r => ({ x: r[0], y: r[1], vx: r[2], vy: r[3], homing: r[4] ? 1 : 0, air: !!r[5] }));
    g.missiles = s.mi.map(r => ({ x: r[0], y: r[1], tx: r[2], ty: r[3] }));
    g.flares = s.fl.map(r => ({ x: r[0], y: r[1], vx: 0, vy: 0, t: 1 }));
    g.allies = s.ally.map(r => ({ x: r[0], y: r[1], ang: r[2], land: r[3], plant: !!r[4] }));
    g.gunships = s.gs.map(r => ({ x: r[0], y: r[1], dir: r[2], tx: r[5] > 0 ? r[3] : undefined, ty: r[4], lt: r[5], life: 1 }));
    g.mapJam = s.ew[0]; g.satState = s.ew[1] ? 'scan' : 'idle'; g.satT = s.ew[2]; g.reveal = s.ew[3];
    g.atank = s.atk ? { x: s.atk[0], y: s.atk[1], hp: s.atk[2], max: s.atk[3], ang: s.atk[4], dir: s.atk[5], dead: !!s.atk[6], flash: 0 } : null;
    g.planes = s.pln.map(r => ({ sx: r[0], sy: r[1], c: r[2], s: r[3], L: r[4], t: r[5], dur: r[6], ang: r[7] }));
    g.marks = s.mk.map(r => ({ kind: r[0], x: r[1], y: r[2], ang: r[3], t: r[4], max: r[5] }));
    g.tracers = s.tr.map(r => ({ x1: r[0], y1: r[1], x2: r[2], y2: r[3], life: 0.06 }));
    g.beams = s.bm.map(r => ({ x1: r[0], y1: r[1], x2: r[2], y2: r[3], a: r[4] }));
    g.convoy = (s.cv || []).map(r => ({ x: r[0], y: r[1], hp: r[2], max: r[3], dead: !!r[4], arrived: !!r[5], dir: r[6] })); g.cvp = s.cp || 0;
    g.sniperLines = (s.sl || []).map(r => ({ x1: r[0], y1: r[1], x2: r[2], y2: r[3], p: r[4] }));
    for (let i = 0; i < g.pickups.length; i++) g.pickups[i].taken = s.pk[i] === '1';
  }
  function guestUpdate(dt) {                                                // هم‌رزم: فقط پیش‌بینی حرکت خود، درون‌یابی و جلوه‌ها
    const g = G, d = g.drone, M = g.M, k = input.keys; g.t += dt;
    g.shake *= Math.pow(0.02, dt); g.hitFlash = Math.max(0, g.hitFlash - dt * 3); zoomCur += (zoomTarget() - zoomCur) * Math.min(1, dt * 8);
    const mv = g.linkSelf ? { jx: 0, jy: 0 } : readMove(); if (!d.dead) {
      const ease = Math.min(1, dt * 6); d.vx += (mv.jx * g.stat.speed - d.vx) * ease; d.vy += (mv.jy * g.stat.speed - d.vy) * ease;
      d.x = clamp(d.x + (d.vx + g.wind.x) * dt, 20, M.world.w - 20); d.y = clamp(d.y + (d.vy + g.wind.y) * dt, 20, M.world.h - 20);
    }
    if (k.j) aim.x -= 300 * dt; if (k.l) aim.x += 300 * dt; if (k.i) aim.y -= 300 * dt; if (k.k) aim.y += 300 * dt; clampAim();
    g.bullets.forEach(b => { b.x += b.vx * dt; b.y += b.vy * dt; });
    g.threats.forEach(e => { e.x += e.vx * dt; e.y += e.vy * dt; });
    g.missiles.forEach(m => { const dx = m.tx - m.x, dy = m.ty - m.y, L = Math.hypot(dx, dy), st = Math.min(L, 620 * dt); if (L > 1) { m.x += dx / L * st; m.y += dy / L * st; } spawn({ k: 'smoke', x: m.x, y: m.y, vx: 0, vy: 0, life: 0.5, max: 0.5, r: 4 }); });
    g.planes.forEach(p => { p.t += dt; }); g.marks.forEach(m => { m.t = Math.max(0, m.t - dt); }); g.rockets.forEach(r => { r.t += dt; }); g.solarMarks.forEach(m => { m.t = Math.max(0, m.t - dt); });
    const q = Math.min(1, dt * 10);
    g.targets.forEach(t => {
      t.x += (t.sx - t.x) * q; t.y += (t.sy - t.y) * q; t.flash = Math.max(0, t.flash - dt);
      if (t.dead && TARGET_TYPES[t.type].smoke !== false) { t.smoke -= dt; if (t.smoke <= 0) { t.smoke = 0.25 + Math.random() * 0.3; spawn({ k: 'smoke', x: t.x, y: t.y, vx: 5, vy: -22, life: 1.6, max: 1.6, r: 9 }); } }
    });
    g.mates.forEach(m => { m.x += (m.sx - m.x) * q; m.y += (m.sy - m.y) * q; });
    if (g.beamSelf) { g.zapT -= dt; if (g.zapT <= 0) { g.zapT = 0.12; Sfx.zap(); } }
    for (let i = g.parts.length - 1; i >= 0; i--) { const p = g.parts[i]; p.life -= dt; if (p.life <= 0) { g.parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; if (p.k !== 'smoke') { p.vx *= 0.96; p.vy *= 0.96; } }
  }
  function readMove() {
    let jx = 0, jy = 0; const j = input.joy, k = input.keys;
    if (j.id !== null) { const dx = j.x - j.ox, dy = j.y - j.oy, L = Math.hypot(dx, dy); if (L > 6) { const q = Math.min(1, L / 55) / L; jx = dx * q; jy = dy * q; } }
    if (k.a || k.ArrowLeft) jx -= 1; if (k.d || k.ArrowRight) jx += 1; if (k.w || k.ArrowUp) jy -= 1; if (k.s || k.ArrowDown) jy += 1;
    const L = Math.hypot(jx, jy); if (L > 1) { jx /= L; jy /= L; } return { jx, jy };
  }
  function guestEnd(m) {
    const g = G; if (!g || !g.guest) return; g.ending = { win: m.win };
    $('endTitle').textContent = m.win ? 'مأموریت موفق' : 'مأموریت ناموفق'; $('endTitle').className = m.win ? 'ok' : 'bad'; $('endReason').textContent = m.reason || '';
    $('endStats').innerHTML = (m.rows || []).map(r => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
    SAVE.credits += Math.max(0, +m.earn || 0); saveAll();
    $('btnNext').hidden = true; $('btnAgain').hidden = true; $('endNote').textContent = 'نتیجه برای هر دو بازیکن مشترک است. میزبان مأموریت بعدی را انتخاب می‌کند.';
    Sfx[m.win ? 'win' : 'lose'](); setMode('end');
  }
  function netTick(dt) {
    if (!G || !G.mp || !Net.party) return;
    if (G.guest) {
      inAcc += dt; if (inAcc < 0.033) return; inAcc = 0; const mv = G.linkSelf ? { jx: 0, jy: 0 } : readMove(), z = zoomCur;
      Net.relay(G.hostId, { t: 'in', jx: r2(mv.jx), jy: r2(mv.jy), fire: !G.linkSelf && !!(input.fire || input.keys[' ']), w: weapon, ax: r1(aim.x / z), ay: r1(aim.y / z) });
    } else if (G.evq) { snapAcc += dt; if (snapAcc >= 0.05) { snapAcc = 0; sendSnap(); } }
  }

  /* ---------- رابط لابی آنلاین ---------- */
  function renderOnline() {
    const st = Net.status, live = st === 'online' || st === 'connecting';
    $('btnOnToggle').textContent = 'بازی آنلاین: ' + (live ? 'روشن' : 'خاموش'); $('btnOnToggle').classList.toggle('sel', live);
    $('inName').disabled = $('inServer').disabled = live;
    $('onStatus').textContent = st === 'connecting' ? 'در حال اتصال…' : st === 'online' ? 'متصل به عنوان «' + Net.name + '» — ' + fa(Net.players.length) + ' از ۳ بازیکن آنلاین' : (Net.err || 'خاموش — برای بازی هم‌کاری، نام کاربری و آدرس سرور را وارد و روشن کنید.');
    const others = Net.players.filter(p => p.id !== Net.id), role = Net.role();
    $('onPlayers').innerHTML = st !== 'online' ? '' : (others.length ? others.map(p => '<div class="card"><b>' + p.name.replace(/</g, '&lt;') + '</b><small>' + (p.party ? 'در تیم' : 'آزاد') + '</small><button class="mid" data-inv="' + p.id + '"' + (p.party || role === 'guest' || (Net.party && Net.party.members.length >= 2) ? ' disabled' : '') + '>دعوت به‌عنوان هم‌رزم</button></div>').join('') : '<p class="help">بازیکن دیگری آنلاین نیست.</p>');
    $('onParty').textContent = Net.party ? (role === 'host' ? 'شما میزبان هستید (بازیکن اول). هم‌رزم: ' : 'شما هم‌رزم هستید. میزبان: ') + Net.party.members.filter(m => role === 'host' ? m.id !== Net.id : m.id === Net.party.host).map(m => m.name).join('، ') + (role === 'host' ? ' — از «مأموریت‌ها» شروع کنید.' : ' — منتظر انتخاب مأموریت توسط میزبان.') : '';
    $('btnPartyLeave').hidden = !Net.party;
  }
  function showInvite() { if (!pendingInvite) return; $('inviteText').textContent = pendingInvite.name + ' شما را به‌عنوان هم‌رزم دعوت کرده است.'; $('inviteBox').hidden = false; }
  function hideInvite() { pendingInvite = null; $('inviteBox').hidden = true; }
  $('inName').value = SETTINGS.name || ''; $('inServer').value = SETTINGS.server || '';
  $('btnOnToggle').addEventListener('click', () => {
    if (Net.status === 'online' || Net.status === 'connecting') { if (G && G.mp) G = null; Net.disconnect(); return; }
    const name = $('inName').value.trim(), url = $('inServer').value.trim();
    if (!Net.validName(name)) { Net.err = 'نام کاربری باید ۲ تا ۱۶ حرف یا عدد باشد.'; Net.status = 'error'; return renderOnline(); }
    if (!Net.normalizeUrl(url)) { Net.err = 'آدرس سرور را وارد کنید (مثلاً wss://….workers.dev).'; Net.status = 'error'; return renderOnline(); }
    SETTINGS.name = name; SETTINGS.server = url; saveAll(); Net.connect(url, name);
  });
  $('onPlayers').addEventListener('click', e => { const b = e.target.closest('button[data-inv]'); if (b && !b.disabled) Net.invite(b.dataset.inv); });
  $('btnPartyLeave').addEventListener('click', () => Net.leave());
  $('btnInvAcc').addEventListener('click', () => { if (pendingInvite) Net.accept(pendingInvite.from); hideInvite(); });
  $('btnInvDec').addEventListener('click', () => { if (pendingInvite) Net.decline(pendingInvite.from, 'declined'); hideInvite(); });
  Net.handlers.change = () => { if (mode === 'online') renderOnline(); };
  Net.handlers.relay = onRelay;
  Net.handlers.invited = (from, name) => { if (mode === 'play' || mode === 'pause' || Net.party) return Net.decline(from, 'busy'); pendingInvite = { from, name }; showInvite(); };
  Net.handlers.declined = (name, reason) => toast(name + (reason === 'busy' ? ' مشغول است.' : ' دعوت را رد کرد.'));
  Net.handlers.info = code => { if (code === 'invite_sent') toast('دعوت ارسال شد.'); };
  Net.handlers.party = (prev, cur, reason) => {
    hideInvite();
    if (cur) { toast('تیم تشکیل شد: ' + cur.members.map(m => m.name).join(' + ')); if (mode !== 'play') setMode('online'); return; }
    if (!prev) return;
    const msgs = { host_left: 'میزبان تیم را ترک کرد.', mate_left: 'هم‌رزم تیم را ترک کرد.', disconnect: 'ارتباط قطع شد.' };
    if (reason !== 'left') toast(msgs[reason] || 'تیم منحل شد.');
    if (G && G.guest) { G = null; $('pauseScreen').hidden = true; setMode('menu'); }
    else if (G && G.mp) { G.pilots = []; G.evq = null; G.mp = false; }
    if (mode === 'online') renderOnline();
  };

  /* ---------- حلقه ---------- */
  let last = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
    if (mode === 'play') { if (G.guest) guestUpdate(dt); else update(dt); hud(dt); netTick(dt); }
    if (mode !== 'menu') render();
  }
  requestAnimationFrame(frame);
  setMode('menu');

  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('service-worker.js').catch(() => {});

  window.__DS = { useStealth, updateEW, Net, onRelay, sendSnap, get names() { return G && G.names; }, useFlare, losClear, useSupport, launch, vary, get prep() { return prep; }, setWeapon, start, SAVE, SETTINGS, update: dt => update(dt), render, get G() { return G; }, get mode() { return mode; }, aim, input, tryFire, hud };   // برای تست
})();
