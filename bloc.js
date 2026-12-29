// ---------- 宝可方块：口味和每日首领 ----------
// 口味：五种能力各对一种味道和一种颜色的方块。彩虹方块随机定下讨厌的（−20%，喂别的改不了）和喜欢的（+10%），再喂颜色方块，最多 +20%
const FLAVORS = [["atk", "辣", "红色", "攻击", "taste-spicy", "#d8453a"], ["def", "酸", "黄色", "防御", "taste-sour", "#c99a12"], ["spa", "涩", "蓝色", "特攻", "taste-dry", "#3a7fd0"], ["spd", "苦", "绿色", "特防", "taste-bitter", "#3a9b52"], ["spe", "甜", "粉红色", "速度", "taste-sweet", "#d9609f"]]
  .map(([k, taste, color, stat, item, hex], i) => ({ k, taste, color, stat, item, hex, i: i + 1 }));
const flavorOf = k => FLAVORS.find(f => f.k === k), RAINBOW = "mystery-candy", TASTE_CAP = 0.2, TASTE_MAX = 25;
const tasteUp = n => { const u = Math.min(TASTE_MAX, Math.max(0, n || 0)) / TASTE_MAX; return TASTE_CAP * (0.6 * (1 - (1 - u) ** 2) + 0.4 * u); };
const tasteInv = v => { let a = 0, b = TASTE_MAX; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; tasteUp(m) < v ? a = m : b = m; } return (a + b) / 2; };
// 喂一个颜色方块以后的样子，照游戏的规则。讨厌的不吃，返回 null。最多两项加成，第三项会顶掉最低的；喂另一种时原来那项慢慢退掉
function tasteFeed(t, k) {
  if (!t?.h || k === t.h) return null; const up = { ...t.up }, sw = { ...t.sw }, keys = FLAVORS.map(f => f.k), ups = keys.filter(x => up[x] > 0).sort((a, b) => up[b] - up[a]);
  if (!(up[k] > 0) && ups.length >= 2) { const x = ups[ups.length - 1]; delete up[x]; delete sw[x]; }
  const old = keys.filter(x => x !== k && up[x] > 0).sort((a, b) => up[b] - up[a])[0];
  if (old) {
    const s = sw[old] || { e0: tasteUp(up[old]), n: Math.max(1, Math.ceil(up[old] - 1e-9)), i: 0 }, i = s.i + 1;
    if (i >= s.n) { delete up[old]; delete sw[old]; } else { sw[old] = { ...s, i }; up[old] = tasteInv(s.e0 * (1 - i / s.n) ** 2); }
    const room = TASTE_CAP - keys.filter(x => x !== k).reduce((a, x) => a + tasteUp(up[x]), 0); up[k] = Math.min(TASTE_MAX, (up[k] || 0) + 1, tasteInv(Math.max(0, room)));
  } else { if ((up[k] || 0) >= TASTE_MAX - 1e-9) return null; up[k] = Math.min(TASTE_MAX, (up[k] || 0) + 1); }
  delete sw[k]; return { h: t.h, up, sw };
}
// 一直喂 k 到 +20% 要几个
function tasteLeft(t, k) { let n = 0; while (t && Math.round(tasteUp(t.up?.[k]) * 1000) < 200 && n < 60) { t = tasteFeed(t, k); n++; } return n; }
// 改喂 k，喂几个以后喜欢的就变成 k
function tasteTurn(t, k) { let n = 0; while (t && n < 60 && Object.keys(t.up).some(x => x !== k && t.up[x] >= (t.up[k] || 0))) { t = tasteFeed(t, k); n++; } return n; }
// 没逐场算过的，照最疼的那一招粗看：主要靠攻击还是特攻，另一种就是用不上的
function mainAttack(p, hate) { // 两种差不多疼、又讨厌其中一种的，就靠另一种
  const v = [0, 0]; for (const m of MOVES[p.n].hit) { const i = m.ph ? 0 : 1; v[i] = Math.max(v[i], m.pw * m.ac * (p.types.includes(m.t) ? 1.5 : 1) * p.stats[m.ph ? 1 : 3]); }
  const phys = hate === "atk" && v[1] >= v[0] * 0.85 ? false : hate === "spa" && v[0] >= v[1] * 0.85 ? true : v[0] >= v[1];
  return phys ? { use: "atk", idle: "spa" } : { use: "spa", idle: "atk" };
}
const FRESH_LEFT = tasteLeft({ h: "def", up: { atk: tasteInv(0.1) } }, "atk"); // 抽到就喜欢想要的那种，还要喂几个
// 首领：十只一起上，打 150 秒。每倒一条血，它站起来变得更强，掉方块。招式：[属性, 物理, 威力, 打全体]
const BLOC_FOES = {143:[[0,1,85,0],[16,1,80,0],[4,1,100,1]],217:[[0,1,85,0],[16,1,80,0],[1,1,120,0]],463:[[0,1,85,0],[11,1,120,0],[4,1,100,1]],631:[[9,0,110,0],[9,0,95,1],[16,1,80,0]],317:[[3,0,90,0],[3,1,120,0],[4,1,100,1]],89:[[3,1,120,0],[3,0,90,0],[9,0,110,0]],518:[[13,0,90,0],[13,1,80,0],[0,0,90,1]],321:[[10,0,110,0],[10,0,150,1],[4,1,100,1]],71:[[11,1,120,0],[11,1,90,0],[3,0,90,0]],450:[[4,1,100,1],[5,1,100,0],[16,1,80,0]],306:[[5,1,150,0],[8,1,100,0],[4,1,100,1]],604:[[12,1,90,0],[12,0,90,0],[16,1,80,0]],473:[[14,1,85,0],[4,1,100,1],[14,1,40,0]],297:[[1,1,120,0],[1,1,75,0],[5,1,100,0]],214:[[6,1,120,0],[1,1,120,0],[5,1,100,0]],279:[[2,0,110,0],[10,0,110,0],[2,0,75,0]]};
// 每条血：等级、进阶、倒了它换上这一条时给几个颜色方块、几个彩虹、血量倍数。周末是另一套
const BLOC_STEPS = [[50, 0, 0, 0, 1], [70, 0, 1, 0, 1], [85, 0, 2, 0, 1], [100, 0, 2, 0, 1], [100, 1, 3, 0, 1], [100, 2, 3, 0, 1], [100, 3, 4, 0, 1], [100, 4, 5, 0, 1], [100, 5, 0, 3, 1], ...[6, 7, 8, 9, 10].map(r => [100, r, 2, 0, 1])];
const BLOC_WEEKEND = [[50, 0, 0, 0, 1], [70, 0, 2, 0, 1], [78, 0, 0, 1, 0.3], [85, 0, 3, 0, 1], [92, 0, 0, 1, 0.3], [100, 0, 3, 0, 1], [100, 1, 4, 0, 1], [100, 1.5, 0, 1, 0.3], [100, 2, 4, 0, 1], [100, 2.5, 0, 1, 0.3], [100, 3, 5, 0, 1], [100, 4, 5, 0, 1], [100, 5, 0, 1, 1], ...[6, 7, 8, 9, 10].map(r => [100, r, 2, 0, 1])];
const BLOC_WORTH = [20, 150]; // 对战塔里一个颜色方块、一个彩虹各卖多少点数，挑队伍时按这个比
const blocMemo = new Map();
function blocFoe(id, taste) {
  const key = id + taste; let z = blocMemo.get(key); if (z) return z; const p = byId.get(id), all = taste === "all", big = 560 / p.bst;
  const steps = (all ? BLOC_WEEKEND : BLOC_STEPS).map(([lv, r, g, rb, hp]) => { const k = 1.15 ** r, raw = i => 2 * p.stats[i] * big * lv / 100, s = i => Math.floor((Math.floor(raw(i)) + 5) * k * (FLAVORS[i - 1].k === taste ? 1.2 : 1)); return { lv, r, g, rb, hp: Math.round(Math.floor((Math.floor(raw(0)) + lv + 10) * k) * 200 * hp), s: [0, 1, 2, 3, 4].map(i => i && s(i)) }; });
  let g = 0, rb = 0; for (const x of steps) { x.sumG = g += x.g; x.sumRb = rb += x.rb; }
  z = { id, taste, p, steps, moves: BLOC_FOES[id], gap: 5 / (taste === "spe" ? 1.2 : 1), memo: new Map() }; blocMemo.set(key, z); return z;
}
const stepName = x => x.r ? `${["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"][Math.floor(x.r) - 1]}阶${x.r % 1 ? "半" : ""}` : `Lv.${x.lv}`;
const blocBase = (lv, pw, a, d) => Math.floor(Math.floor(Math.floor(2 * lv / 5 + 2) * pw * a / d) / 50) + 2;
// 自己一只对它：每条血时打一下多少，它每招打我多少
function blocUnit(z, m) {
  const { p, lv } = m, foe = z.p.types; let by = null, top = 0, plain = null, high = 0;
  for (const x of MOVES[p.n].hit) if (x.lv <= lv) { const n = x.pw * x.ac * (p.types.includes(x.t) ? 1.5 : 1) * p.stats[x.ph ? 1 : 3], v = n * eff(x.t, foe); if (n > high) { high = n; plain = x; } if (v > top) { top = v; by = x; } }
  by ||= plain || { t: -1, ph: true, pw: 50 }; const e = by.t < 0 ? 1 : Math.max(0.25, eff(by.t, foe)) * (p.types.includes(by.t) ? 1.5 : 1), st = i => stat(p, lv, i);
  return { m, hp: st(0), hit: z.steps.map(s => blocBase(lv, by.pw, st(by.ph ? 1 : 3), s.s[by.ph ? 2 : 4]) * e), hurt: z.moves.map(([t, ph, pw, wide]) => { const k = (foe.includes(t) ? 1.5 : 1) * eff(t, p.types) * (wide ? 0.5 : 1); return z.steps.map(s => blocBase(s.lv, pw, s.s[ph ? 1 : 3], st(ph ? 2 : 4)) * k); }) };
}
// 打 n 局：g 平均拿几个颜色方块，rb 几个彩虹，bars 倒几条血，at 每条血到得了的机会
function blocRate(team, z, n = 200) {
  const N = team.length; if (!N) return { g: 0, rb: 0, bars: 0, at: [1], dmg: 0, alive: 0 };
  const key = n + "|" + team.map(m => `${keyOf(m.p)}.${m.lv}`).join(), old = z.memo.get(key); if (old) return old;
  const U = team.map(m => { const c = z.units ||= new Map(), k = `${keyOf(m.p)}.${m.lv}`; let u = c.get(k); if (!u) c.set(k, u = blocUnit(z, m)); return u; }), S = z.steps, last = S.length - 1, reach = new Array(S.length).fill(0), hp = new Float64Array(N), nh = new Float64Array(N), ns = new Float64Array(N); let g = 0, rb = 0, bars = 0, dmg = 0, live = 0;
  for (let q = 0; q < n; q++) {
    const r = rng(q * 7919 + 31); let k = 0, left = S[0].hp, boss = z.gap, turn = Math.floor(r() * z.moves.length), alive = N; for (let i = 0; i < N; i++) { hp[i] = U[i].hp; nh[i] = 0.3 + i * 1.1 / N; ns[i] = 12 * (0.35 + 0.65 * i / N); }
    while (alive) {
      let t = boss, who = -1, big = false; for (let i = 0; i < N; i++) if (hp[i] > 0) { if (ns[i] < t) { t = ns[i]; who = i; big = true; } if (nh[i] < t) { t = nh[i]; who = i; big = false; } }
      if (t >= 150) break;
      if (who < 0) {
        const at = turn++ % z.moves.length, one = z.moves[at][3] ? -1 : Math.floor(r() * alive); let j = 0;
        for (let i = 0; i < N; i++) if (hp[i] > 0) { if (one < 0 || j === one) { hp[i] -= Math.round(U[i].hurt[at][k] * (0.85 + 0.15 * r())); if (hp[i] <= 0) alive--; } j++; }
        boss += z.gap; continue;
      }
      const crit = r() < 1 / 16, d = Math.round(U[who].hit[k] * (0.85 + 0.15 * r()) * (crit ? 1.5 : 1) * (big ? 3 : 1)); left -= d; dmg += d;
      while (left <= 0 && k < last) left += S[++k].hp;
      if (big) { ns[who] += 12; nh[who] = Math.max(nh[who], t + 1); } else nh[who] = t + 1.1 * (0.92 + 0.16 * r());
    }
    g += S[k].sumG; rb += S[k].sumRb; bars += k; live += alive; for (let i = 0; i <= k; i++) reach[i]++;
  }
  const out = { g: g / n, rb: rb / n, bars: bars / n, at: reach.map(x => x / n), dmg: dmg / n, alive: live / n }; if (z.memo.size > 4000) z.memo.clear(); z.memo.set(key, out); return out;
}
const blocWorth = r => r.g * BLOC_WORTH[0] + r.rb * BLOC_WORTH[1], blocBetter = (a, b) => blocWorth(a) - blocWorth(b) > 0.5 || Math.abs(blocWorth(a) - blocWorth(b)) <= 0.5 && a.dmg > b.dmg * 1.002;
// 能不能一起上：同一种同一色只能一只，Mega 最多一只，两种合体酋雷姆不能和被合体的那只一起
const blocOk = (t, m) => !t.some(x => x.p.id === m.p.id && !x.shiny === !m.shiny || x.p.mg && m.p.mg);
function* blocSteps(z, pool, now = [], wide = true) {
  const rows = pool.map(m => { const u = blocUnit(z, m), h = u.hurt.reduce((a, x) => a + x[Math.min(4, x.length - 1)], 0) / u.hurt.length; return { m, out: u.hit[3], tough: u.hp / (1 + h) }; });
  const pick = f => { const t = []; for (const x of [...rows].sort((a, b) => f(b) - f(a))) if (t.length < 10 && blocOk(t, x.m)) t.push(x.m); const o = new Map(rows.map(x => [x.m, x.out])); return t.sort((a, b) => o.get(b) - o.get(a)); };
  const starts = [0, 0.25, 0.65].map(k => pick(x => x.out * x.tough ** k)); if (now.length) starts.push(now); let best = null; const bench = [...rows].sort((a, b) => b.out * b.tough ** 0.25 - a.out * a.tough ** 0.25).slice(0, 26).map(x => x.m);
  for (const t of starts) { const r = blocRate(t, z, 120); if (!best || blocBetter(r, best.r)) best = { t, r }; yield; }
  if (!wide) return { team: best.t, r: best.r };
  for (let round = 0; round < 3; round++) { let moved = false;
    for (const m of bench) if (!best.t.includes(m)) for (let i = best.t.length - 1; i >= 0; i--) { const rest = best.t.filter((_, j) => j !== i); if (!blocOk(rest, m)) continue; const t = best.t.slice(); t[i] = m; const r = blocRate(t, z, 120); yield; if (blocBetter(r, best.r)) { best = { t, r }; moved = true; break; } }
    if (!moved) break; }
  const full = t => blocRate(t, z, 1000), a = { team: best.t, r: full(best.t) }; yield; if (now.length) { const r = full(now); if (!blocBetter(a.r, r) || now.length === a.team.length && blocWorth(a.r) - blocWorth(r) < 2) return { team: now, r }; } return a;
}

