// ---------- 先练谁、先抓谁 ----------
// 从手上现在的宝可梦出发，一步一步挑：练一只、抓一只普通的来练、或者抓一只神兽。
// 每一步都看它能让剩下的神兽一共快多少（拿它换进现在最好的那队里打一遍），快得多的先做；没有特别划算的，就先抓神兽：主要看多快能到手，再看它能帮后面多少、能不能开新的（两种存档上试过几种权重，这样排总时间最短）。抓到的神兽也算进手上的宝可梦
const ROUTE_CAP = 300 * 36e5, RT_H = 36e5; // 还打不过的，按 300 小时算，这样能让它变得打得过的就很值
const routeMs = (z, r, tries) => r.win < 0.02 ? ROUTE_CAP * (1 + r.left) : Math.min(ROUTE_CAP, huntMs(z, r, tries));
// 算不算变好了：打得过的看快了几成，打不过的看它剩的血少了没有
const routeBetter = (b, a, d) => a.r.win < 0.02 && b.r.win < 0.02 ? a.r.left - b.r.left > d / 6 : b.ms < a.ms * (1 - d);
// zones 还没抓的，抓过的也可以放进来（写在 have 里）：不再排去抓，只用来看练谁有用；poolOf(z) 那个地区现在能用的；raises [{ m, to, cost }] 能练的；gets [{ p, cost }] 能去抓来练的
// ready(z, got) 条件：ok 现在能不能去，prep 还要先花多久准备，plain 缺的普通宝可梦；got 是这条路上已经抓到的
function* routeSteps({ zones, poolOf, raises, gets, ready, triesOf, have = new Set(), tell = () => {} }) {
  const worth = new Map(), W = (z, m) => { let a = worth.get(m); if (!a) worth.set(m, a = new Map()); let v = a.get(z); if (v === undefined) { const x = versusBoss(z, m), w = x.worst ? x.worst.s * z.pw : 1; v = x.main.s * Math.sqrt(x.hp / w) / (m.shiny ? 1 : Math.max(1, m.p.rank ? 1.15 ** (m.p.rank * 0.25) : 1)); a.set(z, v); } return v; };
  const now = new Map(), run = (z, t, n) => { const r = bossRate(t, z, n); return { team: t, r, ms: routeMs(z, r, triesOf(z)) }; };
  let done = 0; const all = zones.length * 3;
  for (const z of zones) { const pool = poolOf(z), b = pool.length ? yield* huntSteps(z, pool, false) : null; now.set(z, b ? run(z, b.team, 300) : { team: [], r: { win: 0, left: 1, steps: 1 }, ms: ROUTE_CAP * 2 }); tell(++done / all); yield; }
  // 新来的 x 换进现在这队：old 是它练之前的样子，在队里就直接换掉；不在就换最弱的两只试试
  const lowest = (z, t) => t.reduce((a, m) => Math.min(a, W(z, m)), Infinity), fits = (z, x, old) => { const t = now.get(z).team; return old && t.includes(old) || t.length < 6 || W(z, x) > lowest(z, t) * 1.05; };
  const join = (z, x, old, n) => {
    const t = now.get(z).team, tries = old && t.includes(old) ? [t.map(m => m === old ? x : m)] : t.length < 6 && huntOk(t, x) ? [t.concat(x)] : t.slice().sort((a, b) => W(z, a) - W(z, b)).filter(m => huntOk(t.filter(y => y !== m), x)).slice(0, 2).map(m => t.map(y => y === m ? x : y));
    let best = null; for (const s of tries) { const r = run(z, s, n); if (!best || r.ms < best.ms) best = r; } return best;
  };
  const okFor = (it, z) => !it.for || it.for(z), count = it => zones.filter(z => okFor(it, z) && fits(z, it.to, it.m)).length, top = (a, n) => a.map(it => ({ it, n: count(it) })).filter(x => x.n).sort((x, y) => y.n - x.n || x.it.cost - y.it.cost).slice(0, n).map(x => x.it);
  const items = [...top(raises, 22), ...top(gets.map(g => ({ ...g, k: "get", to: { p: g.p, lv: 100, shiny: false } })), 12), ...zones.filter(z => !have.has(z)).map(z => ({ k: "catch", z, to: { p: byId.get(z.id) || z.p, lv: 100, shiny: false }, cost: 0 }))].map(it => ({ k: "raise", ...it, pair: new Map() }));
  // 每一样单独能让哪几只快多少。只算一遍，后面拿它和当时的队伍比
  let k = 0; const pairUp = function* (it, zs) { it.pair.clear(); for (const z of zs) if (it.z !== z && okFor(it, z) && fits(z, it.to, it.m)) { const b = join(z, it.to, it.m, 90); if (b && routeBetter(b, now.get(z), 0.08)) it.pair.set(z, b.ms); yield; } };
  for (const it of items) { yield* pairUp(it, zones); tell((zones.length + 2 * zones.length * ++k / items.length) / all); }
  let fresh = true; const got = new Set(), left = new Set(zones), out = [], saves = (it, all) => { let s = 0; for (const [z, ms] of it.pair) if (left.has(z) && (all || !have.has(z))) s += Math.max(0, now.get(z).ms - ms); return s; };
  const take = function* (it, row) {
    items.splice(items.indexOf(it), 1); fresh = false; const help = []; if (it.z) left.delete(it.z);
    for (const z of left) if (okFor(it, z) && fits(z, it.to, it.m)) { const b = join(z, it.to, it.m, 250), a = now.get(z); if (b && routeBetter(b, a, 0.04)) { help.push([z.id, a.ms - b.ms]); now.set(z, b); } yield; }
    out.push({ ...row, help: help.sort((a, b) => b[1] - a[1]).map(x => x[0]) });
  };
  for (;;) {
    const can = [], lock = new Map(); for (const z of left) if (!have.has(z)) { const r = ready(z, got); if (r.ok) { can.push(z); lock.set(z, r); } }
    // 练和抓来练：省下的时间要明显比花的多才值得先做
    const pick = (stuck, all) => items.filter(x => !x.z).map(it => ({ it, s: saves(it, all) })).filter(x => x.s > (stuck ? 0 : x.it.cost * 1.5 + 2 * RT_H)).sort((a, b) => b.s / b.it.cost - a.s / a.it.cost)[0]; let train = pick();
    const score = it => 10 * now.get(it.z).ms + lock.get(it.z).prep - saves(it) - 3 * RT_H * (lock.get(it.z).opens || 0), next = items.filter(x => x.z && lock.has(x.z) && now.get(x.z).r.win >= 0.02).map(it => ({ it, s: score(it) })).sort((a, b) => a.s - b.s)[0];
    // 没什么好抓的了：对着现在的队伍，重新看看还有谁值得练
    if (!train && (!next || now.get(next.it.z).ms > 5 * RT_H)) { if (!fresh) { for (const it of items) if (!it.z) yield* pairUp(it, left); fresh = true; train = pick(); } if (!train && !next) train = can.length && pick(true) || pick(false, true); } // 都抓完了，才轮到为了再打一遍去练
    if (train && (!next || train.s / train.it.cost > 3 || train.s > now.get(next.it.z).ms)) { const it = train.it; yield* take(it, it.k === "raise" ? { k: "raise", uid: it.uid, to: it.to.p.id } : { k: "get", id: it.p.id }); yield; continue; }
    if (!next) break;
    const z = next.it.z, f = run(z, now.get(z).team, 500), l = lock.get(z); got.add(z.id); got.add(z.base); for (const i of l.plain) got.add(i);
    yield* take(next.it, { k: "catch", z: z.id, win: f.r.win, ms: huntMs(z, f.r, triesOf(z)), team: f.team.map(m => m.p.name), prep: l.plain.length }); yield;
  }
  return { rows: out, rest: [...left].filter(z => !have.has(z)).map(z => ({ z: z.id, win: now.get(z).r.win, ok: ready(z, got).ok })) };
}
