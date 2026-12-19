'use strict';
/* موتور بازی DRONE STRIKE — مرحله A (هستهٔ قابل‌بازی) */
(() => {
  const $ = id => document.getElementById(id);
  const cv = $('game'), ctx = cv.getContext('2d');
  const fa = n => Math.round(n).toLocaleString('fa-IR');
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const SETTINGS = Store.load('ds_settings', { sound: true, diff: 'normal' });
  const SAVE = Store.load('ds_save', { best: {}, unlocked: 1, credits: 0, owned: ['striker'], drone: 'striker', up: { hp: 0, speed: 0, ammo: 0 } });
  Sfx.enabled = SETTINGS.sound;

  let W = 1, H = 1, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2); W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }
  window.addEventListener('resize', resize); resize();

  let mode = 'menu', G = null, zoomOn = false, zoomCur = 1;
  const aim = { x: 0, y: -140 };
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
  function start(mi = curMi) {
    curMi = mi; const M = MISSIONS[mi], st = calcStat(), T = Math.round(M.time * st.diff.time);
    G = {
      M, mi, stat: st, timeTotal: T, time: T, ammo: Math.ceil((M.ammo + st.ammoBonus) * st.diff.ammo), ammoCap: Math.ceil((M.maxAmmo + st.ammoBonus) * st.diff.ammo),
      score: 0, shots: 0, hits: 0, kills: 0, t: 0, shake: 0, hitFlash: 0, ending: null,
      drone: { x: M.start.x, y: M.start.y, vx: 0, vy: 0, hp: st.hp, cd: 0 },
      targets: M.targets.map(t => { const d = TARGET_TYPES[t.type]; return { ...t, hp: d.hp, max: d.hp, dead: false, ang: 0, dir: 0, wp: 1, cd: 0.5 + Math.random(), flash: 0, smoke: 0 }; }),
      pickups: M.pickups.map(p => ({ ...p, taken: false })),
      missiles: [], bullets: [], parts: [], terrain: Assets.buildTerrain(M), status: 'شناسایی منطقه'
    };
    const mc = $('mini'); mc.width = 120; mc.height = Math.round(120 * M.world.h / M.world.w);
    aim.x = 0; aim.y = -140; zoomOn = false; $('btnZoom').classList.remove('down'); zoomCur = zoomTarget();
    input.fire = false; input.joy.id = null; input.aim.id = null; $('joyBase').hidden = true;
    setMode('play');
  }
  const SCREENS = { menu: 'menu', missions: 'missionScreen', hangar: 'hangarScreen', settings: 'settingsScreen', pause: 'pauseScreen', end: 'endScreen' };
  function setMode(m) {
    mode = m;
    Object.keys(SCREENS).forEach(k => { $(SCREENS[k]).hidden = k !== m; });
    const playing = m === 'play' || m === 'pause';
    $('hud').hidden = !playing; $('controls').hidden = m !== 'play';
    const snd = 'صدا: ' + (Sfx.enabled ? 'روشن' : 'خاموش');
    $('soundSet').textContent = $('soundPause').textContent = snd;
    $('diffBtn').textContent = 'سختی: ' + DIFF[SETTINGS.diff].name;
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
      const lv = SAVE.up[k], max = lv >= UPG_MAX, cost = upgCost(lv);
      return '<div class="card"><b>' + UPG[k].name + '</b><small>سطح ' + fa(lv) + ' از ' + fa(UPG_MAX) + '</small>' +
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
        aim.x = (c.x + e.clientX / z - G.drone.x) * z; aim.y = (c.y + e.clientY / z - G.drone.y) * z; clampAim(); tryFire();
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
  $('btnPause').addEventListener('click', pause);
  $('btnRestart').addEventListener('click', () => { Sfx.unlock(); start(); });
  $('btnResume').addEventListener('click', () => { if (mode === 'pause') setMode('play'); });
  $('btnRestart2').addEventListener('click', () => start()); $('btnAgain').addEventListener('click', () => start());
  $('btnNext').addEventListener('click', () => start(curMi + 1));
  $('btnMenu').addEventListener('click', () => setMode('menu')); $('btnMenu2').addEventListener('click', () => setMode('menu'));
  $('btnMissions').addEventListener('click', () => { Sfx.unlock(); setMode('missions'); });
  $('btnHangar').addEventListener('click', () => setMode('hangar')); $('btnSettings').addEventListener('click', () => setMode('settings'));
  document.querySelectorAll('.back').forEach(b => b.addEventListener('click', () => setMode('menu')));
  const toggleSound = () => { Sfx.enabled = !Sfx.enabled; SETTINGS.sound = Sfx.enabled; saveAll(); Sfx.unlock(); setMode(mode); };
  $('soundSet').addEventListener('click', toggleSound); $('soundPause').addEventListener('click', toggleSound);
  $('diffBtn').addEventListener('click', () => { const ks = Object.keys(DIFF); SETTINGS.diff = ks[(ks.indexOf(SETTINGS.diff) + 1) % ks.length]; saveAll(); setMode(mode); });
  $('missionList').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (b) { Sfx.unlock(); start(+b.dataset.m); } });
  $('hangarScreen').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.d) { const d = DRONES[b.dataset.d]; if (!SAVE.owned.includes(b.dataset.d)) { if (SAVE.credits < d.cost) return; SAVE.credits -= d.cost; SAVE.owned.push(b.dataset.d); } SAVE.drone = b.dataset.d; }
    else if (b.dataset.u) { const k = b.dataset.u, c = upgCost(SAVE.up[k]); if (SAVE.up[k] >= UPG_MAX || SAVE.credits < c) return; SAVE.credits -= c; SAVE.up[k]++; }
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
  function explode(x, y, r, dmg, byPlayer) {
    const g = G; let hit = false;
    g.targets.forEach(t => {
      if (t.dead) return; const def = TARGET_TYPES[t.type], dd = Math.hypot(t.x - x, t.y - y);
      if (dd < r + def.r * 0.6) { const f = 1 - clamp((dd - def.r * 0.3) / (r + def.r), 0, 1) * 0.6; t.hp -= dmg * f; t.flash = 0.12; hit = true; if (t.hp <= 0) kill(t); }
    });
    if (byPlayer && hit) g.hits++;
    const n = r > 100 ? 34 : 18;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 40 + Math.random() * r * 2; spawn({ k: 'fire', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.4, max: 0.8, r: 5 + Math.random() * 9 }); }
    for (let i = 0; i < 10; i++) spawn({ k: 'smoke', x: x + (Math.random() - .5) * 30, y: y + (Math.random() - .5) * 30, vx: (Math.random() - .5) * 30, vy: -10 - Math.random() * 25, life: 1.2 + Math.random(), max: 2.2, r: 10 + Math.random() * 14 });
    for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, s = 120 + Math.random() * 260; spawn({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3 + Math.random() * 0.3, max: 0.6, r: 2 }); }
    g.shake = Math.max(g.shake, r > 100 ? 12 : 6); Sfx.boom();
  }
  function kill(t) {
    const g = G, def = TARGET_TYPES[t.type]; t.dead = true; g.kills++; g.score += def.score;
    if (def.explodes) setTimeout(() => { if (G === g && !g.ending) explode(t.x, t.y, 130, 80, false); }, 120);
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
    d.x = clamp(d.x + d.vx * dt, 20, M.world.w - 20); d.y = clamp(d.y + d.vy * dt, 20, M.world.h - 20);
    if (k.j) aim.x -= 300 * dt; if (k.l) aim.x += 300 * dt; if (k.i) aim.y -= 300 * dt; if (k.k) aim.y += 300 * dt; clampAim();
    if ((input.fire || k[' ']) && !g.ending) tryFire();

    // موشک‌ها
    for (let i = g.missiles.length - 1; i >= 0; i--) {
      const m = g.missiles[i], dx = m.tx - m.x, dy = m.ty - m.y, dist = Math.hypot(dx, dy), step = 620 * dt;
      spawn({ k: 'smoke', x: m.x, y: m.y, vx: 0, vy: 0, life: 0.5, max: 0.5, r: 4 });
      if (dist <= step) { explode(m.tx, m.ty, 75 * g.stat.blast, 60, true); g.missiles.splice(i, 1); }
      else { m.x += dx / dist * step; m.y += dy / dist * step; }
    }

    // اهداف
    let alive = 0, danger = false;
    g.targets.forEach(t => {
      const def = TARGET_TYPES[t.type]; t.flash = Math.max(0, t.flash - dt);
      if (t.dead) { t.smoke -= dt; if (t.smoke <= 0) { t.smoke = 0.25 + Math.random() * 0.3; spawn({ k: 'smoke', x: t.x, y: t.y, vx: 5, vy: -22, life: 1.6, max: 1.6, r: 9 }); } return; }
      alive++;
      if (t.path) {
        const p = t.path[t.wp], mx = p[0] - t.x, my = p[1] - t.y, ml = Math.hypot(mx, my), stp = def.speed * dt;
        if (ml <= stp) t.wp = (t.wp + 1) % t.path.length; else { t.x += mx / ml * stp; t.y += my / ml * stp; t.dir = Math.atan2(my, mx); }
      }
      const dist = Math.hypot(d.x - t.x, d.y - t.y), want = Math.atan2(d.y - t.y, d.x - t.x);
      if (t.type === 'aa') {
        let da = want - t.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); t.ang += da * Math.min(1, dt * 5);
        if (dist < def.range) {
          danger = true; t.cd -= dt;
          if (t.cd <= 0 && !g.ending) { t.cd = 1.1 / g.stat.diff.rate; const a = t.ang + (Math.random() - .5) * 0.16; g.bullets.push({ x: t.x + Math.cos(a) * 30, y: t.y + Math.sin(a) * 30, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, life: 2 }); }
        }
      } else if (t.type === 'tank') { let da = want - t.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); t.ang += da * Math.min(1, dt * 1.5); }
    });

    // گلوله‌های دشمن
    for (let i = g.bullets.length - 1; i >= 0; i--) {
      const b = g.bullets[i]; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      let rm = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > M.world.w || b.y > M.world.h;
      if (!rm && blocked(b.x, b.y)) { rm = true; for (let s = 0; s < 4; s++) spawn({ k: 'spark', x: b.x, y: b.y, vx: (Math.random() - .5) * 160, vy: (Math.random() - .5) * 160, life: 0.25, max: 0.25, r: 2 }); }
      else if (!rm && Math.hypot(b.x - d.x, b.y - d.y) < 17) { rm = true; d.hp -= 7 * g.stat.diff.dmg; g.hitFlash = 1; g.shake = Math.max(g.shake, 5); Sfx.hit(); }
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
    g.status = g.ending ? (g.ending.win ? 'عملیات تکمیل شد' : 'عملیات شکست خورد') : danger ? 'هشدار: آتش پدافند!' : alive <= 2 ? 'آخرین اهداف' : 'در حال انجام عملیات';
    if (!g.ending) {
      if (d.hp <= 0) { d.hp = 0; explode(d.x, d.y, 60, 0, false); finish(false, 'پهپاد سرنگون شد.'); }
      else if (alive === 0) finish(true, 'تمام اهداف نابود شدند.');
      else if (g.time <= 0) { g.time = 0; finish(false, 'زمان مأموریت تمام شد.'); }
      else if (g.ammo <= 0 && g.missiles.length === 0 && !g.pickups.some(p => !p.taken)) finish(false, 'مهمات تمام شد.');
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
    g.targets.forEach(t => { if (t.dead && vis(t)) Assets.drawTarget(ctx, t, TARGET_TYPES[t.type], time); });
    g.targets.forEach(t => { if (!t.dead && vis(t)) Assets.drawTarget(ctx, t, TARGET_TYPES[t.type], time); });
    g.parts.forEach(p => { if (p.k !== 'smoke') return; const a = p.life / p.max; ctx.globalAlpha = a * 0.45; ctx.fillStyle = '#555'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (2 - a), 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1;
    g.missiles.forEach(m => { ctx.fillStyle = '#ffd37a'; ctx.beginPath(); ctx.arc(m.x, m.y, 4, 0, 7); ctx.fill(); });
    Assets.drawDrone(ctx, d.x, d.y, Math.atan2(aim.y, aim.x), time);
    ctx.fillStyle = '#ff6a3d'; g.bullets.forEach(b => { ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, 7); ctx.fill(); });
    ctx.globalCompositeOperation = 'lighter';
    g.parts.forEach(p => { if (p.k === 'smoke') return; const a = p.life / p.max; ctx.globalAlpha = Math.min(1, a * 1.3);
      ctx.fillStyle = p.k === 'fire' ? (a > .5 ? '#ffd060' : '#ff6a20') : '#ffe9a0'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (p.k === 'fire' ? a + .3 : 1), 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    // ضربدر هدف‌گیری (مختصات صفحه)
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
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
    $('hStatus').textContent = g.status; $('hStatus').className = g.status.startsWith('هشدار') ? 'warn' : '';
    $('hTime').classList.toggle('warn', g.time < 30); drawMini(); $('fx').classList.toggle('hit', g.hitFlash > 0.1);
  }

  function drawMini() {
    const g = G, mc = $('mini'), c = mc.getContext('2d'), sx = mc.width / g.M.world.w, sy = mc.height / g.M.world.h, z = zoomCur, cm = cam(z);
    c.clearRect(0, 0, mc.width, mc.height); c.fillStyle = 'rgba(25,34,20,.9)'; c.fillRect(0, 0, mc.width, mc.height);
    c.fillStyle = '#6b6a60'; g.M.obstacles.forEach(o => c.fillRect(o.x * sx, o.y * sy, Math.max(2, o.w * sx), Math.max(2, o.h * sy)));
    c.fillStyle = '#e6d36a'; g.pickups.forEach(p => { if (!p.taken) c.fillRect(p.x * sx - 1, p.y * sy - 1, 3, 3); });
    g.targets.forEach(t => { if (t.dead) return; c.fillStyle = t.type === 'aa' ? '#ff9a2f' : '#ff3b2f'; c.fillRect(t.x * sx - 2, t.y * sy - 2, 4, 4); });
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

  window.__DS = { start, SAVE, SETTINGS, update: dt => update(dt), render, get G() { return G; }, get mode() { return mode; }, aim, input, tryFire, hud };   // برای تست
})();
