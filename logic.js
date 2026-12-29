// 纯计算部分：属性、配队、交换评估
const TYPES = ["一般","格斗","飞行","毒","地面","岩石","虫","幽灵","钢","火","水","草","电","超能力","冰","龙","恶","妖精"];
const DEX = DEX_RAW.map(([id,name,tw,en,types,stats,from,family,legend,rate,minLv,trade,gen]) =>
  ({id,name,tw,en,types,stats,from,family,legend:!!legend,rate,minLv,trade:!!trade,gen,bst:stats.reduce((a,b)=>a+b,0)}));
const byId = new Map(DEX.map(p => [p.id, p]));
// 进化条件以游戏自己的表为准：到级自动进化，或者要用道具
for (const [a, b, lv] of LEVEL_EVO) { const q = byId.get(b); q.from = a; q.minLv = lv; q.trade = false; }
for (const k in ITEM_EVO) { const [a, b] = k.split(">").map(Number), q = byId.get(b); q.from = a; q.item = ITEM_EVO[k]; q.trade = q.item === "link-cable"; q.minLv = byId.get(a).minLv; }
DEX.forEach(p => { p.next = DEX.filter(q => q.from === p.id); p.party = EVO_PARTY[p.id] || 0; p.when = EVO_WHEN[p.id] || ""; });
// 守关对手里的 Mega：只当对手用，不进图鉴列表。n 是招式表里的第几个
DEX.forEach((p, i) => { p.n = p.u = i; });
const megaFoe = new Map(), foeOf = id => megaFoe.get(id) || byId.get(id);
MEGA_FOES.forEach(([id, base, name, types, stats], i) => megaFoe.set(id, { ...byId.get(base), id, base, name, types, stats, bst: stats.reduce((x, y) => x + y, 0), next: [], from: 0, mega: true, n: DEX.length + i, u: DEX.length + i }));
// 有的要和另一只在同一支队伍里才进化。手上有没有那一只由页面告诉它，没说就当有
let hasMate = () => true;
const mateOk = q => !q.party || hasMate(q.party);
const WHEN_TEXT = { D: "要白天才会进化", N: "要晚上才会进化", W: "要在下雨、雷暴或起雾的地方才会进化", T: "要在它的资料卡上把它倒过来才会进化" };
// 进化成 q 除了等级和道具还要什么；没有别的条件就是空的
const evoNeed = q => q.party ? `要和${byId.get(q.party).name}在同一支队伍里才会进化（${hasMate(q.party) ? "你有" : `你还没有${byId.get(q.party).name}`}）` : WHEN_TEXT[q.when] || "";
// 从 p 到 q 一路上的条件
const evoNeeds = (p, q) => p === q ? "" : pathTo(p, q).slice(1).map(evoNeed).filter(Boolean).join("；");

const eff = (atk, defTypes) => defTypes.reduce((m, t) => m * EFF[atk][t], 1);

function finals(p) { return p.next.length ? p.next.flatMap(finals) : [p]; }

function defenses(p) {
  const r = { x4: [], x2: [], half: [], zero: [] };
  TYPES.forEach((_, t) => {
    const e = eff(t, p.types);
    if (e === 4) r.x4.push(t); else if (e === 2) r.x2.push(t);
    else if (e === 0) r.zero.push(t); else if (e < 1) r.half.push(t);
  });
  return r;
}
const strongVs = p => TYPES.map((_, t) => t).filter(t => p.types.some(a => EFF[a][t] > 1));

// 自己养过的：进阶每级六项能力都 ×1.15、升级要的经验 ×1.5；口味喜欢的能力加、讨厌的减（血不受影响）。对手没有这些，所以给自己那只单独做一份，进化以后还在
// t：口味给 攻击、防御、特攻、特防、速度 各加百分之几，没有就是 null。u 是缓存用的编号，key 是传给后台计算时用的名字
const mineMemo = new Map(), keyOf = p => p.key || p.id, byKey = k => { if (typeof k === "number") return byId.get(k); const [id, r, t, g, sh] = k.split("|"); return mineOf(byId.get(+id), +r, t ? t.split(",").map(Number) : null, +g || 0, +sh || 0); }, needOf = (p, lv) => xpNeed(lv) * 1.5 ** (p.rank || 0);
let mineNo = 2000;
// g：Mega 编号，已经是 Mega，或者打算给它用超级石。编号 id 还是原来那只，到了最终形态才换成 Mega 的能力、属性和招式；mg 一路带着，用来保证一队最多一只
// sh：异色的能力加成（百分之几），看那个地区的异色图鉴集了多少，最多 20
function mineOf(p, r, t, g = 0, sh = 0) {
  const to = g && megaFoe.get(g); if (!to || !p || !isFrom(byId.get(to.base), p.id)) g = 0;
  r = Math.min(5, Math.max(0, Math.floor(r || 0))); if (!p || p.key || !r && !t && !g && !sh) return p;
  const key = `${p.id}|${r}|${t ? t.join() : ""}${g || sh ? "|" + g : ""}${sh ? "|" + sh : ""}`, on = g && to.base === p.id; let q = mineMemo.get(key); if (q) return q;
  q = Object.create(p); mineMemo.set(key, q); const mul = [1, ...(t || [0, 0, 0, 0, 0]).map(x => 1 + x / 100)].map(x => x * 1.15 ** r * (1 + sh / 100));
  for (const [k, v] of Object.entries({ rank: r, sh, taste: t, key, u: mineNo++, mul, mg: g, ...(on ? { mega: true, base: p.id, name: to.name, types: to.types, stats: to.stats, bst: to.bst, n: to.n } : {}) })) Object.defineProperty(q, k, { value: v });
  Object.defineProperty(q, "next", { value: on ? [] : p.next.map(x => mineOf(x, r, t, g, sh)) }); return q;
}
const armed = (p, g) => mineOf(byId.get(p.id), p.rank, p.taste, g, p.sh || 0), twoMega = (t, of) => t.filter(m => of(m).mg).length > 1;
// 能力值、伤害、血量、招式都照游戏的公式
const statMemo = new Map(), dmgMemo = new Map();
function stat(p, lv, i) {
  const k = p.u * 1000 + lv * 8 + i, up = p.mul ? p.mul[i] : 1; let v = statMemo.get(k);
  if (v === undefined) {
    const base = Math.floor(2 * p.stats[i] * lv / 100);
    v = i ? Math.floor((base + 5) * up) : p.id === 292 ? 1 : Math.floor(Math.floor((base + lv + 10) * up) * Math.min(2.5, 1 + 1.5 * lv / 100) * 1.1);
    statMemo.set(k, v);
  }
  return v;
}
// a 打 b 一下：和游戏一样，从学会的招式里挑“威力×命中”打它最疼的。v 平均伤害（算上命中），d 打中时的伤害（还没乘 0.85–1 的浮动），ac 命中，ph 是不是物理，e 克制倍数，fx 附带的异常状态
// alt：更准的另一招，稳能打倒时游戏会改用它
function bestHit(a, la, b, lb) {
  const key = ((a.u * 101 + la) * 1e5 + b.u) * 101 + lb; let o = dmgMemo.get(key);
  if (o !== undefined) return o;
  const me = a.id === 132 && b.id !== 132 ? b : a; // 百变怪出手时用对方的能力和招式
  const phys = stat(me, la, 1) / stat(b, lb, 2), spec = stat(me, la, 3) / stat(b, lb, 4), lvPart = 2 * la / 5 + 2, gap = Math.pow(1.06, la - lb); let by = null, alt = null; const all = [];
  for (const m of MOVES[me.n].hit) if (m.lv <= la) {
    const e = eff(m.t, b.types); if (!e) continue;
    const k = (me.types.includes(m.t) ? 1.5 : 1) * e, d = (lvPart * m.pw * (m.ph ? phys : spec) / 50 + 2) * k, x = { s: d * m.ac, d: d * gap, ac: m.ac, m, e }; all.push(x); if (!by || x.s > by.s) by = x;
  }
  for (const x of all) if (x.ac > (by.ac + 0.001) && (!alt || x.d * (0.4 + 0.6 * x.ac) > alt.d * (0.4 + 0.6 * alt.ac))) alt = x;
  if (!by) { const d = lvPart * 50 * phys / 50 + 2; by = { d: d * gap, ac: 0.98, m: { t: -1, ph: true, pw: 50, fx: null }, e: 1 }; } // 没有打得动的招式，只能挣扎
  o = { v: Math.max(1, by.d * 0.944) * by.ac, d: by.d, ac: by.ac, ph: by.m.ph, t: by.m.t, e: by.e, pw: by.m.pw, fx: by.m.fx, alt: alt && { d: alt.d, ac: alt.ac, ph: alt.m.ph, fx: alt.m.fx, t: alt.m.t } };
  if (dmgMemo.size > 3e5) dmgMemo.clear();
  dmgMemo.set(key, o); return o;
}
const damage = (a, la, b, lb) => bestHit(a, la, b, lb).v;
// 一场守关战的对手：馆主的血更厚、打人更疼，人数越少越厚
LEADERS.forEach((l, i) => { l.boss = BOSS[i] ?? 1; });
const foeCache = new Map();
function foesOf(l) {
  if (!foeCache.has(l)) { const x = l[4] || {}, f = l[2].map(([id, lv]) => ({ p: foeOf(id), lv, ...(x.kind === "trainer" ? { hp: x.pw, hit: 0.9 * x.pw } : x.kind === "static" ? { hp: 4.5 * x.pw, hit: x.pw } : { hp: 1.3 * l.boss * Math.pow(Math.max(1, 6 / l[2].length), 0.7), hit: 1.3 * l.boss }) })); f.segs = segsOf(l, f); f.memo = new Map(); foeCache.set(l, f); }
  return foeCache.get(l);
}
// 一整章拆成几段，段与段之间回血。每段：pool 会遇到的对手，slots 一场场的安排，seq 记住每一局遇到谁（同一局对谁都一样，比较才公平）
// 最后一段带守关战。name / count 给页面显示
function segsOf(l, boss) {
  const ace = Math.max(...l[2].map(x => x[1])), x = l[4] || {}, at = (((ROAD_AT[l[0]] || [])[l[3] - 1]) || "").split(","); let nth = 0; const most = Math.min(2, Math.floor((l[3] - 1) / 2) + 1), out = [], maxId = { 关都: 151, 城都: 251, 丰缘: 386, 神奥: 493, 合众: 649 }[l[0]] || 721;
  for (const code of ((ROAD[l[0]] || [])[l[3] - 1] || "").split("/")) {
    const pool = [], slots = []; let count = 0, wild = 0, men = 0;
    const crowd = (lo, hi, hit, wild) => { const from = pool.length; for (const [p, lv] of routeFoes(l, at, nth, lo, hi, wild, maxId)) pool.push({ p, lv: wild ? lv : Math.min(ace, lv), hp: 1, hit }); return [from, pool.length]; };
    const add = (n, from, a, b) => { for (let k = 0; k < n; k++) slots.push({ from, a, b }); count += n * (a + b) / 2; };
    for (const c of code.split(",").filter(Boolean)) {
      if (c === "L") { LEAGUE_MEN[l[0]][leagueOf(l).indexOf(l)].split("/").forEach((t, k) => { const at = pool.length; t.split(".").forEach(id => { pool.push({ p: byId.get(+id), lv: ace - 6 + k, hp: 1, hit: 0.9 }); count++; }); slots.push({ team: pool.slice(at).map((_, x) => at + x) }); }); men += 4; }
      else if (c[0] === "r") { const [w, t, lo, hi] = c.slice(1).split(".").map(Number); if (w) add(w, crowd(lo, hi, 0.85, true), 1, 1); if (t) add(t, crowd(lo, hi, 0.9, false), 1, 1 + most); wild += w; men += t; nth++; }
      else if (c[0] === "s") { const [id, lv] = c.slice(1).split(".").map(Number); pool.push({ p: byId.get(id), lv, hp: 4.5, hit: 1 }); count++; slots.push({ team: [pool.length - 1], two: false, all: true, gate: true }); } // 路中间拦路的：六只一起上；输了不算失败，全队回满血接着走
      else { const [team, pw = 1] = c.slice(1).split("*"); const at = pool.length; for (const m of team.split("_")) { const [id, lv] = m.split(".").map(Number); pool.push({ p: byId.get(id), lv, hp: +pw, hit: 0.9 * pw }); count++; } slots.push({ team: pool.slice(at).map((_, x) => at + x) }); men++; }
    }
    out.push({ pool, slots, count: Math.round(count), wild, men, seq: [] });
  }
  // 道馆里的训练家：第 1 个道馆 1 个，第 2、3 个 2 个，之后 3 个，都用馆主的属性
  const end = out[out.length - 1];
  if (/^\d/.test(l[1])) {
    const nth = LEADERS.filter(x => x[0] === l[0] && /^\d/.test(x[1])).indexOf(l), tally = {}; for (const [id] of l[2]) for (const t of foeOf(id).types) tally[t] = (tally[t] || 0) + 1;
    const type = +Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0], below = [4, 2, 2].slice(0, [1, 2, 2, 3][Math.min(nth, 3)]);
    for (const b of below) { const lv = Math.max(2, ace - b), at = end.pool.length; for (const p of roadFoes(lv, { type, maxId })) end.pool.push({ p, lv, hp: 0.8, hit: 0.72 }); end.slots.push({ from: [at, end.pool.length], a: 1, b: 1 }); }
    end.gym = below.length; end.count += below.length;
  }
  end.boss = boss.length; { const at = end.pool.length; end.pool.push(...boss); end.slots.push({ team: boss.map((_, k) => at + k), boss: true, two: x.two || (x.kind === "trainer" ? undefined : false), all: x.kind === "static" }); }
  return out.filter(x => x.slots.length);
}
// 每条路上会遇到谁，照游戏：野生按出现率，七成没进化；训练家先随机一种职业，再从同一条路的野生里挑它能带的属性，多半进化过
// 返回 [[宝可梦, 等级], …]，按比例均匀抽出来的一小批
const poolMemo = new Map();
function wildOf(src, l, at) { // → [[宝可梦, 比重], …]
  if (src[0] === "[") return src.slice(1).split(".").map(id => [byId.get(+id), 1]);
  if (src === "~") { const m = new Map(); for (const x of at) if (/^\d/.test(x)) for (const [p, w] of wildOf(x.split(":")[0], l, at)) m.set(p, (m.get(p) || 0) + w); return [...m]; }
  return WHERE.lists[+src].split(",").map(x => { const [, id, w, on, off, sea] = x.match(/^(\d+):(\d+)([A-Z]*)(?:-([A-Z]+))?(?:~(\d+))?$/); return [byId.get(+id), Math.max(1, +w) * (on ? (on.includes("N") ? 0.35 : 0.1) : off === "N" ? 0.65 : off === "D" ? 0.35 : sea ? sea.length / 4 : 1)]; });
}
function routeFoes(l, at, nth, lo, hi, wild, maxId, n = 14) {
  const [src = "~", cls = ""] = (at[nth] || "").split(":"), key = [l[0], l[3], nth, wild].join("|"); if (poolMemo.has(key)) return poolMemo.get(key);
  let base = wildOf(src || "~", l, at); const mid = Math.round((lo + hi) / 2); if (!base.length) base = roadFoes(mid, { wild, maxId }).map(p => [p, 1]);
  if (!wild && cls !== "") { // 训练家：每种职业机会一样，手上没有能带的就不出场
    const sum = new Map(); for (const c of ROAD_CLASS[+cls].split(" ")) {
      const k = +c.match(/\d+$/)[0], w = c.replace(/\d+$/, ""), own = w[0] === "#" ? CREW[w.slice(1)].map(id => [byId.get(id), 1]) : w === "*" ? base : base.filter(([p]) => [...w].some(x => p.types.includes(x.charCodeAt(0) - 97))), all = own.reduce((a, x) => a + x[1], 0);
      for (const [p, x] of own) sum.set(p, (sum.get(p) || 0) + k * x / all);
    }
    if (sum.size) base = [...sum];
  }
  const rows = []; for (const [p, w] of base) {
    const line = [p]; for (let q; line.length < 3 && (q = line[line.length - 1].next.find(q => q.id <= maxId && (q.item ? !wild && mid >= 40 : q.minLv <= mid)));) line.push(q);
    const odds = wild ? [70, 25, 5] : mid >= 40 ? [[1], [25, 70], [5, 25, 70]][line.length - 1] : line.map((_, k) => k === line.length - 1 ? (line.length > 1 ? 75 : 100) : k ? 0 : 25), all = line.reduce((a, _, k) => a + odds[k], 0);
    let up = 0; for (let q = byId.get(p.from); q && q.rate !== undefined; q = byId.get(q.from)) up += 2; // 野外直接碰到的进化型，每进化一次高 2 级
    line.forEach((q, k) => { if (odds[k]) rows.push([q, w * odds[k] / all, up]); });
  }
  const all = rows.reduce((a, x) => a + x[1], 0), out = []; let k = 0, acc = 0;
  for (const [p, w, up] of rows) { acc += w; while (k < n && (k + 0.5) / n * all <= acc) { const f = k * 0.618 % 1; out.push([p, Math.min(100, lo + up + Math.floor(f * (hi - lo + 1)) + (wild ? 0 : k % 2))]); k++; } }
  poolMemo.set(key, out); return out;
}
function roadRun(seg, k) {
  if (seg.seq[k]) return seg.seq[k];
  const r = rng(k * 104729 + 71), out = [];
  for (const { team, from, a, b, two, all, gate } of seg.slots) { // 一项是一场：对手有哪几只、是不是双打（训练家带两只以上时三成）
    const foes = team || Array.from({ length: a + (b > a ? Math.floor(r() * (b - a + 1)) : 0) }, () => from[0] + Math.floor(r() * (from[1] - from[0])));
    out.push({ foes, two: two ?? (foes.length > 1 && r() < 0.3), all, gate });
  }
  return seg.seq[k] = out;
}
// 联盟：四天王和冠军各是一章，要连着打；输了从第一个重来
const isLeague = l => (ROAD[l[0]] || [])[l[3] - 1] === "L", leagueOf = l => isLeague(l) ? LEADERS.filter(x => x[0] === l[0] && isLeague(x)) : null;
// 打这一场时最多能练到几级（四天王比对手高 3 级，但不超过 95；冠军那里 100）
// 正在打的这一场，以游戏里读到的上限为准（capFix 由面板填）
const capFix = { l: null, lv: 0 };
const capOf = l => { if (l === capFix.l) return capFix.lv; const ace = Math.max(...l[2].map(x => x[1])), all = leagueOf(l); return l[4]?.cap ? l[4].cap : !all ? ace : all.indexOf(l) > 3 ? 100 : Math.min(95, ace + 3); };
// 单挑：能撑几下 ÷ 几下能打倒，取对数。boss=true 时算上馆主加成
function edge(a, la, f, boss) {
  const kill = stat(f.p, f.lv, 0) * (boss && f.hp || 1) / damage(a, la, f.p, f.lv), die = stat(a, la, 0) / (damage(f.p, f.lv, a, la) * (boss && f.hit || 1));
  return Math.log2(die / kill);
}
const duel = (a, la, b, lb) => Math.max(-2.5, Math.min(2.5, edge(a, la, { p: b, lv: lb }) + (stat(a, la, 5) >= stat(b, lb, 5) ? 0.1 : -0.1)));

