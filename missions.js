'use strict';
/* داده‌های مأموریت‌ها و انواع هدف (مرحله A: فقط مأموریت ۱) */
const TARGET_TYPES = {
  tank:   { name: 'تانک',          hp: 90,  r: 22, score: 100, speed: 45 },
  truck:  { name: 'کامیون تدارکات', hp: 60,  r: 20, score: 80,  speed: 85 },
  bunker: { name: 'سنگر',          hp: 180, r: 30, score: 150 },
  aa:     { name: 'پدافند هوایی',  hp: 110, r: 24, score: 200, range: 430 },
  radar:  { name: 'رادار',         hp: 80,  r: 24, score: 150 },
  depot:  { name: 'انبار سوخت',    hp: 100, r: 30, score: 120, explodes: true }
};

const MISSIONS = [{
  id: 1,
  name: 'مأموریت ۱ — خط مقدم',
  brief: 'تمام اهداف نظامی داستانی منطقه را شناسایی و نابود کنید. به پدافند هوایی نزدیک نشوید؛ از ساختمان‌های تخریب‌شده به‌عنوان پناه استفاده کنید.',
  seed: 7,
  world: { w: 2400, h: 1500 },
  start: { x: 260, y: 750 },
  time: 210, ammo: 30, maxAmmo: 42,
  drone: { hp: 100, speed: 230 },
  roads: [
    [0, 820, 600, 780, 1200, 860, 1800, 700, 2400, 740],
    [1180, 0, 1220, 500, 1200, 860, 1150, 1500]
  ],
  obstacles: [
    { x: 700, y: 300, w: 140, h: 90 },  { x: 560, y: 900, w: 120, h: 120 },
    { x: 1100, y: 700, w: 100, h: 140 }, { x: 1300, y: 450, w: 150, h: 80 },
    { x: 1650, y: 700, w: 130, h: 110 }, { x: 1800, y: 1000, w: 120, h: 90 },
    { x: 2000, y: 350, w: 140, h: 100 }, { x: 950, y: 1250, w: 160, h: 80 },
    { x: 1550, y: 1300, w: 110, h: 110 }, { x: 2250, y: 900, w: 90, h: 130 }
  ],
  targets: [
    { type: 'tank', x: 900, y: 600 },  { type: 'tank', x: 1000, y: 1000 },
    { type: 'tank', x: 1500, y: 380 }, { type: 'tank', x: 1750, y: 1150 },
    { type: 'bunker', x: 1400, y: 800 }, { type: 'bunker', x: 2100, y: 600 },
    { type: 'aa', x: 1250, y: 560 },   { type: 'aa', x: 1900, y: 900 },
    { type: 'radar', x: 2250, y: 300 }, { type: 'depot', x: 2150, y: 1250 }
  ],
  pickups: [ { x: 700, y: 700 }, { x: 1300, y: 1150 }, { x: 1900, y: 500 }, { x: 2100, y: 950 } ]
}];

MISSIONS.push({
  id: 2, name: 'مأموریت ۲ — کاروان‌ها',
  brief: 'اهداف متحرک: تانک‌ها و کامیون‌ها در مسیر گشت هستند. جلوتر از هدف نشانه بگیرید و مهمات محدود را حساب‌شده خرج کنید.',
  seed: 21, world: { w: 2600, h: 1600 }, start: { x: 250, y: 800 }, time: 200, ammo: 26, maxAmmo: 36,
  roads: [[0, 780, 700, 820, 1400, 800, 2000, 860, 2600, 800], [1300, 0, 1350, 600, 1400, 800, 1380, 1600]],
  obstacles: [
    { x: 600, y: 400, w: 140, h: 100 }, { x: 1000, y: 600, w: 120, h: 100 }, { x: 1400, y: 650, w: 140, h: 90 },
    { x: 1650, y: 900, w: 100, h: 130 }, { x: 1300, y: 900, w: 110, h: 100 }, { x: 2000, y: 1000, w: 130, h: 110 },
    { x: 900, y: 1000, w: 120, h: 100 }, { x: 1900, y: 550, w: 120, h: 90 }, { x: 1200, y: 1350, w: 150, h: 90 },
    { x: 2150, y: 600, w: 100, h: 100 }
  ],
  targets: [
    { type: 'tank', path: [[900, 500], [1500, 500]] }, { type: 'tank', path: [[1200, 1100], [1900, 1100]] },
    { type: 'tank', path: [[1800, 300], [1800, 700]] },
    { type: 'truck', path: [[700, 1300], [1400, 1250]] }, { type: 'truck', path: [[2400, 300], [2450, 1300]] },
    { type: 'truck', path: [[1000, 800], [1700, 850]] },
    { type: 'bunker', x: 2200, y: 820 }, { type: 'aa', x: 1500, y: 1000 }, { type: 'depot', x: 2350, y: 1450 }, { type: 'radar', x: 2300, y: 250 }
  ],
  pickups: [{ x: 600, y: 900 }, { x: 1300, y: 300 }, { x: 1500, y: 1400 }, { x: 2000, y: 700 }, { x: 2300, y: 1000 }]
});
MISSIONS.push({
  id: 3, name: 'مأموریت ۳ — عملیات ترکیبی',
  brief: 'اهداف ثابت و متحرک، سه پدافند هوایی و موانع زیاد، همه با محدودیت زمانی. از ساختمان‌ها پناه بگیرید و اولویت‌ها را درست انتخاب کنید.',
  seed: 33, world: { w: 2800, h: 1800 }, start: { x: 250, y: 900 }, time: 190, ammo: 38, maxAmmo: 46,
  roads: [[0, 900, 800, 960, 1500, 880, 2200, 960, 2800, 900], [1400, 0, 1450, 800, 1500, 880, 1480, 1800]],
  obstacles: [
    { x: 600, y: 500, w: 130, h: 100 }, { x: 900, y: 900, w: 120, h: 120 }, { x: 1000, y: 450, w: 140, h: 90 },
    { x: 1300, y: 700, w: 110, h: 130 }, { x: 1550, y: 500, w: 130, h: 100 }, { x: 1700, y: 1050, w: 120, h: 120 },
    { x: 1300, y: 1300, w: 150, h: 90 }, { x: 2000, y: 800, w: 130, h: 110 }, { x: 2150, y: 1200, w: 110, h: 120 },
    { x: 2300, y: 500, w: 140, h: 100 }, { x: 2600, y: 700, w: 90, h: 130 }, { x: 600, y: 1250, w: 140, h: 100 }
  ],
  targets: [
    { type: 'aa', x: 1100, y: 600 }, { type: 'aa', x: 1700, y: 1250 }, { type: 'aa', x: 2300, y: 700 },
    { type: 'bunker', x: 1500, y: 900 }, { type: 'bunker', x: 2450, y: 1400 },
    { type: 'tank', x: 900, y: 1300 }, { type: 'tank', x: 2000, y: 400 }, { type: 'tank', x: 2600, y: 1100 },
    { type: 'tank', path: [[1200, 300], [1900, 300]] }, { type: 'tank', path: [[800, 900], [800, 1500]] },
    { type: 'truck', path: [[1300, 1600], [2200, 1600]] }, { type: 'truck', path: [[2480, 300], [2520, 900]] },
    { type: 'radar', x: 2650, y: 250 }, { type: 'radar', x: 1950, y: 900 }, { type: 'depot', x: 2650, y: 1650 }
  ],
  pickups: [{ x: 700, y: 900 }, { x: 1400, y: 500 }, { x: 1500, y: 1100 }, { x: 2100, y: 1000 }, { x: 2400, y: 1000 }, { x: 1000, y: 1500 }]
});

/* پهپادها، ارتقاها و سختی */
const DRONES = {
  scout:   { name: 'دیده‌بان', hp: 80,  speed: 290, ammo: 0, blast: 0.9,  cost: 600 },
  striker: { name: 'مهاجم',    hp: 100, speed: 230, ammo: 0, blast: 1,    cost: 0 },
  heavy:   { name: 'سنگین',    hp: 160, speed: 180, ammo: 6, blast: 1.25, cost: 1100 }
};
const UPG = { hp: { name: 'سلامت', per: 15 }, speed: { name: 'سرعت', per: 12 }, ammo: { name: 'ظرفیت مهمات', per: 4 } };
const UPG_MAX = 5, upgCost = lv => 150 * (lv + 1);
const DIFF = {
  easy:   { name: 'آسان',  dmg: 0.6, rate: 0.8, time: 1.25, ammo: 1.2 },
  normal: { name: 'متوسط', dmg: 1,   rate: 1,   time: 1,    ammo: 1 },
  hard:   { name: 'سخت',   dmg: 1.5, rate: 1.3, time: 0.85, ammo: 0.85 }
};
// نقطهٔ شروع هدف‌های متحرک
MISSIONS.forEach(m => m.targets.forEach(t => { if (t.path) { t.x = t.path[0][0]; t.y = t.path[0][1]; } }));

