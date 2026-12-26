// 纯计算部分：属性、配队、交换评估
const TYPES = ["一般","格斗","飞行","毒","地面","岩石","虫","幽灵","钢","火","水","草","电","超能力","冰","龙","恶","妖精"];
const DEX = DEX_RAW.map(([id,name,tw,en,types,stats,from,family,legend,rate,minLv,trade,gen]) =>
  ({id,name,tw,en,types,stats,from,family,legend:!!legend,rate,minLv,trade:!!trade,gen,bst:stats.reduce((a,b)=>a+b,0)}));
const byId = new Map(DEX.map(p => [p.id, p]));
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

function stat(p, lv, i) {
  const base = Math.floor((2 * p.stats[i] + 15) * lv / 100);
  return i === 0 ? (p.id === 292 ? 1 : base + lv + 10) : base + 5;
}
// 估算 a 打 b 一下的伤害：假设会用本系招式，威力按 70 算
function damage(a, la, b, lb) {
  const hit = (type, power, stab) => {
    const e = eff(type, b.types);
    if (!e) return 0;
    const ratio = Math.max(stat(a, la, 1) / stat(b, lb, 2), stat(a, la, 3) / stat(b, lb, 4));
    return ((2 * la / 5 + 2) * power * ratio / 50 + 2) * stab * e * 0.92;
  };
  return Math.max(hit(0, 50, 1), ...a.types.map(t => hit(t, 70, 1.5)), 1);
}
// 单挑分数：>0 占优，<0 吃亏
function duel(a, la, b, lb) {
  const kill = Math.ceil(stat(b, lb, 0) / damage(a, la, b, lb));
  const die = Math.ceil(stat(a, la, 0) / damage(b, lb, a, la));
  const first = stat(a, la, 5) >= stat(b, lb, 5) ? 0.5 : 0;
  return Math.max(-2.5, Math.min(2.5, Math.log2((die + first) / kill)));
}
// 按出场顺序整场模拟，返回 {win, left 我方剩余比例, foesLeft}
function simulate(team, foes) {
  let i = 0, j = 0;
  let mine = team.map(m => stat(m.p, m.lv, 0)), theirs = foes.map(f => stat(f.p, f.lv, 0));
  const full = mine.reduce((a, b) => a + b, 0);
  while (i < team.length && j < foes.length) {
    const a = team[i], b = foes[j];
    const da = damage(a.p, a.lv, b.p, b.lv), db = damage(b.p, b.lv, a.p, a.lv);
    if (stat(a.p, a.lv, 5) >= stat(b.p, b.lv, 5)) {
      theirs[j] -= da; if (theirs[j] > 0) mine[i] -= db;
    } else {
      mine[i] -= db; if (mine[i] > 0) theirs[j] -= da;
    }
    if (mine[i] <= 0) i++;
    if (theirs[j] <= 0) j++;
  }
  const left = mine.reduce((s, h) => s + Math.max(0, h), 0) / full;
  return { win: j >= foes.length, left, foesLeft: foes.length - j };
}
const simScore = r => r.win ? 1 + r.left : -r.foesLeft;

function bestOrder(team, foes) {
  let best = null;
  const go = (done, rest) => {
    if (!rest.length) {
      const r = simulate(done, foes), s = simScore(r);
      if (!best || s > best.s) best = { s, r, team: done };
      return;
    }
    rest.forEach((m, k) => go([...done, m], [...rest.slice(0, k), ...rest.slice(k + 1)]));
  };
  go([], team);
  return best;
}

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
  return team.length ? bestOrder(team, foes) : null;
}