// 从 pool 里挑最多 6 只
function pickTeam(pool, foes, { oneLegend = true } = {}) {
  const scored = pool.map(m => {
    const v = foes.map(f => duel(m.p, m.lv, f.p, f.lv));
    return { ...m, v, avg: v.reduce((a, b) => a + b, 0) / v.length };
  });
  const ok = (team, m) => !team.some(t => t.p.family === m.p.family) &&
    !(oneLegend && m.p.legend && team.some(t => t.p.legend)) && !(m.p.mg && team.some(t => t.p.mg));
  // 每个对手都有人能打 + 整体强度
  const value = team => foes.reduce((s, _, i) => {
    const top = team.map(t => t.v[i]).sort((a, b) => b - a);
    return s + top[0] + 0.35 * (top[1] ?? -2.5);
  }, 0) / foes.length + 0.5 * team.reduce((s, t) => s + t.avg, 0) / 6;
  let team = [];
  while (team.length < 6) {
    let best = null;
    for (const m of scored) if (!team.includes(m) && ok(team, m)) {
      const s = value([...team, m]);
      if (!best || s > best.s) best = { s, m };
    }
    if (!best) break;
    team.push(best.m);
  }
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (let i = 0; i < team.length; i++) for (const m of scored) {
      if (team.includes(m)) continue;
      const rest = team.filter((_, k) => k !== i);
      if (!ok(rest, m)) continue;
      const t = [...rest, m];
      if (value(t) > value(team) + 1e-9) { team = t; changed = true; break; }
    }
    if (!changed) break;
  }
  return team.length ? { team } : null;
}