/* ===== مرحلهٔ C: پیاده‌نظام، پدافند سنگین، هلیکوپتر، پهپاد مهاجم ===== */
Object.assign(TARGET_TYPES.aa, { danger: true, gun: { range: 430, cd: 1.1, dmg: 7, speed: 340, spread: 0.16, burst: 1 } });
TARGET_TYPES.saa = { name: 'پدافند سنگین', hp: 220, r: 28, score: 350, danger: true,
  gun: { range: 520, cd: 0.8, dmg: 9, speed: 380, spread: 0.12, burst: 2 }, homing: { cd: 6, dmg: 22, speed: 175, life: 3.6 } };
TARGET_TYPES.infantry = { name: 'پیاده‌نظام', hp: 25, r: 11, score: 40, speed: 38, smoke: false,
  gun: { range: 230, cd: 1.0, dmg: 2, speed: 300, spread: 0.3, burst: 1 } };
TARGET_TYPES.heli = { name: 'هلیکوپتر تهاجمی', hp: 260, r: 34, score: 500, speed: 90, air: true, danger: true, chase: 560,
  gun: { range: 460, cd: 1.8, dmg: 6, speed: 390, spread: 0.14, burst: 3, air: true } };
const THREAT_TYPES = { edrone: { name: 'پهپاد انتحاری دشمن', hp: 30, r: 12, speed: 150, score: 30, dmg: 18 } };
UPG.helper = { name: 'پهپاد کمکی', per: 0, max: 3, mult: 2 };

function squad(x, y, n, path) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + 0.5, ox = Math.cos(a) * 24, oy = Math.sin(a) * 24, t = { type: 'infantry', x: x + ox, y: y + oy };
    if (path) t.path = path.map(p => [p[0] + ox, p[1] + oy]);
    out.push(t);
  }
  return out;
}

MISSIONS.push({
  id: 4, name: 'مأموریت ۴ — پیاده‌نظام و پدافند سنگین',
  brief: 'گروه‌های پیاده‌نظام، پدافند سنگین با موشک هدایت‌شونده و پهپادهای انتحاری دشمن. لیزر برای اهداف سبک و پهپادها عالی است؛ موشک برای زره.',
  seed: 44, world: { w: 2800, h: 1800 }, start: { x: 250, y: 900 }, time: 260, ammo: 36, maxAmmo: 48,
  roads: [[0, 900, 800, 950, 1500, 880, 2200, 950, 2800, 900], [1400, 0, 1450, 800, 1500, 880, 1480, 1800]],
  obstacles: [
    { x: 550, y: 450, w: 140, h: 100 }, { x: 800, y: 1000, w: 120, h: 110 }, { x: 1050, y: 500, w: 130, h: 100 },
    { x: 1250, y: 850, w: 110, h: 130 }, { x: 1550, y: 450, w: 140, h: 90 }, { x: 1650, y: 1000, w: 120, h: 120 },
    { x: 1950, y: 650, w: 130, h: 110 }, { x: 2100, y: 1150, w: 110, h: 120 }, { x: 2350, y: 850, w: 120, h: 100 },
    { x: 2500, y: 450, w: 130, h: 90 }, { x: 1300, y: 1400, w: 150, h: 90 }, { x: 600, y: 1350, w: 140, h: 100 }
  ],
  targets: [
    { type: 'saa', x: 2050, y: 900 }, { type: 'aa', x: 1300, y: 650 },
    ...squad(900, 750, 4), ...squad(1500, 1250, 4, [[1500, 1250], [1950, 1300]]), ...squad(2300, 500, 5), ...squad(2450, 1350, 4, [[2450, 1350], [2650, 1500]]),
    { type: 'tank', x: 1100, y: 1000 }, { type: 'tank', x: 2000, y: 400 }, { type: 'tank', path: [[800, 1600], [1600, 1650]] },
    { type: 'truck', path: [[1400, 200], [2200, 250]] }, { type: 'bunker', x: 1750, y: 700 }, { type: 'radar', x: 2650, y: 300 }, { type: 'depot', x: 2650, y: 1650 }
  ],
  pickups: [{ x: 700, y: 900 }, { x: 1200, y: 1200 }, { x: 1800, y: 800 }, { x: 2200, y: 500 }, { x: 2300, y: 1400 }, { x: 1000, y: 300 }],
  spawns: [{ type: 'edrone', first: 25, every: 20, max: 2 }]
});
MISSIONS.push({
  id: 5, name: 'مأموریت ۵ — آسمان آتشین',
  brief: 'دو هلیکوپتر تهاجمی، دو پدافند سنگین، پیاده‌نظام فراوان و موج پهپادهای انتحاری. از پهپاد کمکی، لیزر و ساختمان‌ها پناه بگیرید.',
  seed: 55, world: { w: 3000, h: 1900 }, start: { x: 250, y: 950 }, time: 320, ammo: 42, maxAmmo: 56,
  roads: [[0, 950, 900, 1000, 1600, 930, 2300, 1000, 3000, 950], [1500, 0, 1550, 850, 1600, 930, 1580, 1900]],
  obstacles: [
    { x: 500, y: 500, w: 140, h: 100 }, { x: 700, y: 1100, w: 130, h: 110 }, { x: 950, y: 700, w: 120, h: 130 },
    { x: 1150, y: 400, w: 140, h: 90 }, { x: 1400, y: 1000, w: 130, h: 120 }, { x: 1600, y: 600, w: 110, h: 120 },
    { x: 1800, y: 1250, w: 140, h: 100 }, { x: 2000, y: 800, w: 130, h: 110 }, { x: 2200, y: 450, w: 120, h: 100 },
    { x: 2350, y: 1050, w: 110, h: 130 }, { x: 2600, y: 700, w: 130, h: 100 }, { x: 2650, y: 1350, w: 120, h: 110 },
    { x: 1200, y: 1550, w: 150, h: 90 }, { x: 900, y: 1450, w: 130, h: 100 }
  ],
  targets: [
    { type: 'heli', path: [[1250, 550], [2200, 650], [2200, 1350], [1250, 1250]] }, { type: 'heli', path: [[1500, 1650], [2700, 900]] },
    { type: 'saa', x: 1750, y: 900 }, { type: 'saa', x: 2500, y: 1450 }, { type: 'aa', x: 1200, y: 750 }, { type: 'aa', x: 2200, y: 300 },
    ...squad(800, 800, 4), ...squad(1500, 1400, 4, [[1500, 1400], [2000, 1500]]), ...squad(2300, 750, 5), ...squad(2700, 1100, 4), ...squad(600, 1500, 4, [[600, 1500], [900, 1650]]),
    { type: 'tank', x: 1000, y: 1250 }, { type: 'tank', x: 2500, y: 300 }, { type: 'tank', path: [[1000, 1800], [2200, 1750]] },
    { type: 'truck', path: [[300, 300], [1100, 250]] }, { type: 'bunker', x: 1500, y: 800 }, { type: 'bunker', x: 2750, y: 1000 },
    { type: 'radar', x: 2800, y: 250 }, { type: 'radar', x: 450, y: 1750 }, { type: 'depot', x: 2850, y: 1750 }, { type: 'depot', x: 300, y: 200 }
  ],
  pickups: [{ x: 700, y: 900 }, { x: 1300, y: 900 }, { x: 1700, y: 1100 }, { x: 2000, y: 500 }, { x: 2300, y: 900 }, { x: 2600, y: 1200 }, { x: 1000, y: 1700 }, { x: 1900, y: 1500 }],
  spawns: [{ type: 'edrone', first: 18, every: 15, max: 3 }]
});
MISSIONS.forEach(m => m.targets.forEach(t => { if (t.path) { t.x = t.path[0][0]; t.y = t.path[0][1]; } }));

