// ---------- 异色：图鉴缺口、培育屋 ----------
// 野外 1/2048（这个地区图鉴集齐后翻倍），普通的蛋 1/512，下蛋的本身是异色就是 1/16；给百变怪喂靛莓果，下一个蛋再翻倍
const EGG_MS = 4 * 36e5, WILD_SHINY = 2048, EGG_SHINY = 16, EGG_PLAIN = 512, DITTO = 132, NO_EGG = new Set([137, 442, 479, 556, 707]), SHINY_SKIP = new Set([442, 479, 610, 611, 612, 636, 637]);
const shinyList = r => DEX.filter(p => p.id >= REG_DEX[r][0] && p.id <= REG_DEX[r][1] && !p.legend && !SHINY_SKIP.has(p.id));
// 每个地区的异色图鉴：每集齐一成，这个地区的异色宝可梦能力多 2%，最多 20%
function shinyDex(ids) {
  const got = new Set(ids); return Object.fromEntries(Object.keys(REG_DEX).map(r => { const all = shinyList(r), miss = all.filter(p => !got.has(p.id)), n = all.length - miss.length, step = Math.min(10, Math.floor(n * 10 / all.length)); return [r, { n, all: all.length, up: step * 2, need: step < 10 ? Math.ceil((step + 1) * all.length / 10) - n : 0, miss }]; }));
}
const regionOfId = id => Object.keys(REG_DEX).find(r => id >= REG_DEX[r][0] && id <= REG_DEX[r][1]);
const rootOf = p => { while (p.from) p = byId.get(p.from); return p; }, canEgg = p => !p.legend && !NO_EGG.has(p.id) && p.id !== DITTO;
// 缺的每一只怎么来：grow 手上的异色养上去就有；egg 家里有异色，孵一只再养；none 这一家还没有异色
function shinyWays(miss, held) {
  const own = [...new Set(held)].map(id => byId.get(id)).filter(Boolean), out = { grow: [], egg: new Map(), none: new Map() };
  for (const p of miss) {
    let from = null; for (let q = byId.get(p.from); q && !from; q = byId.get(q.from)) if (own.includes(q)) from = q;
    if (from) { out.grow.push({ p, from }); continue; }
    const kin = own.filter(q => q.family === p.family), k = kin.length && canEgg(kin[0]) ? "egg" : "none", root = rootOf(p);
    if (!out[k].has(root.id)) out[k].set(root.id, { root, kin, miss: [] }); out[k].get(root.id).miss.push(p);
  }
  // 一个蛋最多能补几只：从蛋里那只一路养到头，算缺的有几只
  const most = (p, set) => (set.has(p) ? 1 : 0) + Math.max(0, ...p.next.map(q => most(q, set)));
  for (const k of ["egg", "none"]) out[k] = [...out[k].values()].map(x => ({ ...x, gain: most(x.root, new Set(x.miss)) }));
  out.egg.sort((a, b) => b.gain - a.gain || a.root.id - b.root.id); return out;
}
