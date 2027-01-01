// ---------- 收集时的普通交换 ----------
// 不看能不能打，只看补不补得了图鉴：换自己不好弄到的，和补上就能开神兽的，拿多出来的去换
const dexOn = () => modeNow() === "hunt" && !state.swapShiny && !state.swapFight;
let boardPlain = { at: 0, list: [] }, wayMemo = { key: "", by: new Map() }, dexMore = false; // 公告板上的普通单 [谁, 几单, 其中你给得出几单]；每一只自己怎么弄
const regOpen = (r, h) => { const all = Object.keys(REG_DEX), i = all.indexOf(r); return r === state.region || i < 1 || h.badges.includes(BADGE[all[i - 1]]); };
// 自己弄到 p 最省事的办法。ease：1 手上就有得养 … 10 没办法，越大越值得换
function selfWay(p, h) {
  const team = roadTeam(), key = [state.region, h.badges.length, h.own.join(), team.map(m => `${keyOf(m.p)}:${m.lv}`).join()].join("|"); if (wayMemo.key !== key) wayMemo = { key, by: new Map() };
  if (!wayMemo.by.has(p.id)) wayMemo.by.set(p.id, findWay(p, h, team)); return wayMemo.by.get(p.id);
}
function findWay(p, h, team) {
  const line = []; for (let q = p; q; q = byId.get(q.from)) line.push(q); const from = line.slice(1).find(q => h.own.includes(q.id));
  if (from) { const path = pathTo(from, p).slice(1), item = path.find(q => q.item); return { ease: item ? 2 : 1, grow: true, text: `手上的${from.name}${item ? `用${EVO_ITEMS[item.item][0]}` : "养上去"}就有${item || !evoNeeds(from, p) ? "" : `（${evoNeeds(from, p)}）`}` }; }
  let best = null; for (const q of line) for (const c of whereChapters(q, team, state.region)) if (regOpen(c.region, h)) { const x = catchRow(c), ms = x.any ? x.ms : x.sort; if (ms < Infinity && (!best || ms < best.ms * (q === p || best.q === q ? 1 : 0.5))) best = { ms, q, c }; }
  if (best) return { ms: best.ms, ease: best.ms < 36e5 ? 2 : best.ms < 4 * 36e5 ? 4 : best.ms < 24 * 36e5 ? 6 : 8, text: `自己抓${best.q === p ? "" : best.q.name}要${longText(best.ms)}（${best.c.region}第${best.c.chapter}章）${best.q === p ? "" : "，再养"}` };
  const kin = h.own.map(id => byId.get(id)).find(q => q?.family === p.family && canEgg(q)); if (kin) return { ease: 4, text: `也能用${kin.name}孵蛋` };
  const other = line.flatMap(whereOther)[0]; return other ? { ease: 8, text: `野外碰不到，自己只能靠${other}` } : { ease: 10, text: "野外碰不到，靠换最省事" };
}
// 补哪几只有用：开神兽还差的、哪个地区快集齐了
function dexGoals(h) {
  const seen = new Set(h.dex), goals = []; const plain = ids => ids.filter(id => !byId.get(id)?.legend);
  for (const r of zoneRows()) if (!r.own) for (const n of r.left) if (n.miss && plain(n.miss).length) goals.push({ z: r.z, ids: plain(n.miss), gods: n.miss.length - plain(n.miss).length, rest: r.left.filter(x => x !== n), left: n.miss.length });
  for (const r of Object.keys(REG_DEX)) { const [lo, hi] = REG_DEX[r], ids = DEX.filter(p => p.id >= lo && p.id <= hi && !seen.has(p.id)).map(p => p.id); if (plain(ids).length) goals.push({ reg: r, ids: plain(ids), gods: ids.length - plain(ids).length, rest: [], left: ids.length }); }
  return goals.sort((a, b) => a.left - b.left || !!a.reg - !!b.reg);
}
function drawDexSwap() {
  const out = $("#swapDex"), h = huntInfo(); if (!h) return out.replaceChildren(needBox("先读取一次游戏，才知道你图鉴还缺哪些。"));
  const seen = new Set(h.dex), miss = DEX.filter(p => !p.legend && !seen.has(p.id)), missing = new Set(miss), goals = dexGoals(h), use = state.use?.who || {};
  const mine = Object.entries(state.mons).filter(([, m]) => !m.shiny && !m.mega && !m.lock).map(([uid, m]) => ({ uid, p: byId.get(m.id), lv: m.lv || 1 })).filter(x => x.p && !x.p.legend), bag = Object.values(state.mons).filter(m => !m.mega).map(m => byId.get(m.id)).filter(Boolean);
  // 给出去的代价
  const mem = new Map(), cost = (q, got = []) => { const old = mem.get(q); if (old && !old.lost.some(p => got.includes(p))) return old; // got：这一换正好补上的，不用再靠 q
    const own = mine.filter(x => x.p === q).sort((a, b) => a.lv - b.lv), team = state.team.filter(m => m.id === q.id && !m.shiny).length, spare = own.length > Math.max(1, team), l = { lost: swapLoss(q, bag, miss).lost.filter(p => !got.includes(p)) }, used = !spare && own.some(x => use[x.uid]), lv = own[0]?.lv || 1;
    const c = { q, spare, lost: l.lost, keep: !!l.lost.length || !spare && (team > 0 || used), n: l.lost.reduce((a, p) => a + selfWay(p, h).ease, 0) + (spare ? lv / 40 : 1 + lv / 12 + longOf(q) / 25 + (team ? 10 : 0) + (used ? 8 : 0)),
      why: l.lost.length ? `先留着，还要靠它补${nameList(l.lost, 3)}` : spare ? `你有 ${own.length} 只，给 Lv.${lv} 那只` : team ? "它在你队里" : used ? "抓神兽或打首领用得上它" : lv >= 60 ? `图鉴用不上了，不过已经养到 Lv.${lv}` : "图鉴用不上了，放心换" }; if (!got.length) mem.set(q, c); return c; };
  // 换到手值多少：它自己、交换时会进化成的、以后靠它能养能孵的
  const push = q => Math.max(0, ...goals.filter(g => g.ids.includes(q.id)).map(g => 8 / g.left)), gainOf = p => {
    const now = missing.has(p), turn = p.next.filter(q => q.trade && missing.has(q)), more = swapGain(p, bag, miss).fresh.filter(q => q !== p && !turn.includes(q)), w = q => selfWay(q, h).ease + push(q);
    return { now, turn, more, grow: now && selfWay(p, h).grow, score: (now ? w(p) : 0) + turn.reduce((a, q) => a + w(q) * 0.9, 0) + more.reduce((a, q) => a + w(q) * 0.3, 0) }; };
  const opens = q => goals.filter(g => g.ids.includes(q.id) && g.left <= 5)[0], goalText = g => g.reg ? `${g.reg}图鉴只差 ${g.left} 只` : g.left === 1 ? `补上它，开${g.z.name}的图鉴就齐了` : `开${g.z.name}只差 ${g.left} 只`;
  // 公告板：页面上看到的、点“你交出…”列出来的、整块公告板
  const rows = new Map(), row = p => { if (!rows.has(p)) rows.set(p, { p, n: 0, can: 0, gives: new Set(), asks: new Set(), pos: null }); return rows.get(p); };
  if (Date.now() - boardPlain.at < 36e5) for (const [id, n, can] of boardPlain.list) { const p = byId.get(baseId(id)); if (p && !p.legend) { const r = row(p); r.n += n; r.can += can; } }
  for (const t of tradeRows) if (!isShiny(t.o)) { const r = row(t.p); if (t.can && t.q) r.gives.add(t.q); (t.more || []).forEach(g => r.gives.add(g.q)); (t.asks || []).forEach(g => r.asks.add(g.q)); if (!t.can && t.q) r.asks.add(t.q); if (t.o.pos && t.can) r.pos = t.o; }
  const all = [...rows.values()].map(r => { const gain = gainOf(r.p), got = [...gain.now ? [r.p] : [], ...gain.turn]; return { ...r, gain, gives: [...r.gives].map(q => cost(q, got)).sort((a, b) => a.n - b.n) }; }).filter(r => r.gain.now || r.gain.turn.length || r.gain.more.some(q => selfWay(q, h).ease >= 4)), worth = r => r.gain.score - (r.gives[0]?.n ?? 3) / 2;
  const can = all.filter(r => r.gives.length || r.can).sort((a, b) => worth(b) - worth(a)), no = all.filter(r => !r.gives.length && !r.can).sort((a, b) => b.gain.score - a.gain.score);
  const verdict = r => r.gain.grow && !r.gain.turn.length ? ["不急", "mid"] : !r.gives.length ? ["点开看看", "mid"] : r.gives[0].keep ? ["可以考虑", "mid"] : r.gain.score >= 5 ? ["推荐", "good"] : ["可以换", "good"];
  const gainText = r => { const g = r.gain, t = g.turn.length ? `换到手会变成${g.turn[0].name}，图鉴正缺它` : g.now ? selfWay(r.p, h).text : `登记过了，但有了它能补${nameList(g.more, 3)}`; return t + (g.now && !g.turn.length && g.more.length ? `。还能接着补${nameList(g.more, 3)}` : ""); };
  const draw = r => { const v = verdict(r), g = r.gives[0], o = opens(r.gain.turn[0] || r.p), ok = g || r.can; return el("details", { className: "item" + (ok ? "" : " off") }, el("summary", {}, pic(r.p), el("span", { className: "main" }, el("b", { textContent: r.p.name }), " ", badges(r.p.types), o ? el("span", { className: "tag best", textContent: goalText(o) }) : null, el("small", { textContent: gainText(r) }), el("small", { textContent: g ? `给${g.q.name}最划算：${g.why}` : r.can ? `${r.can} 单你给得出。在游戏里点开它，这里就写给谁最划算` : r.asks.size ? "对方要的你都没有" : `${r.n} 单，你都给不出` })), ok ? el("span", { className: `num word ${v[1]}`, textContent: v[0] }) : null),
    el("div", { className: "more" }, r.pos ? where({ o: r.pos }) : null, r.gives.length ? el("div", { className: "more-gives" }, r.gives.slice(0, 8).map(x => el("div", { className: "swaprow" }, pic(x.q), el("span", { className: "main" }, x.q.name, el("small", { textContent: x.why }))))) : null,
      r.asks.size ? el("p", { textContent: `对方还想要（你没有）：${nameList([...r.asks], 8)}。` }) : null, el("button", { textContent: "这是谁", onclick: () => showDex(r.p) }))); };
  const goalRow = g => el("button", { className: "lrow", onclick: () => g.z ? huntFor(g.z.id) : showDex(byId.get(g.ids[0])) }, g.z ? pic(g.z.p) : null, el("span", { className: "main" }, el("b", { textContent: g.z ? `开${g.z.name}` : `${g.reg}图鉴集齐` }), el("small", { textContent: `还差 ${g.left} 只：${nameList(g.ids.map(id => byId.get(id)), 6)}${g.gods ? `，加 ${g.gods} 只神兽` : ""}` }), el("small", { textContent: g.z ? g.rest.length ? `另外还要：${g.rest.map(x => x.t).join("；")}` : "别的条件都齐了" : "连幻之宝可梦一起集齐后，这个地区野外的异色多一倍" })), el("span", { className: "arrow", textContent: "›" }));
  const spare = [...new Set(mine.map(x => x.p))].map(q => cost(q)).filter(c => !c.keep).sort((a, b) => a.n - b.n), ask = miss.filter(p => { const w = selfWay(p, h); return !w.grow && (w.ease >= 4 || opens(p)); }).map(p => ({ p, n: gainOf(p).score })).sort((a, b) => b.n - a.n).filter((x, i, a) => a.findIndex(y => y.p.family === x.p.family) === i).slice(0, 8), old = Math.round((Date.now() - boardPlain.at) / 60000), read = tradeRows.length || old < 60;
  const judge = p => { const gain = gainOf(p), r = { p, gain }, got = [...gain.now ? [p] : [], ...gain.turn], c = q => cost(q, got);
    return { useful: gain.now || gain.turn.length > 0 || gain.more.length > 0, text: gainText(r), ok: q => mine.some(x => x.p === q), hurt: q => c(q).n, why: q => c(q).why, verdict: q => verdict({ ...r, gives: [c(q)] }) }; };
  out.replaceChildren(...[openedBox(false, judge),
    miss.length ? el("p", {}, "普通图鉴还缺 ", el("b", { textContent: `${miss.length} 种` }), "（不算神兽）", read ? `，公告板上有其中 ${all.filter(r => r.gain.now).length} 种。` : "。", read && old < 60 ? el("small", { className: "hint", textContent: old < 2 ? "刚读的。" : `${old} 分钟前的。` }) : null) : el("p", {}, el("b", { className: "good", textContent: "普通图鉴都集齐了！" }), "不用为图鉴换普通的了，精力放异色上。"),
    miss.length && !read ? el("p", { className: "hint", textContent: "点上面的按钮，会挑出公告板上你缺的。再到游戏里点一下“你交出…”，就能写出给谁最划算。" }) : null,
    miss.length && read ? [el("h2", { className: "good", textContent: `你给得出的 ${can.length} 种` }), can.length ? el("div", { className: "list canlist" }, can.slice(0, 40).map(draw)) : el("p", { className: "hint", textContent: "现在没有。" }),
      no.length ? el("details", { className: "fold", open: !can.length }, el("summary", { textContent: `你缺、但现在给不出的 ${no.length} 种` }), el("div", { className: "list" }, no.slice(0, dexMore ? 300 : 15).map(draw)), no.length > 15 && !dexMore ? el("button", { className: "wide", textContent: `显示剩下的 ${no.length - 15} 种`, onclick: () => { dexMore = true; drawDexSwap(); } }) : null) : null] : null,
    goals.length ? [el("h2", { textContent: "补齐以后有什么用" }), el("div", { className: "list" }, goals.slice(0, 4).map(goalRow)), goals.length > 4 ? el("details", { className: "fold" }, el("summary", { textContent: `另外 ${goals.length - 4} 项` }), el("div", { className: "list" }, goals.slice(4).map(goalRow))) : null] : null,
    ask.length ? [el("h2", { textContent: "自己挂单，先要这几只" }), el("p", { className: "hint", textContent: "自己不好弄到的，和补上就能开神兽的在前。" }), el("div", { className: "list" }, ask.map(({ p }) => el("button", { className: "lrow", onclick: () => showDex(p) }, pic(p), el("span", { className: "main" }, el("b", { textContent: p.name }), opens(p) ? el("span", { className: "tag best", textContent: goalText(opens(p)) }) : null, el("small", { textContent: selfWay(p, h).text })), el("span", { className: "arrow", textContent: "›" }))))] : null,
    miss.length && spare.length ? el("details", { className: "fold" }, el("summary", { textContent: `可以拿去换的 ${spare.length} 种` }), el("p", { className: "hint", textContent: "越靠前越不心疼。换走以后，图鉴里登记过的还算数。" }), el("div", { className: "list" }, spare.slice(0, 40).map(c => el("div", { className: "lrow plain" }, pic(c.q), el("span", { className: "main" }, el("b", { textContent: c.q.name }), el("small", { textContent: c.why })))))) : null,
    el("button", { className: "wide", id: "toFight", textContent: "改按能不能打来看", onclick: () => { state.swapFight = true; save(); drawSwapKind(); drawTrade(); } })].flat().filter(Boolean));
}