/* ===== مرحلهٔ D: پشتیبانی، طرح عملیات، هلیکوپترهای بیشتر، مأموریت‌های ۶ و ۷ ===== */
THREAT_TYPES.gdrone = { name: 'پهپاد مسلح دشمن', hp: 45, r: 13, speed: 130, score: 60, keep: 260,
  gun: { cd: 1.4, dmg: 4, speed: 360, burst: 2, spread: 0.1 } };
UPG.support = { name: 'پشتیبانی (+۱ شارژ هر نوع)', per: 0, max: 3, mult: 1.5 };
const WEATHER = {
  clear: { name: 'صاف', note: 'دید کامل' },
  fog:   { name: 'مه', note: 'دید کم؛ برد پدافندها ۲۵٪ کمتر' },
  night: { name: 'شب', note: 'دید بسیار محدود؛ نقشهٔ کوچک کمک می‌کند' },
  wind:  { name: 'باد شدید', note: 'باد پهپاد را جابه‌جا می‌کند' }
};

// هلیکوپترهای بیشتر + پشتیبانی در مأموریت‌های ۴ و ۵
MISSIONS[3].targets.push({ type: 'heli', path: [[1400, 700], [2100, 500], [2100, 1300], [1400, 1200]] });
MISSIONS[3].support = { art: 2, bomb: 1, cmd: 2 };
MISSIONS[4].targets.push({ type: 'heli', path: [[2400, 300], [1000, 300]] }, { type: 'heli', path: [[800, 1700], [2600, 1700]] });
MISSIONS[4].support = { art: 2, bomb: 2, cmd: 2 };
MISSIONS[4].events = [{ at: 140, type: 'heli', path: [[2900, 200], [1500, 950]] }];

const HELI_PATHS = [
  [[900, 500], [1800, 400], [1800, 1000], [900, 1100]], [[2400, 300], [1400, 300]],
  [[2600, 1500], [1600, 1300], [2000, 800]], [[600, 1600], [1500, 1700]], [[1500, 950], [2500, 1000]]
];
const M5OBST = MISSIONS[4].obstacles.map(o => ({ ...o }));
MISSIONS.push({
  id: 6, name: 'مأموریت ۶ — نبرد پهپادها',
  brief: 'نبرد هوایی: پنج هلیکوپتر، موج‌های پهپاد انتحاری و پهپاد مسلح دشمن. دو پهپاد اسکادران همراه شماست. طرح عملیات بریزید و از پشتیبانی استفاده کنید.',
  seed: 66, world: { w: 3000, h: 1900 }, start: { x: 250, y: 950 }, time: 330, ammo: 40, maxAmmo: 54, squadron: 2,
  support: { art: 2, bomb: 2, cmd: 3 },
  roads: MISSIONS[4].roads, obstacles: M5OBST,
  targets: [
    ...HELI_PATHS.map(p => ({ type: 'heli', path: p })),
    { type: 'saa', x: 1750, y: 900 }, { type: 'saa', x: 2500, y: 1450 }, { type: 'aa', x: 1200, y: 750 }, { type: 'aa', x: 2200, y: 300 },
    { type: 'radar', x: 2800, y: 250 }, { type: 'radar', x: 450, y: 1750 }, { type: 'depot', x: 2850, y: 1750 }, { type: 'bunker', x: 1500, y: 800 }
  ],
  pickups: [{ x: 700, y: 900 }, { x: 1300, y: 900 }, { x: 1700, y: 1100 }, { x: 2000, y: 500 }, { x: 2300, y: 900 }, { x: 2600, y: 1200 }, { x: 1000, y: 1700 }, { x: 1900, y: 1500 }],
  spawns: [{ type: 'edrone', first: 15, every: 14, max: 3 }, { type: 'gdrone', first: 25, every: 22, max: 2 }],
  events: [{ at: 120, type: 'heli', path: [[3000, 150], [1500, 950]] }]
});
MISSIONS.push({
  id: 7, name: 'مأموریت ۷ — حملهٔ سراسری',
  brief: 'آخرین نبرد: ۴ هلیکوپتر با دو تقویت ناگهانی، سه پدافند سنگین، تانک‌ها و ۲۹ پیاده‌نظام. همهٔ ابزارها را هماهنگ به کار ببرید.',
  seed: 77, world: { w: 3000, h: 1900 }, start: { x: 250, y: 950 }, time: 420, ammo: 46, maxAmmo: 60, squadron: 1,
  support: { art: 3, bomb: 2, cmd: 3 },
  roads: MISSIONS[4].roads, obstacles: M5OBST.map(o => ({ ...o })),
  targets: [
    ...HELI_PATHS.slice(0, 4).map(p => ({ type: 'heli', path: p })),
    { type: 'saa', x: 1750, y: 900 }, { type: 'saa', x: 2500, y: 1450 }, { type: 'saa', x: 1100, y: 1000 },
    { type: 'aa', x: 1200, y: 750 }, { type: 'aa', x: 2200, y: 300 }, { type: 'aa', x: 2600, y: 1100 },
    { type: 'bunker', x: 1500, y: 800 }, { type: 'bunker', x: 2750, y: 1000 }, { type: 'bunker', x: 1000, y: 1250 },
    ...squad(800, 800, 4), ...squad(1500, 1400, 4, [[1500, 1400], [2000, 1500]]), ...squad(2300, 750, 5), ...squad(2700, 1100, 4),
    ...squad(600, 1500, 4, [[600, 1500], [900, 1650]]), ...squad(1100, 300, 4), ...squad(2000, 1100, 4),
    { type: 'tank', x: 1300, y: 1250 }, { type: 'tank', x: 2500, y: 300 }, { type: 'tank', path: [[1000, 1800], [2200, 1750]] }, { type: 'tank', path: [[2400, 1600], [2900, 1500]] },
    { type: 'truck', path: [[300, 300], [1100, 250]] }, { type: 'truck', path: [[300, 1700], [900, 1750]] },
    { type: 'radar', x: 2800, y: 250 }, { type: 'radar', x: 300, y: 1450 },
    { type: 'depot', x: 2850, y: 1750 }, { type: 'depot', x: 300, y: 200 }, { type: 'depot', x: 2000, y: 1650 }
  ],
  pickups: [{ x: 700, y: 900 }, { x: 1300, y: 900 }, { x: 1700, y: 1100 }, { x: 2000, y: 500 }, { x: 2300, y: 900 }, { x: 2600, y: 1200 }, { x: 1000, y: 1700 }, { x: 1900, y: 1500 }],
  spawns: [{ type: 'edrone', first: 15, every: 13, max: 3 }, { type: 'gdrone', first: 30, every: 24, max: 2 }],
  events: [{ at: 110, type: 'heli', path: [[3000, 150], [1500, 950]] }, { at: 220, type: 'heli', path: [[100, 1850], [1600, 950]] }]
});
MISSIONS.forEach(m => m.targets.forEach(t => { if (t.path) { t.x = t.path[0][0]; t.y = t.path[0][1]; } }));

/* ===== مرحلهٔ E: مکان‌های جنگی، رادار ضدپهپاد، موشک‌های سخت‌تر، هلیکوپتر جنگی خودی ===== */
const BIOME = { mountain: { name: 'کوهستانی' }, desert: { name: 'صحرایی' }, sea: { name: 'دریایی' }, forest: { name: 'جنگلی' }, mixed: { name: 'ترکیبی' } };
const coastY = (w, x) => w.h * 0.70 + Math.sin(x * 0.0035 + 1) * 110 + Math.sin(x * 0.011) * 35;
delete WEATHER.night;
TARGET_TYPES.radar.detect = { range: 480, speed: 75 };
TARGET_TYPES.adradar = { name: 'رادار ضدپهپاد سنگین', hp: 140, r: 26, score: 250, detect: { range: 650, speed: 60 } };
TARGET_TYPES.boat = { name: 'قایق گشتی', hp: 70, r: 17, score: 90, speed: 85, naval: true,
  gun: { range: 260, cd: 1.1, dmg: 3, speed: 300, spread: 0.3, burst: 1 } };
