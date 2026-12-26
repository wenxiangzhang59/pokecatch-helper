// 纯计算部分：属性、配队、交换评估
const TYPES = ["一般","格斗","飞行","毒","地面","岩石","虫","幽灵","钢","火","水","草","电","超能力","冰","龙","恶","妖精"];
const DEX = DEX_RAW.map(([id,name,tw,en,types,stats,from,family,legend,rate,minLv,trade,gen]) =>
  ({id,name,tw,en,types,stats,from,family,legend:!!legend,rate,minLv,trade:!!trade,gen,bst:stats.reduce((a,b)=>a+b,0)}));
const byId = new Map(DEX.map(p => [p.id, p]));
// 进化条件以游戏自己的表为准：到级自动进化，或者要用道具
for (const [a, b, lv] of LEVEL_EVO) { const q = byId.get(b); q.from = a; q.minLv = lv; q.trade = false; }
for (const k in ITEM_EVO) { const [a, b] = k.split(">").map(Number), q = byId.get(b); q.from = a; q.item = ITEM_EVO[k]; q.trade = q.item === "link-cable"; q.minLv = byId.get(a).minLv; }
DEX.forEach(p => p.next = DEX.filter(q => q.from === p.id));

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

// 能力值、伤害、血量都照游戏的公式；只有招式用同属性的平均强度代替
const statMemo = new Map(), dmgMemo = new Map();
function stat(p, lv, i) {
  const k = p.id * 1000 + lv * 8 + i; let v = statMemo.get(k);
  if (v === undefined) {
    const base = Math.floor(2 * p.stats[i] * lv / 100);
    v = i ? base + 5 : p.id === 292 ? 1 : Math.floor((base + lv + 10) * Math.min(2.5, 1 + 1.5 * lv / 100) * 1.1);
    statMemo.set(k, v);
  }
  return v;
}
// a 打 b 一下的平均伤害
function damage(a, la, b, lb) {
  const key = ((a.id * 101 + la) * 800 + b.id) * 101 + lb; let v = dmgMemo.get(key);
  if (v !== undefined) return v;
  const atk = stat(a, la, 1), spa = stat(a, la, 3), ratio = Math.max((atk >= spa ? 1 : 0.85) * atk / stat(b, lb, 2), (spa >= atk ? 1 : 0.85) * spa / stat(b, lb, 4));
  const hit = (power, mult) => ((2 * la / 5 + 2) * power * ratio / 50 + 2) * mult;
  v = Math.max(1, hit(atLevel(MOVE_COVER, la), 0.9), ...a.types.map(t => hit(atLevel(MOVE_PW[t], la), 1.5 * Math.min(4, eff(t, b.types))))) * Math.pow(1.06, la - lb) * 0.945;
  if (dmgMemo.size > 4e5) dmgMemo.clear();
  dmgMemo.set(key, v); return v;
}
// 一场守关战的对手：馆主的血更厚、打人更疼，人数越少越厚
LEADERS.forEach((l, i) => { l.boss = BOSS[i] ?? 1; });
function foesOf(l) { return l[2].map(([id, lv]) => ({ p: byId.get(id), lv, hp: 1.3 * l.boss * Math.pow(Math.max(1, 6 / l[2].length), 0.7), hit: 1.3 * l.boss })); }
// 打这一场时最多能练到几级（联盟的上限比对手高 3 级）
// 正在打的这一场，以游戏里读到的上限为准（capFix 由面板填）
const capFix = { l: null, lv: 0 };
const capOf = l => l === capFix.l ? capFix.lv : Math.min(100, Math.max(...l[2].map(x => x[1])) + (/^(四天王|冠军 |联盟)/.test(l[1]) ? 3 : 0));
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
    !(oneLegend && m.p.legend && team.some(t => t.p.legend));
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
// 模拟 n 场，返回胜率 0–100。和游戏的“自动切换”一样：每换一个对手，就派还站着的里面最合适的那只，所以和队伍排序无关
function winRate(team, foes, n = 400) {
  if (!team.length) return 0;
  const D = team.map(a => foes.map(b => damage(a.p, a.lv, b.p, b.lv)));
  const B = team.map(a => foes.map(b => damage(b.p, b.lv, a.p, a.lv) * (b.hit || 1)));
  const F = team.map(a => foes.map(b => stat(a.p, a.lv, 5) - stat(b.p, b.lv, 5)));
  const H = team.map(a => stat(a.p, a.lv, 0)), G = foes.map(b => stat(b.p, b.lv, 0) * (b.hp || 1));
  // 对每个对手，谁最合适（先后次序固定，按宝可梦编号打破平局，换个站位结果也一样）
  const pick = foes.map((_, j) => team.map((a, i) => ({ i, id: a.p.id, v: Math.log2(H[i] / B[i][j] / (G[j] / D[i][j])) })).sort((x, y) => y.v - x.v || x.id - y.id).map(x => x.i));
  let wins = 0;
  for (let k = 0; k < n; k++) {
    const r = rng(k * 7919 + 17);
    const bell = () => Math.exp(0.2 * Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(6.2832 * r())), luck = bell(), bad = bell(); // 招式只知道平均值，双方各留一点误差
    const roll = () => (0.92 + 0.16 * r()) * (r() < 1 / 24 ? 1.5 : 1);
    const h = H.slice(); let alive = team.length, j = 0;
    for (; j < foes.length && alive; j++) {
      let g = G[j];
      for (const i of pick[j]) {
        while (h[i] > 0 && g > 0) {
          const me = D[i][j] * luck * roll(), it = B[i][j] * bad * roll(), first = F[i][j] > 0 || (!F[i][j] && r() < 0.5);
          if (first) { g -= me; if (g > 0) h[i] -= it; } else { h[i] -= it; if (h[i] > 0) g -= me; }
          if (h[i] <= 0) alive--;
        }
        if (g <= 0) break;
      }
      if (g > 0) break;
    }
    if (j >= foes.length) wins++;
  }
  return Math.round(wins / n * 100);
}
const grade = n => n >= 90 ? "S" : n >= 75 ? "A" : n >= 55 ? "B" : n >= 35 ? "C" : "D";
const toneOf = n => n >= 75 ? "good" : n >= 45 ? "mid" : "bad";
// 单只对这组对手的实力分 0–100：平均表现占六成，最拿手的一场占四成
function memberScore(m, foes) {
  const v = foes.map(f => duel(m.p, m.lv, f.p, f.lv));
  const avg = v.reduce((a, b) => a + b, 0) / v.length;
  return { score: Math.round(Math.max(0, Math.min(100, 50 + 20 * (0.6 * avg + 0.4 * Math.max(...v))))), beats: v.filter(x => x > 0).length };
}
const teamOk = (team, oneLegend) => new Set(team.map(m => m.p.family)).size === team.length && !(oneLegend && team.filter(m => m.p.legend).length > 1);

