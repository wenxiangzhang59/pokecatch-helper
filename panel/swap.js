// ---------- 异色交换 ----------
// 收集时换异色不看能不能打，只看补不补得了图鉴：拿多出来的，换自己弄不到的
const swapOn = () => modeNow() === "hunt" && state.swapShiny;
function drawSwapKind() {
  const hunt = modeNow() === "hunt", on = swapOn(); $("#swapKind").hidden = !hunt; $(`#swapKind [value="${state.swapShiny ? 1 : ""}"]`).checked = true;
  $("#tradeLead").textContent = on ? "拿多出来的异色，换你缺的异色。先在游戏里点“娱乐 → 交换”，再点下面的按钮。之后在游戏里点开哪一只，这里就比较里面哪一单最划算。" : "挑出值得换的。先在游戏里点“娱乐 → 交换”，再点下面的按钮。之后在游戏里点什么，这里会跟着更新。";
  if (dexOn()) $("#tradeLead").textContent = "拿多出来的，换你图鉴缺的。先在游戏里点“娱乐 → 交换”，再点下面的按钮。之后在游戏里点开哪一只，这里就比较里面哪一单最划算。";
  $("#swapOut").hidden = !on; $("#swapDex").hidden = !dexOn(); $("#plainTrade").hidden = on || dexOn(); $("#toDex").hidden = !hunt; if (on) drawSwap(); else if (dexOn()) drawDexSwap();
}
$("#toDex").onclick = () => { state.swapFight = false; save(); drawSwapKind(); };
$("#swapKind").onchange = e => { state.swapShiny = !!e.target.value; save(); drawSwapKind(); };
// 在游戏里点开的那只：把里面每一单要什么放在一起比。judge 按图鉴（普通）或异色图鉴来判
let opened = null;
function keepOpened(d) {
  opened = null; if (!d) return; const get = d.get?.id ? d.get : d.offers[0]?.get, p = get?.id && byId.get(baseId(get.id)); if (!p) return;
  const by = new Map(); for (const o of d.offers) { const q = o.give?.id ? byId.get(baseId(o.give.id)) : null, k = q ? q.id : "any", x = by.get(k); if (!x) by.set(k, { q, o, can: o.can, n: 1 }); else { x.n++; if (o.can && !x.can) Object.assign(x, { o, can: true }); } }
  opened = { p, src: get.src, sil: !!get.unknown, shiny: !!get.shiny || d.offers.some(o => isShiny(o) || o.give?.any), list: [...by.values()] };
}
function openedBox(shiny, judge) {
  if (!opened) return null; const { p, list: all } = opened, pre = opened.shiny ? "异色" : "";
  if (opened.shiny !== shiny) return el("div", { className: "note opened" }, `你在游戏里点开的是${pre || "普通的"}${p.name}。`, el("button", { textContent: `切到${opened.shiny ? "异色" : "普通"}看`, onclick: () => { state.swapShiny = opened.shiny; save(); drawSwapKind(); } }));
  const j = judge(p), rows = all.map(x => { const q = x.q || j.any?.(), ok = x.can && q && j.ok(q); return { ...x, q, any: !x.q, ok, v: ok && j.useful ? j.verdict(q) : null, hurt: ok ? j.hurt(q) : 999 }; }).sort((a, b) => a.hurt - b.hurt), can = rows.filter(r => r.ok), no = rows.filter(r => !r.ok), best = can[0], word = best?.v?.[0];
  const say = !all.length ? "挂单还没加载出来，等一下会自己更新。" : !j.useful ? "图鉴不缺它，也不用靠它补别的，不用为图鉴换。" : !best ? "里面没有你现在能换的。" : word === "不急" ? `不急着换：${j.text}。真要换，给${pre}${best.q.name}最划算。` : word === "不划算" ? `都不划算。最不亏的是给${pre}${best.q.name}，但${j.why(best.q)}。` : word === "可以考虑" ? `最不亏的是给${pre}${best.q.name}，但${j.why(best.q)}，想清楚再换。` : `给${pre}${best.q.name}最划算，可以换。`;
  const line = r => el("div", { className: "lrow plain" }, r.q ? pic(r.q) : el("span", { className: "pic", textContent: "?" }), el("span", { className: "main" }, el("b", { textContent: r.any ? "给一只他缺的异色" : `给${pre}${r.q.name}` }), r === best && j.useful && can.length > 1 ? el("span", { className: "tag have-yes best", textContent: "最划算" }) : null, r.n > 1 ? el("span", { className: "tag", textContent: `${r.n} 单` }) : null,
    el("small", { textContent: r.ok ? `${r.any ? `比如异色${r.q.name}：` : ""}${j.why(r.q)}` : r.any ? "你没有他缺的、又是同一档的" : r.can ? "你的这只收藏了、锁着或不在身边" : "你没有能给的" }), r.ok && r.o.pos ? el("small", { textContent: `在游戏里${r.o.pos.solo ? `从上往下第 ${r.o.pos.row} 个` : `第 ${r.o.pos.row} 排，左起第 ${r.o.pos.col} 个`}` }) : null), r.v ? el("span", { className: `num word ${r.v[1]}`, textContent: r.v[0] }) : null);
  return el("div", { className: "opened" }, el("h2", { textContent: "你点开的这只" }), el("div", { className: "score" }, twin(p, { src: opened.src, sil: opened.sil, big: true }), el("div", {}, el("div", {}, el("b", { textContent: pre + p.name }), " ", badges(p.types)), el("p", { textContent: say }), j.useful && word !== "不急" ? el("small", { className: "hint", textContent: j.text }) : null)),
    can.length ? el("div", { className: "list canlist" }, can.map(line)) : null, no.length ? el("details", { className: "fold", open: !can.length }, el("summary", { textContent: `你给不了的 ${no.length} 种` }), el("div", { className: "list" }, no.map(line))) : null);
}
async function readSwap(auto) {
  const g = await readPage("#readTrade", ["trade"]); if (!g) return false; keepOpened(g.drawer);
  let b = null; try { const [x] = await chrome.scripting.executeScript({ target: { tabId: g.tab }, func: collectBook }); b = x?.result || null; } catch (e) { console.warn(e); }
  const seen = g.wrong ? [] : g.species.filter(o => o.get.shiny && o.get.id).map(o => [+o.get.id, +(o.note.match(/\d+/) || [1])[0], o.can ? 1 : 0]), board = b?.board.length ? b.board : seen;
  if (g.wrong && !board.length) { if (!auto) wrongPage("#readTrade", g, ["trade"]); return false; }
  const old = state.sBook && Date.now() - state.sBook.at < 36e5 ? state.sBook : null;
  if (!board.length && !old && !auto && !opened) { warn("#readTrade", el("b", { textContent: "没看到异色挂单" }), el("p", { textContent: "在游戏的交换页上面把“异色”点亮，等公告板出来再点一次。" })); return false; }
  state.sBook = { at: board.length ? b?.boardAt || Date.now() : old?.at || Date.now(), board: board.length ? board : old?.board || [], deals: b?.deals || [], wants: (b?.wants || []).filter(x => x[3]).map(x => x.slice(0, 3)) };
  finish("trade"); drawSwap(); return true;
}
// 手上能拿去换的异色：没收藏、没锁着、不在外面
const sideMon = m => !state.link || m.lock !== "region", sideSpecies = p => !state.link || (regionOfId(p.id) === state.link.to) === (state.link.side === "to");
function swapMine() {
  const fav = new Set(huntInfo()?.fav || []); return Object.entries(state.mons).filter(([u, m]) => m.shiny && !m.mega && m.lock !== "out" && !fav.has(u) && sideMon(m)).map(([uid, m]) => ({ uid, p: byId.get(m.id), lv: m.lv, rank: m.rank || 0 })).filter(x => swapOk(x.p));
}
const nameList = (a, n = 6) => a.slice(0, n).map(p => p.name).join("、") + (a.length > n ? ` 等 ${a.length} 只` : "");
let swapMore = false;
function drawSwap() {
  const out = $("#swapOut"), h = huntInfo(); if (!h?.shiny) return out.replaceChildren(needBox("先读取一次游戏，才知道你有哪些异色、还缺哪些。"));
  const got = shinyBase(h.shiny), dex = shinyDex(got), miss = Object.values(dex).flatMap(x => x.miss), held = shinyBase(h.held).map(id => byId.get(id)), all = Object.values(state.mons).filter(m => m.shiny).map(m => byId.get(m.id)), mine = swapMine(), b = state.sBook, fresh = b && Date.now() - b.at < 36e5;
  // held 每种只算一只；换走时要看还有没有第二只
  const bag = [...all, ...held.filter(p => !all.includes(p))], ids = [...new Set(mine.map(x => x.p))], inTeam = p => state.team.some(m => m.id === p.id && m.shiny), loss = new Map(ids.map(q => [q, swapLoss(q, bag, miss)])), hurt = q => loss.get(q).cost + (inTeam(q) && !loss.get(q).more ? 5 : 0) + (loss.get(q).more ? 0 : 2) + longOf(q) / 50;
  const why = q => { const l = loss.get(q); return l.lost.length ? `先留着，还要靠它补${nameList(l.lost, 3)}` : l.slow.length ? `换走以后${nameList(l.slow, 3)}要改成孵蛋` : inTeam(q) && !l.more ? "图鉴用不上了，但它在你队里" : l.more ? "你有不止一只" : longOf(q) >= 75 ? "图鉴用不上了，不过它很能打" : "图鉴用不上了，放心换"; };
  const best = a => [...a].sort((x, y) => hurt(x.q) - hurt(y.q));
  // 每种缺的异色：谁要什么。点开过的才知道
  const rows = new Map(), row = id => { const p = byId.get(baseId(id)); if (!swapOk(p) || !sideSpecies(p)) return null; if (!rows.has(p)) rows.set(p, { p, n: 0, can: 0, gives: new Map(), asks: new Set(), seen: false }); return rows.get(p); };
  if (fresh) {
    for (const [id, n, can] of b.board) { const r = row(id); if (r) { r.n += n; r.can += can; } }
    for (const d of b.deals) { const r = row(d.get); if (!r) continue; r.seen = true;
      if (d.want) { const q = byId.get(baseId(d.want)); if (ids.includes(q)) r.gives.set(q, { q, n: (r.gives.get(q)?.n || 0) + 1 }); else if (q) r.asks.add(q); }
      else for (const q of ids) if (tierOf(q) === tierOf(r.p) && !d.have.includes(q.id)) r.gives.set(q, { q, n: (r.gives.get(q)?.n || 0) + 1, any: true }); }
    for (const [a, c, n] of b.wants) { const q = byId.get(baseId(c)), r = ids.includes(q) && row(a); if (r && !r.gives.has(q)) r.gives.set(q, { q, n }); }
  }
  const list0 = [...rows.values()].map(r => ({ ...r, gain: swapGain(r.p, bag, miss), gives: best(r.gives.values()) })), want = list0.filter(r => r.gain.score > 0), worth = r => r.gain.score - (r.gives[0] ? hurt(r.gives[0].q) : 4);
  const can = want.filter(r => r.gives.length || r.can).sort((x, y) => worth(y) - worth(x)), no = want.filter(r => !r.gives.length && !r.can).sort((x, y) => y.gain.score - x.gain.score);
  const verdict = r => { const w = r.gives[0] && loss.get(r.gives[0].q); return !r.gain.fresh.length ? ["不急", "mid"] : !r.gives.length ? ["点开看看", "mid"] : w.lost.length && w.lost.length >= r.gain.fresh.length ? ["不划算", "bad"] : w.lost.length ? ["可以考虑", "mid"] : ["推荐", "good"]; };
  const gainText = r => { const { fresh: f, now, quick } = r.gain; return quick ? "不换也行，手上的异色能养出来或孵出来" : f.length > 1 ? `换到它，这一家能补 ${f.length} 只：${nameList(f, 4)}` : f.length ? (now ? "正好补上一只" : `能补${f[0].name}`) : now ? "图鉴还缺它，不过你自己也弄得到" : ""; };
  const draw = r => { const v = verdict(r), g = r.gives[0]; return el("details", { className: "item" + (g || r.can ? "" : " off") }, el("summary", {}, pic(r.p), el("span", { className: "main" }, el("b", { textContent: `异色${r.p.name}` }), " ", el("span", { className: "tag", textContent: TIERS[tierOf(r.p)] }), el("small", { textContent: gainText(r) }), el("small", { textContent: g ? `给异色${g.q.name}最划算：${why(g.q)}` : r.can ? `${r.can} 单你给得出。在游戏里点开它，这里就写给谁最划算` : r.seen ? "对方要的你都没有" : `${r.n} 单，点开才知道要什么` })), g || r.can ? el("span", { className: `num word ${v[1]}`, textContent: v[0] }) : null),
    el("div", { className: "more" }, r.gives.length ? el("div", { className: "more-gives" }, r.gives.slice(0, 8).map(x => el("div", { className: "swaprow" }, pic(x.q), el("span", { className: "main" }, `异色${x.q.name}`, el("small", { textContent: why(x.q) })), el("small", { textContent: x.any ? `${x.n} 单，对方正好缺它` : `${x.n} 单` })))) : null,
      r.asks.size ? el("p", { textContent: `对方还想要（你没有多的）：${nameList([...r.asks], 8)}。` }) : null, el("button", { textContent: "这是谁", onclick: () => showDex(r.p) }))); };
  // 自己的异色：哪些能拿出去
  const free = ids.filter(q => !loss.get(q).lost.length).sort((x, y) => hurt(x) - hurt(y)), keep = ids.filter(q => loss.get(q).lost.length), asked = q => fresh ? b.wants.filter(x => baseId(x[1]) === q.id).reduce((a, x) => a + x[2], 0) : 0;
  // 自己挂单能要谁：同一档、整家都没有异色的，一家写一只，能补得多的在前
  const wish = [0, 1, 2].map(t => { const fam = new Map(); for (const p of miss) if (swapOk(p) && tierOf(p) === t && sideSpecies(p)) { const g = swapGain(p, bag, miss); if (g.fresh.length && (!fam.has(p.family) || fam.get(p.family).g.score < g.score)) fam.set(p.family, { p, g }); } return [...fam.values()].sort((x, y) => y.g.score - x.g.score).map(x => x.p); });
  const mineRow = q => el("div", { className: "lrow plain" }, pic(q), el("span", { className: "main" }, el("b", { textContent: `异色${q.name}` }), el("span", { className: "tag", textContent: TIERS[tierOf(q)] }), el("small", { textContent: why(q) + (asked(q) ? `。公告板上有 ${asked(q)} 单想要它` : "") })));
  const mins = fresh ? Math.round((Date.now() - b.at) / 60000) : 0, fav = (h.fav || []).length;
  const judge = p => { const r = { p, gain: swapGain(p, bag, miss), gives: [] }, any = () => { const ds = (b?.deals || []).filter(d => !d.want && baseId(d.get) === p.id); return best(ids.filter(q => tierOf(q) === tierOf(p) && (!ds.length || ds.some(d => !d.have.includes(q.id)))).map(q => ({ q })))[0]?.q; };
    return { useful: swapOk(p) && r.gain.score > 0, text: gainText(r), ok: q => ids.includes(q), hurt, why, any, verdict: q => verdict({ ...r, gives: [{ q }] }) }; };
  out.replaceChildren(...[openedBox(true, judge),
    !fresh ? el("p", { className: "hint", textContent: "点上面的按钮，会读整块公告板上的异色，不用一只只翻。" }) : [
      el("p", {}, `公告板上有 ${list0.length} 种异色，你缺的 `, el("b", { textContent: `${want.length} 种` }), "。", el("small", { className: "hint", textContent: mins < 2 ? "刚读的。" : `${mins} 分钟前的${mins > 20 ? "，在游戏里重新打开交换页会更新" : ""}。` })),
      el("h2", { className: "good", textContent: `你给得出的 ${can.length} 种` }), can.length ? el("div", { className: "list canlist" }, can.slice(0, 40).map(draw)) : el("p", { className: "hint", textContent: "现在没有。对方要的你没有多的，或者稀有度对不上。" }),
      no.length ? el("details", { className: "fold", open: !can.length }, el("summary", { textContent: `你缺、但现在给不出的 ${no.length} 种` }), el("div", { className: "list" }, no.slice(0, swapMore ? 200 : 15).map(draw)), no.length > 15 && !swapMore ? el("button", { className: "wide", textContent: `显示剩下的 ${no.length - 15} 种`, onclick: () => { swapMore = true; drawSwap(); } }) : null) : null],
    el("h2", { textContent: `你能拿出去的异色 ${free.length} 种` }), free.length ? el("div", { className: "list" }, free.map(mineRow)) : el("p", { className: "hint", textContent: "没有多出来的。每一只都还要靠它补图鉴。" }),
    free.length ? el("div", { className: "note" }, el("b", { textContent: "自己挂单可以要谁" }), [0, 1, 2].filter(t => free.some(q => tierOf(q) === t) && wish[t].length).map(t => el("p", { textContent: `用${TIERS[t]}的换：${wish[t].slice(0, 6).map(p => p.name).join("、")}${wish[t].length > 6 ? "……" : ""}` })), el("p", { className: "hint", textContent: "异色只能换同一档稀有度的。写的是你整家都没有异色的，能补得多的在前。" })) : null,
    keep.length ? el("details", { className: "fold" }, el("summary", { textContent: `先别换出去的 ${keep.length} 种` }), el("div", { className: "list" }, keep.map(mineRow))) : null,
    fav ? el("p", { className: "hint", textContent: `你收藏了 ${fav} 只异色，游戏不让换，没算进来。` }) : null,
    el("p", { className: "hint", textContent: "换走以后，图鉴里集到的还算数。刚到手的异色有的要等一天才能换。" })].flat().filter(Boolean));
}