TARGET_TYPES.ship = { name: 'ناو جنگی', hp: 320, r: 40, score: 400, speed: 28, naval: true, danger: true,
  gun: { range: 470, cd: 1.0, dmg: 8, speed: 360, spread: 0.15, burst: 2 }, homing: { cd: 7, dmg: 20, speed: 170, life: 3.4 } };

// سطح موشک‌های هدایت‌شونده در مأموریت‌های بعدی سخت‌تر می‌شود (پیش‌فرض: سطح ۱ = سرعت ۱۷۵، چرخش ۱٫۶)
MISSIONS[4].hm = { speed: 210, turn: 2.2, cd: 5, dmg: 24, life: 4 };
MISSIONS[5].hm = { speed: 210, turn: 2.2, cd: 5, dmg: 24, life: 4 };
MISSIONS[6].hm = { speed: 240, turn: 2.8, cd: 4.2, dmg: 27, life: 4.5, salvo: 2 };
MISSIONS[3].support.heli = 1; MISSIONS[4].support.heli = 1; MISSIONS[5].support.heli = 2; MISSIONS[6].support.heli = 2;
MISSIONS[4].targets.push({ type: 'adradar', x: 2400, y: 700 });
MISSIONS[5].targets.push({ type: 'adradar', x: 1300, y: 1250 });
MISSIONS[6].targets.push({ type: 'adradar', x: 1300, y: 1250 }, { type: 'adradar', x: 700, y: 350 });

MISSIONS.push({
  id: 8, name: 'مأموریت ۸ — آهن و آتش',
  brief: 'نبرد نهایی: رادارهای ضدپهپاد هر حرکت شما را رصد می‌کنند و در صورت ردیابی، آتش و موشک‌های هدایت‌شونده تندتر می‌شوند. آهسته حرکت کنید، پشت ساختمان‌ها پنهان شوید یا رادارها را بزنید. فلر و لیزر موشک‌ها را منحرف یا نابود می‌کنند.',
  seed: 88, world: { w: 3000, h: 1900 }, start: { x: 250, y: 950 }, time: 480, ammo: 50, maxAmmo: 64, squadron: 2,
  support: { art: 3, bomb: 3, cmd: 3, heli: 2 }, aaHoming: true,
  hm: { speed: 265, turn: 3.2, cd: 3.4, dmg: 30, life: 5, salvo: 2 },
  roads: MISSIONS[4].roads, obstacles: M5OBST.map(o => ({ ...o })),
  targets: [
    ...HELI_PATHS.map(p => ({ type: 'heli', path: p })), { type: 'heli', path: [[2000, 1700], [800, 700]] },
    { type: 'adradar', x: 1300, y: 1250 }, { type: 'adradar', x: 2400, y: 700 }, { type: 'adradar', x: 700, y: 350 },
    { type: 'saa', x: 1750, y: 900 }, { type: 'saa', x: 2500, y: 1450 }, { type: 'saa', x: 1100, y: 1000 }, { type: 'saa', x: 2000, y: 1500 },
    { type: 'aa', x: 1200, y: 750 }, { type: 'aa', x: 2200, y: 300 }, { type: 'aa', x: 2600, y: 1100 },
    { type: 'bunker', x: 1500, y: 800 }, { type: 'bunker', x: 2750, y: 1000 },
    ...squad(800, 800, 4), ...squad(1500, 1400, 4, [[1500, 1400], [2000, 1500]]), ...squad(2300, 750, 5), ...squad(600, 1500, 4, [[600, 1500], [900, 1650]]),
    { type: 'tank', x: 1000, y: 1250 }, { type: 'tank', x: 2500, y: 300 }, { type: 'tank', path: [[1000, 1800], [2200, 1750]] },
    { type: 'radar', x: 2800, y: 250 }, { type: 'radar', x: 450, y: 1750 }, { type: 'depot', x: 2850, y: 1750 }, { type: 'depot', x: 300, y: 200 }
  ],
  pickups: [{ x: 700, y: 900 }, { x: 1300, y: 900 }, { x: 1700, y: 1100 }, { x: 2000, y: 500 }, { x: 2300, y: 900 }, { x: 2600, y: 1200 }, { x: 1000, y: 1700 }, { x: 1900, y: 1500 }],
  spawns: [{ type: 'edrone', first: 15, every: 12, max: 3 }, { type: 'gdrone', first: 28, every: 20, max: 3 }],
  events: [{ at: 100, type: 'heli', path: [[3000, 150], [1500, 950]] }, { at: 200, type: 'heli', path: [[100, 1850], [1600, 950]] }, { at: 300, type: 'heli', path: [[3000, 1800], [1600, 950]] }]
});
MISSIONS.forEach(m => m.targets.forEach(t => { if (t.path) { t.x = t.path[0][0]; t.y = t.path[0][1]; } }));

/* ===== مرحلهٔ G: تانک و کامیون مسلح، تک‌تیرانداز، نقشهٔ شهری ===== */
BIOME.urban = { name: 'شهری' };
TARGET_TYPES.tank.gun = { range: 370, cd: 3.0, dmg: 11, speed: 300, spread: 0.05, burst: 1, lead: 0.75 };   // هدف‌گیری با پیش‌بینی حرکت
TARGET_TYPES.tank.turret = 2.6;
TARGET_TYPES.truck.gun = { range: 300, cd: 3.2, dmg: 5, speed: 340, spread: 0.22, burst: 1 };              // تک‌شلیک
TARGET_TYPES.sniper = { name: 'تک‌تیرانداز', hp: 40, r: 12, score: 140, smoke: false,
  sniper: { range: 640, aim: 1.7, cd: 3.2, dmg: 24, track: 2.2 } };                                       // جهت‌یاب لیزری: ابتدا نشانه، سپس شلیک دقیق
MISSIONS[2].targets.push({ type: 'sniper', x: 1150, y: 1000 });
MISSIONS[3].targets.push({ type: 'sniper', x: 1000, y: 700 }, { type: 'sniper', x: 2200, y: 1000 });
MISSIONS[4].targets.push({ type: 'sniper', x: 1000, y: 1000 }, { type: 'sniper', x: 1850, y: 700 });
MISSIONS[5].targets.push({ type: 'sniper', x: 1000, y: 1000 });
MISSIONS[6].targets.push({ type: 'sniper', x: 1850, y: 700 }, { type: 'sniper', x: 2400, y: 900 }, { type: 'sniper', x: 1300, y: 1400 });
MISSIONS[7].targets.push({ type: 'sniper', x: 1850, y: 700 }, { type: 'sniper', x: 2400, y: 900 }, { type: 'sniper', x: 1300, y: 1450 });

/* ===== مرحلهٔ ۹: نبرد با باس (هلیکوپتر فرماندهی + ژنراتورهای سپر) ===== */
TARGET_TYPES.shieldgen = { name: 'ژنراتور سپر', hp: 160, r: 26, score: 300 };
TARGET_TYPES.commander = { name: 'هلیکوپتر فرماندهی', hp: 1800, r: 56, score: 2500, speed: 80, air: true, boss: true, danger: true, chase: 760, hold: [330, 470],
  gun: { range: 560, cd: 1.5, dmg: 7, speed: 380, spread: 0.5, burst: 3, air: true }, homing: { cd: 6, dmg: 25, speed: 200, life: 4.5 } };