// ---------- 口味先养谁、养成什么 ----------
// 每一场（没抓到的神兽、16 种方块首领）先按谁都没喂过，挑出最好的一队；再给队里每一只换上各种口味，看这一场快多少、多拿多少
// 神兽比的是平均多久抓到，首领比的是方块值多少。两样都取“变成几倍”的对数，加起来就是喂它一共值多少
const KEYS = FLAVORS.map(f => f.k), withTaste = (p, up, hate) => mineOf(byId.get(p.id), p.rank, KEYS.map(k => (k === up ? 20 : 0) - (k === hate ? 20 : 0)), p.mg || 0, p.sh || 0);
// 每一场（没抓到的神兽、16 种首领）练满以后该带谁：每一只 → 用得上它的那些场
function* usageSteps(pool, zones, foes, tell = () => {}) {
  const use = new Map(), all = zones.length + foes.length; let done = 0;
  const add = (m, x) => { if (!use.has(m)) use.set(m, []); use.get(m).push(x); };
  for (const z of zones) { const b = yield* huntSteps(z, pool, false); tell(++done, all, 0); if (b && b.r.win >= 0.01) for (const m of b.team) add(m, { z, team: b.team, rate: t => { const r = bossRate(t, z, 500); return Math.log(Math.max(r.win, 1 / 1000) / (r.steps + 1)); } }); yield; }
  for (const z of foes) { const b = yield* blocSteps(z, pool, [], false); tell(++done, all, 0); for (const m of b.team) add(m, { z, foe: true, team: b.team, rate: t => Math.log(Math.max(1, blocWorth(blocRate(t, z, 120)))) }); yield; }
  return use;
}
function* tastePlan(pool, zones, foes, tell = () => {}) {
  const use = yield* usageSteps(pool, zones, foes, tell), out = []; let at = 0;
  // 出场多的先看；太多场的抽着算，免得没完没了
  const rows = [...use].sort((a, b) => b[1].length - a[1].length).slice(0, 20);
  for (const [m, list] of rows) {
    const few = [true, false].flatMap(foe => { const a = list.filter(x => !!x.foe === foe), n = foe ? 6 : 8; return a.length <= n ? a.map(x => ({ ...x, w: 1 })) : Array.from({ length: n }, (_, i) => ({ ...a[Math.floor((i + 0.5) * a.length / n)], w: a.length / n })); });
    const base = few.map(x => x.rate(x.team)), gain = function* (up, hate) { const p = withTaste(m.p, up, hate), g = { all: 0, hunt: 0, foe: 0 }; for (const [i, x] of few.entries()) { const d = (x.rate(x.team.map(y => y === m ? { ...m, p } : y)) - base[i]) * x.w; g.all += d; g[x.foe ? "foe" : "hunt"] += d; yield; } return g; };
    const up = {}, hate = {}; for (const k of KEYS) up[k] = yield* gain(k, null);
    const best = KEYS.reduce((a, k) => up[k].all > up[a].all ? k : a); for (const k of KEYS) if (k !== best) hate[k] = up[best].all - (yield* gain(best, k)).all;
    const n = [list.filter(x => !x.foe).length, list.filter(x => x.foe).length];
    out.push({ m, n, best, up: Object.fromEntries(KEYS.map(k => [k, up[k].all])), hate, all: up[best].all, hunt: n[0] ? up[best].hunt / n[0] : 0, foe: n[1] ? up[best].foe / n[1] : 0 }); tell(++at, rows.length, 1);
  }
  return out.filter(x => x.all > 0.02).sort((a, b) => b.all - a.all);
}

// ---------- 一只宝可梦往后每一步值多少 ----------
// stages：现在、练满、口味喂满……一档一档的样子；fights：用得上它的几场。返回每一档平均多快（对数）和赢面
function* growSteps(m, stages, zones, pool) {
  const sum = stages.map(() => ({ v: 0, win: 0 })); let n = 0;
  for (const z of zones) {
    const b = yield* huntSteps(z, pool, false); if (!b || !b.team.includes(m)) continue; n++;
    for (const [i, s] of stages.entries()) { const r = bossRate(b.team.map(x => x === m ? s : x), z, 500); sum[i].v += Math.log(Math.max(r.win, 1 / 1000) / (r.steps + 1)); sum[i].win += r.win; yield; }
  }
  return n ? sum.map(x => ({ v: x.v / n, win: x.win / n })) : null;
}
