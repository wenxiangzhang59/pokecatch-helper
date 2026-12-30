// ---------- 异色：图鉴缺口、培育屋 ----------
// 野外 1/2048（这个地区图鉴连幻之宝可梦一起集齐后翻倍），普通的蛋 1/512，下蛋的本身是异色就是 1/16；给百变怪喂靛莓果，下一个蛋再翻倍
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

// ---------- 异色交换 ----------
// 稀有度：0 常见 1 少见 2 稀有 3 传说。异色只能换同一档的
const TIERS = ["常见", "少见", "稀有", "传说"], TIER_RAW = "2222222220110110110101010101011011010101010110101010101010101101201101101011010101001010112012001010101012210111201010101122222102221222222222233322233222222222010101011010000201012101110110010012201001001202011222001010110102102101200122220233322233322222222201010111101101101011121101222011011010001110120101111100101010100100110101001101010122222221010111100101101110222222333333333322222222201101010110122220110100111011010111011010100012222112010101101201112112221221122111233333333333333322222222201011011212120101101011012220111111111101101010011012010100122220122010110112201101201010120101011112010112220120101210101212121022222333333333333222222222010110111211212011011122222121201120122222222222201121212333333", tierOf = p => +TIER_RAW[p.id - 1] || 0;
const NO_SWAP = new Set([DITTO, ...SHINY_SKIP]), swapOk = p => p && !p.legend && !NO_SWAP.has(p.id);
// 手上有这些异色时，这一家里还缺的有哪几只弄得到：能养上去的，和能孵的
function shinyReach(family, held, miss) {
  const kin = held.filter(q => q.family === family), lack = miss.filter(p => p.family === family); if (!kin.length) return [];
  const up = p => { for (let q = p; q; q = byId.get(q.from)) if (kin.includes(q)) return true; return false; };
  return lack.map(p => ({ p, by: up(p) ? "grow" : kin.some(canEgg) ? "egg" : "" })).filter(x => x.by);
}
// 换到 p 值多少：now 它本身就是缺的；fresh 有了它才弄得到的；not 本来就能自己弄到的
function swapGain(p, held, miss) {
  const now = miss.includes(p), before = shinyReach(p.family, held, miss).map(x => x.p), after = shinyReach(p.family, [...held, p], miss).map(x => x.p);
  const fresh = after.filter(q => !before.includes(q)), quick = now && before.includes(p); return { now, fresh, quick, score: fresh.length * 10 + (now ? 4 : 0) + (fresh.length ? tierOf(p) * 3 : 0) };
}
// 换走一只 q 亏多少：lost 以后补不了的；slow 本来养上去就行、以后要孵的
function swapLoss(q, held, miss) {
  const i = held.indexOf(q), rest = held.filter((_, k) => k !== i), a = shinyReach(q.family, held, miss), b = shinyReach(q.family, rest, miss);
  const lost = a.filter(x => !b.some(y => y.p === x.p)).map(x => x.p), slow = a.filter(x => x.by === "grow" && b.some(y => y.p === x.p && y.by === "egg")).map(x => x.p); return { lost, slow, more: rest.includes(q), cost: lost.length * 10 + slow.length * 3 };
}