// ---------- 队伍评分 ----------
// 固定种子的随机数：同样的队伍每次得到同样的分数，换人前后也能公平比较
function rng(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// 模拟多少局。full：页面上显示的数，两档都一样，所以换档数字不会打架；mid、scan：挑方案时用，慢的那档看得更细
const SIM = { full: 2000, mid: 300, scan: 80 };
const setSim = slow => Object.assign(SIM, slow ? { mid: 1200, scan: 300 } : { mid: 300, scan: 80 });
// 一段路从满血打到底的成功率：游戏每次自动派最合适的上场，剩多少血就带多少血打下一只
const SICK = { "": 0, s: 1, f: 2, z: 3, b: 4, p: 5, c: 6, t: 7 }, SICK_NO = [null, [], [14], [12], [9], [3, 8], [], []];
const canSick = (p, s) => !p.types.some(t => SICK_NO[s].includes(t));
// 对战数据只和“自己这一只几级”有关，算过就留着：队里通常只有一只升了一级，别的不用重来
// 每个单位的血、速度、混乱时打自己多疼、强度系数
const unitOf = u => [Math.floor(stat(u.p, u.lv, 0) * (u.hp || 1)), stat(u.p, u.lv, 5), Math.floor((2 * u.lv / 5 + 2) * 40 * stat(u.p, u.lv, 1) / stat(u.p, u.lv, 2) / 50 + 2), u.hit || 1];
const least = (x, f) => Math.round(Math.max(1, Math.floor(x * 0.85)) * f), castOf = u => MOVES[u.p.n].cast.filter(m => m.lv <= u.lv).reverse();
// D 打中时的伤害、AC 命中、PH 物理、FX/FP 附带状态、TV 双打时挑目标用、LO 最少打多少；A 开头是更准的另一招
const F64 = ["D", "AC", "AD", "AA", "FP", "TV", "LO", "LA"], U8 = ["PH", "AP", "FX", "HOT"], ROW = [["IN", Float64Array], ["OUT", Float64Array], ["VAL", Float64Array], ["WK", Uint8Array]];
function rowOf(seg, m) { // 自己这一只对这一段里每个可能的对手：前一半是自己打对手，后一半是对手打自己
  const key = m.p.u * 101 + m.lv, all = seg.rows ||= new Map(); let o = all.get(key); if (o) return o;
  if (all.size > 4000) all.clear();
  const P = seg.pool.length, me = unitOf(m), foe = seg.units ||= seg.pool.map(unitOf), kinds = seg.kinds ||= seg.pool.map(castOf), mine = castOf(m); o = { me, CAST: new Array(2 * P) };
  for (const n of F64) o[n] = new Float64Array(2 * P); for (const n of U8) o[n] = new Uint8Array(2 * P); for (const [n, T] of ROW) o[n] = new T(P);
  for (let j = 0; j < P; j++) for (const k of [j, P + j]) {
    const out = k === j, b = seg.pool[j], x = out ? m : b, y = out ? b : m, f = out ? me[3] : foe[j][3], h = bestHit(x.p, x.lv, y.p, y.lv);
    o.D[k] = h.d; o.AC[k] = h.ac; o.PH[k] = h.ph ? 1 : 0; o.TV[k] = h.pw * h.e; o.HOT[k] = h.t === 9 ? 1 : 0; o.LO[k] = least(h.d, f); if (h.alt) { o.AD[k] = h.alt.d; o.AA[k] = h.alt.ac; o.AP[k] = h.alt.ph ? 1 : 0; o.LA[k] = least(h.alt.d, f); }
    if (h.fx && (h.fx[0] === "t" || canSick(y.p, SICK[h.fx[0]]))) { o.FX[k] = SICK[h.fx[0]]; o.FP[k] = h.fx[1]; }
    const c = (out ? mine : kinds[j]).filter(m => eff(m.t, y.p.types)).map(m => [SICK[m.fx[0]], m.fx[1]]).filter(m => canSick(y.p, m[0])); o.CAST[k] = c.length ? c : null;
    const turns = Math.max(1, (out ? foe[j][0] : me[0]) / (Math.max(1, Math.floor(h.d * 0.925)) * h.ac)); if (out) o.OUT[j] = turns; else { o.IN[j] = turns; o.WK[j] = h.e >= 4 ? 2 : h.e >= 2 ? 1 : 0; }
  }
  // 游戏派谁上场：看“它打倒我要几下 ÷ 我打倒它要几下”，不管现在剩多少血；已经在场上的略占便宜，免得换来换去
  for (let j = 0; j < P; j++) o.VAL[j] = Math.log2(o.IN[j] / o.OUT[j]);
  all.set(key, o); return o;
}
// lost：顺便记输的那几次各打倒了几只（只记前 lost.cap 局）。need：只想知道成功率到没到这么多，一旦不可能到就停，这时返回 -1；到得了的话照常算完
function segRate(team, seg, n, lost = null, need = 0) {
  // 0…T-1 是自己，T 以后是对手
  const T = team.length, P = seg.pool.length, TP = T * P, rows = team.map(m => rowOf(seg, m)), units = [...rows.map(o => o.me), ...seg.units], U = [...team, ...seg.pool];
  const HP = Float64Array.from(units, u => u[0]), SPE = Float64Array.from(units, u => u[1]), SELF = Float64Array.from(units, u => u[2]), KK = Float64Array.from(units, u => u[3]);
  const pack = (name, A, two) => { const a = new A(two ? 2 * TP : TP); rows.forEach((o, i) => { if (two) { a.set(o[name].subarray(0, P), i * P); a.set(o[name].subarray(P), TP + i * P); } else a.set(o[name], i * P); }); return a; };
  const [D, AC, AD, AA, FP, TV, LO, LA] = F64.map(x => pack(x, Float64Array, true)), [PH, AP, FX, HOT] = U8.map(x => pack(x, Uint8Array, true)), [IN, OUT, VAL, WK] = ROW.map(([x, A]) => pack(x, A, false));
  const CAST = new Array(2 * TP); rows.forEach((o, i) => { for (let j = 0; j < P; j++) { CAST[i * P + j] = o.CAST[j]; CAST[TP + i * P + j] = o.CAST[P + j]; } });
  // 场上每个单位：编号、血、状态、剩余回合、已过回合、混乱、同一场里中过几次、上一下是不是没打中。前 T 个是自己，后面是这一场的对手
  const M = T + 16, id = new Int32Array(M), hp = new Float64Array(M), st = new Uint8Array(M), nn = new Uint8Array(M), bit = new Uint8Array(M), cf = new Uint8Array(M), tr = new Uint8Array(M), ms = new Uint8Array(M), act = new Int32Array(16), key = new Float64Array(16), mine = new Int32Array(8), on = new Int32Array(8), was = new Int32Array(8), sc = new Float64Array(8);
  let r, wins = 0, done = 0, F = 0, a = 0, b = 0, own = 1, front = 1;
  const sick = (d, s, k) => {
    if (s === 7) { s = [4, 3, 2][Math.floor(r() * 3)]; if (!canSick(U[id[d]].p, s)) return; }
    if (s === 6) { if (r() < k && !cf[d]) cf[d] = 2 + Math.floor(r() * 4); return; }
    const again = s < 4; if (st[d] || r() >= k * (again ? Math.max(0.25, Math.pow(0.6, tr[d])) : 1)) return;
    st[d] = s; nn[d] = s === 1 ? 1 + Math.floor(r() * 3) : 0; bit[d] = 0; if (again) tr[d]++; // 睡眠、冰冻、麻痹在同一场里越来越难中第二次
  };
  const mod = (u, d, ph) => (st[u] === (ph ? 4 : 5) ? 0.75 : 1) / (st[d] === (ph ? 1 : 2) ? 0.75 : 1);
  const hit = (u, d) => {
    let skip = false; const s = st[u];
    if (s) { if (s === 1) { if (nn[u] > 0) { nn[u]--; skip = true; } else st[u] = 0; } else if (s === 2) { if (r() >= 0.2) skip = true; else st[u] = 0; } else if (s === 3) { bit[u]++; if (r() < 0.25) skip = true; } }
    if (!skip && cf[u] && --cf[u] > 0 && r() < 0.33) { hp[u] -= SELF[id[u]]; skip = true; }
    if (!skip) {
      const k = u < T ? u * P + id[d] - T : TP + d * P + id[u] - T, f = KK[id[u]], ill = st[u] || st[d], left = hp[d]; let v = D[k], ac = AC[k], other = false, m = null, lo = LO[k], lo2 = LA[k], v2 = AD[k];
      if (ill) { v *= mod(u, d, PH[k]); lo = least(v, f); if (v2) { v2 *= mod(u, d, AP[k]); lo2 = least(v2, f); } }
      const end = lo >= left; if (v2 && lo2 >= left) { v = v2; ac = AA[k]; other = true; } // 稳能打倒就用更准的
      const c = CAST[k]; if (c && !end && !other) for (let q = 0; q < c.length; q++) if (c[q][0] === 6 ? !cf[d] : !st[d]) { m = c[q]; break; }
      if (m && r() < 0.3) sick(d, m[0], m[1]); // 打不倒时三成机会改用状态招式
      else if (!ms[u] && r() > ac) ms[u] = 1; // 没打中；不会连着两下都打不中
      else { ms[u] = 0; hp[d] -= Math.max(1, Math.round(Math.max(1, Math.floor(v * (0.85 + 0.15 * r()) * (r() < 1 / 24 ? 1.5 : 1))) * f)); if (hp[d] > 0 && !other) { if (st[d] === 2 && HOT[k]) st[d] = 0; if (FX[k]) sick(d, FX[k], FP[k]); } }
    }
    if (st[u] && hp[u] > 0) { if (st[u] >= 4) { hp[u] -= Math.max(1, Math.floor(HP[id[u]] / 8)); if (++bit[u] >= 5) st[u] = 0; } else if (st[u] === 3 && bit[u] >= 3) st[u] = 0; }
  };
  // 有人倒下（或刚开打）就重新排：对手按顺序补上，自己挑最合适的
  const field = fresh => {
    const old = fresh ? 0 : a; for (let i = 0; i < old; i++) was[i] = mine[i];
    b = 0; for (let f = 0; f < F && b < front; f++) if (hp[T + f] > 0) on[b++] = T + f; a = 0; if (!b) return;
    for (let i = 0; i < T; i++) if (hp[i] > 0) {
      let v; if (b === 1) v = VAL[i * P + id[on[0]] - T] || 0; else { let sum = 0, top = 0, w = 0; for (let e = 0; e < b; e++) { const k = i * P + id[on[e]] - T; sum += 1 / IN[k]; top = Math.max(top, 1 / OUT[k]); w = Math.max(w, WK[k]); } v = Math.log2(top / sum) - (w === 2 ? 1.5 : w ? 0.5 : 0); }
      for (let q = 0; q < old; q++) if (was[q] === i) v += 0.1;
      let k = a < own ? a++ : v > sc[own - 1] ? own - 1 : -1; if (k < 0) continue; while (k > 0 && sc[k - 1] < v) { sc[k] = sc[k - 1]; mine[k] = mine[k - 1]; k--; } sc[k] = v; mine[k] = i;
    }
    for (let q = 0; q < old; q++) { let k = 0; while (k < a && mine[k] !== was[q]) k++; if (k === a) cf[was[q]] = 0; } // 换下去就不混乱了
  };
  const has = (list, len, u) => { for (let k = 0; k < len; k++) if (list[k] === u) return true; return false; };
  for (let q = 0; q < n; q++) {
    if (q === 60 && n < 1000 || q === 300) { if (!wins || wins === q) break; } // 一边倒的不用打满
    if (need && (wins + n - q) / n < need && wins) return -1; // 剩下全赢也不够
    r = rng(q * 7919 + 17); const run = roadRun(seg, q); let got = 0, alive = T, all = 0; done++;
    for (let i = 0; i < T; i++) { id[i] = i; hp[i] = HP[i]; st[i] = nn[i] = bit[i] = ms[i] = 0; }
    for (let g = 0; g < run.length; g++) {
      const { foes, two } = run[g]; F = foes.length; all += F; own = run[g].all ? 6 : two ? 2 : 1; front = two ? 2 : 1;
      for (let i = 0; i < T; i++) cf[i] = tr[i] = 0; for (let f = 0; f < F; f++) { const u = T + f; id[u] = T + foes[f]; hp[u] = HP[id[u]]; st[u] = nn[u] = bit[u] = cf[u] = tr[u] = ms[u] = 0; }
      let left = F, turn = 0; field(true);
      while (left && alive && turn++ < 200) {
        const c = a + b; if (c === 2) { const x = SPE[id[mine[0]]] * (st[mine[0]] === 3 ? 0.25 : 1), y = SPE[id[on[0]]] * (st[on[0]] === 3 ? 0.25 : 1), me = x > y || x === y && r() < 0.5; act[0] = me ? mine[0] : on[0]; act[1] = me ? on[0] : mine[0]; }
        else for (let e = 0; e < c; e++) { const u = e < a ? mine[e] : on[e - a], z = SPE[id[u]] * (st[u] === 3 ? 0.25 : 1) + r() * 0.5; let k = e; while (k > 0 && key[k - 1] < z) { key[k] = key[k - 1]; act[k] = act[k - 1]; k--; } key[k] = z; act[k] = u; }
        for (let k = 0; k < c && left && alive; k++) {
          const u = act[k], foe = u >= T; if (hp[u] <= 0 || !(foe ? has(on, b, u) : has(mine, a, u))) continue;
          let d; if (foe) d = a === 1 ? mine[0] : mine[Math.floor(r() * a)]; else { d = on[0]; if (b > 1) { let best = -1; for (let e = 0; e < b; e++) { const v = TV[u * P + id[on[e]] - T] / hp[on[e]] * (0.95 + 0.1 * r()); if (v > best) { best = v; d = on[e]; } } } }
          hit(u, d); let down = false; if (hp[d] <= 0) { down = true; if (foe) alive--; else { left--; got++; } } if (hp[u] <= 0) { down = true; if (foe) { left--; got++; } else alive--; }
          if (down) field(false);
        }
      }
      if (left && run[g].gate) { got += left; if (!alive) { alive = T; for (let i = 0; i < T; i++) { hp[i] = HP[i]; st[i] = nn[i] = bit[i] = ms[i] = 0; } } continue; }
      if (left) { all = Infinity; break; }
    }
    if (got === all) wins++; else if (lost && q < (lost.cap || Infinity)) { lost.n++; lost.kos += got; }
  }
  return wins / done;
}
// 每一段的成功率。自己填的对手没有路，只有一段
const segsFor = foes => foes.segs || [{ pool: foes, slots: [{ team: foes.map((_, k) => k), boss: true, two: false }], count: 0, boss: foes.length, seq: [] }];
// 通关率：整章每一段都要撑住（回血点之间不回血），最后一段后面就是守关战
function winRate(team, foes, n = SIM.full) {
  if (!team.length) return 0;
  const t = [...team].sort((a, b) => a.p.id - b.p.id || a.lv - b.lv), key = foes.memo && n + "|" + t.map(m => keyOf(m.p) + "." + m.lv).join(); let v = key && foes.memo.get(key);
  if (v === undefined || v === null || v === "") {
    v = 1; const segs = segsFor(foes); for (let k = segs.length - 1; k >= 0 && v > 0.004; k--) v *= segRate(t, segs[k], n); // 最后一段最难，先算它
    v = Math.round(v * 100); if (key) { if (foes.memo.size > 2e5) foes.memo.clear(); foes.memo.set(key, v); }
  }
  return v;
}
// 通关率到没到 want。和 winRate(…) >= want 的答案一样，只是明显到不了的不打满
function reaches(team, foes, n, want) {
  if (want > 100 || !team.length) return false; if (want <= 0) return true;
  const t = [...team].sort((a, b) => a.p.id - b.p.id || a.lv - b.lv), id = t.map(m => keyOf(m.p) + "." + m.lv).join(), key = foes.memo && n + "|" + id, no = key && "<" + want + "|" + key; if (key) { const v = foes.memo.get(key); if (v !== undefined) return v >= want; if (foes.memo.has(no)) return false; }
  const goal = (want - 0.5 - 1e-9) / 100, segs = segsFor(foes); let v = 1; const fail = () => { if (key) foes.memo.set(no, 1); return false; };
  for (let k = segs.length - 1; k >= 0; k--) { const x = segRate(t, segs[k], n, null, goal / v); if (x < 0) return fail(); v *= x; if (v < goal) return fail(); }
  v = Math.round(v * 100); if (key) foes.memo.set(key, v); return v >= want;
}
const segRates = (team, foes) => { const t = [...team].sort((a, b) => a.p.id - b.p.id || a.lv - b.lv); return segsFor(foes).map(s => ({ ...s, rate: Math.round(segRate(t, s, SIM.full) * 100) })); };
const grade = n => n >= 90 ? "S" : n >= 75 ? "A" : n >= 55 ? "B" : n >= 35 ? "C" : "D";
const toneOf = n => n >= 75 ? "good" : n >= 45 ? "mid" : "bad";
// 单只对这组对手的实力分 0–100：平均表现占六成，最拿手的一场占四成
function memberScore(m, foes) {
  const v = foes.map(f => duel(m.p, m.lv, f.p, f.lv));
  const avg = v.reduce((a, b) => a + b, 0) / v.length;
  return { score: Math.round(Math.max(0, Math.min(100, 50 + 20 * (0.6 * avg + 0.4 * Math.max(...v))))), beats: v.filter(x => x > 0).length };
}
const teamOk = (team, oneLegend) => new Set(team.map(m => m.p.family)).size === team.length && !(oneLegend && team.filter(m => m.p.legend).length > 1) && !twoMega(team, m => m.p);

// 每步换提升最大的一处，直到提升不明显。候选的 lv 是上场等级
function improve(team, cand, foes, { oneLegend = true, steps = 3, minGain = 4, must = [] } = {}) {
  const plan = [], pts = m => memberScore(m, foes).score / 50;
  let cur = team, rate = winRate(cur, foes, SIM.mid);
  while (plan.length < steps && rate < 95) {
    let best = null;
    cur.forEach((m, i) => must.includes((m.src || m.p).id) || cand.forEach(c => {
      if (cur.some(x => x.p.id === c.p.id)) return;
      const t = cur.map((x, k) => k === i ? c : x);
      if (!teamOk(t, oneLegend)) return;
      const s = winRate(t, foes, SIM.scan) + pts(c) - pts(m);
      if (!best || s > best.s) best = { s, t, out: m.src || m.p, in: c, i };
    }));
    if (!best) break;
    const r = winRate(best.t, foes, SIM.mid);
    if (r - rate < minGain) break;
    plan.push({ ...best, from: rate, rate: r });
    cur = best.t; rate = r;
  }
  return { team: cur, rate, plan };
}
// p 和编号 id 那只是不是一回事：同一种、由它进化来的，或者练上去只会变成它（鲤鱼王 → 暴鲤龙）。伊布这种能变好几样的，只认指定的那一样
const isFrom = (p, id) => { for (let x = byId.get(p.id); x; x = byId.get(x.from)) if (x.id === id) return true; return false; };
const tied = (p, id) => isFrom(p, id) || finals(p).every(f => isFrom(f, id));
// 把指定要用的 must 放进队里（换下同家族的、多出来的传说，或者 worth 最低的），空位再用 worth 最高的补满。fill=false 就不补
function seatTeam(t, pool, must, worth, oneLegend = true, fill = true) {
  const of = m => m.src || m.p, clash = (a, b) => of(a).family === of(b).family || oneLegend && of(a).legend && of(b).legend || of(a).mg && of(b).mg; let out = [...t];
  for (const id of must) {
    const c = pool.find(m => of(m).id === id); if (!c || out.some(m => of(m).id === id)) continue;
    const free = out.filter(m => !must.includes(of(m).id)), hit = free.filter(m => clash(m, c)), drop = hit.length || out.length < 6 ? hit : free.length ? [free.reduce((a, b) => worth(b) < worth(a) ? b : a)] : [];
    out = [...out.filter(m => !drop.includes(m)), c].slice(0, 6);
  }
  if (fill) for (const c of [...pool].sort((a, b) => worth(b) - worth(a))) if (out.length < 6 && !out.some(m => m === c || clash(m, c))) out.push(c);
  return out;
}
// 从盒子里挑队：几个起点各自改进，取通关率最高的
// must：一定要用上的几只；fix：有没有指定用谁、不用谁（这时现在的队伍可能缺人，先补满再比）
function recommend(pool, foes, { oneLegend = true, current = [], must = [], fix = false } = {}) {
  const cand = pool.map(m => ({ ...m, q: memberScore(m, foes).score })).sort((a, b) => b.q - a.q).slice(0, 25);
  const worth = m => memberScore(m, foes).score, first = pickTeam(pool, foes, { oneLegend })?.team, starts = [first && must.length ? seatTeam(first, pool, must, worth, oneLegend) : first];
  const done = starts.filter(Boolean).flatMap(t => {
    return [improve(t, cand, foes, { oneLegend, steps: 6, minGain: 1, must })];
  });
  const best = done.sort((a, b) => b.rate - a.rate)[0] || null;
  // 能少换就少换：从现在的队伍出发，提升不到 3% 的不换；结果差不多就用它
  let mine = current.map(id => pool.find(m => (m.src || m.p).id === id)).filter(Boolean); if (fix && current.length === 6) mine = seatTeam(mine, pool, must, worth, oneLegend);
  if (best && mine.length === 6 && teamOk(mine, oneLegend)) {
    const r = improve(mine, cand, foes, { oneLegend, steps: 6, minGain: 3, must });
    if (r.rate >= best.rate - 3) return r;
  }
  return best;
}

// 长期阵容：六只合起来，在全部地区的守关战里都有人能打（后期的仗更重要）
function longTeam(pool, scoreOf, { oneLegend = true, leaders = LEADERS, must = [] } = {}) {
  const cand = [...pool].sort((a, b) => scoreOf(b.src) - scoreOf(a.src)).filter((m, i) => i < 40 || must.includes(m.src.id)).map(m => {
    const best = finals(m.src).map(f => ({ f, v: lineAvg(f, leaders).avg })).reduce((a, b) => b.v > a.v ? b : a).f; // 和长期分一样，按养成以后算
    return { m, v: leaders.map(l => { const foes = foesOf(l), lv = Math.max(...foes.map(f => f.lv)); return memberScore({ p: best, lv }, foes).score * lv; }) };
  });
  // 单只分数的加成按守关战总量缩放，只看一个地区时不会喧宾夺主
  const sum = a => a.reduce((s, l) => s + Math.max(...l[2].map(x => x[1])), 0), bonus = 25 * sum(leaders) / sum(LEADERS);
  const value = t => leaders.reduce((s, _, k) => { const x = t.map(c => c.v[k]).sort((a, b) => b - a); return s + x[0] + 0.6 * (x[1] || 0) + 0.4 * (x[2] || 0) + 0.2 * (x[3] || 0); }, 0) + t.reduce((s, c) => s + bonus * scoreOf(c.m.src), 0);
  const ok = (t, c) => !t.some(x => x.m.src.family === c.m.src.family) && !(oneLegend && c.m.src.legend && t.some(x => x.m.src.legend)) && !(c.m.src.mg && t.some(x => x.m.src.mg));
  const team = cand.filter(c => must.includes(c.m.src.id));
  while (team.length < 6) {
    let best = null;
    for (const c of cand) if (!team.includes(c) && ok(team, c)) { const s = value([...team, c]); if (!best || s > best.s) best = { s, c }; }
    if (!best) break;
    team.push(best.c);
  }
  return team.map(c => c.m);
}
// 打通一个地区：从几套候选出发，把剩下的每一场都模拟一遍，逐个换人直到没有提升
function conquerTeam(pool, leaders, scoreOf, longScore, { oneLegend = true, current = [], must = [], fix = false } = {}) {
  const fights = leaders.map(l => { const foes = foesOf(l); return { foes, cap: capOf(l) }; });
  const memo = new Map();
  const at = (m, cap) => ({ p: stageAt(m.src, cap), lv: cap });
  // 每只以后用不用得上，也占一份：高分换成低分的，通关率要多出不少才划算，免得为几个百分点去养过渡用的
  const keep = t => 0.7 * t.reduce((a, m) => a + (scoreOf(m.src) + longScore(m.src)) / 2, 0) / t.length;
  // 平均通关率，再看最难的一场，免得卡在某一关
  // need：至少要到这个数才有用。剩下几场就算全赢也到不了，就不用打了，答案和打完一样
  const lost = fights.map(() => 0), order = fights.map((_, k) => k); // 平时输得多的先打，早点看出不行
  const rate = (t, need = -Infinity) => {
    const key = t.map(m => m.src.id).sort((a, b) => a - b).join(), old = memo.get(key);
    if (old && (old.done || old.v < need)) return old.v; // 没打完的，记的是最多能到多少
    const team = [...t].sort((a, b) => a.src.id - b.src.id), n = fights.length, k0 = keep(t); let sum = 0, low = 100, v = Infinity, q = 0;
    for (order.sort((a, b) => lost[b] - lost[a]); q < n && v >= need; q++) {
      const f = fights[order[q]], x = winRate(team.map(m => at(m, f.cap)), f.foes, SIM.scan); lost[order[q]] = 0.9 * lost[order[q]] + 100 - x;
      sum += x; low = Math.min(low, x); v = (sum + 100 * (n - 1 - q)) / n + 0.5 * low + k0;
    }
    memo.set(key, { v, done: q === n }); return v;
  };
  const ok = t => new Set(t.map(m => m.src.family)).size === t.length && !(oneLegend && t.filter(m => m.src.legend).length > 1) && !twoMega(t, m => m.src);
  let mine = current.map(id => pool.find(m => m.src.id === id)).filter(Boolean); if (fix && current.length === 6) mine = seatTeam(mine, pool, must, m => scoreOf(m.src), oneLegend);
  const starts = [longTeam(pool, scoreOf, { oneLegend, leaders, must }), longTeam(pool, longScore, { oneLegend, must })];
  const cand = [...pool].sort((a, b) => scoreOf(b.src) - scoreOf(a.src)).slice(0, 24);
  const climb = (team, gain) => {
    let s = rate(team);
    for (let step = 0; step < 6; step++) {
      let best = null;
      team.forEach((o, i) => must.includes(o.src.id) || cand.forEach(c => {
        if (team.includes(c)) return;
        const t = team.map((m, k) => k === i ? c : m); if (!ok(t)) return;
        const v = rate(t, best ? best.v : s + gain); if (v >= s + gain && (!best || v > best.v)) best = { v, t };
      }));
      if (!best) break;
      team = best.t; s = best.v;
    }
    return { team, s };
  };
  // 决赛：几套候选都认真打一遍
  const real = t => { const r = tour(t.map(m => m.src), leaders).map(x => x.rate); return r.reduce((a, b) => a + b, 0) / r.length + 0.5 * Math.min(...r) + keep(t); };
  const top = [...starts, ...starts.map(t => climb(t, 1).team)].map(team => ({ team, s: real(team) })).sort((a, b) => b.s - a.s)[0];
  if (mine.length === 6 && ok(mine)) { const team = climb(mine, 4).team, v = [team, mine].map(t => ({ t, s: real(t) })).sort((a, b) => b.s - a.s)[0]; if (v.s >= top.s - 4) return v.t; } // 差不多就少换人
  return top.team;
}
// 兼顾：通关率不明显下降的前提下，尽量只用长期分高的
function balancedTeam(pool, foes, scoreOf, opt) {
  const best = recommend(pool, foes, opt);
  for (const min of [85, 75, 65, 55, 45]) {
    const part = pool.filter(m => scoreOf(m.src) >= min || opt.must?.includes(m.src.id));
    if (new Set(part.map(m => m.src.family)).size < Math.min(6, new Set(pool.map(m => m.src.family)).size)) continue;
    const r = recommend(part, foes, opt);
    if (r && r.team.length >= best.team.length && r.rate >= best.rate - 10) return r;
  }
  return best;
}

// 一支队伍的成绩单。整个插件只有这一处给队伍打分，“现在的阵容”和“调整后”都用它，所以数字一定对得上
// now：现在的等级打这一章；full：都练满再打；trip / avg / min：这个地区剩下每一场、平均、最难的一场；long：平均长期分
function gradeTeam(ms, foes, cap, leaders, runs) {
  const now = winRate(ms.map(m => ({ p: m.p, lv: m.lv })), foes, runs), full = ms.every(m => m.lv >= cap && stageAt(m.p, cap) === m.p) ? now : Math.max(now, winRate(ms.map(m => atFull(m.p, m.lv, cap)), foes, runs));
  const trip = tour(ms.map(m => m.p), leaders).map((x, k) => foesOf(leaders[k]) === foes ? { ...x, rate: full } : x), avg = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
  const hard = trip.length ? trip.reduce((a, b) => b.rate < a.rate ? b : a) : null;
  return { now, full, trip, avg: trip.length ? avg(trip.map(x => x.rate)) : null, min: hard && hard.rate, hard, long: avg(ms.map(m => longRow(m.p)[0])) };
}
// 长期分那一行：是 Mega、或者打算给它用超级石的，用 Mega 的分
const longRow = p => p.mg ? MEGA_LONG[p.mg] : LONG[p.id];
// 每种“看重”盯着哪一项（main），哪几项不许比现在差（keep）。页面上的说明和计算都从这里来
const AIMS = {
  now: { main: "now", keep: [] },
  region: { main: "avg", keep: ["full"] },
  mix: { main: "now", keep: ["full", "avg", "long"] },
  long: { main: "long", keep: [] }
};
const SLACK = 2; // 掉这么多以内算没变差，模拟本来就有一两个百分点的起伏
const fallOf = (a, b, keys) => keys.reduce((n, k) => n + (a[k] === null || b[k] === null ? 0 : Math.max(0, a[k] - b[k] - SLACK)), 0);
// 看重的那一项不许为了别的让步。长期分是定数，一分都不让；通关率留 1 个百分点给模拟起伏
const lostMain = (a, b, key) => a[key] !== null && b[key] !== null && a[key] - b[key] > (key === "long" ? 0 : 1);
// 不在盒子里、但很适合打这些对手的宝可梦
function wishlist(owned, foes, lv, maxGen, n = 6) {
  const fam = new Set([...owned].map(id => byId.get(id).family));
  const seen = new Set();
  return DEX.filter(p => !p.legend && p.gen <= maxGen && p.minLv <= lv && !fam.has(p.family))
    .map(p => ({ p, s: foes.reduce((a, f) => a + duel(p, lv, f.p, f.lv), 0) / foes.length }))
    .sort((a, b) => b.s - a.s)
    .filter(x => !seen.has(x.p.family) && seen.add(x.p.family)).slice(0, n);
}

// 图片编号 → 图鉴编号（特殊形态和 Mega 归到原本的宝可梦）
const MEGA = new Set([3,6,9,15,18,65,80,94,115,127,130,142,150,181,208,212,214,229,248,254,257,260,282,302,303,306,308,310,319,323,334,354,359,362,373,376,380,381,384,428,445,448,460,475,531,719]);
function baseId(n) {
  n = +n;
  if (byId.has(n)) return n;
  const s = String(n);
  if (s.length === 5 && s[0] === "7" && MEGA.has(+s.slice(1, 4))) return +s.slice(1, 4);
  const b = Math.floor(n / 100);
  return n >= 10000 && byId.has(b) ? b : null;
}

// 章节标题 → 地区和对手
const REGION_NAMES = { 关都: "关都|關都|Kanto", 城都: "城都|Johto", 丰缘: "丰缘|豐緣|Hoenn", 神奥: "神奥|神奧|Sinnoh", 合众: "合众|合眾|Unova", 卡洛斯: "卡洛斯|Kalos" };
const CHAPTERS = { 关都: 14, 城都: 17, 丰缘: 17, 神奥: 18, 合众: 18, 卡洛斯: 18 };
function parseChapter(title) {
  const region = Object.keys(REGION_NAMES).find(r => new RegExp(REGION_NAMES[r]).test(title));
  const m = title.match(/第\s*(\d+)\s*章/) || title.match(/Chapter\s*(\d+)/i);
  if (!region || !m) return null;
  let n = +m[1];
  if (n > CHAPTERS[region]) for (const r of Object.keys(CHAPTERS)) { if (r === region) break; n -= CHAPTERS[r]; }
  const list = LEADERS.filter(l => l[0] === region);
  const i = list.findIndex(l => l[3] === n);
  return { region, chapter: n, leader: i };
}

// 在等级上限内能进化到的最强形态
function stageAt(p, cap) {
  const next = p.next.filter(q => q.minLv <= cap && !q.item && mateOk(q)).map(q => stageAt(q, cap));
  return [p, ...next].reduce((a, b) => b.bst > a.bst ? b : a);
}
// 挂机时一路练上去：升过级、到了进化等级的，就按进化以后算（回来时游戏会提示进化）。要晚上、下雨之类条件的不一定赶得上，不算
// from 是开始挂机时的等级，没升过级的保持原样。src 一直是原来那只，方便认出是谁
const grown = (p, lv) => { const next = p.next.filter(q => q.minLv <= lv && !q.item && !q.when && mateOk(q)).map(q => grown(q, lv)); return [p, ...next].reduce((a, b) => b.bst > a.bst ? b : a); };
const formOf = m => m.from !== undefined && m.lv > m.from ? grown(m.src, m.lv) : m.src, asFit = t => t.map(m => ({ p: formOf(m), lv: m.lv }));
// 练满是什么样：到等级上限，路上该进化的都进化。已经超过上限的保持原样。所有页面都用它
const atFull = (src, lv, cap) => { const l = Math.max(cap, lv || 0); return { p: stageAt(src, l), src, lv: l }; };
// ---------- 长期培养价值 ----------
// 从 p 一路进化到 f 的路线，按等级取当时能用的形态（交换进化也算）
function pathTo(p, f) { const r = []; for (let x = f; x; x = byId.get(x.from)) { r.unshift(x); if (x.id === p.id) { r[0] = p; break; } } return r; }
const onPath = (path, lv) => path.filter((x, i) => !i || x.minLv <= lv).pop();
// 沿最好的进化路线，对一组守关战的加权平均实力分
function lineAvg(p, leaders) {
  let best = null;
  for (const f of finals(p)) {
    const path = pathTo(p, f);
    let sum = 0, w = 0; // 越往后的仗越重要：按对手等级加权
    for (const l of leaders) {
      const foes = foesOf(l), lv = Math.max(...foes.map(x => x.lv));
      sum += lv * memberScore({ p: onPath(path, lv), lv }, foes).score; w += lv;
    }
    const avg = sum / w;
    if (!best || avg > best.avg) best = { avg, final: f, trade: path.slice(1).some(x => x.trade) };
  }
  return best;
}
// 本地区分：只算这个地区从第 from 场守关战起还没打的，给出超过百分之几的最终形态。排名基准算一次就留着
const aheadCache = new Map();
function aheadScore(p, region, from) {
  const key = `${region}|${from}`;
  let c = aheadCache.get(key);
  if (!c) {
    const leaders = LEADERS.filter(l => l[0] === region).slice(from);
    c = { leaders, by: new Map(), rank: DEX.filter(q => !q.next.length && !q.legend).map(q => lineAvg(q, leaders).avg) };
    aheadCache.set(key, c);
  }
  const id = p.mg ? p.id + "m" + p.mg : p.id; if (!c.by.has(id)) { const v = lineAvg(p, c.leaders).avg; c.by.set(id, Math.round(c.rank.filter(x => x <= v + 1e-9).length / c.rank.length * 100)); }
  return c.by.get(id);
}
// 一支队伍从头打到尾：每一场练到该场等级时的通关率
function tour(srcs, leaders) {
  return leaders.map(l => {
    const foes = foesOf(l), cap = capOf(l);
    const t = srcs.map(p => ({ p: stageAt(p, cap), lv: cap }));
    const rate = winRate(t, foes, SIM.mid);
    return { name: l[1].replace(/^\d+ |^\S+ /, ""), rate };
  });
}
// 每一只为什么在队里：这一章它最拿手谁、少了它差多少、往后哪几场靠它
// 为什么过不了。team：[{p, lv}]，按练满以后的样子。只说算出来的事实，最要紧的在前
// rows：每一段的通关率；foe：最难对付的那一只，best 是对它最拿手的、hit 要打几下、die 能撑几下；scared：被它们的招式克制的
function whyHard(team, foes) {
  const rows = segRates(team, foes), low = rows.reduce((a, b) => b.rate < a.rate ? b : a), end = rows.at(-1), hp = Math.max(...foes.map(f => f.hp || 1)), hurt = Math.max(...foes.map(f => f.hit || 1));
  const vs = foes.map(f => { const t = team.map(m => ({ m, v: edge(m.p, m.lv, f, true) })).sort((a, b) => b.v - a.v)[0], m = t.m; return { f, v: t.v, best: m.p, hit: Math.ceil(stat(f.p, f.lv, 0) * (f.hp || 1) / damage(m.p, m.lv, f.p, f.lv)), die: Math.max(1, Math.round(stat(m.p, m.lv, 0) / (damage(f.p, f.lv, m.p, m.lv) * (f.hit || 1)))) }; }).sort((a, b) => a.v - b.v);
  const scared = team.filter(m => foes.some(f => bestHit(f.p, f.lv, m.p, m.lv).e >= 2)).map(m => m.p);
  return { rows, at: rows.indexOf(low), boss: low === end && low.boss > 0, road: Math.round(rows.slice(0, -1).reduce((a, r) => a * r.rate / 100, 1) * 100), count: low.count, hp, hurt, foe: vs[0], scared };
}
function whyEach(team, srcs, foes, leaders = []) {
  const rate = winRate(team, foes), D = team.map(m => foes.map(f => duel(m.p, m.lv, f.p, f.lv)));
  const later = srcs.map(() => []);
  for (const l of leaders) {
    const fs = foesOf(l), cap = capOf(l);
    const s = srcs.map(p => memberScore({ p: stageAt(p, cap), lv: cap }, fs).score);
    later[s.indexOf(Math.max(...s))].push(l[1].replace(/^\d+ |^\S+ /, ""));
  }
  // 少了谁都会少一个能上场的，所以只看比队里最不要紧的那只多掉多少
  const lose = team.map((_, i) => team.length > 1 ? rate - winRate(team.filter((_, k) => k !== i), foes) : 0), least = Math.min(...lose);
  return team.map((m, i) => ({
    best: foes.filter((_, k) => D[i][k] > 0 && D.every(d => d[k] <= D[i][k])).map(f => f.p.name),
    beats: D[i].filter(x => x > 0).length, drop: lose[i] - least, later: later[i]
  }));
}
const longWord = n => n >= 80 ? "值得长期养" : n >= 50 ? "够用" : "过渡用";

// ---------- 现在怎么变强 ----------
// 把糖果、道具、金币花在一支队伍上，每一步都挑“提升 ÷ 花费”最大的，够稳了就停
// team：[{src, lv, xp}]，xp 是这一级已经攒了百分之几；res：{items, money, badges, region}
function fundXp(need, items, money, badges) { // 凑够 need 经验：先用自己的（少浪费），不够再买最划算的
  const use = {}, buy = {}, ks = Object.keys(CANDY).sort((a, b) => CANDY[b].xp - CANDY[a].xp); let rem = need, pay = 0, cost = 0;
  const own = (k, n) => { use[k] = (use[k] || 0) + n; rem -= n * CANDY[k].xp; cost += 0.3 * n * CANDY[k].price; };
  for (const k of ks) { const n = Math.min(items[k] || 0, Math.floor(rem / CANDY[k].xp)); if (n > 0) own(k, n); }
  if (rem > 0) { const k = [...ks].reverse().find(k => (items[k] || 0) > (use[k] || 0) && CANDY[k].xp >= rem); if (k) own(k, 1); }
  if (rem > 0) {
    // 大的买整数颗，最后用某一种补齐；试每一种补法，取最便宜的（同价取经验多的）
    const shop = ks.filter(k => badges >= CANDY[k].badges); let best = null;
    shop.forEach((last, n) => {
      const b = {}; let left = rem, p = 0;
      shop.slice(0, n + 1).forEach(k => { const c = k === last ? Math.ceil(left / CANDY[k].xp) : Math.floor(left / CANDY[k].xp); if (c > 0) { b[k] = c; left -= c * CANDY[k].xp; p += c * CANDY[k].price; } });
      if (!best || p < best.p || (p === best.p && left < best.left)) best = { b, p, left };
    });
    if (!best) return null;
    for (const k in best.b) { use[k] = (use[k] || 0) + best.b[k]; buy[k] = best.b[k]; } pay = best.p;
    if (pay > money) return null;
  }
  return { use, buy, pay, cost: cost + pay, xp: Object.entries(use).reduce((a, [k, n]) => a + n * CANDY[k].xp, 0) };
}
// 给定每只要练到几级，算出最省的喂法。神奇糖果等级越高越值，所以先用经验糖果和金币；
// 实在不够，才用最少的几颗，而且只用在最费经验的那几级（先喂经验糖果，最后才用它）
function settle(t, goal, items, money, badges, cap) {
  const steps = t.map((m, i) => { const a = []; for (let l = m.lv; l < goal[i]; l++) a.push(needOf(m.src, l) - (l === m.lv ? m.xp : 0)); return a; }), rare = t.map(() => 0);
  for (let r = 0; ; r++) {
    const left = { ...items }, buy = {}, use = t.map(() => ({})); let pay = 0, cost = 40000 * r, ok = true; const got = t.map(() => 0);
    const by = t.map((_, i) => ({ i, need: steps[i].slice(0, steps[i].length - rare[i]).reduce((a, b) => a + b, 0) })).filter(x => x.need > 0).sort((a, b) => b.need - a.need);
    for (const { i, need } of by) {
      const f = fundXp(Math.max(1, Math.ceil(need)), left, money - pay, badges); if (!f) { ok = false; break; }
      for (const k in f.use) { left[k] = (left[k] || 0) - (f.use[k] - (f.buy[k] || 0)); use[i][k] = f.use[k]; }
      for (const k in f.buy) buy[k] = (buy[k] || 0) + f.buy[k];
      pay += f.pay; cost += f.cost; got[i] = f.xp;
    }
    if (ok) {
      const team = t.map((m, i) => { // 和游戏一样：升级扣掉这一级的经验，到上限多的就没了
        let lv = m.lv, xp = m.xp + got[i]; while (lv < cap && xp >= needOf(m.src, lv)) { xp -= needOf(m.src, lv); lv++; }
        const mid = lv; if (rare[i]) { lv = Math.min(cap, lv + rare[i]); xp = 0; use[i][RARE] = rare[i]; }
        return { ...m, lv, mid, xp: lv >= cap ? 0 : xp, use: { ...use[i] }, p: stageAt(m.base, lv) };
      });
      left[RARE] = (left[RARE] || 0) - r; return { team, buy, pay, cost, left };
    }
    if (r >= (items[RARE] || 0)) return null;
    let top = -1; steps.forEach((a, i) => { const k = a.length - rare[i] - 1; if (k >= 0 && (top < 0 || a[k] > steps[top][steps[top].length - rare[top] - 1])) top = i; });
    if (top < 0) return null; rare[top]++;
  }
}
// 进化道具现在能不能在商店买。普通石头和连接线一直有；有的要到了对应地区；50 万的那些要先在冒险里找到第一个
// shop：{open: {道具: 找到过没有}}
const evoOnce = k => EVO_ITEMS[k][1] === 500000 && k !== "link-cable";
function evoOpen(k, regions = [], shop = null) {
  const [, price, region] = EVO_ITEMS[k]; if (!price) return false;
  return evoOnce(k) ? !!shop?.open[k] : !region || regions.includes(region);
}
// lead：先把这些道具进化做了，再花剩下的 [[第几只, 进化成谁]]
function spendOn(team, foes, cap, res, lead = []) {
  // base：已经用道具进化到的形态；起点的等级和经验不变，每一步都从头重新分配糖果
  let t0 = team.map(m => ({ src: m.src, base: m.src, lv: m.lv, xp: (m.xp || 0) / 100 * needOf(m.src, m.lv), evo: [] })), goal = team.map(m => m.lv), evoItems = { ...res.items }, evoPay = 0;
  const evoBuy = {}, fit = a => a.map(m => ({ p: m.p, lv: m.lv }));
  // 战力：对眼前和接下来几场的对手有多占优。通关率到顶以后，靠它继续分出高下
  const rivals = [...foes, ...(res.ahead || [])], memo = new Map(), soft = m => {
    const k = m.p.u * 101 + m.lv; if (!memo.has(k)) { const v = rivals.map(f => edge(m.p, m.lv, f)); memo.set(k, 20 * (0.6 * v.reduce((a, b) => a + b, 0) / v.length + 0.4 * Math.max(...v))); } return memo.get(k);
  };
  const power = f => f.reduce((s, m) => s + soft(m), 0) / f.length, val = f => winRate(f, foes, SIM.scan * 2) + 0.5 * power(f), money = res.money || 0;
  for (const [i, q] of lead) {
    const own = evoItems[q.item] > 0; if (!own) { evoPay += EVO_ITEMS[q.item][1]; evoBuy[q.item] = (evoBuy[q.item] || 0) + 1; } else evoItems = { ...evoItems, [q.item]: evoItems[q.item] - 1 };
    t0 = t0.map((x, k) => k === i ? { ...x, base: q, evo: [...x.evo, q] } : x);
  }
  let now = settle(t0, goal, evoItems, money - evoPay, res.badges, cap), cur = val(fit(now.team));
  for (let step = 0; step < 150 && (res.max || winRate(fit(now.team), foes, SIM.mid) < 97); step++) {
    let best = null;
    const tryIt = (t, g, items, paid, extra, act) => {
      const n = settle(t, g, items, money - paid, res.badges, cap); if (!n) return;
      const up = val(fit(n.team)) - cur, cost = Math.max(200, n.cost - now.cost + extra);
      if (up > (res.max ? 1e-6 : 0.05) && (!best || up / cost > best.r)) best = { r: up / cost, up, n, t, g, items, paid, act };
    };
    t0.forEach((m, i) => {
      const lv = Math.max(goal[i], now.team[i].lv); // 战力是台阶式的，所以也看一次连升几级
      for (const up of new Set([1, 2, 3, 5, 8, cap - lv].filter(n => n > 0 && lv + n <= cap))) tryIt(t0, goal.map((g, k) => k === i ? lv + up : g), evoItems, evoPay, 0);
      for (const q of now.team[i].p.next) if (q.item) {
        const price = EVO_ITEMS[q.item][1], own = evoItems[q.item] > 0;
        if (!own && !(price <= money - evoPay && evoOpen(q.item, res.regions, res.shop))) continue;
        tryIt(t0.map((x, k) => k === i ? { ...x, base: q, evo: [...x.evo, q] } : x), goal, own ? { ...evoItems, [q.item]: evoItems[q.item] - 1 } : evoItems, evoPay + (own ? 0 : price), own ? 0.3 * (price || 1e5) : price, own ? null : q.item);
      }
    });
    if (!best) break;
    if (best.act) evoBuy[best.act] = (evoBuy[best.act] || 0) + 1;
    ({ n: now, t: t0, g: goal, items: evoItems, paid: evoPay } = best); cur += best.up;
  }
  const done = now.team.map(m => ({ ...m, use: { ...m.use, ...m.evo.reduce((o, q) => ({ ...o, [q.item]: (o[q.item] || 0) + 1 }), {}) } }));
  return { team: done, buy: { ...now.buy, ...evoBuy }, money: money - now.pay - evoPay, items: now.left, power: power(fit(done)), spent: now.pay + evoPay };
}
// 一颗神奇糖果在 lv 级顶多少金币的经验糖果（按那时商店里最划算的算）
const rareWorth = (lv, badges, done = 0) => Math.round((xpNeed(lv) - done) * Math.min(...Object.values(CANDY).filter(c => badges >= c.badges).map(c => c.price / c.xp)) / 100) * 100;
// 几套候选队伍（现在的队伍也算一套）各花一遍资源，按看重的目标比。goal(team) 0–100，now 是眼前这一章占的比重
// 换人要有明显好处才换；眼前这一章原来能过的，不会为了长远变得过不去
// fence(team)：不许变差的几项一共掉了多少，掉得多的方案基本选不上
// block(team)：看重的那项变差了，除非没别的可选，否则不要
// arm(队伍)：手上有超级石时，给其中一只用上的各种版本，也一起比
// stay：现在的队伍能不能原样留着（你说了不用其中某只，就不行）
function boostPlan(teams, foes, cap, res, { current = [], goal = null, now = 1, fence = null, stay = true, block = null, arm = null } = {}) {
  const seen = new Set(), key = t => t.map(m => keyOf(m.src)).sort().join(), cur = current.length ? winRate(current.map(m => ({ p: m.src, lv: m.lv })), foes, SIM.mid) : 0;
  const tryOut = (t, lead) => {
    const r = spendOn(t, foes, cap, res, lead), rate = winRate(r.team, foes, SIM.mid), far = goal ? goal(r.team) : 0;
    const swaps = current.length ? t.filter(m => !current.some(x => x.src.id === m.src.id)).length : 0, stone = t.find(m => m.src.mg && !current.includes(m)), floor = Math.min(cur, 95);
    return { ...r, rate, far, start: t, same: t === current, s: now * Math.min(rate, 97) + (goal ? far : 0) - 2 * Math.max(0, floor - rate) - (fence && t !== current ? 4 * fence(r.team) : 0) - (block && t !== current && block(r.team) ? 1000 : 0) - 0.8 * swaps - (swaps ? 2 : 0) + 0.3 * now * r.power + (stone ? 0.1 + memberScore(atFull(stone.src, stone.lv, cap), foes).score / 1000 : 0) - (res.max ? 0 : 3 * r.spent / Math.max(1, res.money || 1)) };
  };
  let top = [...(stay ? [current] : []), ...teams].flatMap(t => arm ? [t, ...arm(t)] : [t]).filter(t => t.length && !seen.has(key(t)) && seen.add(key(t))).map(t => tryOut(t, [])).sort((a, b) => b.s - a.s)[0];
  // 上面是一点点往上加，糖果会先把钱花光。所以再试试先留钱买进化道具，更好才换
  for (let lead = [], n = 0; top && n < 2; n++) {
    let best = null; const paid = lead.reduce((a, [, q]) => a + ((res.items[q.item] || 0) > 0 ? 0 : EVO_ITEMS[q.item][1]), 0);
    top.start.forEach((m, i) => { if (!lead.some(x => x[0] === i)) for (const q of new Set([m.src, stageAt(m.src, top.team[i].lv)].flatMap(p => p.next)))
      if (q.item && !((res.items[q.item] || 0) > 0) && evoOpen(q.item, res.regions, res.shop) && EVO_ITEMS[q.item][1] <= (res.money || 0) - paid && (q.from === m.src.id || stageAt(m.src, m.lv).id === q.from)) {
        const l = [...lead, [i, q]], r = tryOut(top.start, l); if (r.s > top.s + 0.5 && (!best || r.s > best.r.s)) best = { r, l };
      } });
    if (!best) break; top = best.r; lead = best.l;
  }
  return top && { ...top, rate: winRate(top.team, foes) };
}
// 从现在的队伍往目标阵容换，只换其中几只：换下同家族的，或者 worth 最低的。返回 {team, pairs: [[下, 上]]}
function swapSome(cur, target, ins, worth) {
  const same = (a, b) => a.src.id === b.src.id, pairs = []; let team = [...cur];
  const outs = cur.filter(m => !target.some(x => same(x, m))).sort((a, b) => worth(a.src) - worth(b.src));
  for (const m of ins) {
    const out = outs.find(x => x.src.family === m.src.family) || (team.length < 6 ? null : outs[0]) || null;
    if (!out && team.length >= 6) break;
    if (out) { outs.splice(outs.indexOf(out), 1); team = team.map(x => x === out ? m : x); } else team = [...team, m];
    pairs.push([out, m]);
  }
  return { team, pairs };
}
// 只换一部分的各种换法：单换每一只；从等级最高的开始越换越多；从最值得养的开始越换越多
function partSwaps(cur, target, worth, oneLegend = true) {
  const ins = target.filter(m => !cur.some(x => x.src.id === m.src.id)), grow = a => a.map((_, i) => a.slice(0, i + 1));
  return [...ins.map(m => [m]), ...grow([...ins].sort((a, b) => b.lv - a.lv)), ...grow([...ins].sort((a, b) => worth(b.src) - worth(a.src)))]
    .map(x => swapSome(cur, target, x, worth).team).filter(t => new Set(t.map(m => m.src.family)).size === t.length && !(oneLegend && t.filter(m => m.src.legend).length > 1) && !twoMega(t, m => m.src));
}
// 把“一队换一队”拆成一对一对：每次挑作用最大的那一对，方便只采纳前几个
// from / to：[{src, p, lv}]，留下来的那几只用 to 里的状态
// asked(下, 上)：是不是你指定的，是就排最前
function pairSwaps(from, to, worth, asked = () => false) {
  const same = (a, b) => a.src.id === b.src.id, pairs = [];
  let team = from.map(m => to.find(x => same(x, m)) || m), outs = from.filter(m => !to.some(x => same(x, m))), ins = to.filter(m => !from.some(x => same(x, m)));
  while (ins.length) {
    let best = null;
    for (const b of ins) for (const a of outs.length ? outs : [null]) {
      const t = a ? team.map(m => m === a ? b : m) : [...team, b], clash = new Set(t.map(m => m.src.family)).size < t.length, w = worth(t) - (clash ? 50 : 0) + (asked(a, b) ? 1000 : 0);
      if (!best || w > best.w) best = { w, a, b, t };
    }
    pairs.push({ out: best.a, in: best.b, team: best.t }); team = best.t; outs = outs.filter(m => m !== best.a); ins = ins.filter(m => m !== best.b);
  }
  return pairs;
}
// 同一只的不同形态只留一只：先留队伍里的，再留等级高的（免得让你把暴鲤龙换成鲤鱼王再进化一遍）
function oneEach(mons, cap, inTeam) {
  const best = new Map();
  for (const m of mons) {
    const k = stageAt(m.src, cap).id, o = best.get(k), a = inTeam.has(m.src.id), b = o && inTeam.has(o.src.id);
    if (!o || (a !== b ? a : m.lv !== o.lv ? m.lv > o.lv : m.src.bst > o.src.bst)) best.set(k, m);
  }
  return [...best.values()];
}
// ---------- 挂机要多久 ----------
// 路上会遇到谁：好抓的常见种（图鉴到 maxId 为止），按游戏的比例决定进化没有。野生七成没进化；训练家约四分之三进化到该等级的样子
// type：道馆训练家限定属性
const roadMemo = new Map();
function roadFoes(lv, { type = null, wild = false, maxId = 721 } = {}) {
  const key = [lv, type, wild, maxId].join("|");
  if (!roadMemo.has(key)) {
    const kinds = DEX.filter(p => !p.from && !p.legend && p.id <= maxId && p.rate >= (type === null ? 90 : 45)), out = [];
    const line = p => { const a = [p]; for (;;) { const q = a[a.length - 1].next.filter(q => q.id <= maxId && q.minLv <= lv && (!q.item || lv >= 40 && !wild)); if (!q.length) return a; a.push(q.reduce((x, y) => y.bst > x.bst ? y : x)); } };
    kinds.forEach(p => out.push(line(p)));
    const fit = type === null ? out : out.filter(a => a[a.length - 1].types.includes(type));
    // 均匀抽 12 条进化线，再按比例挑阶段
    const n = Math.min(12, fit.length), pick = Array.from({ length: n }, (_, k) => fit[Math.floor((k + 0.5) * fit.length / n)]);
    roadMemo.set(key, pick.map((a, k) => a[Math.max(0, wild ? (k % 20 === 19 ? a.length - 1 : k % 4 === 3 ? Math.min(1, a.length - 1) : 0) : k % 4 === 1 ? a.length - 2 : a.length - 1)]));
  }
  return roadMemo.get(key);
}
// 挂机时队里每只每小时大约得多少经验 xp（单位和 xpNeed 相同）、打倒几只 kos。lo–hi：这一章路上的等级
// 全部章节平均下来：一圈约 8.5 场野生、7.8 场训练家（约 14 只），再加 4 步回血和捡东西
// 联盟里打一遍这一章：四个训练家和本人各给多少经验、要走几步
function leaguePass(team, l) {
  const out = { men: { xp: 0, kos: 0, steps: 5 }, boss: { xp: 0, kos: 0, steps: 1 } }, seg = foesOf(l).segs[0], cut = seg.pool.length - seg.boss, scale = 1.5 * (1 + 0.1 / team.length) / 15 / (REGION_XP[l[0]] || 1);
  seg.pool.forEach((f, k) => {
    const best = team.reduce((a, m) => { const v = edge(m.p, m.lv, f); return !a || v > a.v ? { v, m } : a; }, null).m, o = k < cut ? out.men : out.boss;
    o.steps += 2 * Math.ceil(stat(f.p, f.lv, 0) * (f.hp || 1) / damage(best.p, best.lv, f.p, f.lv)) + 0.5; o.kos++;
    o.xp += (0.8 * Math.pow(f.lv, 2.4) + 10) * scale * Math.sqrt(Math.max(40, Math.min(230, 58 + (f.p.bst - 300) * 0.75)) / 60) * (k < cut ? LEAGUE_XP[l[0]] || 1 : 1);
  });
  return out;
}
// 开着游戏一直打，要多久打过。list 是整个联盟，或者只有普通的一章。联盟：从第 from 个打到冠军。赢了接着打下一个、上限跟着放开；输了退回第一个。随机打很多遍取中间那次
// top：打到过第几个（决定等级上限）；swap：伙伴练到上限后换成谁
function* runSteps(team, list, from, top, { rate = 1, boost = () => 1, buddy = null, swap = null, runs = 24, limit = 48 * 3600000, fast = 1 } = {}) {
  const region = list[0][0], ends = [], swaps = [], pass = runSteps.memo ||= new Map(); if (pass.size > 5e4) pass.clear();
  for (let q = 0; q < runs; q++) {
    const rnd = rng(q * 104729 + 71); let t = team.map(m => ({ ...m, from: m.from ?? m.lv, got: (m.xp || 0) / 100 * needOf(m.src, m.lv) })), at = from, open = Math.max(top, from), ms = 0, who = buddy, swapped = false, sig = "", now, win;
    while (at < list.length && ms < limit) {
      const cap = capOf(list[open]), key = SIM.scan + "|" + list[at][3] + region + t.map(m => keyOf(formOf(m)) + "." + m.lv).join();
      if (key !== sig) { sig = key; now = pass.get(key);
        if (!now) { yield ""; const fit = asFit(t); if (!leagueOf(list[at])) { const x = chapterPass(fit, list[at]), p = winRate(fit, foesOf(list[at]), SIM.mid) / 100; pass.set(key, now = { p, win: { xp: x.men.xp + x.boss.xp, kos: x.men.kos + x.boss.kos, steps: x.men.steps + x.boss.steps }, lose: { xp: x.men.xp + 0.4 * x.boss.xp, kos: x.men.kos + 0.4 * x.boss.kos, steps: x.men.steps + 0.6 * x.boss.steps } }); } else {
          const lost = { n: 0, kos: 0, cap: 60 }, x = leaguePass(fit, list[at]), p = Math.round(segRate([...fit].sort((a, b) => a.p.id - b.p.id || a.lv - b.lv), foesOf(list[at]).segs[0], SIM.scan, lost) * 100) / 100, k = lost.n ? lost.kos / lost.n : x.men.kos, a = Math.min(1, k / x.men.kos), b = Math.max(0, k - x.men.kos) / x.boss.kos;
          pass.set(key, now = { p, win: { xp: x.men.xp + x.boss.xp, kos: x.men.kos + x.boss.kos, steps: x.men.steps + x.boss.steps }, lose: { xp: a * x.men.xp + b * x.boss.xp, kos: k, steps: 6 + a * x.men.steps + b * x.boss.steps } }); } }
        win = now.p; }
      if (swap && !swapped && (t.find(m => m.src.id === who)?.lv ?? 0) >= cap) { who = swap; swapped = true; swaps.push(ms); }
      const ok = rnd() < win, one = ok ? now.win : now.lose, xp = one.xp * rate * boost(ms), kos = one.kos; ms += one.steps * AWAY.stepMs / fast;
      t = t.map(m => {
        if (m.lv >= cap) return m; let { lv, got } = m; const mine = m.src.id === who;
        got += (xp * (mine ? BUDDY_XP : 1) + (mine ? kos * rate / buddyGoal(m.src.id, lv) * 3 * (0.8 * Math.pow(lv, 2.4) + 10) / (REGION_XP[region] || 1) : 0));
        while (lv < cap && got >= needOf(m.src, lv)) { got -= needOf(m.src, lv); lv++; } return { ...m, lv, got: lv >= cap ? 0 : got };
      });
      if (ok) { at++; open = Math.max(open, Math.min(at, list.length - 1)); } else at = 0;
    }
    ends.push(at >= list.length ? ms : Infinity);
  }
  const mid = (a, f) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * f))];
  return { ms: mid(ends, 0.5), lo: mid(ends, 0.2), hi: mid(ends, 0.8), swapAt: swaps.length > runs / 2 ? mid(swaps, 0.5) : null };
}
// 一份能单独拿出去算的活：全是普通数据，可以交给后台帮手（worker.js）
const berryBoost = b => ms => b && b.end > b.from + ms ? 1.25 : 1;
function runJob({ team, league, from, top, rate, berry, buddy, swap, cap }) {
  const was = { ...SIM }, fix = { ...capFix }; setSim(true); capFix.l = cap ? LEADERS[cap.i] : null; capFix.lv = cap ? cap.lv : 0;
  try { return drain(runSteps(team.map(([id, lv, xp]) => ({ src: byKey(id), lv, xp })), leagueOf(LEADERS[league]), from, top, { rate, boost: berryBoost(berry), buddy, swap })); } finally { Object.assign(SIM, was); Object.assign(capFix, fix); }
}
// 一次要算好几份：先看算过没有，剩下的交出去（yield 出 jobs）。没人接的话就在这里一份份算，答案一样
const jobDone = new Map(), jobKey = j => JSON.stringify(j);
function* runMany(jobs, text) {
  const miss = jobs.filter(j => !jobDone.has(jobKey(j))); if (jobDone.size > 500) jobDone.clear();
  if (miss.length) {
    const got = yield { text, jobs: miss }; if (got) miss.forEach((j, k) => got[k] && jobDone.set(jobKey(j), got[k]));
    let no = 0; for (const j of miss) if (!jobDone.has(jobKey(j))) { yield `${text}（${++no}/${miss.length}）`; jobDone.set(jobKey(j), runJob(j)); }
  }
  return jobs.map(j => ({ ...jobDone.get(jobKey(j)) }));
}
// 切走挂联盟：在当前房间练到有把握，回来打赢，停在下一个房间再挂。每个对手各要挂多久
// want：几成把握（大于 100 是练到上限）。out：现在就走的话，挂多久、回来打谁
// aim：第几个对手 → 练到几成把握才回来打（101 是练满）
function* awaySteps(team, list, from, top, aim, { rate = 1, boost = () => 1, buddy = null, relay = true } = {}) {
  const fit = asFit, at = (t, l) => winRate(fit(t), foesOf(l), SIM.mid), can = (t, k) => reaches(fit(t), foesOf(list[k]), SIM.mid, aim(k));
  const train = function* (t, room, open, k, off) {
    const want = aim(k), cap = capOf(list[open]), log = awayPlan(t, 0, 0, cap, list[room], { rate, boost: ms => boost(off + ms), buddy }); yield ""; const hit = want <= 100 ? log[firstReach(log, t => can(t, k))] : null;
    const end = hit || log[log.length - 1]; return { ms: end.ms, team: end.team, rate: at(end.team, list[k]), ok: !!hit || want > 100 };
  };
  const steps = []; let t = team, off = 0, room = from; // room：切走时人在哪个房间。打赢上一个要等的，才会走到下一个
  for (let k = from; k < list.length; k++) {
    yield `算切走要挂多久（${k - from + 1}/${list.length - from}）`;
    let s = yield* train(t, room, Math.max(room, top), k, off); if (!s.ok && room < k) s = yield* train(t, k, Math.max(k, top), k, off); // 前面房间的上限不够，得先走到这里再挂
    if (s.ms) room = k + 1; steps.push({ k, ms: s.ms, rate: s.rate, ok: s.ok || s.rate >= Math.min(aim(k), 90) }); t = s.team; off += s.ms; }
  const next = steps.find(s => s.ms > 0), out = next ? { ...(yield* train(team, from, Math.max(from, top), next.k, 0)), k: next.k } : null; if (out) delete out.team;
  if (out && relay && buddy && team.some(m => m.src.id === buddy)) { // 走开期间要不要回来换一次伙伴：省得到 5 分钟才提
    const cap = capOf(list[Math.max(from, top)]), reach = t => aim(next.k) > 100 ? t.every(m => m.lv >= cap) : can(t, next.k), p = yield* relaySteps(team, [0, 0, cap, list[from]], { rate, boost }, reach, { buddy }), s = p.swaps[0], ms = endOfLog(p.log, reach);
    if (s && s.ms < ms - 5 * 60000 && out.ms - ms >= 5 * 60000) out.swap = { ms: s.ms, to: s.to, end: ms };
  }
  return { steps, total: off, out };
}
// 联盟里该设谁当伙伴、要不要中途换。“变强”和“挂机提醒”都用它
// 名字带 Steps 的是同一套算法拆成小步：每算完一小步停一下，好让界面报进度。一口气算完用 drain，两种走法答案一样
const drain = g => { let x; do { x = g.next(); if (drain.ask && x.value?.jobs && !x.done) throw { jobs: x.value.jobs }; } while (!x.done); return x.value; }; // drain.ask：页面能把活交给后台时，先停下来让它去算
function* leagueSteps(team, list, from, top, opt, { buddy = null, relay = true } = {}) {
  const cap = capOf(list[Math.max(from, top)]), better = (a, b) => a - b >= Math.max(5 * 60000, a * 0.08), cf = capFix.l ? { i: LEADERS.indexOf(capFix.l), lv: capFix.lv } : null;
  const job = o => ({ team: team.map(m => [keyOf(m.src), m.lv, m.xp || 0]), league: LEADERS.indexOf(list[0]), from, top, rate: opt.rate ?? 1, berry: opt.berry || null, buddy: null, swap: null, cap: cf, ...o });
  const cand = team.filter(m => m.lv < 100), ids = [...new Set(cand.map(m => m.src.id))], mine = ids.includes(buddy) ? buddy : null, rest = ids.filter(id => id !== mine);
  const [first, ...more] = yield* runMany([mine, ...rest].map(id => job({ buddy: id })), "把整个联盟打很多遍，试每一只当伙伴"), now = { ...first, buddy: mine }, others = more.map((x, k) => ({ ...x, buddy: rest[k] }));
  others.sort((a, b) => a.ms - b.ms || a.buddy - b.buddy); const best = others[0]; let swap = null;
  if (relay && mine && now.ms < Infinity) { // 中途换一次伙伴
    const tries = (yield* runMany(rest.map(id => job({ buddy: mine, swap: id })), "试试中途换一次伙伴")).map((x, k) => ({ ...x, to: rest[k] }));
    const t = tries.sort((a, b) => a.ms - b.ms || a.to - b.to)[0]; if (t && t.swapAt !== null && t.swapAt < t.ms - 5 * 60000 && better(now.ms, t.ms)) swap = t;
  }
  if (swap && swap.swapAt < 5 * 60000) swap = null; // 马上就换，不如直接说现在换
  const base = swap ? swap.ms : now.ms, move = best && best.ms < Infinity && (!mine || base === Infinity || better(base, best.ms)) ? { ...best, m: team.find(m => m.src.id === best.buddy), saves: base < Infinity && better(base, best.ms), base } : null;
  return { now, swap, move, cap };
}
// 从头打一趟这一章（联盟是打一个房间）要多少毫秒：开最快速度，走一步 1.12 秒
function tripMs(team, l) {
  const boss = foesOf(l), last = boss.reduce((n, f) => { const b = team.reduce((a, m) => { const v = edge(m.p, m.lv, f); return !a || v > a.v ? { v, m } : a; }, null).m; return n + 2 * Math.ceil(stat(f.p, f.lv, 0) * (f.hp || 1) / damage(b.p, b.lv, f.p, f.lv)) + 0.5; }, 1);
  if (leagueOf(l)) { const x = leaguePass(team, l); return (x.men.steps + x.boss.steps) * AWAY.stepMs; }
  if (!hasRoad(l)) return last * AWAY.stepMs; const x = chapterPass(team, l); return (x.men.steps + x.boss.steps) * AWAY.stepMs;
}
// 路上的一只平均要打几下
function roadHits(team, lv) {
  const foes = roadFoes(lv); return foes.reduce((n, p) => { const best = team.reduce((a, m) => { const v = edge(m.p, m.lv, { p, lv }); return !a || v > a.v ? { v, m } : a; }, null).m; return n + Math.ceil(stat(p, lv, 0) / damage(best.p, best.lv, p, lv)); }, 0) / foes.length;
}
// 这一章平均下来路上会遇到谁、各几只（按模拟战斗用的同一份路线抽 16 遍）；守关的单独放
const hasRoad = l => !leagueOf(l) && foesOf(l).segs?.length > 0;
function roadTally(l) {
  const f = foesOf(l); if (f.tally) return f.tally; const N = 16, segs = f.segs, foes = [], boss = []; let fights = 0, wild = 0;
  segs.forEach((s, i) => { const n = new Map(); for (let k = 0; k < N; k++) roadRun(s, k).forEach((x, j, run) => {
    const last = i === segs.length - 1 && j === run.length - 1; if (last) { if (!k) x.foes.forEach(y => boss.push({ f: s.pool[y], n: 1, men: true, all: x.all })); return; }
    const own = s.slots[j].a === 1 && s.slots[j].b === 1 && s.pool[x.foes[0]].hit === 0.85; fights++; wild += own;
    for (const y of x.foes) { const o = n.get(y) || { f: s.pool[y], n: 0, men: !own, all: x.all }; o.n += 1 / N; n.set(y, o); }
  }); foes.push(...n.values()); });
  return f.tally = { foes, boss, fights: fights / N, wild: wild / N, segs: segs.length };
}
// 走一趟这一章：路上 men、守关 boss 各给多少经验、打倒几只、走几步，wild 是几场野生。和游戏引擎实测的每小时经验比，误差多在一成以内
function chapterPass(team, l) {
  const t = roadTally(l), memo = foesOf(l).passes ||= new Map(), key = team.map(m => `${keyOf(m.p)}.${m.lv}`).join(); let out = memo.get(key); if (out) return out;
  const scale = (1 + 0.1 / team.length) / 15 / (REGION_XP[l[0]] || 1), sum = (list, steps) => { const o = { xp: 0, kos: 0, steps };
    for (const { f, n, men, all } of list) {
      let v = -Infinity, b; for (const m of team) { const e = edge(m.p, m.lv, f); if (e > v) { v = e; b = m; } }
      const h = bestHit(b.p, b.lv, f.p, f.lv), hits = Math.ceil(stat(f.p, f.lv, 0) * (f.hp || 1) / Math.max(1, Math.floor(h.d * 0.925))) / h.ac;
      o.steps += n * (all ? 1.2 * hits : 2 * hits - (stat(b.p, b.lv, 5) >= stat(f.p, f.lv, 5) ? 1 : 0)); o.kos += n;
      o.xp += n * (0.8 * Math.pow(f.lv, 2.4) + 10) * (f.lv < 10 ? 1 + 2 * Math.min(1, (10 - f.lv) / 8) : 1) * scale * Math.sqrt(Math.max(40, Math.min(306, 58 + (f.p.bst - 300) * 0.75)) / 60) * (men ? 1.5 : 1);
    } return o; };
  out = { men: sum(t.foes, t.fights * 1.5 + t.segs * 2), boss: sum(t.boss, 1.5), wild: t.wild }; if (memo.size > 3000) memo.clear(); memo.set(key, out); return out;
}
// open：这段时间里有几成是开着看的（0 是切走挂）；fast：开着时的速度，最快是 1
// 切走挂不打守关的，而且每打赢一场野生，抓捕要多花 3 步；开着看没有这两条，所以快得多
function roadPace(team, lo, hi, region, open = 0, fast = 1) {
  if (Array.isArray(region) && !leagueOf(region)) {
    const { men, boss, wild } = chapterPass(team, region), h = 3600000 / AWAY.stepMs, a = men.steps + 3 * wild, b = men.steps + 0.7 * boss.steps, mix = k => h * ((1 - open) * men[k] / a + open * fast * (men[k] + 0.6 * boss[k]) / b);
    return { xp: mix("xp"), kos: mix("kos") };
  }
  if (Array.isArray(region)) { const { men } = leaguePass(team, region), h = 3600000 / AWAY.stepMs / men.steps; return { xp: men.xp * h, kos: men.kos * h }; } // 联盟：切走时只在这个房间反复打四个训练家
  const lv = Math.max(2, Math.round((lo + hi) / 2)), foes = roadFoes(lv); let hits = 0, worth = 0;
  for (const p of foes) {
    const best = team.reduce((a, m) => { const v = edge(m.p, m.lv, { p, lv }); return !a || v > a.v ? { v, m } : a; }, null).m;
    hits += Math.ceil(stat(p, lv, 0) / damage(best.p, best.lv, p, lv));
    worth += Math.sqrt(Math.max(40, Math.min(230, 58 + (p.bst - 300) * 0.75)) / 60);
  }
  hits /= foes.length; worth /= foes.length;
  const kos = 8.5 + 14, steps = kos * (2 * hits - 0.5 + 1) + 16.3 + 4 + 8.5 * 0.15 * 4;
  const perKo = (0.8 * Math.pow(lv, 2.4) + 10) / 15 * worth * (8.5 + 14 * 1.5) / kos * (1 + 0.1 / team.length) * (lv < 10 ? 1 + 2 * Math.min(1, (10 - lv) / 8) : 1);
  const perHour = kos / steps * 3600000 / AWAY.stepMs; return { xp: perKo * perHour / (REGION_XP[region] || 1), kos: perHour };
}
// 一路挂下去，每次有谁升级就记一笔：[{ms, team, bench}]。team：[{src, lv, xp 百分比}]；boost(ms)：那时的经验果子倍数
// buddy：伙伴的编号；bench：伙伴不在队里时传它，它只拿打倒奖励
function awayPlan(team, lo, hi, cap, region, { rate = 1, boost = () => 1, limit = 72 * 3600000, buddy = null, bench = null, open = 0, fast = 1 } = {}) {
  const land = Array.isArray(region) ? region[0] : region, wrap = m => ({ ...m, from: m.from ?? m.lv, got: m.lv >= cap ? 0 : (m.xp || 0) / 100 * needOf(m.src, m.lv) }), out = m => ({ ...m, xp: m.lv >= cap ? 0 : m.got / needOf(m.src, m.lv) * 100 });
  let t = [...team, ...(bench ? [bench] : [])].map(wrap), pace = null; const n = team.length, log = [{ ms: 0, team, bench }], tick = 60000, who = bench ? n : team.findIndex(m => m.src.id === buddy);
  for (let ms = tick; ms <= limit && t.some(m => m.lv < cap); ms += tick) {
    if (!pace) { const p = roadPace(asFit(t.slice(0, n)), lo, hi, region, open, fast), k = rate * tick / 3600000; pace = { xp: p.xp * k, kos: p.kos * k }; }
    let up = false;
    t = t.map((m, i) => {
      if (m.lv >= cap) return m; let { lv, got } = m;
      if (i < n) got += pace.xp * boost(ms) * (i === who ? BUDDY_XP : 1);
      if (i === who) got += pace.kos / buddyGoal(m.src.id, lv) * 3 * (0.8 * Math.pow(lv, 2.4) + 10) / (REGION_XP[land] || 1);
      while (lv < cap && got >= needOf(m.src, lv)) { got -= needOf(m.src, lv); lv++; up = true; } return { ...m, lv, got: lv >= cap ? 0 : got };
    });
    if (up) { pace = null; log.push({ ms, team: t.slice(0, n).map(out), bench: bench && out(t[n]) }); }
  }
  return log;
}
// 谁当伙伴最好。reach(队伍) 到了就算达标；比较达标要多久，都达不到就比全队练满要多久
// 几只一样慢时设谁都省不了全队的时间，就挑自己省得最多的。返回 {m, ms, plain, ok 达没达标, self 它自己多久满级}
function bestBuddy(team, args, opt, reach) {
  const cap = args[2], hit = log => log[firstReach(log, reach)], end = log => (hit(log) || log[log.length - 1]).ms, own = (log, i) => (log.find(x => x.team[i].lv >= cap) || log[log.length - 1]).ms;
  const base = awayPlan(team, ...args, { ...opt, buddy: null }), plain = end(base);
  const all = team.map((m, i) => ({ m, i })).filter(x => x.m.lv < cap).map(({ m, i }) => { const log = awayPlan(team, ...args, { ...opt, buddy: m.src.id }), self = own(log, i); return { m, ms: end(log), plain, ok: !!hit(log), self, gain: own(base, i) - self }; });
  const top = Math.min(...all.map(x => x.ms));
  const calm = x => x.self >= 15 * 60000; // 几分钟就满级的要很快再换一次，差不多时先不选它
  return all.filter(x => x.ms <= top + 120000).sort((a, b) => calm(b) - calm(a) || b.gain - a.gain)[0] || null;
}
// 伙伴接力：伙伴满级就换下一只最划算的，直到达标或全队满级；两次之间至少隔 15 分钟，免得一直叫你。返回 {log, swaps: [{ms, from, to, lv}]}
// relay 为 false 时一直用同一只（没开换伙伴提醒，就不能指望你会回来换）
// 每一只先当伙伴、练满再换下一只，各要多久。多换一次算多花 3 分钟，差不多时少折腾
// 等级越高越容易过：先问最后练成的样子够不够，不够就不用往前看；够的话折半找最早的那一步。返回第几步，没有是 -1
function firstReach(log, reach) {
  let a = 0, b = log.length - 1; if (b < 0 || !reach(log[b].team)) return -1;
  while (a < b) { const m = (a + b) >> 1; if (reach(log[m].team)) b = m; else a = m + 1; } return a;
}
const endOfLog = (log, reach) => (log[firstReach(log, reach)] || log[log.length - 1]).ms;
function* rankSteps(team, args, opt, reach, { relay = true } = {}) {
  const list = [];
  for (const m of team.filter(m => m.lv < args[2])) {
    yield `试试让${m.src.name}当伙伴`;
    const r = yield* relaySteps(team, args, opt, reach, { buddy: m.src.id, relay }), ms = endOfLog(r.log, reach); list.push({ m, ms, cost: ms + 180000 * r.swaps.filter(s => s.ms < ms).length });
  }
  list.sort((a, b) => a.cost - b.cost || a.m.src.id - b.m.src.id); yield "比较哪只当伙伴最快";
  return { list, none: endOfLog(awayPlan(team, ...args, { ...opt, buddy: null }), reach) };
}
// 现在该设谁当伙伴，“变强”和“挂机提醒”都用它。已经有伙伴的，省不到 5 分钟或 8% 就不折腾
function* buddySteps(team, args, opt, reach, { buddy = null, bench = null, relay = true } = {}) {
  const run = function* (o) { const r = yield* relaySteps(team, args, opt, reach, { relay, deep: true, ...o }); return { ...r, ms: endOfLog(r.log, reach) }; };
  yield "按现在的伙伴算";
  const idle = !bench && team.some(m => m.src.id === buddy && m.lv >= args[2]); // 伙伴已经满级，等于没有伙伴：该现在就换，不是等一会儿
  const now = yield* run({ buddy: idle ? null : buddy, bench }), pick = now.ms ? (yield* rankSteps(team, args, opt, reach, { relay })).list[0] : null;
  const alive = buddy && (bench || team.some(m => m.src.id === buddy && m.lv < args[2])), best = pick && pick.m.src.id !== buddy ? yield* run({ buddy: pick.m.src.id }) : null;
  const saves = !!best && now.ms - best.ms >= Math.max(5 * 60000, now.ms * 0.08);
  return { now, move: best && (saves || !alive) ? { ...best, m: pick.m, saves } : null };
}
function* relaySteps(team, args, opt, reach, { buddy = null, bench = null, relay = true, deep = false } = {}) {
  const cap = args[2], log = [], swaps = []; let t = team, off = 0, who = buddy, side = bench;
  for (let k = 0; k < 8; k++) {
    yield "";
    const seg = awayPlan(t, ...args, { ...opt, boost: ms => (opt.boost || (() => 1))(off + ms), buddy: who, bench: side }), goal = firstReach(seg, reach);
    let full = who === null ? -1 : seg.findIndex(x => side ? x.bench.lv >= cap : x.team.find(m => m.src.id === who).lv >= cap);
    if (full >= 0 && seg[full].ms < 15 * 60000) { full = seg.findIndex(x => x.ms >= 15 * 60000); if (full < 0) full = seg.length - 1; }
    const cut = relay && full >= 0 && (goal < 0 || goal > full) ? full : seg.length - 1;
    log.push(...seg.slice(k ? 1 : 0, cut + 1).map(x => ({ ...x, ms: x.ms + off })));
    if (cut === seg.length - 1 && !(relay && full === cut)) break;
    t = seg[cut].team; off += seg[cut].ms; const o = { ...opt, boost: ms => (opt.boost || (() => 1))(off + ms) };
    if (deep) { // 换成谁：和“现在该设谁”同一个挑法，这样到时候重新算，答案不会变
      const c = yield* rankSteps(t, args, o, reach, { relay }), next = c.list[0]; if (!next) break;
      if (c.none >= 10 * 60000 && c.none - next.ms >= 3 * 60000) { swaps.push({ ms: off, from: who, to: next.m.src.id, lv: next.m.lv }); who = next.m.src.id; } else who = null;
    } else {
      const next = bestBuddy(t, args, o, reach); if (!next) break;
      if (next.plain >= 10 * 60000 && next.gain >= 3 * 60000) { swaps.push({ ms: off, from: who, to: next.m.src.id, lv: next.m.lv }); who = next.m.src.id; } else who = null;
    }
    side = null;
  }
  return { log, swaps };
}
// 从 a 到 b 一共涨了多少经验
const xpGained = (a, b) => { let s = b.xp / 100 * needOf(a.src, b.lv) - a.xp / 100 * needOf(a.src, a.lv); for (let l = a.lv; l < b.lv; l++) s += needOf(a.src, l); return s; };