// 每步换提升最大的一处，直到提升不明显。候选的 lv 是上场等级
function improve(team, cand, foes, { oneLegend = true, steps = 3, minGain = 4 } = {}) {
  const plan = [], pts = m => memberScore(m, foes).score / 50;
  let cur = team, rate = winRate(cur, foes);
  while (plan.length < steps && rate < 95) {
    let best = null;
    cur.forEach((m, i) => cand.forEach(c => {
      if (cur.some(x => x.p.id === c.p.id)) return;
      const t = cur.map((x, k) => k === i ? c : x);
      if (!teamOk(t, oneLegend)) return;
      const s = winRate(t, foes, 80) + pts(c) - pts(m);
      if (!best || s > best.s) best = { s, t, out: m.src || m.p, in: c, i };
    }));
    if (!best) break;
    const r = winRate(best.t, foes);
    if (r - rate < minGain) break;
    plan.push({ ...best, from: rate, rate: r });
    cur = best.t; rate = r;
  }
  return { team: cur, rate, plan };
}
// 从盒子里挑队：几个起点各自改进，取通关率最高的
function recommend(pool, foes, { oneLegend = true, current = [] } = {}) {
  const cand = pool.map(m => ({ ...m, q: memberScore(m, foes).score })).sort((a, b) => b.q - a.q).slice(0, 25);
  const starts = [pickTeam(pool, foes, { oneLegend })?.team];
  const done = starts.filter(Boolean).flatMap(t => {
    return [improve(t, cand, foes, { oneLegend, steps: 6, minGain: 1 })];
  });
  const best = done.sort((a, b) => b.rate - a.rate)[0] || null;
  // 能少换就少换：从现在的队伍出发，提升不到 3% 的不换；结果差不多就用它
  const mine = current.map(id => pool.find(m => (m.src || m.p).id === id)).filter(Boolean);
  if (best && mine.length === 6 && teamOk(mine, oneLegend)) {
    const r = improve(mine, cand, foes, { oneLegend, steps: 6, minGain: 3 });
    if (r.rate >= best.rate - 3) return r;
  }
  return best;
}