// ---------- 队伍评分 ----------
// 固定种子的随机数：同样的队伍每次得到同样的分数，换人前后也能公平比较
function rng(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// 模拟 n 场，返回胜率 0–100。带伤害浮动、暴击、未命中，外加一个“招式好坏未知”的整体浮动
function winRate(team, foes, n = 400) {
  if (!team.length) return 0;
  const D = team.map(a => foes.map(b => damage(a.p, a.lv, b.p, b.lv)));
  const B = team.map(a => foes.map(b => damage(b.p, b.lv, a.p, a.lv)));
  const F = team.map(a => foes.map(b => stat(a.p, a.lv, 5) >= stat(b.p, b.lv, 5)));
  const H = team.map(a => stat(a.p, a.lv, 0)), G = foes.map(b => stat(b.p, b.lv, 0));
  let wins = 0;
  for (let k = 0; k < n; k++) {
    const r = rng(k * 7919 + 17);
    const luck = Math.exp(0.35 * Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(6.2832 * r()));
    const roll = () => { const x = r(); return x < 0.05 ? 0 : (0.92 + 0.16 * r()) * (x > 0.958 ? 1.5 : 1); };
    let i = 0, j = 0, h = H[0], g = G[0];
    for (let t = 0; t < 400 && i < team.length && j < foes.length; t++) {
      const me = D[i][j] * luck * roll(), it = B[i][j] * roll();
      if (F[i][j]) { g -= me; if (g > 0) h -= it; } else { h -= it; if (h > 0) g -= me; }
      if (h <= 0) h = H[++i];
      if (g <= 0) g = G[++j];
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
      if (!best || s > best.s) best = { s, t, out: m.p, in: c, i };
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
    const r = improve(t, cand, foes, { oneLegend, steps: 6, minGain: 1 }), o = bestOrder(r.team, foes).team;
    return [r, { team: o, rate: winRate(o, foes) }];
  });
  const best = done.sort((a, b) => b.rate - a.rate)[0] || null;
  // 能少换就少换：从现在的队伍出发，提升不到 3% 的不换；结果差不多就用它
  const mine = current.map(id => pool.find(m => (m.src || m.p).id === id)).filter(Boolean);
  if (best && mine.length === 6 && teamOk(mine, oneLegend)) {
    let r = improve(mine, cand, foes, { oneLegend, steps: 6, minGain: 3 });
    const o = bestOrder(r.team, foes).team, or = winRate(o, foes);
    if (or - r.rate >= 3) r = { team: o, rate: or };
    if (r.rate >= best.rate - 3) return r;
  }
  return best;
}

// 长期阵容：六只合起来，在全部地区的守关战里都有人能打（后期的仗更重要）
function longTeam(pool, scoreOf, { oneLegend = true, leaders = LEADERS } = {}) {
  const cand = [...pool].sort((a, b) => scoreOf(b.src) - scoreOf(a.src)).slice(0, 40).map(m => {
    const path = pathTo(m.src, lineAvg(m.src, leaders).final);
    return { m, v: leaders.map(l => { const foes = l[2].map(([id, lv]) => ({ p: byId.get(id), lv })), lv = Math.max(...foes.map(f => f.lv)); return memberScore({ p: onPath(path, lv), lv }, foes).score * lv; }) };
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
  const fights = leaders.map(l => { const foes = l[2].map(([id, lv]) => ({ p: byId.get(id), lv })); return { foes, cap: Math.max(...foes.map(f => f.lv)) }; });
  const path = new Map(), memo = new Map();
  const at = (m, cap) => { if (!path.has(m.src.id)) path.set(m.src.id, pathTo(m.src, lineAvg(m.src, leaders).final)); return { p: onPath(path.get(m.src.id), cap), lv: cap }; };
  // 平均通关率，再看最难的一场，免得卡在某一关
  const rate = t => {
    const key = t.map(m => m.src.id).sort((a, b) => a - b).join();
    if (!memo.has(key)) {
      const team = [...t].sort((a, b) => a.src.id - b.src.id), r = fights.map(f => winRate(team.map(m => at(m, f.cap)), f.foes, 100)); // 只是比较高低，100 场够用
      memo.set(key, r.reduce((a, b) => a + b, 0) / r.length + 0.5 * Math.min(...r));
    }
    return memo.get(key);
  };
  const ok = t => new Set(t.map(m => m.src.family)).size === t.length && !(oneLegend && t.filter(m => m.src.legend).length > 1);
  const mine = current.map(id => pool.find(m => m.src.id === id)).filter(Boolean);
  const starts = [longTeam(pool, scoreOf, { oneLegend, leaders }), longTeam(pool, longScore, { oneLegend })];
  const cand = [...pool].sort((a, b) => scoreOf(b.src) - scoreOf(a.src)).slice(0, 18);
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
  // 决赛：几套候选都用最佳出场顺序认真打一遍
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
  const base = team.map(m => at(m.p)), rate = winRate(base, foes);
  const members = base.map((m, i) => {
    const rest = base.filter((_, k) => k !== i);
    return { ...memberScore(m, foes), help: rate - winRate(rest, foes), swaps: [] };
  });
  const seen = new Set(team.map(m => m.p.id));
  const cand = [...pool.map(m => ({ ...m, own: true })), ...extra.map(p => ({ p, own: false }))].filter(c => !seen.has(c.p.id) && seen.add(c.p.id));
  // 能在等级上限内进化的也算一种“替换”
  const evo = base.map(m => m.p.next.filter(q => q.minLv <= cap && !q.trade).map(p => ({ p, own: true, evo: true })));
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
  let order = null;
  if (team.length > 1 && rate < 97) {
    const o = bestOrder(base, foes).team, r = winRate(o, foes);
    if (r - rate >= 4) order = { team: o, rate: r };
  }
  const plan = improve(base, top.filter(c => c.own).map(c => ({ ...c, now: c.lv, lv: cap })), foes, { oneLegend, steps: 3, minGain: 4 }).plan;
  return { rate, now: winRate(team, foes), members, adds, order, plan };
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
  const next = p.next.filter(q => q.minLv <= cap && !q.trade).map(q => stageAt(q, cap));
  return [p, ...next].reduce((a, b) => b.bst > a.bst ? b : a);
}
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
      const foes = l[2].map(([id, lv]) => ({ p: byId.get(id), lv })), lv = Math.max(...foes.map(x => x.lv));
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
    const foes = l[2].map(([id, lv]) => ({ p: byId.get(id), lv })), cap = Math.max(...foes.map(f => f.lv));
    const t = srcs.map(p => ({ p: stageAt(p, cap), lv: cap }));
    let rate = winRate(t, foes); if (rate < 95) rate = Math.max(rate, winRate(bestOrder(t, foes).team, foes)); // 稳赢的就不用再找最佳顺序
    return { name: l[1].replace(/^\d+ |^\S+ /, ""), rate };
  });
}
// 每一只为什么在队里：这一章它最拿手谁、少了它差多少、往后哪几场靠它
function whyEach(team, srcs, foes, leaders = []) {
  const rate = winRate(team, foes), D = team.map(m => foes.map(f => duel(m.p, m.lv, f.p, f.lv)));
  const later = srcs.map(() => []);
  for (const l of leaders) {
    const fs = l[2].map(([id, lv]) => ({ p: byId.get(id), lv })), cap = Math.max(...fs.map(f => f.lv));
    const s = srcs.map(p => memberScore({ p: stageAt(p, cap), lv: cap }, fs).score);
    later[s.indexOf(Math.max(...s))].push(l[1].replace(/^\d+ |^\S+ /, ""));
  }
  return team.map((m, i) => ({
    best: foes.filter((_, k) => D[i][k] > 0 && D.every(d => d[k] <= D[i][k])).map(f => f.p.name),
    beats: D[i].filter(x => x > 0).length, drop: team.length > 1 ? rate - winRate(team.filter((_, k) => k !== i), foes) : 0, later: later[i]
  }));
}
const longWord = n => n >= 80 ? "值得长期养" : n >= 50 ? "够用" : "过渡用";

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
  if (p.next.some(q => q.trade)) { s += 10; why.push(`通过交换会进化成${p.next.filter(q => q.trade).map(q => q.name).join("、")}（可能需要道具）`); }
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