// 交换价值（0–100 左右）及理由
function tradeValue(p, box, giving = false, unseen = false) {
  const top = finals(p).reduce((a, b) => b.bst > a.bst ? b : a);
  const owned = box.has(p.id);
  const famOwned = [...box].some(id => byId.get(id).family === p.family);
  const why = [];
  let s = Math.max(0, Math.min(60, (top.bst - 300) / 5));
  if (top !== p) why.push(`最终能进化成${top.name}（种族值 ${top.bst}）`);
  else why.push(`已是最终形态，种族值 ${p.bst}`);
  let root = p; while (root.from) root = byId.get(root.from); // 抓最初形态的难度
  const hard = root.rate <= 45 ? 15 : root.rate <= 90 ? 8 : 0;
  s += hard;
  if (hard === 15) why.push("野外很难抓"); else if (!hard) why.push("野外容易抓");
  const boxTypes = new Set([...box].flatMap(id => byId.get(id).types));
  const fresh = top.types.filter(t => !boxTypes.has(t));
  if (!giving && box.size && fresh.length) { s += 8; why.push(`补上你缺的${fresh.map(t => TYPES[t]).join("、")}属性`); }
  if (giving) { if (famOwned) why.push("你还有同家族的，送出不心疼"); }
  else if (!owned) { s += famOwned ? 6 : 12; why.push(famOwned ? "你有同家族的，但没登记过这一只" : "你的盒子里没有"); }
  else { s -= 10; why.push("你已经有了"); }
  if (unseen && !giving) { s += 6; why.push("图鉴还没登记，换来能点亮"); }
  const mate = pathTo(p, top).slice(1).find(q => q.party); // 缺搭档的话，换来也没法马上进化
  if (mate) { if (!mateOk(mate)) s -= 8; why.push(evoNeed(mate)); }
  if (p.next.some(q => q.trade)) { s += 10; why.push(`通过交换会进化成${p.next.filter(q => q.trade).map(q => q.name).join("、")}（或者用连接线）`); }
  return { s: Math.round(s), why, top, owned };
}

