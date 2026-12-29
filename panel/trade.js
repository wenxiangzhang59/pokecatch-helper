// ---------- 交换 ----------
function renderVerdict() {
  const a = lookup($("#give").value), b = lookup($("#get").value), out = $("#verdict");
  if (!a || !b) return out.replaceChildren();
  if (a.legend || b.legend) return out.replaceChildren(el("h2", { className: "bad", textContent: "换不了" }), el("p", { textContent: "传说和幻之宝可梦不能交换。" }));
  const n = dealOf(b, a), side = (label, p, why) => el("div", { className: "item plain" }, pic(p), el("span", { className: "main" }, `${label} `, el("b", { textContent: p.name }), " ", badges(p.types), el("small", { textContent: why.join("；") + "。" })));
  out.replaceChildren(el("h2", { className: recOf(n)[2], textContent: `${recOf(n)[1]}（${n} 分）` }), list([side("得到", b, tradeValue(b, known()).why), side("给出", a, giveCost(a).why)]));
}
$("#give").oninput = $("#get").oninput = renderVerdict;
// 推荐度 0–100：得到的那只对你值多少，减去给出那只的代价，50 是不赚不亏
const REC = [[80, "强烈推荐", "good"], [65, "推荐", "good"], [45, "可以考虑", "mid"], [0, "不推荐", "bad"]];
const recOf = n => REC.find(r => n >= r[0]);
let tradeRows = [], pickRows = null, pickOf = null;
const hardOf = p => { let r = p; while (r.from) r = byId.get(r.from); return r.rate <= 45 ? 15 : r.rate <= 90 ? 8 : 0; };
// 要给的那只你自己有几只（只数同样颜色、现在能用的）
function countTag(q, shiny, can) {
  const all = Object.values(state.mons).filter(m => m.id === q.id && !m.mega && !!m.shiny === shiny), n = all.filter(m => !m.lock).length, locked = all.length - n;
  const t = n ? `你有 ${n} 只` : locked ? "你有，但用不了" : can ? "你有，几只没读到" : "你没有";
  return el("span", { className: `tag have-${n ? "yes" : locked || can ? "lock" : "no"}`, textContent: t + (n && locked ? `，另 ${locked} 只锁着` : "") });
}
// 给出 q 的代价，越低越不心疼。换异色必须给异色，换普通必须给普通，所以只数同样颜色、没锁住的
function giveCost(q, shiny = false) {
  const all = Object.values(state.mons).filter(m => m.id === q.id && !m.mega), mine = all.filter(m => !m.lock && !!m.shiny === shiny);
  const n = mine.length || (!shiny && !all.length && q.id in state.box ? 1 : 0);
  const inTeam = state.team.filter(m => m.id === q.id).length, long = longOf(q), hard = hardOf(q), why = [];
  const spare = n > 1 && n > inTeam; // 有多余的，给出去一只不影响
  const lv = spare ? Math.min(...mine.map(m => m.lv || 1)) : Math.max(0, ...mine.map(m => m.lv || 0));
  let cost = 0.5 * long + hard + 0.1 * lv;
  if (spare) { cost = cost * 0.45; why.push("有多的，给一只不影响，给等级最低的"); }
  else if (inTeam) { cost += 25; why.push("正在队伍里，给了要另找人补"); }
  else if (n === 1) { cost += 8; why.push(shiny ? "你只有这一只异色" : "你只有这一只"); }
  if (shiny) why.push("要给的是异色，很难得，想清楚再换");
  why.push(`长期 ${long}，${longWord(long)}`, hard === 15 ? "野外很难再抓" : hard ? "再抓要花点时间" : "野外容易再抓");
  return { cost, why, spare, inTeam: !!inTeam };
}
function getWorth(p, unknown) {
  const h = have(p).k, fam = [...known()].some(id => byId.get(id).family === p.family), vs = versus(p);
  return 0.5 * longOf(p) + hardOf(p) + (h === "no" && !fam ? 15 : h === "no" ? 7 : 0) + (unknown ? 6 : 0) + (vs ? Math.max(-6, Math.min(8, (vs.n - 55) / 5)) : 0);
}
// 没有写明要给什么时，按给出一只普通的（代价 32）估
const dealOf = (p, q, unknown, shiny = false) => Math.round(Math.max(0, Math.min(100, 50 + getWorth(p, unknown) - (q ? giveCost(q, shiny).cost : 32))));
// 没登记的剪影不显示异色标记，要看给出的那一边
const isShiny = o => !!(o.get?.shiny || o.give?.shiny);
function rateTrade(r) { return { ...r, v: tradeValue(r.p, known(), false, r.unknown), vs: versus(r.p), rec: dealOf(r.p, r.q, r.unknown, isShiny(r.o)) }; }
// 把游戏存下来的挂单并进页面上看到的。同一只只占一行：挑最划算的给法，别的给法放在里面
let book = null;
function addBook(rows, b) {
  const by = new Map(), key = (p, shiny) => `${p.id}|${shiny ? 1 : 0}`, mineOf = (q, shiny) => Object.values(state.mons).some(m => m.id === q.id && !m.mega && !m.lock && !!m.shiny === !!shiny);
  const take = (list, all) => { for (const [a, c, n, shiny] of list) {
    const p = byId.get(baseId(a)), q = byId.get(baseId(c)); if (!p || !q || p.legend || q.legend) continue;
    const k = key(p, shiny), x = by.get(k) || { p, shiny, gives: new Map(), asks: new Map() }; by.set(k, x);
    if (mineOf(q, shiny)) { if (!x.gives.has(q.id)) x.gives.set(q.id, { q, n }); } else if (all) x.asks.set(q.id, { q, n });
  } };
  take(b.wants, false); take(b.open, true);
  for (const x of by.values()) {
    const seen = rows.filter(r => r.p === x.p && isShiny(r.o) === !!x.shiny), unknown = state.dex.length ? !state.dex.includes(x.p.id) : !!seen[0]?.unknown;
    const gives = [...x.gives.values()].map(g => ({ ...g, rec: dealOf(x.p, g.q, unknown, !!x.shiny) })).sort((a, b) => b.rec - a.rec), asks = [...x.asks.values()];
    if (seen.some(r => r.q)) { // 页面上已经写着给谁：补上页面没显示的给法
      const r = seen.find(r => r.can) || seen[0]; r.more = gives.filter(g => !seen.some(y => y.q === g.q)); r.asks = asks; continue;
    }
    if (!gives.length && !seen.length) { if (asks.length) rows.push({ p: x.p, q: null, o: { get: { id: x.p.id, shiny: !!x.shiny } }, can: false, unknown, at: 9e5, asks, note: "你没有对方要的" }); continue; }
    const row = seen[0] || { p: x.p, o: { get: { id: x.p.id, shiny: !!x.shiny } }, unknown, at: 9e5 }; if (!seen.length) rows.push(row);
    if (gives.length) { row.q = gives[0].q; row.o = { ...row.o, get: { ...row.o.get, shiny: !!x.shiny }, give: { id: gives[0].q.id, shiny: !!x.shiny } }; row.can = true; row.more = gives.slice(1); }
    row.asks = asks;
  }
  return rows;
}
// 看过的“给谁能换到谁”先记着，10 分钟内都算数：[得到谁, 给谁, 几单, 异色] → 什么时候看到的
const PAIR_MS = 10 * 60000; let pairs = new Map(), wantMe = null, asked = new Map();
function keepPairs(g) {
  const add = (get, give, shiny) => { if (get && give) pairs.set(`${get}|${give}|${shiny ? 1 : 0}`, Date.now()); };
  if (g.give) { asked.set(`${g.give.id}|${g.give.shiny ? 1 : 0}`, Date.now()); g.species.forEach(o => add(o.get.id, g.give.id, g.give.shiny)); }
  if (g.drawer) g.drawer.offers.forEach(o => o.can && add((o.get || g.drawer.get)?.id, o.give?.id, o.get?.shiny || o.give?.shiny));
  if (g.wanted.length) wantMe = { at: Date.now(), list: g.wanted.filter(w => w.n) };
  for (const [k, at] of pairs) if (Date.now() - at > PAIR_MS) pairs.delete(k);
}
const pairList = () => [...pairs.keys()].map(k => { const [a, b, c] = k.split("|").map(Number); return [a, b, 1, c]; });
// auto：跟着游戏画面自己更新的那种，不弹提示、不换页
async function readTrades(auto = false) {
  if (swapOn()) return readSwap(auto);
  const g = await readPage("#readTrade", ["trade"]); if (!g) return false;
  book = null; try { const [x] = await chrome.scripting.executeScript({ target: { tabId: g.tab }, func: collectBook }); book = x?.result || null; } catch (e) { console.warn(e); }
  if (book?.plain.length) boardPlain = { at: book.boardAt, list: book.plain };
  // 剪影不带异色标记：看“你交出…”那边是不是异色
  if (g.give ? g.give.shiny : g.wanted.length && g.wanted.every(w => w.shiny)) g.species.forEach(o => { o.get.shiny = true; });
  if (!g.wrong) keepPairs(g);
  keepOpened(g.drawer);
  const all = { wants: [...(book?.wants || []), ...pairList()], open: book?.open || [] }, kept = all.wants.length || all.open.length || dexOn() && book?.plain.length;
  if (g.wrong && !kept) { if (!auto) wrongPage("#readTrade", g, ["trade"]); return false; }
  if (g.drawer && !auto && !dexOn()) { showPick(g.drawer); return true; }
  const mon = x => x?.id ? byId.get(baseId(x.id)) : null;
  const make = (o, i) => { const p = mon(o.get); return p && !p.legend && { p, q: mon(o.give), o, can: o.can, wait: o.wait, note: o.note, unknown: !!o.get.unknown, at: o.at ?? i }; };
  let rows = g.offers.map(make).filter(Boolean);
  if (!rows.length) rows = g.species.map(make).filter(Boolean);
  if (!auto && !(dexOn() && g.drawer) && !rows.length && !kept && !g.wanted.length) {
    if (g.picking) warn("#readTrade", el("b", { textContent: "游戏正开着选宝可梦的窗口" }), el("p", { textContent: "那里列的是你能要的种类，不是别人的挂单。先关掉它，回到公告板再点一次。" }));
    else if (g.page.id) warn("#readTrade", el("b", { textContent: "没看到挂单" }), el("p", { textContent: "如果停在“我的交换”，先切到公告板。也可能还在加载，或者筛选后一个都没有。等一下再点一次。" }));
    return false;
  }
  const seen = new Set(); rows = rows.sort((a, b) => b.can - a.can).filter(r => { const k = `${r.p.id}|${r.q?.id}|${isShiny(r.o)}`; return !seen.has(k) && seen.add(k); });
  if (kept) rows = addBook(rows, all);
  tradeRows = rows; finish("trade"); if (!auto) setTradeView("all"); drawTrade(); if (dexOn()) drawDexSwap(); return true;
}
// 点过一次“读取交换页”以后，就跟着游戏画面更新：每秒多看一眼有没有变，变了才读。3 分钟没动静、离开这一页就停
let follow = null;
const stopFollow = () => { if (follow) clearInterval(follow.timer); follow = null; drawFollow(); };
const drawFollow = () => { $("#follow").replaceChildren(follow ? el("div", { className: "follow", role: "status" }, el("i"), el("span", { textContent: "正在跟着游戏画面更新，不用再点读取" }), el("button", { textContent: "停", onclick: stopFollow })) : ""); };
async function startFollow() {
  if (follow) clearInterval(follow.timer);
  const f = follow = { sig: null, last: Date.now(), busy: false }; drawFollow();
  const look = async () => {
    if (f.busy || follow !== f) return; if ($("#trade").hidden || Date.now() - f.last > 3 * 60000) return stopFollow(); f.busy = true;
    try {
      const tabs = (await chrome.tabs.query({})).filter(t => HOSTS.test(t.url || "")), tab = tabs.find(t => t.active) || tabs[0]; if (!tab) return stopFollow();
      const [x] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: peekTrade }), sig = x?.result || "";
      if (sig && f.sig !== null && sig !== f.sig) { f.last = Date.now(); await readTrades(true); } if (sig) f.sig = sig;
    } catch (e) { console.warn(e); } finally { f.busy = false; }
  };
  f.timer = setInterval(look, 1200); look(); // 马上看一眼记下现在的样子，刚读完就点开别的也跟得上
}
$("#readTrade").onclick = async () => { if (await readTrades()) startFollow(); };
// 你的哪些有人想要。先列给出去最不心疼的，点过的打勾
function wantBox() {
  const list = (wantMe && Date.now() - wantMe.at < 15 * 60000 ? wantMe.list : []).map(w => ({ ...w, q: byId.get(baseId(w.id)) })).filter(w => w.q).map(w => ({ ...w, cost: giveCost(w.q, w.shiny).cost, done: Date.now() - (asked.get(`${w.id}|${w.shiny ? 1 : 0}`) || 0) < PAIR_MS }));
  if (!list.length) return el("div", { className: "note" }, el("b", { textContent: "不用把每一种都点开" }), el("ol", { className: "how" }, ["在游戏交换页点一下“你交出…”搜索框，这里会列出你的哪些宝可梦有人想要。", "在游戏的那个列表里点其中一只，这里就写出它能换到谁。想看别的，再点下一只。"].map(t => el("li", { textContent: t }))));
  list.sort((a, b) => a.done - b.done || a.cost - b.cost);
  const left = list.filter(w => !w.done).length;
  return el("details", { className: "wants fold", open: left > 0 }, el("summary", { textContent: `你有 ${list.length} 种有人想要${left ? `，还有 ${left} 种没看` : "，都看过了"}` }),
    el("p", { className: "hint", textContent: "越靠前，给出去越不心疼。在游戏的“你交出…”列表里点它，下面就会写出能换到谁。" }),
    el("div", { className: "chips" }, list.slice(0, 40).map(w => el("span", { className: `chip${w.done ? " done" : ""}`, textContent: `${w.done ? "✓ " : ""}${w.shiny ? "异色" : ""}${w.q.name}，${w.n} 人想要` }))));
}

