'use strict';
/* موتور بازی DRONE STRIKE — مرحله A (هستهٔ قابل‌بازی) */
(() => {
  const $ = id => document.getElementById(id);
  const cv = $('game'), ctx = cv.getContext('2d');
  const fa = n => Math.round(n).toLocaleString('fa-IR');
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const SETTINGS = Store.load('ds_settings', { sound: true, diff: 'normal', biome: 'random' });
  const SAVE = Store.load('ds_save', { best: {}, unlocked: 1, credits: 0, owned: ['striker'], drone: 'striker', up: { hp: 0, speed: 0, ammo: 0 } });
  Sfx.enabled = SETTINGS.sound; SAVE.up.helper = SAVE.up.helper || 0; SAVE.up.support = SAVE.up.support || 0;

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
    return { hp: d.hp + u.hp * UPG.hp.per, speed: d.speed + u.speed * UPG.speed.per, ammoBonus: d.ammo + u.ammo * UPG.ammo.per, blast: d.blast, diff: DIFF[SETTINGS.diff] || DIFF.normal };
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
    const keepOut = (x, y, w, h) => M.targets.some(t => { const def = TARGET_TYPES[t.type]; return !def.air && pts(t).some(p => p[0] > x - def.r - 4 && p[0] < x + w + def.r + 4 && p[1] > y - def.r - 4 && p[1] < y + h + def.r + 4); }) ||
      M.pickups.some(p => p.x > x - 16 && p.x < x + w + 16 && p.y > y - 16 && p.y < y + h + 16);
    if (biome === 'sea') { seaAdapt(M, () => false); M.obstacles = M.obstacles.filter(o => !keepOut(o.x, o.y, o.w, o.h)); }
    const onLand = (x, y, w, h) => biome !== 'sea' || y + h < coastY(M.world, x + w / 2) - 40;
    M.obstacles.forEach(o => { for (let k = 0; k < 10; k++) { const nx = clamp(o.x + rnd(50), 0, WW - o.w), ny = clamp(o.y + rnd(50), 0, HH - o.h); if (onLand(nx, ny, o.w, o.h) && !keepOut(nx, ny, o.w, o.h)) { o.x = nx; o.y = ny; break; } } });
    return M;
  }
  function start(mi = curMi) {
    curMi = mi; const bl = Object.keys(BIOME), bm = SETTINGS.biome && BIOME[SETTINGS.biome] ? SETTINGS.biome : bl[Math.floor(Math.random() * bl.length)];
    const V = vary(MISSIONS[mi], bm), wl = mi === 0 ? ['clear', 'clear', 'wind'] : WEATHERS;
    prep = { mi, M: V, biome: bm, night: Math.random() < 0.4, weather: wl[Math.floor(Math.random() * wl.length)], plan: {} };
    if (V.support) openPlan(); else launch();
  }
  function relaunch() { if (prep) launch(); else start(); }
  function launch() {
    const M = prep.M, mi = prep.mi, st = calcStat(), T = Math.round(M.time * st.diff.time), bonus = SAVE.up.support || 0, ms = M.support;
    const hs = []; if (SAVE.up.helper > 0) hs.push(HELP_DMG[SAVE.up.helper]); for (let i = 0; i < (M.squadron || 0); i++) hs.push(HELP_DMG[2]);
    G = {
      M, mi, stat: st, weather: prep.weather, biome: prep.biome, night: prep.night, rangeMul: prep.weather === 'fog' ? 0.75 : 1, wind: { x: 0, y: 0 }, windA: Math.random() * 6.28,
      timeTotal: T, time: T, ammo: Math.ceil((M.ammo + st.ammoBonus) * st.diff.ammo), ammoCap: Math.ceil((M.maxAmmo + st.ammoBonus) * st.diff.ammo),
      score: 0, shots: 0, hits: 0, kills: 0, t: 0, shake: 0, hitFlash: 0, ending: null,
      drone: { x: M.start.x, y: M.start.y, vx: 0, vy: 0, hp: st.hp, cd: 0 },
      targets: M.targets.map(t => { const d = TARGET_TYPES[t.type]; return { ...t, hp: d.hp, max: d.hp, dead: false, ang: 0, dir: 0, wp: 1, cd: 0.5 + Math.random(), flash: 0, smoke: 0, hcd: 3 }; }),
      pickups: M.pickups.map(p => ({ ...p, taken: false })),
      missiles: [], bullets: [], parts: [], threats: [], tracers: [], energy: 100, overheat: false, idle: 0, zap: 0, burst: 0, beam: null, beamOn: false,
      helpers: hs.map((dmg, i) => ({ x: M.start.x, y: M.start.y, a: i * 6.283 / hs.length, cd: 0.5 + i * 0.1, dmg, rad: 55 + i * 8 })),
      spawns: (M.spawns || []).map(s => ({ ...s, t: s.first })), events: (M.events || []).map(e => ({ ...e, done: false })),
      sup: ms ? { art: ms.art + bonus, bomb: ms.bomb + bonus, cmd: ms.cmd + bonus, heli: (ms.heli || 0) + bonus } : { art: 0, bomb: 0, cmd: 0, heli: 0 },
      plan: { ...prep.plan }, sched: [], marks: [], planes: [], allies: [], gunships: [], flares: [], flareLeft: 3, flareCd: 0, det: 0, detected: false, nextIntercept: 20, supCd: 0, alert: null,
      terrain: Assets.buildTerrain(M, prep.biome), status: 'شناسایی منطقه'
    };
    const mc = $('mini'); mc.width = 120; mc.height = Math.round(120 * M.world.h / M.world.w);
    G.alert = { text: 'مکان: ' + BIOME[prep.biome].name + ' — ' + (prep.night ? 'شب' : 'روز') + ' — ' + WEATHER[prep.weather].name, t: 4 };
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
    const col = { aa: '#ff9a2f', saa: '#ff9a2f', heli: '#5fd0ff', infantry: '#ff7b6b' };
    M.targets.forEach(t => { c.fillStyle = col[t.type] || '#ff3b2f'; const r = t.type === 'infantry' ? 2 : 3.5; c.fillRect(t.x * s - r, t.y * s - r, r * 2, r * 2); });
    c.fillStyle = '#e6d36a'; M.pickups.forEach(p => c.fillRect(p.x * s - 2, p.y * s - 2, 4, 4));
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

  const SCREENS = { plan: 'planScreen', menu: 'menu', missions: 'missionScreen', hangar: 'hangarScreen', settings: 'settingsScreen', pause: 'pauseScreen', end: 'endScreen' };
  function setMode(m) {
    mode = m;
    Object.keys(SCREENS).forEach(k => { $(SCREENS[k]).hidden = k !== m; });
    const playing = m === 'play' || m === 'pause';
    $('hud').hidden = !playing; $('controls').hidden = m !== 'play';
    const snd = 'صدا: ' + (Sfx.enabled ? 'روشن' : 'خاموش');
    $('soundSet').textContent = $('soundPause').textContent = snd;
    $('diffBtn').textContent = 'سختی: ' + DIFF[SETTINGS.diff].name;
    $('biomeBtn').textContent = 'مکان نبرد: ' + (BIOME[SETTINGS.biome] ? BIOME[SETTINGS.biome].name : 'تصادفی');
    if (m === 'menu') $('bestLine').textContent = 'اعتبار: ' + fa(SAVE.credits) + ' — مأموریت‌های بازشده: ' + fa(SAVE.unlocked) + ' از ' + fa(MISSIONS.length);
    if (m === 'missions') renderMissions();
    if (m === 'hangar') renderHangar();
  }
  function renderMissions() {
    $('missionList').innerHTML = MISSIONS.map((m, i) => {
      const lock = i >= SAVE.unlocked, b = SAVE.best['m' + m.id];
      return '<div class="card' + (lock ? ' lock' : '') + '"><b>' + m.name + '</b><p>' + m.brief + '</p><small>' +
        (lock ? 'قفل — مأموریت قبلی را کامل کنید' : b ? 'بهترین: ' + fa(b.score) + ' — رتبه ' + b.rank : 'هنوز انجام نشده') + '</small>' +
        (lock ? '' : '<button class="mid" data-m="' + i + '">شروع</button>') + '</div>';
    }).join('');
  }
  function renderHangar() {
    $('credits').textContent = 'اعتبار: ' + fa(SAVE.credits);
    $('droneList').innerHTML = Object.keys(DRONES).map(k => {
      const d = DRONES[k], own = SAVE.owned.includes(k), sel = SAVE.drone === k;
      return '<div class="card' + (sel ? ' sel' : '') + '"><b>' + d.name + '</b><small>سلامت ' + fa(d.hp) + ' · سرعت ' + fa(d.speed) + ' · مهمات +' + fa(d.ammo) + ' · انفجار ' + fa(d.blast * 100) + '٪</small>' +
        '<button class="mid" data-d="' + k + '"' + (sel || (!own && SAVE.credits < d.cost) ? ' disabled' : '') + '>' + (sel ? 'انتخاب‌شده' : own ? 'انتخاب' : 'خرید — ' + fa(d.cost)) + '</button></div>';
    }).join('');
    $('upgList').innerHTML = Object.keys(UPG).map(k => {
      const lv = SAVE.up[k] || 0, mx = UPG[k].max || UPG_MAX, max = lv >= mx, cost = upgCost(lv) * (UPG[k].mult || 1);
      return '<div class="card"><b>' + UPG[k].name + '</b><small>سطح ' + fa(lv) + ' از ' + fa(mx) + '</small>' +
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
      bonus = Math.round(g.time * 5 + acc * 500 + g.drone.hp * 2);
      const q = 0.45 * acc + 0.35 * (g.time / g.timeTotal) + 0.2 * (g.drone.hp / g.stat.hp);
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
    $('endStats').innerHTML = [
      ['اهداف نابود‌شده', fa(g.kills) + ' از ' + fa(g.targets.length)], ['دقت شلیک', fa(acc * 100) + '٪'],
      ['زمان باقی‌مانده', fmt(Math.max(0, g.time))], ['امتیاز پایه', fa(g.score)], ['پاداش', fa(bonus)],
      ['امتیاز کل', fa(total)], ['رتبه', rank], ['اعتبار کسب‌شده', fa(earn)]
    ].map(r => '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
    $('btnNext').hidden = !hasNext;
    setMode('end');
  }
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
        aim.x = (c.x + e.clientX / z - G.drone.x) * z; aim.y = (c.y + e.clientY / z - G.drone.y) * z; clampAim(); if (weapon === 'laser') G.burst = 0.45; else tryFire();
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
  $('btnArt').addEventListener('click', () => useSupport('art')); $('btnBomb').addEventListener('click', () => useSupport('bomb')); $('btnCmd').addEventListener('click', () => useSupport('cmd')); $('btnHeli').addEventListener('click', () => useSupport('heli')); $('btnFlare').addEventListener('click', () => useFlare());
  $('btnPause').addEventListener('click', pause);
  $('btnRestart').addEventListener('click', () => { Sfx.unlock(); relaunch(); });
  $('btnResume').addEventListener('click', () => { if (mode === 'pause') setMode('play'); });
  $('btnRestart2').addEventListener('click', () => relaunch()); $('btnAgain').addEventListener('click', () => start());
  $('btnNext').addEventListener('click', () => start(curMi + 1));
  $('btnMenu').addEventListener('click', () => setMode('menu')); $('btnMenu2').addEventListener('click', () => setMode('menu'));
  $('btnMissions').addEventListener('click', () => { Sfx.unlock(); setMode('missions'); });
  $('btnHangar').addEventListener('click', () => setMode('hangar')); $('btnSettings').addEventListener('click', () => setMode('settings'));
  document.querySelectorAll('.back').forEach(b => b.addEventListener('click', () => setMode('menu')));
  const toggleSound = () => { Sfx.enabled = !Sfx.enabled; SETTINGS.sound = Sfx.enabled; saveAll(); Sfx.unlock(); setMode(mode); };
  $('soundSet').addEventListener('click', toggleSound); $('soundPause').addEventListener('click', toggleSound);
  $('diffBtn').addEventListener('click', () => { const ks = Object.keys(DIFF); SETTINGS.diff = ks[(ks.indexOf(SETTINGS.diff) + 1) % ks.length]; saveAll(); setMode(mode); });
  $('biomeBtn').addEventListener('click', () => { const ks = ['random', ...Object.keys(BIOME)]; SETTINGS.biome = ks[(ks.indexOf(SETTINGS.biome) + 1) % ks.length]; saveAll(); setMode(mode); });
  $('missionList').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (b) { Sfx.unlock(); start(+b.dataset.m); } });
  $('hangarScreen').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.d) { const d = DRONES[b.dataset.d]; if (!SAVE.owned.includes(b.dataset.d)) { if (SAVE.credits < d.cost) return; SAVE.credits -= d.cost; SAVE.owned.push(b.dataset.d); } SAVE.drone = b.dataset.d; }
    else if (b.dataset.u) { const k = b.dataset.u, c = upgCost(SAVE.up[k] || 0) * (UPG[k].mult || 1); if ((SAVE.up[k] || 0) >= (UPG[k].max || UPG_MAX) || SAVE.credits < c) return; SAVE.credits -= c; SAVE.up[k] = (SAVE.up[k] || 0) + 1; }
    else return;
    saveAll(); renderHangar();
  });
  function pause() { if (mode === 'play') { input.fire = false; input.joy.id = null; input.aim.id = null; $('joyBase').hidden = true; setMode('pause'); } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('blur', pause);
  window.addEventListener('keydown', e => {
    input.keys[e.key] = true;
    if (e.key === 'p' || e.key === 'Escape') { mode === 'play' ? pause() : mode === 'pause' && setMode('play'); }
    if (e.key === 'z') $('btnZoom').click();
    if (e.key === 'x') $('btnWeapon').click();
    if (e.key === '1') useSupport('art'); if (e.key === '2') useSupport('bomb'); if (e.key === '3') useSupport('cmd'); if (e.key === '4') useSupport('heli'); if (e.key === 'f') useFlare();
  });
  window.addEventListener('keyup', e => { input.keys[e.key] = false; });

  /* ---------- منطق ---------- */
  function cam(z) {
    const d = G.drone, M = G.M;
    return { x: clamp(d.x - W / (2 * z), 0, Math.max(0, M.world.w - W / z)), y: clamp(d.y - H / (2 * z), 0, Math.max(0, M.world.h - H / z)) };
  }
  function blocked(x, y) { const o = G.M.obstacles; for (let i = 0; i < o.length; i++) if (x > o[i].x && x < o[i].x + o[i].w && y > o[i].y && y < o[i].y + o[i].h) return true; return false; }
  function spawn(p) { const a = G.parts; if (a.length < 280 || p.k === 'fire') a.push(p); }

  function tryFire() {
    const g = G, d = g.drone; if (mode !== 'play' || g.ending || d.cd > 0) return;
    if (g.ammo <= 0) { Sfx.empty(); d.cd = 0.4; return; }
    const z = zoomCur, M = g.M;
    const tx = clamp(d.x + aim.x / z, 0, M.world.w), ty = clamp(d.y + aim.y / z, 0, M.world.h);
    g.ammo--; g.shots++; d.cd = 0.45; g.missiles.push({ x: d.x, y: d.y, tx, ty }); Sfx.fire();
  }
  function explode(x, y, r, dmg, byPlayer, quiet) {
    const g = G; let hit = false;
    g.targets.forEach(t => {
      if (t.dead) return; const def = TARGET_TYPES[t.type], dd = Math.hypot(t.x - x, t.y - y);
      if (dd < r + def.r * 0.6) { const f = 1 - clamp((dd - def.r * 0.3) / (r + def.r), 0, 1) * 0.6; t.hp -= dmg * f * (def.air ? 0.35 : 1); t.flash = 0.12; hit = true; if (t.hp <= 0) kill(t); }
    });
    g.threats.forEach(e => { const dd = Math.hypot(e.x - x, e.y - y); if (dmg > 0 && dd < r + 12) { hit = true; dmgThreat(e, dmg * 0.35 * (1 - clamp(dd / (r + 12), 0, 1) * 0.5)); } });
    if (byPlayer && hit) g.hits++;
    const n = r > 100 ? 34 : r > 60 ? 18 : 9;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 40 + Math.random() * r * 2; spawn({ k: 'fire', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.4, max: 0.8, r: 5 + Math.random() * 9 }); }
    for (let i = 0; i < (r > 60 ? 10 : 4); i++) spawn({ k: 'smoke', x: x + (Math.random() - .5) * 30, y: y + (Math.random() - .5) * 30, vx: (Math.random() - .5) * 30, vy: -10 - Math.random() * 25, life: 1.2 + Math.random(), max: 2.2, r: 10 + Math.random() * 14 });
    for (let i = 0; i < (r > 60 ? 12 : 5); i++) { const a = Math.random() * 6.28, s = 120 + Math.random() * 260; spawn({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3 + Math.random() * 0.3, max: 0.6, r: 2 }); }
    g.shake = Math.max(g.shake, quiet ? 2.5 : r > 100 ? 12 : 6); if (!quiet) Sfx.boom();
  }
  function kill(t) {
    const g = G, def = TARGET_TYPES[t.type]; t.dead = true; g.kills++; g.score += def.score;
    for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, s = 40 + Math.random() * 80; spawn({ k: 'fire', x: t.x, y: t.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35, max: 0.35, r: 4 + Math.random() * 5 }); }
    if (def.explodes) setTimeout(() => { if (G === g && !g.ending) explode(t.x, t.y, 130, 80, false); }, 120);
  }


  const LASER = { dps: 32, drain: 30, regen: 18 }, HELP_DMG = [0, 4, 7, 11];
  const segDist = (px, py, x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1, u = clamp(((px - x1) * dx + (py - y1) * dy) / L2, 0, 1); return Math.hypot(px - x1 - u * dx, py - y1 - u * dy); };
  function dmgTarget(t, a) { t.hp -= a; t.flash = 0.06; if (t.hp <= 0 && !t.dead) kill(t); }
  function dmgThreat(e, a) { e.hp -= a; e.flash = 0.06; if (e.hp <= 0 && !e.dead) { e.dead = true; G.score += THREAT_TYPES[e.type].score; explode(e.x, e.y, 30, 0, false); } }

  function losClear(x1, y1, x2, y2) {                                       // دید مستقیم رادار؛ ساختمان‌ها مانع‌اند
    const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 30));
    for (let i = 1; i < n; i++) if (blocked(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n)) return false;
    return true;
  }
  function useFlare() {
    const g = G; if (!g || mode !== 'play' || g.ending || g.flareLeft <= 0 || g.flareCd > 0) return;
    g.flareLeft--; g.flareCd = 1.2; const d = g.drone;
    for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283; g.flares.push({ x: d.x, y: d.y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, t: 3 }); }
    Sfx.pick();
  }
  function updateTargets(dt) {
    const g = G, d = g.drone, M = g.M, df = g.stat.diff; let alive = 0, danger = false, seen = false; const spd = Math.hypot(d.vx, d.vy);
    g.targets.forEach(t => {
      const def = TARGET_TYPES[t.type]; t.flash = Math.max(0, t.flash - dt);
      if (t.dead) {
        if (def.smoke === false) return;
        t.smoke -= dt; if (t.smoke <= 0) { t.smoke = 0.25 + Math.random() * 0.3; spawn({ k: 'smoke', x: t.x, y: t.y, vx: 5, vy: -22, life: 1.6, max: 1.6, r: 9 }); }
        return;
      }
      alive++;
      const dx = d.x - t.x, dy = d.y - t.y, dist = Math.hypot(dx, dy), want = Math.atan2(dy, dx);
      if (def.detect && dist < def.detect.range && spd > def.detect.speed && losClear(t.x, t.y, d.x, d.y)) seen = true;
      if (def.chase && dist < def.chase) {                                  // هلیکوپتر: درگیری و چرخش دور پهپاد
        const sg = Math.sin(g.t * 0.4) > 0 ? 1 : -1, mv = dist > 330 ? 1.3 : dist < 230 ? -1 : 0;
        t.x = clamp(t.x + Math.cos(want) * def.speed * mv * dt - Math.sin(want) * sg * 35 * dt, 30, M.world.w - 30);
        t.y = clamp(t.y + Math.sin(want) * def.speed * mv * dt + Math.cos(want) * sg * 35 * dt, 30, M.world.h - 30); t.dir = want;
      } else if (t.path) {
        const p = t.path[t.wp], mx = p[0] - t.x, my = p[1] - t.y, ml = Math.hypot(mx, my), stp = def.speed * dt;
        if (ml <= stp) t.wp = (t.wp + 1) % t.path.length; else { t.x += mx / ml * stp; t.y += my / ml * stp; t.dir = Math.atan2(my, mx); }
      }
      if (def.gun || t.type === 'tank') { let da = want - t.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); t.ang += da * Math.min(1, dt * (t.type === 'tank' ? 1.5 : 5)); }
      const gn = def.gun;
      if (gn && dist < gn.range * g.rangeMul * (g.detected ? 1.15 : 1)) {
        if (def.danger) danger = true; t.cd -= dt;
        if (t.cd <= 0 && !g.ending) {
          t.cd = gn.cd / (df.rate * (g.detected ? 1.35 : 1));
          for (let n = 0; n < (gn.burst || 1); n++) { const a = t.ang + (Math.random() - 0.5) * gn.spread; g.bullets.push({ x: t.x + Math.cos(a) * (def.r + 6), y: t.y + Math.sin(a) * (def.r + 6), vx: Math.cos(a) * gn.speed, vy: Math.sin(a) * gn.speed, life: 2.2, dmg: gn.dmg, air: !!gn.air }); }
        }
      }
      const hm = def.homing ? Object.assign({}, def.homing, g.M.hm) : (g.M.aaHoming && t.type === 'aa' ? { cd: 9, dmg: 20, speed: 200, life: 4, turn: 2, salvo: 1 } : null);
      if (hm && dist < (gn ? gn.range * g.rangeMul : 400) + 80) {
        t.hcd -= dt;
        if (t.hcd <= 0 && !g.ending) {
          t.hcd = hm.cd / (df.rate * (g.detected ? 1.6 : 1)); const ns = hm.salvo || 1;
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
    const g = G, d = g.drone, M = g.M;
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
    if (g.detected && g.t >= g.nextIntercept && !g.ending) {
      g.nextIntercept = g.t + 12 / g.stat.diff.rate;
      if (g.threats.filter(e => !e.dead).length < 5) { const a = Math.random() * 6.283; g.threats.push({ type: 'edrone', x: clamp(d.x + Math.cos(a) * 650, 20, M.world.w - 20), y: clamp(d.y + Math.sin(a) * 650, 20, M.world.h - 20), vx: 0, vy: 0, hp: THREAT_TYPES.edrone.hp, flash: 0, dead: false }); }
    }
    for (let i = g.threats.length - 1; i >= 0; i--) {
      const e = g.threats[i], def = THREAT_TYPES[e.type]; e.flash = Math.max(0, e.flash - dt);
      if (e.dead) { g.threats.splice(i, 1); continue; }
      const dx = d.x - e.x, dy = d.y - e.y, L = Math.hypot(dx, dy) || 1, q = Math.min(1, dt * 2.5);
      let tx = dx / L, ty = dy / L;
      if (def.keep) { if (L < def.keep - 40) { tx = -tx; ty = -ty; } else if (L < def.keep + 40) { const ox = -ty; ty = tx; tx = ox; } }
      e.vx += (tx * def.speed - e.vx) * q; e.vy += (ty * def.speed - e.vy) * q; e.x += e.vx * dt; e.y += e.vy * dt;
      if (def.keep && L < 420 && !g.ending) {
        e.cd = (e.cd === undefined ? 1 : e.cd) - dt;
        if (e.cd <= 0) { e.cd = def.gun.cd / g.stat.diff.rate; const base = Math.atan2(dy, dx); for (let n = 0; n < def.gun.burst; n++) { const a = base + (Math.random() - 0.5) * def.gun.spread * 2; g.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * def.gun.speed, vy: Math.sin(a) * def.gun.speed, life: 1.6, dmg: def.gun.dmg, air: true }); } }
      }
      if (!def.keep && L < 22 && !g.ending) { e.dead = true; d.hp -= def.dmg * g.stat.diff.dmg; g.hitFlash = 1; g.shake = Math.max(g.shake, 8); Sfx.hit(); explode(e.x, e.y, 40, 0, false); }
    }
  }

  function updateWeapons(dt) {
    const g = G, d = g.drone, M = g.M, z = zoomCur;
    g.tracers = g.tracers.filter(tr => (tr.life -= dt) > 0);
    if (g.beamOn) {
      const ax = clamp(d.x + aim.x / z, 0, M.world.w), ay = clamp(d.y + aim.y / z, 0, M.world.h); let hit = false;
      g.beam = { x1: d.x, y1: d.y, x2: ax, y2: ay }; g.energy -= LASER.drain * dt; g.idle = 0.5;
      g.targets.forEach(t => { if (!t.dead && segDist(t.x, t.y, d.x, d.y, ax, ay) < TARGET_TYPES[t.type].r + 5) { hit = true; dmgTarget(t, LASER.dps * dt); } });
      g.threats.forEach(e => { if (!e.dead && segDist(e.x, e.y, d.x, d.y, ax, ay) < THREAT_TYPES[e.type].r + 6) { hit = true; dmgThreat(e, LASER.dps * dt * 2); } });
      for (let i = g.bullets.length - 1; i >= 0; i--) { const b = g.bullets[i]; if (b.homing && segDist(b.x, b.y, d.x, d.y, ax, ay) < 12) { spawn({ k: 'spark', x: b.x, y: b.y, vx: 60, vy: -60, life: 0.3, max: 0.3, r: 3 }); g.bullets.splice(i, 1); } }
      g.shots += dt / 0.5; if (hit) { g.hits += dt / 0.5; spawn({ k: 'spark', x: ax, y: ay, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, life: 0.25, max: 0.25, r: 2 }); }
      g.zap -= dt; if (g.zap <= 0) { g.zap = 0.12; Sfx.zap(); }
      if (g.energy <= 0) { g.energy = 0; g.overheat = true; }
    } else { g.beam = null; g.idle -= dt; if (g.idle <= 0) g.energy = Math.min(100, g.energy + LASER.regen * dt); }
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
  function useSupport(kind) {
    const g = G; if (!g || mode !== 'play' || g.ending || !g.M.support || g.sup[kind] <= 0 || g.supCd > 0) return;
    const d = g.drone, z = zoomCur, M = g.M; let p = g.plan[kind]; const planned = !!p;
    if (planned) g.plan[kind] = null; else p = { x: clamp(d.x + aim.x / z, 0, M.world.w), y: clamp(d.y + aim.y / z, 0, M.world.h), ang: Math.atan2(aim.y, aim.x) };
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
          if (best) { s.cd = 0.2; g.tracers.push({ x1: s.x, y1: s.y, x2: best.x, y2: best.y, life: 0.06 }); const dm = 6 * (s.pl ? 1.25 : 1); if (best.t) dmgTarget(best.t, dm); else dmgThreat(best.th, dm * 1.5); } else s.cd = 0.3;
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
    g.helpers.forEach(h => { c.save(); c.translate(h.x, h.y); c.scale(0.55, 0.55); Assets.drawDrone(c, 0, 0, h.a, g.t); c.restore(); });
    g.allies.forEach(a => Assets.drawCommando(c, a, g.t));
    g.gunships.forEach(s => Assets.drawAllyHeli(c, s, g.t));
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
    if (g.beam) { const b = g.beam, w = 3 + Math.sin(g.t * 60) * 1.2;
      c.strokeStyle = 'rgba(255,60,60,.35)'; c.lineWidth = w * 3; c.beginPath(); c.moveTo(b.x1, b.y1); c.lineTo(b.x2, b.y2); c.stroke();
      c.strokeStyle = '#ffb0b0'; c.lineWidth = w; c.beginPath(); c.moveTo(b.x1, b.y1); c.lineTo(b.x2, b.y2); c.stroke(); }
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
    const sp = g.stat.speed, ease = Math.min(1, dt * 6);
    d.vx += (jx * sp - d.vx) * ease; d.vy += (jy * sp - d.vy) * ease;
    d.x = clamp(d.x + (d.vx + g.wind.x) * dt, 20, M.world.w - 20); d.y = clamp(d.y + (d.vy + g.wind.y) * dt, 20, M.world.h - 20);
    if (k.j) aim.x -= 300 * dt; if (k.l) aim.x += 300 * dt; if (k.i) aim.y -= 300 * dt; if (k.k) aim.y += 300 * dt; clampAim();
    const fireHeld = (input.fire || k[' ']) && !g.ending; g.burst = Math.max(0, g.burst - dt); g.beamOn = false;
    if (weapon === 'laser') { if (g.overheat && g.energy >= 30) g.overheat = false; if ((fireHeld || g.burst > 0) && !g.overheat && g.energy > 0) g.beamOn = true; }
    else if (fireHeld) tryFire();

    // موشک‌ها
    for (let i = g.missiles.length - 1; i >= 0; i--) {
      const m = g.missiles[i], dx = m.tx - m.x, dy = m.ty - m.y, dist = Math.hypot(dx, dy), step = 620 * dt;
      spawn({ k: 'smoke', x: m.x, y: m.y, vx: 0, vy: 0, life: 0.5, max: 0.5, r: 4 });
      if (dist <= step) { explode(m.tx, m.ty, 75 * g.stat.blast, 60, true); g.missiles.splice(i, 1); }
      else { m.x += dx / dist * step; m.y += dy / dist * step; }
    }

    // اهداف، تهدیدها، سلاح‌ها
    const R = updateTargets(dt); const alive = R.alive, danger = R.danger;
    updateThreats(dt); updateWeapons(dt); updateSupport(dt);

    // گلوله‌های دشمن
    for (let i = g.bullets.length - 1; i >= 0; i--) {
      const b = g.bullets[i]; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.homing) {
        let gx = d.x, gy = d.y, bd = 500; g.flares.forEach(f => { const s = Math.hypot(f.x - b.x, f.y - b.y); if (s < bd) { bd = s; gx = f.x; gy = f.y; } });
        const tr = b.turn || 1.6, ta = Math.atan2(gy - b.y, gx - b.x); let ca = Math.atan2(b.vy, b.vx); const da = Math.atan2(Math.sin(ta - ca), Math.cos(ta - ca));
        ca += clamp(da, -tr * dt, tr * dt); b.vx = Math.cos(ca) * b.homing; b.vy = Math.sin(ca) * b.homing;
        for (const f of g.flares) if (Math.hypot(f.x - b.x, f.y - b.y) < 18) { b.life = 0; f.t = Math.min(f.t, 0.3); for (let q = 0; q < 5; q++) spawn({ k: 'spark', x: b.x, y: b.y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200, life: 0.3, max: 0.3, r: 3 }); break; }
      }
      let rm = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > M.world.w || b.y > M.world.h;
      if (!rm && !b.air && blocked(b.x, b.y)) { rm = true; for (let s = 0; s < 4; s++) spawn({ k: 'spark', x: b.x, y: b.y, vx: (Math.random() - .5) * 160, vy: (Math.random() - .5) * 160, life: 0.25, max: 0.25, r: 2 }); }
      else if (!rm && Math.hypot(b.x - d.x, b.y - d.y) < 17) { rm = true; d.hp -= (b.dmg || 7) * g.stat.diff.dmg; g.hitFlash = 1; g.shake = Math.max(g.shake, 5); Sfx.hit(); }
      if (rm) g.bullets.splice(i, 1);
    }

    // مهمات
    g.pickups.forEach(p => { if (!p.taken && Math.hypot(p.x - d.x, p.y - d.y) < 32) { p.taken = true; g.ammo = Math.min(g.ammoCap, g.ammo + 6); Sfx.pick(); } });

    // ذرات
    for (let i = g.parts.length - 1; i >= 0; i--) {
      const p = g.parts[i]; p.life -= dt; if (p.life <= 0) { g.parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; if (p.k !== 'smoke') { p.vx *= 0.96; p.vy *= 0.96; }
    }

    // وضعیت
    g.status = g.ending ? (g.ending.win ? 'عملیات تکمیل شد' : 'عملیات شکست خورد') : g.bullets.some(b => b.homing) ? 'هشدار: موشک هدایت‌شونده! (فلر یا لیزر)' : danger ? 'هشدار: آتش دشمن!' : g.threats.length ? 'هشدار: پهپاد مهاجم!' : alive <= 2 ? 'آخرین اهداف' : 'در حال انجام عملیات';
    if (g.weather === 'wind') g.status += ' — باد ' + ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][((Math.round(g.windA / 0.7854) % 8) + 8) % 8];
    else if (g.weather !== 'clear') g.status += ' — ' + WEATHER[g.weather].name;
    if (g.night) g.status += ' — شب';
    if (g.alert) g.status = g.alert.text;
    if (!g.ending) {
      if (d.hp <= 0) { d.hp = 0; explode(d.x, d.y, 60, 0, false); finish(false, 'پهپاد سرنگون شد.'); }
      else if (alive === 0) finish(true, 'تمام اهداف نابود شدند.');
      else if (g.time <= 0) { g.time = 0; finish(false, 'زمان مأموریت تمام شد.'); }
    } else { g.ending.t -= dt; if (g.ending.t <= 0) showEnd(); }
  }

  /* ---------- رسم ---------- */
  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0b0f0a'; ctx.fillRect(0, 0, cv.width, cv.height);
    if (!G) return;
    const g = G, d = g.drone, z = zoomCur, c = cam(z), time = g.t;
    const sx = (Math.random() - .5) * g.shake, sy = (Math.random() - .5) * g.shake;
    ctx.setTransform(DPR * z, 0, 0, DPR * z, (-c.x * z + sx) * DPR, (-c.y * z + sy) * DPR);
    ctx.drawImage(g.terrain, 0, 0);
    const vx0 = c.x - 60, vy0 = c.y - 60, vx1 = c.x + W / z + 60, vy1 = c.y + H / z + 60;
    const vis = o => o.x > vx0 && o.x < vx1 && o.y > vy0 && o.y < vy1;
    g.pickups.forEach(p => { if (p.taken || !vis(p)) return; ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(p.x - 11, p.y - 7, 24, 18);
      ctx.fillStyle = '#6b7f3a'; ctx.fillRect(p.x - 12, p.y - 10, 24, 18); ctx.fillStyle = '#e6d36a'; ctx.fillRect(p.x - 8, p.y - 2, 16, 3); ctx.fillStyle = '#d9d9c8'; ctx.fillRect(p.x - 2, p.y - 8, 4, 14); });
    g.targets.forEach(t => { const df2 = TARGET_TYPES[t.type]; if (t.dead || !df2.detect || Math.hypot(t.x - d.x, t.y - d.y) > df2.detect.range + 250) return;
      ctx.strokeStyle = g.detected ? 'rgba(255,70,50,.55)' : 'rgba(255,200,60,.30)'; ctx.lineWidth = 2; ctx.setLineDash([10, 10]); ctx.beginPath(); ctx.arc(t.x, t.y, df2.detect.range, 0, 7); ctx.stroke(); ctx.setLineDash([]); });
    g.targets.forEach(t => { if (t.dead && vis(t)) Assets.drawTarget(ctx, t, TARGET_TYPES[t.type], time); });
    g.targets.forEach(t => { if (!t.dead && !TARGET_TYPES[t.type].air && vis(t)) Assets.drawTarget(ctx, t, TARGET_TYPES[t.type], time); });
    g.parts.forEach(p => { if (p.k !== 'smoke') return; const a = p.life / p.max; ctx.globalAlpha = a * 0.45; ctx.fillStyle = '#555'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (2 - a), 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1;
    g.missiles.forEach(m => { ctx.fillStyle = '#ffd37a'; ctx.beginPath(); ctx.arc(m.x, m.y, 4, 0, 7); ctx.fill(); });
    Assets.drawDrone(ctx, d.x, d.y, Math.atan2(aim.y, aim.x), time);
    g.bullets.forEach(b => { ctx.fillStyle = b.homing ? '#ffb020' : '#ff6a3d'; ctx.beginPath(); ctx.arc(b.x, b.y, b.homing ? 5 : 3, 0, 7); ctx.fill(); });
    drawFx(ctx, g);
    g.targets.forEach(t => { if (!t.dead && TARGET_TYPES[t.type].air && vis(t)) Assets.drawTarget(ctx, t, TARGET_TYPES[t.type], time); });
    g.threats.forEach(e => { if (!e.dead) Assets.drawThreat(ctx, e, time); });
    ctx.globalCompositeOperation = 'lighter';
    g.parts.forEach(p => { if (p.k === 'smoke') return; const a = p.life / p.max; ctx.globalAlpha = Math.min(1, a * 1.3);
      ctx.fillStyle = p.k === 'fire' ? (a > .5 ? '#ffd060' : '#ff6a20') : '#ffe9a0'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (p.k === 'fire' ? a + .3 : 1), 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    // ضربدر هدف‌گیری (مختصات صفحه)
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    {
      const px = (d.x - c.x) * z, py = (d.y - c.y) * z;
      if (g.night) { const gr = ctx.createRadialGradient(px, py, 130 * z, px, py, 330 * z); gr.addColorStop(0, 'rgba(2,6,14,0)'); gr.addColorStop(1, 'rgba(2,6,14,.86)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }
      if (g.weather === 'fog') { const gr = ctx.createRadialGradient(px, py, 170 * z, px, py, 420 * z); gr.addColorStop(0, 'rgba(185,195,190,0)'); gr.addColorStop(1, 'rgba(185,195,190,.82)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }
      if (g.weather === 'wind' && g.biome === 'desert') { ctx.fillStyle = 'rgba(205,160,80,.16)'; ctx.fillRect(0, 0, W, H); }
    }
    const M = g.M, ax = clamp(d.x + aim.x / z, 0, M.world.w), ay = clamp(d.y + aim.y / z, 0, M.world.h);
    const rx = (ax - c.x) * z, ry = (ay - c.y) * z, dx = (d.x - c.x) * z, dy = (d.y - c.y) * z;
    const over = g.targets.some(t => !t.dead && Math.hypot(t.x - ax, t.y - ay) < TARGET_TYPES[t.type].r + 8);
    ctx.strokeStyle = over ? '#ff3b2f' : '#8dff6a'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 1.5; ctx.globalAlpha = .9;
    ctx.setLineDash([5, 7]); ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(rx, ry); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(rx, ry, 17, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(rx, ry, 2.5, 0, 7); ctx.fill();
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(v => { ctx.beginPath(); ctx.moveTo(rx + v[0] * 11, ry + v[1] * 11); ctx.lineTo(rx + v[0] * 24, ry + v[1] * 24); ctx.stroke(); });
    ctx.globalAlpha = 1;
  }

  /* ---------- HUD ---------- */
  let hudT = 0;
  function hud(dt) {
    hudT -= dt; if (hudT > 0 || !G) return; hudT = 0.1; const g = G;
    $('hHp').style.width = clamp(g.drone.hp / g.stat.hp * 100, 0, 100) + '%';
    $('hHpTxt').textContent = fa(g.drone.hp); $('hAmmo').textContent = fa(g.ammo); $('hScore').textContent = fa(g.score);
    $('hLeft').textContent = fa(g.targets.filter(t => !t.dead).length); $('hTime').textContent = fmt(Math.max(0, g.time));
    $('hStatus').textContent = g.status; $('hStatus').className = g.status.startsWith('هشدار') || g.alert ? 'warn' : '';
    $('supBar').hidden = !g.M.support; SUPKINDS.forEach(k => { const b = $({ art: 'btnArt', bomb: 'btnBomb', cmd: 'btnCmd', heli: 'btnHeli' }[k]); b.textContent = SUPNAME[k] + ' ' + fa(g.sup[k]) + (g.plan[k] ? ' ★' : ''); b.classList.toggle('off', g.sup[k] <= 0); });
    $('hTime').classList.toggle('warn', g.time < 30); drawMini(); $('hEn').style.width = g.energy + '%'; $('hEn').style.background = g.overheat ? '#ff6a4d' : '#5fd0ff'; $('hDet').style.width = g.det * 100 + '%'; $('hDet').style.background = g.detected ? '#ff3b2f' : '#ffb020'; $('btnFlare').textContent = 'فلر ' + fa(g.flareLeft); $('fx').classList.toggle('hit', g.hitFlash > 0.1);
  }

  function drawMini() {
    const g = G, mc = $('mini'), c = mc.getContext('2d'), sx = mc.width / g.M.world.w, sy = mc.height / g.M.world.h, z = zoomCur, cm = cam(z);
    c.clearRect(0, 0, mc.width, mc.height); c.fillStyle = 'rgba(25,34,20,.9)'; c.fillRect(0, 0, mc.width, mc.height);
    if (g.biome === 'sea') { c.fillStyle = 'rgba(30,70,110,.95)'; c.beginPath(); c.moveTo(0, mc.height); for (let x = 0; x <= g.M.world.w; x += 60) c.lineTo(x * sx, coastY(g.M.world, x) * sy); c.lineTo(mc.width, mc.height); c.closePath(); c.fill(); }
    c.fillStyle = '#6b6a60'; g.M.obstacles.forEach(o => c.fillRect(o.x * sx, o.y * sy, Math.max(2, o.w * sx), Math.max(2, o.h * sy)));
    c.fillStyle = '#e6d36a'; g.pickups.forEach(p => { if (!p.taken) c.fillRect(p.x * sx - 1, p.y * sy - 1, 3, 3); });
    g.targets.forEach(t => { if (t.dead) return; c.fillStyle = { aa: '#ff9a2f', saa: '#ff9a2f', heli: '#5fd0ff', infantry: '#ff7b6b' }[t.type] || '#ff3b2f'; c.fillRect(t.x * sx - 2, t.y * sy - 2, 4, 4); });
    c.fillStyle = '#ffd24a'; g.threats.forEach(e => { if (!e.dead) c.fillRect(e.x * sx - 1, e.y * sy - 1, 3, 3); });
    c.fillStyle = '#8dff6a'; c.beginPath(); c.arc(g.drone.x * sx, g.drone.y * sy, 3, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1; c.strokeRect(cm.x * sx, cm.y * sy, W / z * sx, H / z * sy);
  }

  /* ---------- حلقه ---------- */
  let last = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
    if (mode === 'play') { update(dt); hud(dt); }
    if (mode !== 'menu') render();
  }
  requestAnimationFrame(frame);
  setMode('menu');

  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('service-worker.js').catch(() => {});

  window.__DS = { useFlare, losClear, useSupport, launch, vary, get prep() { return prep; }, setWeapon, start, SAVE, SETTINGS, update: dt => update(dt), render, get G() { return G; }, get mode() { return mode; }, aim, input, tryFire, hud };   // برای تست
})();