MISSIONS.push({
  id: 9, name: 'مأموریت ۹ — فرماندهٔ آسمان',
  brief: 'نبرد با باس: هلیکوپتر فرماندهی دشمن زیر سپر انرژی است (آسیب فقط ۲۰٪). هر سه ژنراتور سپر را نابود کنید تا آسیب‌پذیر شود. در فاز ۲ پهپاد رها می‌کند و در فاز ۳ آتش و موشک‌هایش شدیدتر می‌شود. لیزر و هلیکوپتر جنگی خودی بهترین سلاح علیه آن‌اند.',
  seed: 99, world: { w: 3000, h: 1900 }, start: { x: 250, y: 950 }, time: 600, ammo: 56, maxAmmo: 70,
  support: { art: 3, bomb: 3, cmd: 3, heli: 3 }, aaHoming: true,
  hm: { speed: 255, turn: 3.0, cd: 3.8, dmg: 28, life: 5, salvo: 2 },
  roads: MISSIONS[4].roads, obstacles: M5OBST.map(o => ({ ...o })),
  targets: [
    { type: 'shieldgen', x: 1450, y: 550 }, { type: 'shieldgen', x: 2300, y: 1300 }, { type: 'shieldgen', x: 800, y: 1300 },
    { type: 'commander', path: [[1500, 950], [2300, 650], [2300, 1350], [1500, 1550], [800, 1000]] },
    { type: 'saa', x: 1750, y: 900 }, { type: 'saa', x: 2500, y: 1450 }, { type: 'saa', x: 1100, y: 1000 },
    { type: 'aa', x: 1200, y: 750 }, { type: 'aa', x: 2200, y: 300 }, { type: 'aa', x: 2600, y: 1100 },
    { type: 'adradar', x: 1300, y: 1250 }, { type: 'adradar', x: 2400, y: 700 }, { type: 'adradar', x: 700, y: 350 },
    { type: 'sniper', x: 1850, y: 700 }, { type: 'sniper', x: 2400, y: 900 }, { type: 'sniper', x: 1300, y: 1450 },
    { type: 'heli', path: HELI_PATHS[0] }, { type: 'heli', path: HELI_PATHS[1] },
    ...squad(800, 800, 4), ...squad(1500, 1400, 4, [[1500, 1400], [2000, 1500]]), ...squad(2300, 750, 5),
    { type: 'tank', x: 1000, y: 1250 }, { type: 'tank', x: 2500, y: 300 }, { type: 'tank', path: [[1000, 1800], [2200, 1750]] },
    { type: 'radar', x: 2800, y: 250 }, { type: 'depot', x: 2850, y: 1750 }, { type: 'depot', x: 300, y: 200 }
  ],
  pickups: [{ x: 700, y: 900 }, { x: 1300, y: 900 }, { x: 1700, y: 1100 }, { x: 2000, y: 500 }, { x: 2300, y: 900 }, { x: 2600, y: 1200 }, { x: 1000, y: 1700 }, { x: 1900, y: 1500 }],
  spawns: [{ type: 'edrone', first: 15, every: 13, max: 3 }, { type: 'gdrone', first: 30, every: 22, max: 3 }],
  events: [{ at: 240, type: 'heli', path: [[3000, 150], [1500, 950]] }]
});
MISSIONS.forEach(m => m.targets.forEach(t => { if (t.path) { t.x = t.path[0][0]; t.y = t.path[0][1]; } }));

/* ===== مأموریت ۱۰: اسکورت کاروان خودی ===== */
TARGET_TYPES.aa.antiair = true; TARGET_TYPES.saa.antiair = true; TARGET_TYPES.commander.antiair = true;   // پدافندهای هوایی به زمین شلیک نمی‌کنند
MISSIONS.push({
  id: 10, name: 'مأموریت ۱۰ — اسکورت کاروان',
  brief: 'یک کاروان ۴کامیونه خودی باید از میان خاک دشمن به مقصد برسد. دشمن به کاروان شلیک می‌کند و پهپاد و هلیکوپتر به آن حمله می‌کنند. کمین‌های جلوی مسیر را پاک کنید و حداقل ۲ کامیون را سالم به مقصد برسانید.',
  seed: 111, world: { w: 3000, h: 1900 }, start: { x: 250, y: 950 }, time: 420, ammo: 56, maxAmmo: 70, squadron: 1,
  support: { art: 3, bomb: 3, cmd: 3, heli: 3 },
  hm: { speed: 215, turn: 2.4, cd: 5, dmg: 24, life: 4 },
  convoy: { path: [[0, 950], [900, 1000], [1600, 930], [2300, 1000], [2900, 955]], trucks: 4, speed: 28, hp: 200, minAlive: 2 },
  roads: MISSIONS[4].roads, obstacles: M5OBST.map(o => ({ ...o })),
  targets: [
    { type: 'tank', x: 1200, y: 880 }, { type: 'tank', x: 1900, y: 1060 }, { type: 'truck', path: [[2400, 850], [2800, 880]] },
    ...squad(1050, 1050, 4), ...squad(1400, 860, 4), ...squad(1750, 850, 4), ...squad(2250, 880, 5),
    { type: 'sniper', x: 1500, y: 800 }, { type: 'sniper', x: 2500, y: 880 },
    { type: 'saa', x: 1650, y: 1150 }, { type: 'aa', x: 900, y: 1150 }, { type: 'aa', x: 2300, y: 750 },
    { type: 'heli', path: [[1500, 500], [2400, 500]] }, { type: 'adradar', x: 1300, y: 1250 },
    { type: 'bunker', x: 2000, y: 1200 }, { type: 'radar', x: 2800, y: 250 }, { type: 'depot', x: 2850, y: 1750 }
  ],
  pickups: [{ x: 700, y: 900 }, { x: 1300, y: 900 }, { x: 1700, y: 1100 }, { x: 2000, y: 500 }, { x: 2300, y: 900 }, { x: 2600, y: 1200 }, { x: 1000, y: 1700 }, { x: 1900, y: 1500 }],
  spawns: [{ type: 'edrone', first: 12, every: 10, max: 4 }, { type: 'gdrone', first: 40, every: 25, max: 2 }],
  events: [{ at: 20, type: 'heli', path: [[0, 300], [1000, 950]] }, { at: 45, type: 'heli', path: [[3000, 300], [2000, 950]] }, { at: 70, type: 'heli', path: [[1500, 0], [1500, 950]] }]
});
MISSIONS.forEach(m => m.targets.forEach(t => { if (t.path) { t.x = t.path[0][0]; t.y = t.path[0][1]; } }));

/* ===== مرحلهٔ ۱۱: جنگ الکترونیک، استتار، تانک کمکی، رنگ پهپاد ===== */
const PALETTES = [
  { name: 'سبز نظامی', body: '#2d3128', light: '#7ec850', arm: '#1b1d19' },
  { name: 'آبی', body: '#1d3d63', light: '#5fd0ff', arm: '#142538' },
  { name: 'قرمز', body: '#5a2220', light: '#ff5a4a', arm: '#2a1210' },
  { name: 'زرد', body: '#6a5a1d', light: '#ffd24a', arm: '#2a2410' }
];
UPG.hp.desc = '+۱۵ سلامت در هر سطح'; UPG.speed.desc = '+۱۲ سرعت در هر سطح'; UPG.ammo.desc = '+۴ مهمات موشک در هر سطح';
UPG.helper.name = 'پهپاد کمکی (قدرت)'; UPG.helper.desc = 'سطح ۱: یک پهپاد کمکی با شلیک خودکار؛ سطوح بالاتر آسیب بیشتر (در بازی آنلاین حذف می‌شود)';
UPG.support.desc = '+۱ شارژ برای توپخانه، بمب‌افکن، کماندو و هلیکوپتر';
UPG.helperN = { name: 'تعداد پهپاد کمکی', max: 2, mult: 2, desc: 'هر سطح یک پهپاد کمکی بیشتر (نیاز به «پهپاد کمکی (قدرت)» سطح ۱)' };
UPG.laser = { name: 'قدرت لیزر', max: 5, desc: 'پایهٔ لیزر ۴۰ آسیب بر ثانیه؛ هر سطح +۸' };
UPG.stealth = { name: 'استتار از رادار', max: 3, desc: 'پایه ۲ شارژ و ۶ ثانیه؛ هر سطح +۱ شارژ و +۱٫۵ ثانیه' };
UPG.tank = { name: 'تانک کمکی', max: 3, mult: 2, desc: 'سطح ۱ یک تانک همراه؛ سطوح بالاتر سلامت و قدرت بیشتر (فقط برای میزبان)' };
TARGET_TYPES.jammer = { name: 'برج پارازیت', hp: 150, r: 26, score: 350 };
TARGET_TYPES.satstation = { name: 'ایستگاه ماهواره', hp: 140, r: 28, score: 300 };

