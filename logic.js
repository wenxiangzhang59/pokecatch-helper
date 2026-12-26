// 纯计算部分：属性、配队、交易评估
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

// 交易价值（0–100 左右）及理由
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
  if (p.next.some(q => q.trade)) { s += 10; why.push(`通过交易会进化成${p.next.filter(q => q.trade).map(q => q.name).join("、")}（可能需要道具）`); }
  return { s: Math.round(s), why, top, owned };
}
function compareTrade(give, get, box, unseen = false) {
  if (give.legend || get.legend) return { verdict: "换不了", tone: "bad", text: "传说和幻之宝可梦不能交易。" };
  const g = tradeValue(get, box, false, unseen);
  // 送出去的那只不计“已拥有”加减分
  const others = new Set([...box].filter(id => id !== give.id));
  const v = tradeValue(give, others, true);
  const d = g.s - v.s;
  const [verdict, tone] = d >= 12 ? ["值得换", "good"] : d >= -8 ? ["差不多", "mid"] : ["不划算", "bad"];
  return { verdict, tone, get: g, give: v, d };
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
if (typeof module !== "undefined") module.exports = { DEX, byId, TYPES, pickTeam, wishlist, compareTrade, tradeValue, parseBlocks, defenses, eff, simulate };