const where = r => r.o.pos && el("p", {}, "在游戏里找：", el("b", { textContent: r.o.pos.solo ? `从上往下第 ${r.o.pos.row} 个` : `第 ${r.o.pos.row} 排，左起第 ${r.o.pos.col} 个` }), r.o.who ? `，挂单人 ${r.o.who}` : "");
// ---------- 点开的这只：给哪只最划算 ----------
function setTradeView(v) {
  state.tView = v; save();
  $("#allView").hidden = v !== "all"; $("#pickView").hidden = v !== "pick";
  $(`#tView [value=${v}]`).checked = true;
}
document.querySelectorAll("#tView input").forEach(x => x.onchange = () => { setTradeView(x.value); if (x.value === "pick") drawPick(); });
function showPick(d) {
  const first = d.get?.id ? d.get : d.offers[0]?.get, p = first?.id && byId.get(baseId(first.id));
  setTradeView("pick");
  if (!p || !d.offers.length) { pickRows = null; drawPick(); return toast(p ? "挂单还没加载出来，等一下再读" : "没认出你点开的是哪只"); }
  pickOf = { p, src: first.src, unknown: !!first.unknown, shiny: d.offers.some(isShiny) || !!first.shiny };
  const m = new Map();
  for (const o of d.offers) { // 要同一只的挂单合并，留第一个能换的
    const q = o.give?.id ? byId.get(baseId(o.give.id)) : null, k = q ? q.id : "any", old = m.get(k);
    if (!old) m.set(k, { q, o, can: o.can, wait: o.wait, n: 1 }); else { old.n++; if (o.can && !old.can) Object.assign(old, { o, can: true, wait: o.wait }); }
  }
  pickRows = [...m.values()]; finish("trade"); drawPick();
}
function drawPick() {
  const out = $("#pickOut");
  if (!pickRows) return out.replaceChildren(el("p", { className: "hint", textContent: "在游戏的交换页点开想要的那只，等右边的挂单列表出来，再点上面的“读取交换页”。会告诉你给哪只最划算。" }));
  const { p, unknown } = pickOf, rows = pickRows.map(r => ({ ...r, c: r.q && giveCost(r.q, pickOf.shiny), rec: r.q ? dealOf(p, r.q, unknown, pickOf.shiny) : null })).sort((a, b) => (b.rec ?? -1) - (a.rec ?? -1));
  const can = rows.filter(r => r.can), no = rows.filter(r => !r.can), best = can.find(r => r.q);
  const draw = r => el("details", { className: "item" + (r.can ? "" : " off") },
    el("summary", {}, r.q ? twin(r.q, { src: r.o.give.src, sil: r.o.give.unknown }) : el("span", { className: "pic", textContent: "?" }),
      el("span", { className: "main" }, el("b", { textContent: r.q ? `给 ${pickOf.shiny ? "异色" : ""}${r.q.name}` : "给一只他缺的异色" }), " ", r.q && badges(r.q.types), r.q && countTag(r.q, pickOf.shiny, r.can), r === best && el("span", { className: "tag have-yes best", textContent: "最划算" }), r.wait && el("span", { className: "tag have-lock", textContent: "要等冷却" }),
        el("small", { textContent: (r.q ? r.c.why[0] : "由你自己挑一只") + (r.n > 1 ? `，有 ${r.n} 个人要` : "") })),
      r.rec !== null && el("span", { className: `num ${recOf(r.rec)[2]}` }, String(r.rec), el("small", { textContent: recOf(r.rec)[1] }))),
    el("div", { className: "more" }, where(r), r.q && el("p", { textContent: r.c.why.join("；") + "。" }), r.q && el("button", { textContent: "这是谁", onclick: () => showDex(r.q) })));
  const say = !best ? "这里没有你现在能换的。" : best.rec >= 65 ? `给 ${best.q.name} 最划算，可以换。` : best.rec >= 45 ? `最好的是给 ${best.q.name}，不赚不亏，看你想不想要。` : `都不太划算，最不亏的是给 ${best.q.name}，建议再等等。`;
  out.replaceChildren(...[
    el("div", { className: "score" }, twin(p, { src: pickOf.src, sil: unknown, big: true }), el("div", {}, el("small", { textContent: "你想要的" }), el("div", {}, el("b", { textContent: p.name }), " ", badges(p.types), haveTag(p), pickOf.shiny && el("span", { className: "tag", textContent: "异色" })), el("p", { textContent: say }))),
    owned().size ? null : needBox("还不知道你有哪些宝可梦，结果会不准。"),
    el("details", { className: "fold" }, el("summary", { textContent: `${p.name} 值不值得要` }), versus(p)?.node, longNode(p), el("p", { textContent: tradeValue(p, known(), false, unknown).why.join("；") + "。" })),
    can.length ? el("h2", { className: "good", textContent: `能给的 ${can.length} 种` }) : null,
    can.length ? Object.assign(list(can.map(draw)), { className: "list canlist" }) : null,
    no.length ? el("details", { className: "fold", open: !can.length }, el("summary", { textContent: `你给不了的 ${no.length} 种` }), list(no.map(draw))) : null
  ].filter(Boolean));
}
function drawTrade() {
  const all = tradeRows.map(rateTrade), out = $("#tradeOut");
  const by = { rec: (a, b) => b.rec - a.rec || b.can - a.can, vs: (a, b) => (b.vs?.n || 0) - (a.vs?.n || 0) || b.rec - a.rec, long: (a, b) => longOf(b.p) - longOf(a.p) || b.rec - a.rec, page: (a, b) => a.at - b.at }[state.tSort];
  const rows = all.filter(r => !state.tSil || r.unknown).sort(by);
  $("#tradeBar").hidden = false;
  const group = draw => {
    const can = rows.filter(r => r.can), no = rows.filter(r => !r.can);
    if (!rows.length) return [el("p", { className: "hint", textContent: state.tSil ? "没有剪影，去掉勾选看看。" : "还没有能列出来的。" })];
    return [
      el("h2", { className: "good", textContent: `能换的 ${can.length} 条` }),
      can.length ? Object.assign(list(can.slice(0, 60).map(draw)), { className: "list canlist" }) : el("p", { className: "hint", textContent: "这一页没有你现在能换的。" }),
      no.length ? el("details", { className: "fold", open: state.tNo || !can.length, ontoggle: e => { if (can.length && state.tNo !== e.target.open) { state.tNo = e.target.open; save(); } } },
        el("summary", { textContent: `现在换不了 ${no.length} 条` }), list(no.slice(0, 60).map(draw))) : null
    ];
  };
  const num = r => state.tSort === "vs" && r.vs ? el("span", { className: `num ${toneOf(r.vs.n)}` }, String(r.vs.n), el("small", { textContent: "打对手" }))
    : state.tSort === "long" ? numBox(longOf(r.p), "长期")
    : el("span", { className: `num ${recOf(r.rec)[2]}` }, String(r.rec), el("small", { textContent: recOf(r.rec)[1] }));
  out.replaceChildren(...[
    owned().size ? null : needBox("还不知道你有哪些宝可梦，推荐度会不准。"), wantBox(),
    ...group(r => el("details", { className: "item" + (r.can ? "" : " off") },
      el("summary", {}, twin(r.p, { src: r.o.get.src, sil: r.unknown, big: true }),
        el("span", { className: "main" }, el("b", { textContent: r.p.name }), " ", badges(r.p.types), isShiny(r.o) && el("span", { className: "tag", textContent: "异色" }), r.unknown && el("span", { className: "tag sil", textContent: "剪影" }), have(r.p).k !== "no" && haveTag(r.p),
          el("small", {}, r.q ? [`给 ${r.q.name}${r.wait ? "，还要等冷却" : ""} `, countTag(r.q, isShiny(r.o), r.can), r.more?.length ? `，另有 ${r.more.length} 种给法` : ""] : r.note || "")), num(r)),
      el("div", { className: "more" },
        where(r),
        r.q && el("div", { className: "swaprow" }, pic(r.p, { src: r.o.get.src }), "⇄", pic(r.q, { src: r.o.give.src }), el("span", { textContent: `要给 ${r.q.name} ` }), countTag(r.q, isShiny(r.o), r.can)),
        r.more?.length ? el("div", { className: "more-gives" }, el("b", { textContent: "还可以给：" }), r.more.slice(0, 12).map(g => el("div", { className: "swaprow" }, pic(g.q), el("span", { className: "main", textContent: g.q.name }), countTag(g.q, isShiny(r.o), true), el("span", { className: `num ${recOf(g.rec)[2]}` }, String(g.rec), el("small", { textContent: recOf(g.rec)[1] }))))) : null,
        r.asks?.length ? el("p", { textContent: `对方还想要（你没有）：${r.asks.slice(0, 10).map(x => x.q.name).join("、")}${r.asks.length > 10 ? ` 等 ${r.asks.length} 种` : ""}。` }) : null,
        r.vs && r.vs.node, longNode(r.p), el("p", { textContent: r.v.why.join("；") + "。" }), r.q && el("p", { textContent: `给出${r.q.name}：${giveCost(r.q, isShiny(r.o)).why.join("；")}。` }),
        el("button", { textContent: "这是谁", onclick: () => showDex(r.p) }))))
  ].filter(Boolean));
}
$("#tSort").onchange = e => { state.tSort = e.target.value; save(); drawTrade(); };
$("#tSil").onchange = e => { state.tSil = e.target.checked; save(); drawTrade(); };