// اختلال‌های الکترونیک در مأموریت‌های ۶ تا ۱۱ (با فاصله‌های متفاوت)
MISSIONS[5].ew = { map: { every: 75, dur: [3, 4] } };
MISSIONS[6].ew = { map: { every: 60, dur: [3, 4] }, link: { every: 90, dur: [1, 2] } };
[7, 8, 9].forEach(i => { MISSIONS[i].ew = { map: { every: 55, dur: [3, 5] }, link: { every: 70, dur: [1, 3] } }; });
MISSIONS.push({
  id: 11, name: 'مأموریت ۱۱ — جنگ الکترونیک',
  brief: 'دشمن شبکهٔ جنگ الکترونیک دارد: ۳ برج پارازیت نقشه را محو و ارتباط پهپاد را قطع می‌کنند و ماهواره‌ای با ۲ ایستگاه زمینی موقعیت شما را به دشمن می‌فرستد. با استتار (دکمهٔ استتار) از اسکن ماهواره و رادارها پنهان شوید و ایستگاه‌ها و برج‌ها را نابود کنید تا اختلال‌ها متوقف شود.',
  seed: 121, world: { w: 3000, h: 1900 }, start: { x: 250, y: 950 }, time: 540, ammo: 56, maxAmmo: 70, squadron: 1,
  support: { art: 3, bomb: 3, cmd: 3, heli: 3 }, jammers: true,
  hm: { speed: 230, turn: 2.6, cd: 4.4, dmg: 26, life: 4.5 },
  ew: { map: { every: 26, dur: [3, 5] }, link: { every: 30, dur: [1, 3] }, sat: { first: 22, every: 40, scan: 4, reveal: 12 } },
  roads: MISSIONS[4].roads, obstacles: M5OBST.map(o => ({ ...o })),
  targets: [
    { type: 'jammer', x: 1450, y: 550 }, { type: 'jammer', x: 2300, y: 1300 }, { type: 'jammer', x: 800, y: 1300 },
    { type: 'satstation', x: 2600, y: 500 }, { type: 'satstation', x: 600, y: 800 },
    { type: 'saa', x: 1750, y: 900 }, { type: 'saa', x: 2500, y: 1450 },
    { type: 'aa', x: 1200, y: 750 }, { type: 'aa', x: 2200, y: 300 }, { type: 'aa', x: 2600, y: 1100 },
    { type: 'adradar', x: 1300, y: 1250 }, { type: 'adradar', x: 2400, y: 700 },
    { type: 'sniper', x: 1850, y: 700 }, { type: 'sniper', x: 2400, y: 900 },
    { type: 'heli', path: HELI_PATHS[0] }, { type: 'heli', path: HELI_PATHS[1] },
    ...squad(800, 900, 4), ...squad(1500, 1400, 4, [[1500, 1400], [2000, 1500]]), ...squad(2300, 750, 5),
    { type: 'tank', x: 1000, y: 1250 }, { type: 'tank', x: 2500, y: 300 }, { type: 'tank', path: [[1000, 1800], [2200, 1750]] },
    { type: 'radar', x: 2800, y: 250 }, { type: 'depot', x: 2850, y: 1750 }, { type: 'depot', x: 300, y: 200 }
  ],
  pickups: [{ x: 700, y: 900 }, { x: 1300, y: 900 }, { x: 1700, y: 1100 }, { x: 2000, y: 500 }, { x: 2300, y: 900 }, { x: 2600, y: 1200 }, { x: 1000, y: 1700 }, { x: 1900, y: 1500 }],
  spawns: [{ type: 'edrone', first: 15, every: 13, max: 3 }, { type: 'gdrone', first: 32, every: 22, max: 3 }],
  events: [{ at: 200, type: 'heli', path: [[3000, 150], [1500, 950]] }]
});
MISSIONS.forEach(m => m.targets.forEach(t => { if (t.path) { t.x = t.path[0][0]; t.y = t.path[0][1]; } }));

/* ===== مأموریت ۱۲: رادار سولار + موشک‌باران کاتیوشا از زیر زمین ===== */
TARGET_TYPES.solar = { name: 'رادار سولار', hp: 150, r: 26, score: 400, solar: { range: 760, cd: 14 } };
TARGET_TYPES.katyusha = { name: 'پرتابگر کاتیوشا (زیرزمینی)', hp: 130, r: 30, score: 350, underground: true };
const equipTypes = M => new Set(M.targets.map(t => t.type).concat((M.spawns || []).map(s => s.type))).size;   // تعداد انواع تجهیزات دشمن
MISSIONS.push({
  id: 12, name: 'مأموریت ۱۲ — باران آتش',
  brief: 'رادار سولار دشمن اگر شما را ردگیری و موقعیت دقیقتان را قفل کند، پرتابگرهای زیرزمینی کاتیوشا سطح زمین می‌آیند و دسته‌ای موشک به همان نقطه می‌فرستند. با حرکت، استتار یا پناه‌گرفتن پشت ساختمان قفل را بشکنید و از نقطهٔ قرمز دور شوید. با نابودی هر دو رادار، پرتابگرها از کار می‌افتند و برای همیشه بیرون می‌مانند. جنگ الکترونیک (قطع ارتباط تا ۷ ثانیه) و ماهواره هم فعال است.',
  seed: 133, world: { w: 3000, h: 1900 }, start: { x: 250, y: 950 }, time: 600, ammo: 60, maxAmmo: 74, squadron: 1,
  support: { art: 3, bomb: 3, cmd: 3, heli: 3 }, ewSource: 'satstation', aaHoming: true,
  hm: { speed: 245, turn: 2.8, cd: 4.2, dmg: 27, life: 4.5, salvo: 2 },
  ew: { map: { every: 34, dur: [3, 5] }, link: { every: 42, dur: [3, 7] }, sat: { first: 25, every: 45, scan: 4, reveal: 12 } },
  roads: MISSIONS[4].roads, obstacles: M5OBST.map(o => ({ ...o })),
  targets: [
    { type: 'solar', x: 1450, y: 550 }, { type: 'solar', x: 2300, y: 1300 },
    { type: 'katyusha', x: 1100, y: 1000 }, { type: 'katyusha', x: 2000, y: 1500 }, { type: 'katyusha', x: 2500, y: 450 },
    { type: 'satstation', x: 600, y: 800 }, { type: 'satstation', x: 2750, y: 900 },
    { type: 'saa', x: 1750, y: 900 }, { type: 'saa', x: 2500, y: 1450 }, { type: 'aa', x: 1200, y: 750 }, { type: 'aa', x: 2200, y: 300 },
    { type: 'adradar', x: 1300, y: 1250 }, { type: 'adradar', x: 2400, y: 700 }, { type: 'sniper', x: 1850, y: 700 }, { type: 'sniper', x: 2400, y: 900 },
    { type: 'heli', path: HELI_PATHS[0] }, { type: 'heli', path: HELI_PATHS[1] }, { type: 'heli', path: HELI_PATHS[2] },
    ...squad(800, 900, 4), ...squad(1500, 1400, 4, [[1500, 1400], [2000, 1500]]), ...squad(2300, 750, 5),
    { type: 'tank', x: 1000, y: 1250 }, { type: 'tank', x: 2500, y: 300 }, { type: 'tank', path: [[1000, 1800], [2200, 1750]] },
    { type: 'truck', path: [[300, 300], [1100, 250]] }, { type: 'radar', x: 2800, y: 250 }, { type: 'depot', x: 2850, y: 1750 }, { type: 'depot', x: 300, y: 200 }
  ],
  pickups: [{ x: 700, y: 900 }, { x: 1300, y: 900 }, { x: 1700, y: 1100 }, { x: 2000, y: 500 }, { x: 2300, y: 900 }, { x: 2600, y: 1200 }, { x: 1000, y: 1700 }, { x: 1900, y: 1500 }],
  spawns: [{ type: 'edrone', first: 15, every: 13, max: 3 }, { type: 'gdrone', first: 32, every: 22, max: 3 }],
  events: [{ at: 180, type: 'heli', path: [[3000, 150], [1500, 950]] }]
});
// قطع ارتباط پهپاد در جنگ الکترونیک: متغیر بین ۳ تا ۷ ثانیه (فاصلهٔ رویدادها کمی بیشتر شد)
MISSIONS.forEach(m => { if (m.ew && m.ew.link) m.ew.link.dur = [3, 7]; });
MISSIONS[6].ew.link.every = 100; [7, 8, 9].forEach(i => { MISSIONS[i].ew.link.every = 85; }); MISSIONS[10].ew.link.every = 40;
MISSIONS.forEach(m => m.targets.forEach(t => { if (t.path) { t.x = t.path[0][0]; t.y = t.path[0][1]; } }));

