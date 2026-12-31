// ---------- 宝可方块 ----------
// 上面是今天的首领怎么打，下面是手上的方块喂谁
const blocTaste = k => k === "all" ? "周末五种颜色都掉" : (f => f ? `掉${f.color}（${f.taste}）` : "")(flavorOf(k));
const near1 = n => n < 0.05 ? 0 : n < 10 && Math.abs(n - Math.round(n)) > 0.05 ? Math.round(n * 10) / 10 : Math.round(n);
const blocGot = r => [`${near1(r.g)} 个颜色方块`, near1(r.rb) ? `${near1(r.rb)} 个彩虹` : ""].filter(Boolean).join("、");
const dot = f => { const n = el("i", { className: "dot" + (f ? "" : " rain") }); if (f) n.style.setProperty("--c", f.hex); return n; };
function blocToday() {
  const b = state.bloc, h = huntInfo(); if (!b || !h) return null; const day = parisDay(), foe = b.foe?.day === day && BLOC_FOES[b.foe.id] && (b.foe.taste === "all" || flavorOf(b.foe.taste)) ? b.foe : null;
  return { b, day, foe, z: foe && blocFoe(foe.id, foe.taste), open: h.badges.includes(BADGE.合众), left: Math.max(0, 1 + h.badges.includes(BADGE.卡洛斯) - (b.played === day ? b.runs || 1 : 0)) };
}
// 首领只让“还没打通联盟的那个地区”以外的宝可梦上。打冒险时锁着的反而能用
const blocSide = m => !state.link || (state.link.side === "from") === (m.lock !== "region"), blocMon = m => ({ p: mineSrc(m), lv: m.lv, shiny: !!m.shiny });
function blocPool() {
  const best = new Map(); for (const m of Object.values(state.mons)) { if (!m.lv || m.id === 132 || m.lock === "out" || !blocSide(m)) continue; const k = `${m.id}|${m.mega || 0}|${m.shiny ? 1 : 0}`, v = ownPower(m), o = best.get(k); if (!o || v > o.v) best.set(k, { ...blocMon(m), v }); }
  return [...best.values()];
}
const blocKeep = new Map();
async function blocCalc(d, alive) {
  const pool = blocPool(), now = d.b.team.map(u => state.mons[u]).filter(m => m?.lv && m.lock !== "out" && blocSide(m)).map(blocMon), sign = [d.foe.id, d.foe.taste, poolSign(pool), poolSign(now)].join("/"), old = blocKeep.get(sign); if (old) return old; if (!pool.length) return null;
  const best = await huntSim(blocSteps(d.z, pool, now), alive); if (!best || !alive()) return null; const got = { best, now, r0: now.length ? blocRate(now, d.z, 1000) : null }; if (blocKeep.size > 20) blocKeep.clear(); blocKeep.set(sign, got); return got;
}
let blocRun = 0;
function drawBloc() {
  if (pageNow !== "bloc") return; const out = $("#bloc"), run = ++blocRun, alive = () => run === blocRun && pageNow === "bloc", d = blocToday(); if (!d) return out.replaceChildren(needBox("先读取一次游戏，才知道你有几个方块、该喂谁。"));
  const view = state.blocView, box = el("div", { id: { foe: "blocFoe", now: "blocNow" }[view] || "blocFeed", ariaLive: "polite" });
  const seg = el("fieldset", { className: "seg", id: "blocSeg" }, el("legend", { hidden: true, textContent: "看哪些" }), [["foe", "今天的首领"], ["feed", "先养谁"], ["now", "现在的口味"]].map(([k, t]) => el("label", {}, el("input", { type: "radio", name: "bls", value: k, checked: k === view, onchange: () => { state.blocView = k; save(); drawBloc(); } }), el("span", { textContent: t }))));
  out.replaceChildren(seg, el("p", { className: "hint", textContent: view === "foe" ? "宝可方块是喂给宝可梦的零食，能让一项能力最多多 20%。每天打一次首领就能拿到。" : view === "now" ? "你喂过的每一只：讨厌什么、现在加了多少、合不合适。" : "宝可方块能让一项能力最多多 20%。一只快一点点，整队都喂满就明显了。" }), box, blocHelp());
  view === "foe" ? drawBlocFoe(d, box, alive) : view === "now" ? drawTastes(box) : drawFeed(box);
}
async function drawBlocFoe(d, out, alive) {
  if (!d.open) return out.replaceChildren(el("p", { textContent: "打通合众联盟后开放。" }));
  if (!d.foe) return out.replaceChildren(needBox("还没读到今天是谁。在游戏里打开团体战页看一眼，再读取一次。"));
  const { z, foe } = d, f = flavorOf(foe.taste), last = d.b.last?.day === d.day ? d.b.last : null;
  const head = [el("div", { className: "todo" + (d.left ? "" : " ok") }, pic(z.p), el("div", {}, el("small", { textContent: d.left ? `今天还能打 ${d.left} 次，${clock(Date.now() + parisLeft())} 前有效` : "今天打过了" }), el("b", { textContent: z.p.name }), el("p", {}, badges(z.p.types)), el("p", {}, dot(f), f ? `今天是${f.taste}味：掉${f.color}方块，它的${f.stat}多 20%。` : "周末：五种颜色都掉，彩虹方块也更好拿。"), last ? el("p", { textContent: `最近一次打到${stepName(z.steps[Math.min(last.step, z.steps.length - 1)])}，拿到 ${blocGot(last)}。` }) : null))];
  const reg = state.link ? el("p", { className: "hint", textContent: `打通${state.link.to}联盟之前，${state.link.to}的宝可梦不能上，只能用其他地区的。这里只从能上的里面挑。` }) : null;
  if (!d.left) return out.replaceChildren(...head);
  if (!blocPool().length) return out.replaceChildren(...head, ...[reg, el("p", { textContent: "现在没有能上场的宝可梦。" })].filter(Boolean));
  out.replaceChildren(...head, simBox("从你的宝可梦里挑最合适的十只，要几秒")); const got = await blocCalc(d, alive); if (!got || !alive()) return;
  const { best, now, r0 } = got, r = best.r, same = (a, b) => a.p === b.p && a.lv === b.lv && a.shiny === b.shiny, ins = best.team.filter(m => !now.some(x => same(x, m))), outs = now.filter(m => !best.team.some(x => same(x, m)));
  const k = r.at.findIndex(x => x < 0.5), mid = (k < 0 ? z.steps.length : k) - 1, next = z.steps.findIndex((x, i) => i > mid && (x.g || x.rb)), nx = z.steps[next];
  const mem = m => el("div", { className: "mem" + (now.length && ins.includes(m) ? " new" : "") }, pic(m.p), el("b", { textContent: m.p.name }), el("small", { textContent: `Lv.${m.lv}${m.p.rank ? ` ${m.p.rank} 阶` : ""}${m.shiny ? " 异色" : ""}` }), now.length && ins.includes(m) ? el("span", { className: "tag best", textContent: "换上" }) : null);
  out.replaceChildren(...[...head,
    el("div", { className: "score" }, el("div", {}, el("b", { textContent: `大概能拿 ${blocGot(r)}` }), el("p", { textContent: `打倒它 ${near1(r.bars)} 次，到${stepName(z.steps[mid])}。每倒一次它会站起来，变得更强，掉的也更多。` }),
      nx ? el("small", { textContent: `再下一份奖励在${stepName(nx)}：${nx.rb ? `${nx.rb} 个彩虹` : `${nx.g} 个颜色方块`}，这次拿到的机会 ${r.at[next] < 0.005 ? "几乎没有" : `${Math.max(1, Math.round(r.at[next] * 100))}%`}。` }) : null)),
    r0 && ins.length ? el("p", { className: "hint", textContent: `你在游戏里选的 ${now.length} 只：大概 ${blocGot(r0)}。` }) : null,
    el("h3", { textContent: !now.length ? `选这 ${best.team.length} 只` : ins.length ? "换成这样" : "就用你现在选的" }), el("div", { className: "lineup" }, best.team.map(mem)),
    now.length && ins.length ? el("div", { className: "swaps" }, el("ol", {}, ins.map((m, i) => el("li", { textContent: outs[i] ? `${outs[i].p.name} → ${m.p.name}` : `加上${m.p.name}` })))) : null, reg].filter(Boolean));
}