// 长期阵容：六只合起来，在全部地区的守关战里都有人能打（后期的仗更重要）
function longTeam(pool, scoreOf, { oneLegend = true, leaders = LEADERS } = {}) {
  const cand = [...pool].sort((a, b) => scoreOf(b.src) - scoreOf(a.src)).slice(0, 40).map(m => {
    const best = finals(m.src).map(f => ({ f, v: lineAvg(f, leaders).avg })).reduce((a, b) => b.v > a.v ? b : a).f; // 和长期分一样，按养成以后算
    return { m, v: leaders.map(l => { const foes = foesOf(l), lv = Math.max(...foes.map(f => f.lv)); return memberScore({ p: best, lv }, foes).score * lv; }) };
  });
  // 单只分数的加成按守关战总量缩放，只看一个地区时不会喧宾夺主
  const sum = a => a.reduce((s, l) => s + Math.max(...l[2].map(x => x[1])), 0), bonus = 25 * sum(leaders) / sum(LEADERS);
  const value = t => leaders.reduce((s, _, k) => { const x = t.map(c => c.v[k]).sort((a, b) => b - a); return s + x[0] + 0.6 * (x[1] || 0) + 0.4 * (x[2] || 0) + 0.2 * (x[3] || 0); }, 0) + t.reduce((s, c) => s + bonus * scoreOf(c.m.src), 0);
  const ok = (t, c) => !t.some(x => x.m.src.family === c.m.src.family) && !(oneLegend && c.m.src.legend && t.some(x => x.m.src.legend));
  const team = [];
  while (team.length < 6) {
    let best = null;
    for (const c of cand) if (!team.includes(c) && ok(team, c)) { const s = value([...team, c]); if (!best || s > best.s) best = { s, c }; }
    if (!best) break;
    team.push(best.c);
  }
  return team.map(c => c.m);
}
// 打通一个地区：从几套候选出发，把剩下的每一场都模拟一遍，逐个换人直到没有提升
function conquerTeam(pool, leaders, scoreOf, longScore, { oneLegend = true, current = [] } = {}) {
  const fights = leaders.map(l => { const foes = foesOf(l); return { foes, cap: capOf(l) }; });
  const memo = new Map();
  const at = (m, cap) => ({ p: stageAt(m.src, cap), lv: cap });
  // 平均通关率，再看最难的一场，免得卡在某一关
  const rate = t => {
    const key = t.map(m => m.src.id).sort((a, b) => a - b).join();
    if (!memo.has(key)) {
      const team = [...t].sort((a, b) => a.src.id - b.src.id), r = fights.map(f => winRate(team.map(m => at(m, f.cap)), f.foes, 200));
      memo.set(key, r.reduce((a, b) => a + b, 0) / r.length + 0.5 * Math.min(...r));
    }
    return memo.get(key);
  };
  const ok = t => new Set(t.map(m => m.src.family)).size === t.length && !(oneLegend && t.filter(m => m.src.legend).length > 1);
  const mine = current.map(id => pool.find(m => m.src.id === id)).filter(Boolean);
  const starts = [longTeam(pool, scoreOf, { oneLegend, leaders }), longTeam(pool, longScore, { oneLegend })];
  const cand = [...pool].sort((a, b) => scoreOf(b.src) - scoreOf(a.src)).slice(0, 24);
  const climb = (team, gain) => {
    let s = rate(team);
    for (let step = 0; step < 6; step++) {
      let best = null;
      team.forEach((_, i) => cand.forEach(c => {
        if (team.includes(c)) return;
        const t = team.map((m, k) => k === i ? c : m); if (!ok(t)) return;
        const v = rate(t); if (v >= s + gain && (!best || v > best.v)) best = { v, t };
      }));
      if (!best) break;
      team = best.t; s = best.v;
    }
    return { team, s };
  };
  // 决赛：几套候选都认真打一遍
  const real = t => { const r = tour(t.map(m => m.src), leaders).map(x => x.rate); return r.reduce((a, b) => a + b, 0) / r.length + 0.5 * Math.min(...r); };
  const top = [...starts, ...starts.map(t => climb(t, 1).team)].map(team => ({ team, s: real(team) })).sort((a, b) => b.s - a.s)[0];
  if (mine.length === 6 && ok(mine)) { const team = climb(mine, 4).team, v = [team, mine].map(t => ({ t, s: real(t) })).sort((a, b) => b.s - a.s)[0]; if (v.s >= top.s - 4) return v.t; } // 差不多就少换人
  return top.team;
}
// 兼顾：通关率不明显下降的前提下，尽量只用长期分高的
function balancedTeam(pool, foes, scoreOf, opt) {
  const best = recommend(pool, foes, opt);
  for (const min of [85, 75, 65, 55, 45]) {
    const part = pool.filter(m => scoreOf(m.src) >= min);
    if (new Set(part.map(m => m.src.family)).size < Math.min(6, new Set(pool.map(m => m.src.family)).size)) continue;
    const r = recommend(part, foes, opt);
    if (r && r.team.length >= best.team.length && r.rate >= best.rate - 10) return r;
  }
  return best;
}