/* ===== مأموریت ۱۳: شبح آهنین (برج ضداستتار ← رادار متحرک ← پهپاد شکارچی) ===== */
TARGET_TYPES.antistealth = { name: 'برج ضداستتار', hp: 200, r: 28, score: 450, antiStealth: 650 };
TARGET_TYPES.solar.speed = 55;   // فقط رادارهایی که مسیر دارند حرکت می‌کنند
TARGET_TYPES.hunter = { name: 'پهپاد شکارچی', hp: 900, r: 30, score: 2000, speed: 170, air: true, danger: true, hunter: true, chase: 2000, hold: [220, 340],
  gun: { range: 500, cd: 1.1, dmg: 8, speed: 420, spread: 0.14, burst: 3, air: true }, homing: { cd: 7, dmg: 22, speed: 220, life: 4 } };
{
  const M = JSON.parse(JSON.stringify(MISSIONS[11]));
  Object.assign(M, { id: 13, name: 'مأموریت ۱۳ — شبح آهنین', seed: 144, time: 660, ammo: 70, maxAmmo: 86, hunter: true,
    brief: 'فاز ۱: دو برج ضداستتار را بزنید (در محدودهٔ آن‌ها استتار کار نمی‌کند و رادارها محافظت می‌شوند). فاز ۲: رادارهای سولار متحرک را شکار کنید. فاز ۳: پهپاد شکارچی وارد می‌شود؛ در حالت پنهان آسیب کمی می‌بیند، وقتی آشکار شد بزنید.' });
  M.targets = M.targets.filter(t => t.type !== 'solar');
  M.targets.push({ type: 'antistealth', x: 1250, y: 700 }, { type: 'antistealth', x: 2100, y: 1100 },
    { type: 'solar', x: 1500, y: 300, path: [[1500, 300], [2400, 300], [2400, 750]] },
    { type: 'solar', x: 2600, y: 1650, path: [[2600, 1650], [1700, 1700], [1700, 1250]] });
  MISSIONS.push(M);
}

/* ===== مأموریت ۱۴: ذهن ماشین (تاریکی ← دیوارهای متحرک و دشمن سازگارشونده ← کپی پهپاد شما) ===== */
TARGET_TYPES.node = { name: 'گرهٔ داده', hp: 220, r: 26, score: 500 };
TARGET_TYPES.aicore = { name: 'هستهٔ هوش مصنوعی', hp: 700, r: 44, score: 1500 };
TARGET_TYPES.clone = { name: 'کپی پهپاد شما', hp: 900, r: 26, score: 3000, speed: 180, air: true, danger: true, chase: 3000, hold: [200, 320],
  gun: { range: 480, cd: 0.9, dmg: 7, speed: 430, spread: 0.1, burst: 2, lead: 0.8, air: true }, homing: { cd: 7, dmg: 20, speed: 220, life: 4 } };
MISSIONS.push({
  id: 14, name: 'مأموریت ۱۴ — ذهن ماشین', seed: 155, world: { w: 2800, h: 1800 }, start: { x: 250, y: 900 }, time: 660, ammo: 70, maxAmmo: 90, squadron: 1,
  dark: true, adapt: true, cave: true, biome: 'desert',
  brief: 'کارخانه‌ای در دل غار زیرزمینی؛ فقط نور پهپاد شما. دو گرهٔ داده را بزنید تا سپر هسته بیفتد؛ دیوارها جابه‌جا می‌شوند و دشمن در برابر سلاح پرمصرف شما زره می‌سازد. پشتیبانی در دسترس نیست. بعد از هسته، کپی پهپاد خودتان بیدار می‌شود.',
  roads: [], obstacles: M5OBST.filter(o => o.x < 2650).map(o => ({ ...o })),
  walls: [{ x: 800, y: 620, w: 40, h: 300, ax: 0, ay: 280 }, { x: 1350, y: 250, w: 320, h: 40, ax: 260, ay: 0 }, { x: 1850, y: 850, w: 40, h: 320, ax: 0, ay: -300 }, { x: 1100, y: 1350, w: 320, h: 40, ax: 300, ay: 0 }],
  targets: [
    { type: 'node', x: 1500, y: 450 }, { type: 'node', x: 1600, y: 1550 }, { type: 'aicore', x: 2450, y: 900 },
    { type: 'saa', x: 2150, y: 700 }, { type: 'aa', x: 1100, y: 750 }, { type: 'aa', x: 1900, y: 1350 },
    { type: 'sniper', x: 1700, y: 800 }, { type: 'sniper', x: 2300, y: 1250 }, { type: 'adradar', x: 1300, y: 1150 },
    ...squad(900, 1100, 4), ...squad(2000, 450, 4), ...squad(2350, 1100, 5),
    { type: 'tank', path: [[1000, 500], [1000, 1300]] }, { type: 'tank', path: [[2100, 1550], [2600, 1400]] }
  ],
  pickups: [{ x: 600, y: 900 }, { x: 1150, y: 500 }, { x: 1300, y: 900 }, { x: 1700, y: 1150 }, { x: 2000, y: 900 }, { x: 2200, y: 300 }, { x: 2300, y: 1600 }, { x: 900, y: 1600 }],
  spawns: [{ type: 'edrone', first: 20, every: 14, max: 3 }, { type: 'gdrone', first: 45, every: 24, max: 2 }]
});
MISSIONS.forEach(m => m.targets.forEach(t => { if (t.path) { t.x = t.path[0][0]; t.y = t.path[0][1]; } }));

/* ===== مأموریت ۱۵: رگ‌های زمین (تونل واقعی، باتری، صدا، نقشهٔ پنهان، فرار) ===== */
TARGET_TYPES.exit = { name: 'خروجی', hp: 1e9, r: 1, score: 0 };
{
  const P = [[200, 850], [650, 850], [850, 400], [1400, 350], [1750, 700], [2350, 850], [850, 1350], [1450, 1400], [1750, 1100], [1100, 850]];
  const E = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [1, 6], [6, 7], [7, 8], [8, 4], [1, 9], [9, 4]];
  const at = (i, type, dx = 0, dy = 0) => ({ type, x: P[i][0] + dx, y: P[i][1] + dy });
  MISSIONS.push({
    id: 15, name: 'مأموریت ۱۵ — رگ‌های زمین', seed: 166, world: { w: 2600, h: 1750 }, start: { x: 200, y: 850 }, time: 420, ammo: 20, maxAmmo: 24, squadron: 1,
    dark: true, cave: true, escape: true, biome: 'desert', roads: [], obstacles: [],
    brief: 'به عمق غار بروید و هسته را بزنید، سپس در ۶۰ ثانیه به ورودی برگردید. دیواره‌ها آسیب می‌زنند؛ باتری را در ایستگاه‌های سبز شارژ کنید؛ سروصدای زیاد دشمن را بیدار می‌کند و سقف را می‌ریزد. ۲۰ موشک دارید و پشتیبانی ندارید.',
    tunnels: E.map(([a, b]) => [{ x: P[a][0], y: P[a][1] }, { x: P[b][0], y: P[b][1] }]),
    chargers: [{ x: 850, y: 400 }, { x: 1450, y: 1400 }, { x: 1750, y: 700 }],
    targets: [at(5, 'aicore'), at(2, 'aa', 60, 0), at(3, 'sniper'), at(7, 'sniper', -60, 0), at(9, 'aa'), at(8, 'saa'), at(4, 'infantry', 0, 40), at(6, 'infantry'), at(5, 'infantry', -150, 0), at(0, 'exit')],
    pickups: [{ x: 1400, y: 350 }, { x: 850, y: 1350 }, { x: 1100, y: 850 }], spawns: []
  });
}