// ---------- 先养谁 ----------
// 看的是练到 100 级以后，不管现在喂过什么、地区锁没锁。算一次要一两分钟，结果记着
function feedPool() {
  const best = new Map(); for (const [uid, m] of Object.entries(state.mons)) { if (!m.lv || m.id === 132 || m.lock === "out") continue; const k = `${m.id}|${m.mega || 0}|${m.shiny ? 1 : 0}`, v = ownPower(m), o = best.get(k); if (!o || v > o.v) best.set(k, { uid, v, ...maxed({ p: mineSrc({ ...m, taste: null }), lv: m.lv, shiny: !!m.shiny }), was: null }); }
  return [...best.values()];
}
const feedZones = () => { const r = zoneRows(), left = r.filter(x => !x.own); return (left.length ? left : r).map(x => x.z); };
const feedSign = (pool, zones) => { let h = 7; for (const c of poolSign(pool) + zones.map(z => [z.id, z.hp, z.pw]).join()) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h; }; // 带上血量和攻击：游戏改了神兽的数值，旧结果就要重算
let feeding = null; // 正在算的那次：{ text, pct }
async function runFeed() {
  const pool = feedPool(), zones = feedZones(), me = feeding = { pct: 0 }, draw = () => { const n = $("#feedNow"); if (n) { n.style.width = `${Math.round(me.pct * 100)}%`; $("#feedSay").textContent = me.pct < 0.35 ? "先看每一场最该带谁" : "再给每一只换着口味试"; } };
  drawBloc(); const rows = await huntSim(tastePlan(pool, zones, Object.keys(BLOC_FOES).map(i => blocFoe(+i, "all")), (n, all, two) => { me.pct = two ? 0.35 + 0.65 * n / all : 0.35 * n / all; draw(); }), () => feeding === me);
  if (feeding !== me) return; feeding = null; if (!rows) return drawBloc();
  state.feed = { at: Date.now(), sign: feedSign(pool, zones), caught: !zoneRows().some(x => !x.own), rows: rows.map(x => ({ uid: x.m.uid, to: x.m.p.id, n: x.n, best: x.best, hunt: x.hunt, foe: x.foe, up: Object.fromEntries(Object.entries(x.up).map(([k, v]) => [k, Math.round(v / x.all * 100) / 100])), hate: Object.fromEntries(Object.entries(x.hate).map(([k, v]) => [k, Math.round(v / x.all * 100) / 100])) })) };
  save(); drawBloc();
}
const HATE_OK = 0.2, HATE_BAD = 0.6; // 讨厌这一项丢掉的，占喂满好处的几成
const listF = ks => ks.map(k => { const f = flavorOf(k); return `${f.taste}（${f.stat}）`; }).join("、");
// 讨厌的正好是最该加的那项，但加另一项好处差不多：就改加另一项，不用重抽
const tuned = (x, t) => { const k = t?.h === x.best && KEYS.filter(k => k !== x.best && x.up?.[k] >= 0.7).sort((a, b) => x.up[b] - x.up[a])[0]; return k ? { ...x, best: k, hate: { ...x.hate, [x.best]: 0 } } : x; };
function feedRow(row, i) {
  const m = state.mons[row.uid], p = mineSrc(m), t = state.bloc.tastes[row.uid], x = tuned(row, t), alike = KEYS.filter(k => k !== x.best && x.up?.[k] >= 0.7), kept = t && KEYS.find(k => k !== x.best && k !== t.h && x.up?.[k] >= 0.4 && !tasteLeft(t, k)), f = flavorOf(x.best), home = m.lock !== "region", bag = (home ? state.bloc.bag : state.bloc.other) || {}, have = bag[f.item] || 0, by = g => KEYS.filter(k => k !== x.best && g(x.hate[k] ?? 0));
  const good = by(v => v <= HATE_OK), so = by(v => v > HATE_OK && v <= HATE_BAD), no = by(v => v > HATE_BAD), bad = t && (t.h === x.best || no.includes(t.h)), left = t && t.h !== x.best ? tasteLeft(t, x.best) : 0, fed = t && Object.values(t.up).some(v => tasteUp(v) > 0.102), h = t && flavorOf(t.h);
  const enough = have >= left ? "手上够。" : have ? `手上 ${have} 个，还差 ${left - have} 个。` : "手上还没有。";
  const next = kept ? [dot(flavorOf(kept)), `${flavorOf(kept).stat}已经喂满，${alike.includes(kept) ? "好处差不多，不用换" : `换成${f.stat}会再好一点，但要 ${left} 个，不急`}。`] : !t ? [dot(), `先喂 1 个彩虹，看它讨厌什么。${bag[RAINBOW] ? "" : "手上还没有。"}`] : !left && t.h !== x.best ? [dot(f), bad ? `${f.stat}已经喂满。讨厌的不理想，彩虹很多再考虑重抽。` : "养好了。"]
    : bad ? [dot(), `它讨厌${h.taste}（${h.stat}），用彩虹重抽。${fed ? "以前喂的会作废。" : ""}`] : [dot(f), `讨厌的是${h.taste}（${h.stat}），${good.includes(t.h) ? "没关系" : "能用"}。${offTaste(t, x.best) ? `喜欢的是${flavorOf(topTaste(t)).taste}（${flavorOf(topTaste(t)).stat}），还没加到${f.stat}上。改喂 ${left} 个${f.color}，会慢慢变成喜欢${f.taste}。` : `再喂 ${left} 个${f.color}。`}${enough}`];
  const pct = v => Math.round((Math.exp(v) - 1) * 100), win = [x.n[0] && pct(x.hunt) > 0 && `抓神兽平均快 ${pct(x.hunt)}%`, x.n[1] && pct(x.foe) > 0 && `打首领方块多 ${pct(x.foe)}%`].filter(Boolean).join("，");
  return el("div", { className: "lrow plain" }, el("span", { className: "rank", textContent: i + 1 }), pic(p), el("span", { className: "main" }, monLink(row.uid, p.name), x.to !== m.id ? el("span", { className: "tag", textContent: `养成${byId.get(x.to).name}` }) : null, m.lv < 100 ? el("span", { className: "tag", textContent: `现在 Lv.${m.lv}` }) : null,
    el("small", { textContent: `该带它的：${[x.n[0] && `${x.n[0]} 只神兽`, x.n[1] && `${x.n[1]} 种方块首领`].filter(Boolean).join("、")}` }), el("p", {}, dot(f), el("b", { textContent: `加${f.stat}（${f.taste}）` }), win ? `，${win}` : "", alike.length ? `。加${alike.map(k => flavorOf(k).stat).join("、")}也差不多` : ""),
    t ? el("p", {}, "现在：", tasteLine(t)) : null,
    el("small", { textContent: [good.length && `讨厌${listF(good)}都行`, so.length && `${listF(so)}能用`, no.length && `${listF(no)}就重抽`].filter(Boolean).join("；") }), el("p", { className: "next" }, next)));
}
function drawFeed(out) {
  const b = state.bloc, r = state.feed, pool = feedPool(), rows = (r?.rows || []).filter(x => state.mons[x.uid] && byId.has(x.to)), old = r && r.sign !== feedSign(pool, feedZones());
  const bagOf = (bag, name) => el("div", { className: "blocs" }, name ? el("b", { textContent: name }) : null, el("span", {}, dot(), `彩虹 ×${bag?.[RAINBOW] || 0}`), FLAVORS.map(f => el("span", {}, dot(f), `${f.color} ×${bag?.[f.item] || 0}`))), to = state.link?.to, inTo = state.link?.side === "to";
  const go = el("button", { id: "runFeed", className: rows.length && !old ? "wide" : "primary wide", textContent: rows.length ? "重新算一遍" : "算算先养谁", onclick: runFeed });
  out.replaceChildren(...[el("p", { className: "hint", textContent: r?.caught ? "神兽都抓齐了，按再打一遍算。" : "按你还没抓到的神兽和 16 种方块首领，一场一场算：练到 100 级后该带谁，喂什么好处最大。越靠前越值得先喂。" }),
    state.link ? [bagOf(inTo ? b.bag : b.other, `${to}的`), bagOf(inTo ? b.other : b.bag, "其他地区的"), el("p", { className: "hint", textContent: `打通${to}联盟之前背包分两份，各喂各的，首领掉的放进“其他地区的”。要喂哪边，先去打一下哪边的章节。` })] : bagOf(b.bag),
    feeding ? el("div", { className: "sim", role: "status" }, el("i"), el("span", {}, el("b", { textContent: "模拟中…" }), el("small", { id: "feedSay", textContent: "先看每一场最该带谁" }), el("span", { className: "bar" }, el("i", { id: "feedNow", style: `width:${Math.round(feeding.pct * 100)}%` })))) : null,
    !feeding && (!rows.length || old) ? [rows.length ? el("p", { textContent: "你的宝可梦或神兽有变化，可以重新算。" }) : null, go, rows.length ? null : el("p", { className: "hint", textContent: "要一两分钟，可以先去看别的页，侧边栏别关。算好会记住。" })] : null,
    !feeding && r && !rows.length && !old ? el("p", { textContent: "现在没有哪一只喂了会明显变好。先多练几只。" }) : null,
    rows.length ? el("div", { className: "list", id: "feedList" }, rows.map(feedRow)) : null, rows.length && !old && !feeding ? go : null].flat().filter(Boolean));
}
// ---------- 现在的口味 ----------
const tasteLine = t => el("span", { className: "tastes" }, el("span", {}, dot(flavorOf(t.h)), `讨厌${flavorOf(t.h).taste}，${flavorOf(t.h).stat} −20%`), KEYS.filter(k => tasteUp(t.up?.[k]) >= 0.005).sort((a, b) => t.up[b] - t.up[a]).map((k, i) => el("span", {}, dot(flavorOf(k)), `${i ? "还有" : "喜欢"}${flavorOf(k).taste}，${flavorOf(k).stat} +${Math.round(tasteUp(t.up[k]) * 100)}%`)));
// 合不合适：“先养谁”里算过的用那边逐场算的结果，没算过的看它主要靠哪种攻击
const TASTE_SAY = { done: ["养好了", "good"], good: ["还没喂满", "mid"], off: ["待改", "mid"], so: ["能用", "mid"], bad: ["不合适", "bad"] };
const topTaste = t => KEYS.reduce((a, b) => (t.up?.[b] || 0) > (t.up?.[a] || 0) ? b : a), offTaste = (t, best) => tasteUp(t.up?.[best]) < 0.005 && topTaste(t) !== best; // 加的还是别的那一项
function tasteFit(uid) {
  const m = state.mons[uid], t = state.bloc?.tastes[uid]; if (!m || !t) return null; const src = mineSrc(m), last = src.mg ? src : stageAt(src, 100), rows = state.feed?.rows || [], at = rows.find(r => r.uid === uid) || rows.find(r => r.to === last.id), x = at && tuned(at, t), { use, idle } = mainAttack(last, t.h);
  let best = x ? x.best : use; const alt = x && KEYS.find(k => k !== best && k !== t.h && x.up?.[k] >= 0.4 && !tasteLeft(t, k)); if (alt) best = alt; // 别的已经喂满、好处也差不多的，就按那一项看
  const loss = t.h === best ? 2 : x ? x.hate[t.h] ?? (t.h === idle ? 0 : 0.4) : t.h === idle ? 0 : 0.4, f = flavorOf(best), h = flavorOf(t.h), left = t.h === best ? 0 : tasteLeft(t, best);
  const k = loss > HATE_BAD ? "bad" : loss > HATE_OK ? "so" : !left ? "done" : offTaste(t, best) ? "off" : "good", top = topTaste(t);
  const why = t.h === best ? `它主要靠${f.stat}，偏偏讨厌${h.taste}。用彩虹重抽才改得了。` : k === "bad" ? `少了${h.stat}亏得多，值得用彩虹重抽。` : [k === "so" ? `少了${h.stat}会亏一点，彩虹有多的再考虑重抽。` : `${h.stat}少了没关系。`, left ? offTaste(t, best) ? `现在加的是${flavorOf(top).stat}，它更需要${f.stat}。喂${f.color}就能换过来，${left} 个喂满，${f.stat}到 +20%。` : `再喂 ${left} 个${f.color}，${f.stat}到 +20%。` : `${f.stat}已经喂满。`].join("");
  const more = left && k !== "bad" && offTaste(t, best) ? `喂到第 ${tasteTurn(t, best)} 个左右就变成喜欢${f.taste}，${flavorOf(top).stat}的加成会慢慢退掉。${k === "off" ? `不用重抽：运气最好也只少喂 ${left - FRESH_LEFT} 个，却要花一个彩虹，还可能抽到讨厌${f.taste}。` : ""}` : "";
  const say = k === "off" ? `现在加的是${flavorOf(top).stat}，它要的是${f.stat}` : TASTE_SAY[k][0];
  return { uid, m, t, src, last, k, why, more, say, best, left, plan: rows.indexOf(at), on: state.team.some(q => q.id === m.id && q.lv === m.lv && !q.shiny === !m.shiny) };
}
const tasteRow = x => el("div", { className: "lrow plain" }, pic(x.src), el("span", { className: "main" }, monLink(x.uid, (x.m.shiny ? "异色" : "") + x.src.name), el("span", { className: "tag", textContent: `Lv.${x.m.lv}` }), x.on ? el("span", { className: "tag", textContent: "在队里" }) : null, x.plan >= 0 ? el("span", { className: "tag", textContent: `先养第 ${x.plan + 1}` }) : null, x.m.lock === "out" ? el("span", { className: "tag", textContent: "不在身边" }) : null, el("p", {}, tasteLine(x.t)), el("small", { textContent: x.why })), el("span", { className: `num word ${TASTE_SAY[x.k][1]}`, textContent: TASTE_SAY[x.k][0] }));
function drawTastes(out) {
  const ids = Object.keys(state.mons).filter(u => state.mons[u].lv), rows = ids.map(tasteFit).filter(Boolean).sort((a, b) => b.on - a.on || (a.plan < 0) - (b.plan < 0) || a.plan - b.plan || b.m.lv - a.m.lv);
  if (!rows.length) return out.replaceChildren(el("p", { textContent: `你的 ${ids.length} 只都还没喂过彩虹方块，口味还不知道。去“先养谁”挑一只先喂。` }));
  const note = { done: "讨厌的合适，也喂满了", good: "讨厌的没关系，加的也对，接着喂满就行", off: "彩虹抽到的加成不是它最需要的那项。不用重抽，喂它需要的颜色，加成就会换过来", so: "讨厌的会亏一点", bad: "想认真用它的话，先重抽再喂" };
  out.replaceChildren(...["bad", "so", "off", "good", "done"].flatMap(k => { const a = rows.filter(x => x.k === k); return a.length ? [el("h2", { className: TASTE_SAY[k][1], textContent: `${TASTE_SAY[k][0]} ${a.length} 只` }), el("p", { className: "hint", textContent: note[k] + "。" }), el("div", { className: "list" }, a.map(tasteRow))] : []; }),
    el("p", { className: "hint", textContent: `另外 ${ids.length - rows.length} 只还没喂过，口味是“???”。${rows.some(x => x.plan < 0) ? "没标“先养第几”的，是按它最疼的招式粗看的。" : ""}` }));
}
const blocHelp = () => el("details", { className: "fold" }, el("summary", { textContent: "口味是怎么回事" }),
  el("table", {}, el("tr", {}, ["口味", "方块", "加哪项"].map(t => el("th", { textContent: t }))), FLAVORS.map(f => el("tr", {}, el("td", { textContent: f.taste }), el("td", {}, dot(f), f.color), el("td", { textContent: f.stat })))),
  el("ul", {}, ["每只宝可梦有一种讨厌的口味和一种喜欢的口味，喂过彩虹方块才知道。", "讨厌的那项少 20%，喂颜色方块改不回来。喜欢的那项先多 10%。", `之后喂颜色方块，最多到 +20%，越往后加得越慢。从 +10% 喂满要 ${FRESH_LEFT} 个。`, "喜欢的不是想要的也没关系，一直喂想要的颜色就会变过来，只是要多喂几个。", "所以彩虹主要看讨厌什么。抽到什么是随机的；重抽不会抽到和刚才一样的讨厌口味。", "再喂一个彩虹会重新抽，以前喂的都作废，所以先把讨厌的抽到满意，再喂颜色。换给别人的宝可梦，口味也会清空。", "进化后口味还在，不用等进化完再喂。"].map(t => el("li", { textContent: t }))),
  el("p", { className: "hint", textContent: `方块从哪来：每天的首领；对战塔柜台，颜色的 ${BLOC_WORTH[0]} 点一个，彩虹 ${BLOC_WORTH[1]} 点一个（打通合众联盟后才卖）；合众路上能捡到 3 个彩虹。打通卡洛斯联盟后首领每天能打两次。` }));
$("#openBloc").onclick = () => openPage("bloc");