// 行情：只写游戏交换页上现在显示的，不推算以后的。每个整点会变，过了整点就不算数
const MOODS = [["市场冷清", "bad", "异色单成交约慢四成，系统给你的异色报价也少。不急的话，先别挂异色。"], ["市场平稳", "mid", "正常速度。挂不挂都行。"], ["市场活跃", "good", "异色单成交约快 1.6 倍，系统给你的异色报价也更多。适合挂异色。"], ["市场火爆", "good", "异色单成交约快 2.5 倍，系统给你的异色报价最多。想挂异色就趁现在。"]];
const HOUR = 3600000;
function drawMood() {
  const m = state.mood, out = $("#mood"), end = m && (Math.floor(m.at / HOUR) + 1) * HOUR, left = end && end - Date.now();
  if (!m) return out.replaceChildren();
  if (left <= 0) return out.replaceChildren(el("p", { className: "hint", textContent: "行情过了整点已经变了，点上面的按钮重新读。" }));
  const [name, tone, text] = MOODS[m.lv];
  out.replaceChildren(el("div", { className: "mood" }, el("b", { className: tone, textContent: name }), el("small", { textContent: `${clockOf(end)} 会变，还有 ${spanOf(left)}` }), el("p", { textContent: text + "普通交换不受影响。" })));
}
setInterval(() => { if (!$("#trade").hidden) drawMood(); }, 20000);