/* ===== مأموریت ۱۶: آخرین سیگنال (تنها، بدون اطلاعات، شکار می‌شوید) ===== */
MISSIONS.push({
  id: 16, name: 'مأموریت ۱۶ — آخرین سیگنال', seed: 177, world: { w: 2800, h: 2000 }, start: { x: 300, y: 1000 }, time: 600, ammo: 0, maxAmmo: 0, squadron: 1,
  dark: true, ice: true, lone: true, escape: true, biome: 'desert', roads: [], obstacles: [], pickups: [], spawns: [],
  brief: 'ارتباط قطع شده و تنها هستید. با تندتر شدن بوق، سه فرستنده را پیدا کنید (۴ ثانیه روی هر کدام بمانید) و بعد ۹۰ ثانیه تا رسیدن نجات دوام بیاورید. کنار آتش گرم شوید و از شکارچی پنهان شوید. شکارچی کشته نمی‌شود؛ لیزر و سرعت زیاد شما را لو می‌دهد و فلر فریبش می‌دهد. لیزر یخ را آب می‌کند ولی باتری می‌خورد.',
  beacons: [{ x: 2400, y: 350 }, { x: 1500, y: 1700 }, { x: 2500, y: 1500 }],
  wrecks: [{ x: 700, y: 700 }, { x: 1400, y: 1100 }, { x: 2100, y: 800 }, { x: 900, y: 1600 }, { x: 1700, y: 350 }, { x: 2200, y: 1750 }],
  targets: [{ type: 'exit', x: 300, y: 1000 }]
});

/* ===== مأموریت ۱۷: چشم خاموش (جاسوسی و هدایت جنگنده؛ بدون شلیک) ===== */
MISSIONS.push({
  id: 17, name: 'مأموریت ۱۷ — چشم خاموش', seed: 188, world: { w: 2800, h: 1800 }, start: { x: 200, y: 900 }, time: 600, ammo: 0, maxAmmo: 0, squadron: 1,
  spy: true, escape: true, biome: 'desert', roads: [[0, 900, 2800, 900]], obstacles: [], pickups: [], spawns: [],
  brief: 'شما فقط چشم جنگنده‌ها هستید. نزدیک هدف بمانید تا شناسایی شود، دکمهٔ «گزارش» را بزنید و ۱۰ ثانیه در دید نگهش دارید. اول دو رادار پدافند، بعد انبار فرماندهی، و در آخر خودروی فرمانده (۴۵ ثانیه فرصت). ۵ سورتی دارید. به غیرنظامی‌ها و ماکت‌ها دقت کنید. نزدیک گشتی‌ها لو می‌روید.',
  targets: [{ type: 'exit', x: 200, y: 900 }]
});

/* ===== مأموریت ۱۸: نفوذی (پهپاد غنیمتی، بازی کردن نقش خودی، خرابکاری) ===== */
MISSIONS.push({
  id: 18, name: 'مأموریت ۱۸ — نفوذی', seed: 199, world: { w: 2400, h: 1600 }, start: { x: 250, y: 800 }, time: 480, ammo: 0, maxAmmo: 0, squadron: 1,
  mole: true, escape: true, biome: 'desert', roads: [], obstacles: [], pickups: [], spawns: [],
  brief: 'با پهپاد غنیمتی وارد پایگاه شوید. روی خط‌چین و آرام پرواز کنید و رمز برج را درست بزنید. کنار سوخت، رادار و آشیانه دکمهٔ «عمل» را بزنید و ۳ ثانیه بمانید، دور از دید نگهبان‌ها. از اولین بمب ۹۰ ثانیه فرصت دارید؛ بعد از انفجار به ورودی فرار کنید.',
  route: [[250, 800], [600, 350], [1800, 350], [2100, 800], [1800, 1250], [600, 1250], [250, 800]],
  sites: [{ x: 1200, y: 590, name: 'سوخت', type: 'aicore' }, { x: 1880, y: 800, name: 'رادار', type: 'saa' }, { x: 1150, y: 1010, name: 'آشیانه', type: 'tank' }],
  guards: [[[900, 600], [1550, 600]], [[1650, 550], [1650, 1050]], [[1500, 1000], [800, 1000]]],
  targets: [{ type: 'exit', x: 250, y: 800 }]
});

/* ===== مأموریت ۱۹: فرشته نگهبان (هدایت خلبان زخمی تا بالگرد) ===== */
MISSIONS.push({
  id: 19, name: 'مأموریت ۱۹ — فرشته نگهبان', seed: 211, world: { w: 2600, h: 1700 }, start: { x: 200, y: 1200 }, time: 600, ammo: 0, maxAmmo: 0, squadron: 1,
  angel: true, escape: true, biome: 'forest', roads: [], obstacles: [], pickups: [], spawns: [],
  brief: 'خلبان زخمی را به محل فرود (H) برسانید. «برو»: به سمت جای فعلی پهپاد می‌آید. «دراز بکش»: سخت‌تر دیده می‌شود. «پنهان»: به نزدیک‌ترین بوته می‌رود. «آژیر» گشتی‌ها را به سمت شما می‌کشد. مین‌ها فقط وقتی نزدیکشان باشید دیده می‌شوند. جعبهٔ امداد را بردارید و به خلبان برسانید.',
  lz: { x: 2400, y: 300 }, med: { x: 1300, y: 1500 },
  bushes: [[420, 1000], [650, 700], [800, 300], [1000, 950], [1350, 220], [1450, 750], [1700, 1100], [1850, 300], [1950, 700], [2200, 550]],
  mines: [[600, 950], [880, 620], [1150, 300], [1200, 820], [1600, 560], [1600, 900], [2000, 420], [2150, 750]],
  guards: [[[500, 500], [500, 900]], [[900, 850], [1500, 850]], [[1250, 600], [1250, 1100]], [[1800, 900], [1800, 500]], [[1500, 150], [1500, 450]], [[2100, 250], [2100, 650]]],
  targets: [{ type: 'exit', x: 200, y: 1200 }]
});

/* ===== مأموریت ۲۰: آخرین پرواز (چهار پرده، یک جان) ===== */
TARGET_TYPES.friend = { ...TARGET_TYPES.aa, name: 'پدافند خودی (هک‌شده)', hp: 300 };
TARGET_TYPES.antenna = { name: 'آنتن هک', hp: 200, r: 24, score: 600 };
MISSIONS.push({
  id: 20, name: 'مأموریت ۲۰ — آخرین پرواز', seed: 222, world: { w: 4200, h: 900 }, start: { x: 150, y: 450 }, time: 600, ammo: 40, maxAmmo: 40, squadron: 1,
  finale: true, escape: true, biome: 'desert', roads: [], obstacles: [], pickups: [], spawns: [],
  brief: 'یک جان دارید و مهمات پر نمی‌شود. ۱) سه آنتن هک را بزنید و به پدافند خودی آسیب نزنید. ۲) از تونل تاریک بگذرید. ۳) همرزم را وقتی نورافکن خاموش است جلو ببرید. ۴) پهپاد آینه را به تله‌هایی که با عبورتان فعال می‌شوند بکشانید.',
  targets: [{ type: 'exit', x: 150, y: 450 }, { type: 'antenna', x: 700, y: 180 }, { type: 'antenna', x: 900, y: 750 }, { type: 'antenna', x: 1150, y: 300 },
    { type: 'friend', x: 550, y: 650 }, { type: 'friend', x: 950, y: 420 }, { type: 'sniper', x: 1850, y: 450 }],
  traps: [[3300, 250], [3600, 650], [3800, 300]]
});

/* ===== مأموریت ۲۱: زیر آب (سونار، اکسیژن، جریان آب، مین شناور، زیردریایی شنوا) ===== */
MISSIONS.push({
  id: 21, name: 'مأموریت ۲۱ — زیر آب', seed: 233, world: { w: 2600, h: 1600 }, start: { x: 220, y: 800 }, time: 600, ammo: 0, maxAmmo: 0, squadron: 1,
  sea: true, escape: true, biome: 'desert', roads: [], obstacles: [], pickups: [], spawns: [],
  brief: 'تاریک است. «سونار» همه‌جا را ۳ ثانیه نشان می‌دهد ولی شما را لو می‌دهد. «مین» رها می‌کند و جریان آب آن را می‌برد (خط‌چین مسیرش است). سه بخش پایگاه را با مین بزنید و برگردید. در حباب‌ها اکسیژن بگیرید، پشت لاشه‌ها از جریان در امان‌اید، و وقتی زیردریایی نزدیک است بی‌حرکت بمانید.',
  parts: [[2100, 350], [2350, 850], [2050, 1300]],
  bubbles: [[650, 400], [1200, 1150], [1750, 650]],
  wrecks: [[800, 900], [1400, 500], [1700, 1100]],
  seamines: [[550, 700], [1000, 300], [1100, 850], [1500, 900], [1550, 250], [1900, 850], [950, 1250]],
  targets: [{ type: 'exit', x: 220, y: 800 }]
});