// 评价现有队伍，并找每个位置最好的替换。所有人按 cap 级比较
function reviewTeam(team, pool, extra, foes, cap, { oneLegend = true } = {}) {
  const at = p => ({ p, lv: cap });
  const base = team.map(m => ({ ...atFull(m.p, m.lv, cap), src: m.p })), rate = winRate(base, foes);
  const members = base.map((m, i) => {
    const rest = base.filter((_, k) => k !== i);
    return { ...memberScore(m, foes), help: rate - winRate(rest, foes), swaps: [], at: m };
  });
  const seen = new Set([...team, ...base].map(m => m.p.id));
  const cand = [...pool.map(m => ({ ...m, own: true })), ...extra.map(p => ({ p, own: false }))].filter(c => !seen.has(c.p.id) && seen.add(c.p.id));
  // 能在等级上限内进化的也算一种“替换”
  const evo = base.map(m => m.p.next.filter(q => q.minLv <= cap && !q.item).map(p => ({ p, own: true, evo: true })));
  const fast = cand.map(c => ({ ...c, q: memberScore(at(c.p), foes).score })).sort((a, b) => b.q - a.q);
  const top = [...fast.filter(c => c.own).slice(0, 25), ...fast.filter(c => !c.own)];
  members.forEach((mem, i) => {
    const put = c => base.map((m, k) => k === i ? at(c.p) : m);
    const list = [...evo[i], ...top].filter(c => teamOk(put(c), oneLegend))
      .map(c => ({ ...c, est: winRate(put(c), foes, 80) })).sort((a, b) => b.est - a.est || (b.q || 0) - (a.q || 0));
    const pickN = (f, n) => list.filter(f).slice(0, 4).map(c => ({ ...c, rate: winRate(put(c), foes), score: memberScore(at(c.p), foes).score }))
      .filter(c => c.rate - rate >= 3 || (c.rate >= rate && c.score - mem.score >= 12)).sort((a, b) => b.rate - a.rate || b.score - a.score).slice(0, n);
    mem.swaps = [...pickN(c => c.evo, 1), ...pickN(c => c.own && !c.evo, 2), ...pickN(c => !c.own, 1)];
  });
  const adds = team.length < 6 ? top.filter(c => c.own && teamOk([...base, at(c.p)], oneLegend)).map(c => ({ ...c, rate: winRate([...base, at(c.p)], foes, 200) })).sort((a, b) => b.rate - a.rate).slice(0, 3) : [];
  const plan = improve(base, top.filter(c => c.own).map(c => ({ ...c, now: c.lv, lv: cap })), foes, { oneLegend, steps: 3, minGain: 4 }).plan;
  return { rate, now: winRate(team, foes), members, adds, plan };
}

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
  const next = p.next.filter(q => q.minLv <= cap && !q.item).map(q => stageAt(q, cap));
  return [p, ...next].reduce((a, b) => b.bst > a.bst ? b : a);
}
// 练满是什么样：到等级上限，路上该进化的都进化。已经超过上限的保持原样。所有页面都用它
const atFull = (src, lv, cap) => { const l = Math.max(cap, lv || 0); return { p: stageAt(src, l), src, lv: l }; };
// ---------- 长期培养价值 ----------
// 从 p 一路进化到 f 的路线，按等级取当时能用的形态（交换进化也算）
function pathTo(p, f) { const r = []; for (let x = f; x; x = byId.get(x.from)) { r.unshift(x); if (x === p) break; } return r; }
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
  if (!c.by.has(p.id)) { const v = lineAvg(p, c.leaders).avg; c.by.set(p.id, Math.round(c.rank.filter(x => x <= v + 1e-9).length / c.rank.length * 100)); }
  return c.by.get(p.id);
}
// 一支队伍从头打到尾：每一场练到该场等级时的通关率
function tour(srcs, leaders) {
  return leaders.map(l => {
    const foes = foesOf(l), cap = capOf(l);
    const t = srcs.map(p => ({ p: stageAt(p, cap), lv: cap }));
    const rate = winRate(t, foes);
    return { name: l[1].replace(/^\d+ |^\S+ /, ""), rate };
  });
}
// 每一只为什么在队里：这一章它最拿手谁、少了它差多少、往后哪几场靠它
function whyEach(team, srcs, foes, leaders = []) {
  const rate = winRate(team, foes), D = team.map(m => foes.map(f => duel(m.p, m.lv, f.p, f.lv)));
  const later = srcs.map(() => []);
  for (const l of leaders) {
    const fs = foesOf(l), cap = capOf(l);
    const s = srcs.map(p => memberScore({ p: stageAt(p, cap), lv: cap }, fs).score);
    later[s.indexOf(Math.max(...s))].push(l[1].replace(/^\d+ |^\S+ /, ""));
  }
  return team.map((m, i) => ({
    best: foes.filter((_, k) => D[i][k] > 0 && D.every(d => d[k] <= D[i][k])).map(f => f.p.name),
    beats: D[i].filter(x => x > 0).length, drop: team.length > 1 ? rate - winRate(team.filter((_, k) => k !== i), foes) : 0, later: later[i]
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
  const steps = t.map((m, i) => { const a = []; for (let l = m.lv; l < goal[i]; l++) a.push(xpNeed(l) - (l === m.lv ? m.xp : 0)); return a; }), rare = t.map(() => 0);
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
        let lv = m.lv, xp = m.xp + got[i]; while (lv < cap && xp >= xpNeed(lv)) { xp -= xpNeed(lv); lv++; }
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
// shop：刚读到的商店 {open: {道具: 是否开放}, exact: 是不是当前章节读的}。开过的不会再关，没开的以后可能会开
const evoOnce = k => EVO_ITEMS[k][1] === 500000 && k !== "link-cable";
function evoOpen(k, regions = [], shop = null) {
  const [, price, region] = EVO_ITEMS[k]; if (!price) return false;
  if (shop?.open[k]) return true; if (shop?.exact) return false;
  return !evoOnce(k) && (!region || regions.includes(region));
}
// lead：先把这些道具进化做了，再花剩下的 [[第几只, 进化成谁]]
function spendOn(team, foes, cap, res, lead = []) {
  // base：已经用道具进化到的形态；起点的等级和经验不变，每一步都从头重新分配糖果
  let t0 = team.map(m => ({ src: m.src, base: m.src, lv: m.lv, xp: (m.xp || 0) / 100 * xpNeed(m.lv), evo: [] })), goal = team.map(m => m.lv), evoItems = { ...res.items }, evoPay = 0;
  const evoBuy = {}, fit = a => a.map(m => ({ p: m.p, lv: m.lv }));
  // 战力：对眼前和接下来几场的对手有多占优。通关率到顶以后，靠它继续分出高下
  const rivals = [...foes, ...(res.ahead || [])], memo = new Map(), soft = m => {
    const k = m.p.id * 101 + m.lv; if (!memo.has(k)) { const v = rivals.map(f => edge(m.p, m.lv, f)); memo.set(k, 20 * (0.6 * v.reduce((a, b) => a + b, 0) / v.length + 0.4 * Math.max(...v))); } return memo.get(k);
  };
  const power = f => f.reduce((s, m) => s + soft(m), 0) / f.length, val = f => winRate(f, foes, 200) + 0.5 * power(f), money = res.money || 0;
  for (const [i, q] of lead) {
    const own = evoItems[q.item] > 0; if (!own) { evoPay += EVO_ITEMS[q.item][1]; evoBuy[q.item] = (evoBuy[q.item] || 0) + 1; } else evoItems = { ...evoItems, [q.item]: evoItems[q.item] - 1 };
    t0 = t0.map((x, k) => k === i ? { ...x, base: q, evo: [...x.evo, q] } : x);
  }
  let now = settle(t0, goal, evoItems, money - evoPay, res.badges, cap), cur = val(fit(now.team));
  for (let step = 0; step < 150 && (res.max || winRate(fit(now.team), foes) < 97); step++) {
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
function boostPlan(teams, foes, cap, res, { current = [], goal = null, now = 1 } = {}) {
  const seen = new Set(), key = t => t.map(m => m.src.id).sort((a, b) => a - b).join(), cur = current.length ? winRate(current.map(m => ({ p: m.src, lv: m.lv })), foes) : 0;
  const tryOut = (t, lead) => {
    const r = spendOn(t, foes, cap, res, lead), rate = winRate(r.team, foes), far = goal ? goal(r.team) : 0;
    const swaps = current.length ? t.filter(m => !current.includes(m)).length : 0, floor = Math.min(cur, 95);
    return { ...r, rate, far, start: t, same: t === current, s: now * Math.min(rate, 97) + (goal ? far : 0) - 2 * Math.max(0, floor - rate) - 0.8 * swaps - (swaps ? 2 : 0) + 0.3 * r.power - (res.max ? 0 : 3 * r.spent / Math.max(1, res.money || 1)) };
  };
  let top = [current, ...teams].filter(t => t.length && !seen.has(key(t)) && seen.add(key(t))).map(t => tryOut(t, [])).sort((a, b) => b.s - a.s)[0];
  // 上面是一点点往上加，糖果会先把钱花光。所以再试试先留钱买进化道具，更好才换
  for (let lead = [], n = 0; top && n < 2; n++) {
    let best = null; const paid = lead.reduce((a, [, q]) => a + ((res.items[q.item] || 0) > 0 ? 0 : EVO_ITEMS[q.item][1]), 0);
    top.start.forEach((m, i) => { if (!lead.some(x => x[0] === i)) for (const q of new Set([m.src, stageAt(m.src, top.team[i].lv)].flatMap(p => p.next)))
      if (q.item && !((res.items[q.item] || 0) > 0) && evoOpen(q.item, res.regions, res.shop) && EVO_ITEMS[q.item][1] <= (res.money || 0) - paid && (q.from === m.src.id || stageAt(m.src, m.lv).id === q.from)) {
        const l = [...lead, [i, q]], r = tryOut(top.start, l); if (r.s > top.s + 0.5 && (!best || r.s > best.r.s)) best = { r, l };
      } });
    if (!best) break; top = best.r; lead = best.l;
  }
  return top;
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
    .map(x => swapSome(cur, target, x, worth).team).filter(t => new Set(t.map(m => m.src.family)).size === t.length && !(oneLegend && t.filter(m => m.src.legend).length > 1));
}
// 把“一队换一队”拆成一对一对：每次挑作用最大的那一对，方便只采纳前几个
// from / to：[{src, p, lv}]，留下来的那几只用 to 里的状态
function pairSwaps(from, to, worth) {
  const same = (a, b) => a.src.id === b.src.id, pairs = [];
  let team = from.map(m => to.find(x => same(x, m)) || m), outs = from.filter(m => !to.some(x => same(x, m))), ins = to.filter(m => !from.some(x => same(x, m)));
  while (ins.length) {
    let best = null;
    for (const b of ins) for (const a of outs.length ? outs : [null]) {
      const t = a ? team.map(m => m === a ? b : m) : [...team, b], clash = new Set(t.map(m => m.src.family)).size < t.length, w = worth(t) - (clash ? 50 : 0);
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
// 这个等级路上常见的对手：非传说、这个等级该有的形态，隔几只取一只
const roadMemo = new Map();
function roadFoes(lv) {
  if (!roadMemo.has(lv)) roadMemo.set(lv, DEX.filter(p => !p.legend && p.minLv <= lv && !p.next.some(q => !q.item && q.minLv <= lv - 6)).filter((_, i) => i % 9 === 0));
  return roadMemo.get(lv);
}
// 挂机时队里每只每小时大约得多少经验（单位和 xpNeed 相同）。lo–hi：这一章路上的等级
// 全部章节平均下来：一圈约 8.5 场野生、7.8 场训练家（约 14 只），再加 4 步回血和捡东西
function xpPerHour(team, lo, hi, region) {
  const lv = Math.max(2, Math.round((lo + hi) / 2)), foes = roadFoes(lv); let hits = 0, worth = 0;
  for (const p of foes) {
    const best = team.reduce((a, m) => { const v = edge(m.p, m.lv, { p, lv }); return !a || v > a.v ? { v, m } : a; }, null).m;
    hits += Math.ceil(stat(p, lv, 0) / damage(best.p, best.lv, p, lv));
    worth += Math.sqrt(Math.max(40, Math.min(230, 58 + (p.bst - 300) * 0.75)) / 60);
  }
  hits /= foes.length; worth /= foes.length;
  const kos = 8.5 + 14, steps = kos * (2 * hits - 0.5 + 1) + 16.3 + 4 + 8.5 * 0.15 * 4;
  const perKo = (0.8 * Math.pow(lv, 2.4) + 10) / 15 * worth * (8.5 + 14 * 1.5) / kos * (1 + 0.1 / team.length) * (lv < 10 ? 1 + 2 * Math.min(1, (10 - lv) / 8) : 1);
  return perKo * kos / steps * 3600000 / AWAY.stepMs / (REGION_XP[region] || 1);
}
// 一路挂下去，每次有谁升级就记一笔：[{ms, team}]。team：[{src, lv, xp 百分比}]；boost(ms)：那时的经验果子倍数
function awayPlan(team, lo, hi, cap, region, { rate = 1, boost = () => 1, limit = 72 * 3600000 } = {}) {
  let t = team.map(m => ({ ...m, got: m.lv >= cap ? 0 : (m.xp || 0) / 100 * xpNeed(m.lv) })), speed = 0; const log = [{ ms: 0, team }], tick = 60000;
  for (let ms = tick; ms <= limit && t.some(m => m.lv < cap); ms += tick) {
    if (!speed) speed = xpPerHour(t.map(m => ({ p: m.src, lv: m.lv })), lo, hi, region) * rate * tick / 3600000;
    let up = false;
    t = t.map(m => { if (m.lv >= cap) return m; let { lv, got } = m; got += speed * boost(ms); while (lv < cap && got >= xpNeed(lv)) { got -= xpNeed(lv); lv++; up = true; } return { ...m, lv, got: lv >= cap ? 0 : got }; });
    if (up) { speed = 0; log.push({ ms, team: t.map(m => ({ ...m, xp: m.lv >= cap ? 0 : m.got / xpNeed(m.lv) * 100 })) }); }
  }
  return log;
}
// 从 a 到 b 一共涨了多少经验
const xpGained = (a, b) => { let s = b.xp / 100 * xpNeed(b.lv) - a.xp / 100 * xpNeed(a.lv); for (let l = a.lv; l < b.lv; l++) s += xpNeed(l); return s; };
// 游戏里的倒计时文字 → 毫秒
function parseLeft(t) {
  const c = t.match(/(\d+(?::\d+)+)/);
  if (c) return c[1].split(":").reduce((a, x) => a * 60 + +x, 0) * 1000;
  const g = re => +(t.match(re) || [])[1] || 0;
  return (g(/(\d+)\s*(?:h|小时|小時)/i) * 3600 + g(/(\d+)\s*(?:min|m\b|分)/i) * 60 + g(/(\d+)\s*(?:s\b|秒)/i)) * 1000;
}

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
  if (p.next.some(q => q.trade)) { s += 10; why.push(`通过交换会进化成${p.next.filter(q => q.trade).map(q => q.name).join("、")}（或者用连接线）`); }
  return { s: Math.round(s), why, top, owned };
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
if (typeof module !== "undefined") module.exports = { DEX, byId, TYPES, pickTeam, wishlist, tradeValue, parseBlocks, defenses, eff, simulate };