// ---------- 在哪里抓 ----------
const WHERE_WHEN = { N: "晚上", D: "白天", R: "下雨", S: "雷暴", F: "起雾", U: "大晴天", W: "下雪", B: "暴风雪", A: "沙暴", H: "火山灰" };
const whenText = (on, off, sea) => sea ? `只有${[...sea].map(c => "春夏秋冬"[c - 1]).join("、")}天` : on ? `${[...on].map(c => WHERE_WHEN[c]).join("、")}时` : off === "N" ? "只有白天" : off === "D" ? "只有晚上" : off ? `${[...off].map(c => WHERE_WHEN[c]).join("、")}时没有` : "";
// 六个地区连着数的章节 → 地区和它自己的第几章
function chapterAt(n) { for (const r of Object.keys(CHAPTERS)) { if (n <= CHAPTERS[r]) return { region: r, chapter: n }; n -= CHAPTERS[r]; } return null; }
let whereMemo = null;
function whereWild(p) {
  if (!whereMemo) {
    whereMemo = new Map(); const spots = WHERE.lists.map(l => l.split(",").map(x => x.match(/^(\d+):(\d+)([A-Z]*)(?:-([A-Z]+))?(?:~(\d+))?$/)));
    for (const [ch, name, i] of WHERE.places) for (const m of spots[i]) {
      if (!whereMemo.has(+m[1])) whereMemo.set(+m[1], []);
      whereMemo.get(+m[1]).push({ ...chapterAt(ch), no: ch, name, pct: +m[2], when: whenText(m[3], m[4], m[5]) });
    }
  }
  return whereMemo.get(p.id) || [];
}
// 玩家只能选打哪一章，不能选走哪条路，所以按章合起来：这一章遇到的野生里，大约百分之几是它。每条路按会遇到几场野生来占比重
// 返回 [{region, chapter, no, any, when: [[条件, 多出来的百分比]], pace}]，any 是什么时候都有的那部分；pace：每小时遇到几只野生
// 打赢一只野生自动投 1 球，抓到的机会是 捕获参数 × 0.6 ÷ 255（最多六成），传说是 3 ÷ 255。挂机补算也一样抓
const catchOdds = p => p.legend ? 3 / 255 : Math.min(0.6, p.rate * 0.6 / 255);
// 野外遇到的有三成已经进化过，进化型难抓一些；抓到哪种都算
function lineOdds(p, lv) { const line = [p]; for (let q; line.length < 3 && (q = line[line.length - 1].next.find(q => !q.item && q.minLv <= lv));) line.push(q); const w = [70, 25, 5].slice(0, line.length), all = w.reduce((a, b) => a + b, 0); return line.reduce((a, q, k) => a + catchOdds(q) * w[k] / all, 0); }
// 平均多久能抓到一只：share 是它占野生的百分比
const catchMs = (x, share) => share > 0 && x.pace > 0 ? 3600000 / (x.pace * share / 100 * x.odds) : Infinity;
// team：在这个地区能上场的队伍，用来估一只要打几下；没有就按两下算
function whereChapters(p, team = null, region = "") {
  const out = new Map(); for (const x of whereWild(p)) out.set(x.no, { region: x.region, chapter: x.chapter, no: x.no, any: 0, when: {} });
  for (const o of out.values()) {
    const at = WHERE.places.filter(x => x[0] === o.no).map(x => x[2]), w = {}; // 第几份清单 → 占多少
    const runs = (((ROAD[o.region] || [])[o.chapter - 1]) || "").split(/[/,]/).filter(c => c[0] === "r"), codes = (((ROAD_AT[o.region] || [])[o.chapter - 1]) || "").split(",");
    runs.forEach((c, k) => { const n = +c.slice(1).split(".")[0], i = (codes[k] || "").split(":")[0]; if (/^\d+$/.test(i)) w[i] = (w[i] || 0) + n; else if (i === "~") at.forEach(j => { w[j] = (w[j] || 0) + n / at.length; }); });
    for (const j of at) w[j] ||= 0.5; // 写着有这条路、但没排到野生的，也留一点
    const sum = Object.values(w).reduce((x, y) => x + y, 0), most = Math.min(2, Math.floor((o.chapter - 1) / 2) + 1);
    let wild = 0, kos = 0, lo = 100, hi = 2; for (const c of runs) { const [a, b, x, y] = c.slice(1).split(".").map(Number); wild += a; kos += a + b * (1 + most) / 2; lo = Math.min(lo, x); hi = Math.max(hi, y); }
    const lv = Math.round((lo + hi) / 2), hits = team?.length && region === o.region ? roadHits(team, lv) : 2;
    o.pace = wild && wild / (kos * (2 * hits - 0.5) + runs.reduce((a, c) => a + +c.slice(1).split(".")[1], 0) * 1.5 + runs.length + wild * 4.5) * 3600000 / AWAY.stepMs; o.odds = lineOdds(p, lv);
    for (const j in w) for (const m of WHERE.lists[j].split(",")) {
      const [, id, pct, on, off, sea] = m.match(/^(\d+):(\d+)([A-Z]*)(?:-([A-Z]+))?(?:~(\d+))?$/); if (+id !== p.id) continue;
      const t = whenText(on, off, sea), v = pct * w[j] / sum; if (t) o.when[t] = (o.when[t] || 0) + v; else o.any += v;
    }
    o.when = Object.entries(o.when).sort((x, y) => y[1] - x[1]);
  }
  return [...out.values()];
}
// 不是普通野外的来路，翻成一句话
const whereOther = p => (WHERE.other[p.id] || []).map(t => t === "蜜" ? "神奥的甜甜蜜树，每天换地方" : t === "鱼" ? "丰缘第4、5、7章和神奥第3章的几处水边，每天只藏在其中一处，出现率约 1%" : t === "蛋" ? `培育屋生蛋：把${p.id === 489 ? "玛纳霏" : p.next.map(q => q.name).join("或")}放进去` : t[0] === "狩" ? `卡洛斯第18章 朋友狩猎：轮到${t.slice(1).split("/").join("、")}属性那天` : t);
// 自己在野外遇不到的，往前找能遇到的那一只；一家都遇不到，就找最近的一个有别的来路的
function whereRoot(p) {
  const line = []; for (let q = p; q; q = byId.get(q.from)) line.push(q);
  return line.find(q => whereWild(q).length) || line.find(q => whereOther(q).length) || line[line.length - 1];
}

