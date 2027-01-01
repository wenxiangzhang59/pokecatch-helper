// ---------- 先练谁、先抓谁 ----------
// 神兽页的“先抓谁”：按你的盒子排出来的一张清单。排一次记着，练好、抓到的自己打勾
let routing = null, routeAll = false; // routing：正在排的那次 { pct }
const routeGot = (x, h) => x.k === "catch" ? h.own.includes(x.z) : x.k === "raise" ? state.mons[x.uid]?.lv >= 100 && state.mons[x.uid].id === x.to : Object.values(state.mons).some(m => byId.get(m.id)?.family === byId.get(x.id).family);
const routeRows = () => (state.route?.rows || []).filter(x => x.k !== "raise" || state.mons[x.uid]); // 练的那只换出去了就不列
const routeNext = () => { const h = huntInfo(); return h && routeRows().find(x => !routeGot(x, h)); };
// 条件里没直说、但要先有的神兽：解谜题要带上的、掉落要先抓到的
const ROUTE_PRE = { regigigas: [377, 378, 379], keldeo: [638, 639, 640], landorus: [641, 642], "reveal-glass": [645] };
const PREP_H = { 1: 2, 2: 3, 4: 5, 6: 12, 8: 24, 10: 24 };
async function runRoute() {
  const h = huntInfo(); if (!h || routing) return; const me = routing = { pct: 0 }; drawRoute();
  const rows = zoneRows(), need = rows.filter(r => !r.own), zones = (need.length < 12 ? rows : need).map(r => r.z), have = new Set(rows.filter(r => r.own).map(r => r.z)), isZone = id => ZONES.some(z => z.id === id || z.base === id), pools = new Map(), poolOf = z => { const k = state.link ? (state.link.to === z.reg) + "" : ""; if (!pools.has(k)) pools.set(k, huntPool(z)); return pools.get(k); };
  // 能练的：还没满级或还能进化的。糖果够升满的几乎不花时间，别的按还差多少经验估
  let total = 0; for (let l = 5; l < 100; l++) total += xpNeed(l); const raises = [], of = new Map();
  for (const z of zones) for (const m of poolOf(z)) { let it = of.get(m); if (!it) { const to = maxed(m), uid = m.lv < 100 && Object.keys(state.mons).find(u => { const x = state.mons[u]; return x.lv === m.lv && !x.shiny === !m.shiny && mineSrc(x).id === m.p.id && (x.rank || 0) === (m.p.rank || 0); }); it = uid ? { m, to: { p: to.p, lv: 100, shiny: !!m.shiny }, uid, for: w => poolOf(w).includes(m), cost: (x => x.reach >= 100 ? 0.5 : 0.5 + 12 * x.need / total)(levelPlan(state.mons[uid])) * RT_H } : 0; of.set(m, it); if (it) raises.push(it); } }
  const fam = new Set(Object.values(state.mons).map(m => byId.get(m.id)?.family)), gets = DEX.filter(p => !p.legend && !fam.has(p.family) && !p.next.length && longOf(p) >= 65).map(p => ({ p, way: selfWay(p, h) })).filter(x => x.way.ms < 2 * 864e5).map(x => ({ p: x.p, cost: x.way.ms + 12 * RT_H }));
  const ready = (z, got) => {
    const needs = huntNeeds(z, { ...h, own: [...h.own, ...got], dex: [...h.dex, ...got] }).filter(n => n.have < n.need); let prep = 0, ok = needs.every(n => (ROUTE_PRE[n.key] || []).every(i => h.own.includes(i) || got.has(i))); const plain = [];
    for (const n of needs) { if (/联盟$/.test(n.t) && !n.miss) ok = false; else if (n.miss) for (const i of n.miss) { if (isZone(i)) ok = false; else { plain.push(i); prep += PREP_H[selfWay(byId.get(i), h).ease] || 12; } } else if (/精英/.test(n.t)) prep += 15; else if (/蛋$/.test(n.t)) prep += 4 * (n.need - n.have); else if (/登记/.test(n.t)) prep += 2 * (n.need - n.have); else prep += n.how && /谜题/.test(n.t) ? 1 : 8 * (1 - n.have / n.need) + 2; }
    return { ok, prep: prep * RT_H, plain, opens: zones.filter(w => w !== z && !have.has(w) && !got.has(w.id) && w.need?.some(([k, a]) => k === "owns" ? a.includes(z.id) : (ROUTE_PRE[a] || []).includes(z.id))).length };
  };
  const r = await huntSim(routeSteps({ zones, poolOf, raises, gets, ready, triesOf, have, tell: x => { me.pct = x; const n = $("#routeNow"); if (n) n.style.width = `${Math.round(Math.min(1, x) * 100)}%`; } }), () => routing === me);
  if (routing !== me) return; routing = null; if (r) { state.route = { at: Date.now(), ...r }; state.route.sign = routeSign(); save(); } if (pageNow === "legend") drawLegends(); if (pageNow === "today") drawToday();
}
// 有变化才提醒重排：多了新的强力宝可梦、游戏改了数值。抓到清单上的、练好清单上的不算
const routeSign = () => { const mine = new Set(state.route.rows.map(x => x.uid)), fams = new Set(state.route.rows.filter(x => x.k === "get").map(x => byId.get(x.id).family)); return ZONES.reduce((a, z) => (Math.imul(a, 31) + Math.round(z.hp * 1000) + Math.round(z.pw * 1000)) | 0, 7) + "|" + Object.entries(state.mons).filter(([u, m]) => m.lv >= 60 && !mine.has(u) && !byId.get(m.id)?.legend && !fams.has(byId.get(m.id)?.family)).length; };
function routeRow(x, i, h, cur) {
  const names = ids => { const a = ids.map(k => ZONES.find(z => z.id === k)).filter(z => z && !h.own.includes(z.id)).map(z => z.name); return !a.length ? ids.length ? `再打抓过的 ${ids.length} 只神兽` : "" : `${a.slice(0, 3).join("、")}${a.length > 3 ? `等 ${a.length} 只` : ""}`; }, help = names(x.help || []), tag = (t, c) => el("span", { className: `tag ${c}`, textContent: t });
  let p, name, lines, go, kind;
  if (x.k === "catch") {
    const r = zoneRows().find(r => r.z.id === x.z), z = r.z; p = z.p; name = z.name; kind = tag("抓神兽", "best"); go = () => huntFor(z.id);
    lines = [`${placeOf(z)}${z.when ? `，${WHEN_TXT[z.when].replace(/（.*/, "")}` : ""}`, `到那时${winTextOf(x.win)}，${avg(x.ms)}抓到`, !r.open && `先要：${r.left.map(n => n.t + (n.miss?.length && n.miss.length <= 3 ? `，缺${n.miss.map(k => byId.get(k)?.name || zoneOf(k)?.name || k).join("、")}` : n.need > 1 ? ` ${n.have.toLocaleString()}/${n.need.toLocaleString()}` : "")).join("；")}`, help && `抓到后带上它，${help}更快`];
  } else if (x.k === "raise") {
    const m = state.mons[x.uid], src = m ? mineSrc(m) : byId.get(x.to), last = byId.get(x.to); p = src; name = `${m?.shiny ? "异色" : ""}${src.name}`; kind = tag("练", "have-yes"); go = () => m && openMon(x.uid);
    lines = [m ? `现在 Lv.${m.lv}，练到 100 级${last && last.id !== src.id ? `，养成${last.name}` : ""}` : "", help && `练好后${help}更快`];
  } else { p = byId.get(x.id); name = p.name; kind = tag("抓来练", "have-yes"); go = () => showDex(p); lines = [`你还没有这一家。${selfWay(p, h).text}`, help && `练到 100 级后${help}更快`]; }
  return el("button", { className: "lrow" + (cur ? " on" : ""), onclick: go }, el("span", { className: "rank", textContent: i }), pic(p), el("span", { className: "main" }, el("b", { textContent: name }), kind, cur ? tag("现在做", "best") : null, lines.filter(Boolean).map(t => el("small", { textContent: t }))), el("span", { className: "arrow", textContent: "›" }));
}
const winTextOf = w => w >= 0.995 ? "几乎必赢" : `打赢 ${winText(w)}`;
function drawRoute(box = $("#routeBox")) {
  const h = huntInfo(), r = state.route; if (!box || !h) return;
  const go = (first, text) => el("button", { id: "runRoute", className: (first ? "primary " : "") + "wide", textContent: text, onclick: runRoute });
  if (routing) return box.replaceChildren(el("div", { className: "sim", role: "status" }, el("i"), el("span", {}, el("b", { textContent: "模拟中…" }), el("small", { textContent: "拿你的宝可梦一只一只试，要一两分钟。可以先去看别的页，侧边栏别关" }), el("span", { className: "bar" }, el("i", { id: "routeNow", style: `width:${Math.round(routing.pct * 100)}%` })))));
  if (!r?.rows) return box.replaceChildren(el("p", { textContent: "按你现在有的宝可梦，排个先后：先练谁、先抓哪只神兽，抓到的又能帮着抓谁。" }), go(true, "排一下先抓谁"), el("p", { className: "hint", textContent: "要一两分钟，排好会记住。" }));
  const todo = routeRows().filter(x => !routeGot(x, h)), done = routeRows().filter(x => routeGot(x, h)), show = routeAll ? todo : todo.slice(0, 15), rest = (r.rest || []).filter(x => !h.own.includes(x.z)), hard = rest.filter(x => x.ok), shut = rest.filter(x => !x.ok), zn = a => a.map(x => ZONES.find(z => z.id === x.z)?.name).join("、"), old = r.sign !== routeSign();
  box.replaceChildren(...[el("p", { className: "hint", textContent: "从上往下做。排在前面的，要么很快能抓到，要么抓到、练好以后能让后面的快很多。点一行看怎么配队、怎么练。" }),
    old ? [el("p", { textContent: "你的宝可梦有变化，可以重新排一遍。" }), go(true, "重新排一遍")] : null,
    todo.length ? el("div", { className: "list", id: "routeList" }, show.map((x, i) => routeRow(x, done.length + i + 1, h, !i))) : el("p", { textContent: rest.length ? "清单上的都做完了。" : zoneRows().every(r => r.own) ? "神兽都抓齐了，该练的也都练好了！" : "清单上的都做完了，可以重新排一遍。" }),
    todo.length > show.length ? el("button", { className: "wide", textContent: `显示后面的 ${todo.length - show.length} 步`, onclick: () => { routeAll = true; drawRoute(); } }) : null,
    hard.length ? el("p", {}, el("b", { textContent: `练满也还打不稳的 ${hard.length} 只：` }), `${zn(hard)}。先把前面的抓了，再给主力喂方块、进阶。`) : null,
    shut.length ? el("p", {}, el("b", { textContent: `条件还差得远的 ${shut.length} 只：` }), `${zn(shut)}。在“还没开放”里看差什么。`) : null,
    done.length ? el("details", { className: "fold" }, el("summary", { textContent: `做完的 ${done.length} 步` }), el("div", { className: "list" }, done.map(x => el("div", { className: "lrow plain" }, pic(x.k === "catch" ? ZONES.find(z => z.id === x.z).p : byId.get(x.k === "raise" ? x.to : x.id)), el("span", { className: "main" }, el("b", { textContent: `✓ ${x.k === "catch" ? `抓到${ZONES.find(z => z.id === x.z).name}` : `${x.k === "raise" ? "练好" : "抓到"}${byId.get(x.k === "raise" ? x.to : x.id).name}`}` })))))) : null,
    old ? null : go(false, "重新排一遍"), el("p", { className: "hint", textContent: "时间按一直用最快速度打算，到处跑的没算等它出现的时间，练级要多久是粗估。没算方块、进阶和抓捕果子。" })].flat().filter(Boolean));
}