// 从文字里找宝可梦名字（最长优先，避免“超梦”被认成别的）
const NAME_INDEX = new Map();
DEX.forEach(p => { NAME_INDEX.set(p.name, p.id); NAME_INDEX.set(p.tw, p.id); });
const cjkRe = new RegExp([...NAME_INDEX.keys()].sort((a, b) => b.length - a.length)
  .map(s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
const norm = s => s.toLowerCase().replace(/[’`]/g, "'");
const EN_INDEX = new Map(DEX.map(p => [norm(p.en), p.id]));
const enRe = new RegExp("(?<![a-z])(?:" + [...EN_INDEX.keys()].sort((a, b) => b.length - a.length)
  .map(s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?![a-z])", "g");
function findNames(text) {
  const out = [];
  for (const m of text.matchAll(cjkRe)) out.push(NAME_INDEX.get(m[0]));
  for (const m of norm(text).matchAll(enRe)) out.push(EN_INDEX.get(m[0]));
  return out;
}
const levelIn = s => { const m = s.match(/(?:Lv\.?|Nv\.?|等级|等級)\s*(\d{1,3})(?!\s*[-–~\d])/i); return m && +m[1] >= 1 && +m[1] <= 100 ? +m[1] : null; };

// blocks: [{t, ctx: [由小到大的外层文字]}] → Map(id → 等级或 null)
function parseBlocks(blocks) {
  const found = new Map();
  for (const { t, ctx } of blocks) {
    for (const id of findNames(t)) {
      let near = levelIn(t);
      for (const c of ctx || []) {
        if (near || new Set(findNames(c)).size > 1) break;
        near = levelIn(c);
      }
      found.set(id, Math.max(found.get(id) || 0, near || 0) || null);
    }
  }
  return found;
}
