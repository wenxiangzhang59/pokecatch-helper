// ---------- 队伍：现在怎么样、怎么调整 ----------
// 上半页给现在的阵容打分，下半页给调整方案。两边的数字都出自 logic.js 的 gradeTeam

// ---- 选项 ----
// 自定义对手没有地区可言，选了“打通地区”也先按过这一章算
const goByNow = () => state.goBy === "region" && state.region === "自定义" ? "now" : state.goBy;
const byName = by => ({ now: "过这一章", region: `打通${state.region}`, mix: "边过边养", long: "长期培养" })[by];
function drawGrowOpts() {
  const by = goByNow();
  $("#goRegion").hidden = state.region === "自定义"; $("#goRegion span").textContent = `打通${state.region}`;
  $(`#goBy [value=${by}]`).checked = true;
  $("#goByHint").textContent = {
    now: "只求现在就打过这一章。以后用不用得上不管，练满后也可能反而不如现在的队伍。",
    region: `看${state.region}剩下 ${leadersLeft().length} 场的平均通关率。同时保住这一章练满后的通关率。`,
    mix: "提高现在打这一章的通关率，同时保住三样：练满后的通关率、往后各场的平均、长期分。拿不准就选它。",
    long: "只看长期分，放到全部六个地区挑最值得一直养的。这一章可能会变难。"
  }[by];
  markAim(); drawPref(); $(`#growSwap [value="${state.keepSix ? 0 : 1}"]`).checked = true; $(`#growCandy [value="${state.candy}"]`).checked = true;
}
// ---- 想用谁、不想用谁 ----
const namesOf = ids => ids.map(id => byId.get(id).name).join("、"), prefOf = id => state.want.includes(id) ? "want" : state.skip.includes(id) ? "skip" : "";
let prefAll = false, prefDirty = false;
function setPref(id, to) {
  if (to === "want" && state.want.length >= 6) return toast("最多指定六只"), false;
  state.want = state.want.filter(x => x !== id); state.skip = state.skip.filter(x => x !== id); if (to) state[to].push(id);
  prefDirty = true; save(); return true;
}
function drawPref() {
  const { want, skip } = state, said = [want.length && `想用${namesOf(want)}`, skip.length && `不想用${namesOf(skip)}`].filter(Boolean).join("；");
  $("#prefSum").replaceChildren("想用谁、不想用谁", said ? el("b", { textContent: `：${said}` }) : "");
  if (!$("#prefBox").open) return;
  const find = el("input", { placeholder: "找一只，输入名字", ariaLabel: "在盒子里找", autocomplete: "off", value: $("#prefFind")?.value || "", id: "prefFind", oninput: () => fill() }), grid = el("div", { className: "dexgrid prefgrid" }), foot = el("div", { className: "tools" });
  const fill = () => {
    const team = state.team.map(m => m.id), all = [...new Set([...state.want, ...state.skip, ...team, ...Object.keys(state.box).map(Number).sort((a, b) => (state.box[b] || 0) - (state.box[a] || 0) || a - b)])].filter(id => byId.get(id).name.includes(find.value.trim())), show = prefAll || find.value.trim() ? all : all.slice(0, 12);
    grid.replaceChildren(...show.map(id => { const p = byId.get(id), k = prefOf(id), t = { want: "✓ 想用", skip: "✕ 不想用" }[k];
      return el("button", { className: k, ariaLabel: `${p.name}，${t || "没有要求"}`, onclick: () => { if (setPref(id, k === "want" ? "skip" : k === "skip" ? "" : state.want.length < 6 ? "want" : "skip")) drawPref(); } }, pic(p), el("span", { textContent: p.name }), el("small", { textContent: t || (team.includes(id) ? "在队里" : state.box[id] ? `Lv.${state.box[id]}` : "") })); }));
    foot.replaceChildren(...[prefDirty && $("#growOut h2") && el("button", { className: "primary", id: "prefGo", textContent: "按这个重新算", onclick: () => { regrow(); $("#growOut").scrollIntoView(); } }),
      show.length < all.length && el("button", { textContent: `看全部 ${all.length} 只`, onclick: () => { prefAll = true; fill(); } }),
      (state.want.length || state.skip.length) && el("button", { id: "prefClear", textContent: "全部取消", onclick: () => { state.want = []; state.skip = []; prefDirty = true; save(); drawPref(); } })].filter(Boolean));
  };
  $("#prefOut").replaceChildren(el("p", { className: "hint", textContent: "点一下是“想用”，再点是“不想用”，再点取消。想用的一定会放进队伍；不想用的不会推荐，在队里也会换下来，它的进化前后也算。" }), state.keepSix ? el("p", { className: "note", textContent: "上面选了“不换，就用这六只”，这里的要求先不起作用。" }) : "", find, grid, foot);
  fill();
}
$("#prefBox").ontoggle = drawPref;
// 把要求对到盒子里实际能用的那几只。must 一定用上，lost 现在用不了，twin 和前面选的不能同队
function prefNow(mine, oneLegend) {
  const no = m => state.skip.some(id => tied(m.src, id)), pool = mine.filter(m => !no(m)), must = [], lost = [], twin = [];
  for (const id of state.want) {
    const m = pool.find(m => m.src.id === id) || pool.find(m => tied(m.src, id));
    if (!m || m.unk) lost.push(id); else if (must.some(x => x.src.family === m.src.family || oneLegend && x.src.legend && m.src.legend)) twin.push(id); else must.push(m);
  }
  const ids = must.map(m => m.src.id);
  return { no, pool, must: ids, lost, twin, on: !!(ids.length || state.skip.length), ok: t => !t.some(no) && ids.every(id => t.some(m => m.src.id === id)) };
}
// 换选项：已经有结果就直接重算下半页，没有就等你点
const regrow = () => { drawGrowOpts(); renderRes(); if ($("#growOut h2")) runPlan(); };
$("#goBy").onchange = e => { state.goBy = e.target.value; save(); regrow(); };
$("#growSwap").onchange = e => { state.keepSix = e.target.value === "0"; save(); regrow(); };
$("#growCandy").onchange = e => { state.candy = e.target.value; save(); regrow(); };
$("#slowBy").onchange = e => { state.slow = e.target.value === "1"; setSim(state.slow); save(); regrow(); };
$("#oneLegend").onchange = regrow;
function renderRes() {
  const cash = state.budget ?? state.money, has = [...Object.keys(CANDY), RARE, ...Object.keys(EVO_ITEMS)].filter(k => state.items[k] > 0), sold = Object.keys(CANDY).filter(k => CANDY[k].badges <= badgesNow()), evo = state.found.filter(k => EVO_ITEMS[k]?.[1]);
  $("#resSum").replaceChildren(el("b", { textContent: "能用的资源" }), el("small", { textContent: !state.itemsAt ? "还没读取" : `金币 ${yen(cash ?? 0)}${state.budget === null ? "" : "（自己定的预算）"}，${has.length ? has.slice(0, 3).map(k => `${nameOf(k)}×${state.items[k]}`).join("、") + (has.length > 3 ? ` 等 ${has.length} 样` : "") : "背包里没有糖果和进化道具"}` }));
  const line = (k, v) => el("p", {}, el("b", { textContent: k + "：" }), v);
  $("#res").replaceChildren(
    state.itemsAt ? line("背包", has.length ? has.map(k => `${nameOf(k)}×${state.items[k]}`).join("、") : "没有糖果和进化道具") : "",
    state.itemsAt ? line("商店能买", `${sold.map(k => `${nameOf(k)}（${yen(CANDY[k].price)}）`).join("、")}${evo.length ? `；找到过所以开卖的进化道具：${evo.map(nameOf).join("、")}` : ""}`) : "",
    el("div", { className: "resgrid" }, el("label", {}, el("span", { textContent: "最多花多少金币" }), el("input", { type: "number", min: 0, value: state.budget ?? "", placeholder: state.money === null ? "全部" : `全部 ${yen(state.money)}`, ariaLabel: "金币预算", onchange: e => { state.budget = e.target.value === "" ? null : Math.max(0, Math.round(+e.target.value || 0)); save(); renderRes(); staleTeam(); } }))),
    el("fieldset", { className: "seg" }, el("legend", { textContent: "花法" }), [[false, "全部用上"], [true, "够过关就停"]].map(([v, t]) => el("label", {}, el("input", { type: "radio", name: "thrift", checked: !!state.thrift === v, onchange: () => { state.thrift = v; save(); regrow(); } }), el("span", { textContent: t })))));
}
// 资源、伙伴或章节变了：旧结果留着看，但说清楚已经过时，等你自己点重算
function staleTeam() {
  drawGrowOpts(); renderRes(); if (!$("#nowOut h2") || $("#nowOut .stale")) return;
  $("#nowOut").prepend(el("div", { className: "note stale" }, el("p", { textContent: "有变化，下面是之前算的。点“看看我的队伍”重新算。" })));
}
function clearTeam() { $("#nowOut").replaceChildren(); $("#growOut").replaceChildren(); drawGrowOpts(); renderRes(); }

// ---- 计算 ----
let fresh = false; // 这次有没有读到最新的
$("#boost").onclick = async () => {
  if (!currentFoes().length) return toast("先选要打的对手");
  fresh = await freshen(); renderRes();
  if (!Object.keys(state.box).length) { $("#growOut").replaceChildren(); return $("#nowOut").replaceChildren(needBox("还不知道你有哪些宝可梦。")); }
  if (!state.team.length) { $("#nowOut").replaceChildren(needBox("还不知道你现在的队伍，先直接从盒子里挑。")); return runPlan(); }
  $("#growOut").replaceChildren();
  simulating($("#nowOut"), "先看看现在的阵容", () => { drawNow(); setTimeout(runPlan, 0); });
};
// 一次计算里可能分几轮交给后台，方案只算一遍，后面几轮接着用
function runPlan() {
  let plan = null;
  simulating($("#growOut"), goByNow() === "region" ? "把剩下的每一场都打几百遍，可能要十几秒" : "试各种换人、进化和喂糖果的组合，大约几秒", () => { plan ??= planTeam(); drawPlan(plan); });
}
// 联盟要一路打下去，拿“还没把握的那一个”当目标；平时就是这一章的对手
function teamGoal() {
  const lg = leagueAt(), cap = capFor(currentFoes()), foes = lg ? leagueAim(lg) : currentFoes();
  return { lg, cap, foes, left: state.region === "自定义" ? [] : leadersLeft(), name: lg ? leagueName(lg.list.find(l => foesOf(l) === foes)) : foeName() };
}
// 手上有超级石：盒子里挑一只最值得用的，挑人时就按它用上以后算（一队只能有一只 Mega）
// worth：看长远时按长期分（或本地区分）挑，本身高、用了石头又涨得多的优先；不写就按打眼前这一章挑
function armBest(pool, own, foes, cap, worth) {
  const at = m => worth ? 2 * worth(m.src) - worth(byId.get(m.src.id)) : memberScore(fullOf(m, cap), foes).score, tries = pool.flatMap(m => gemsFor(m).map(g => ({ ...m, src: armed(m.src, g) }))); if (!tries.length) return { mine: pool, held: own };
  const best = tries.reduce((a, b) => at(b) > at(a) ? b : a); if (pool.some(m => m.src.mg && at(m) >= at(best))) return { mine: pool, held: own };
  return { mine: pool.map(m => m.src.id === best.src.id ? best : m), held: new Map(own).set(best.src.id, best) };
}
// 一支队伍里，给其中一只用上超级石的各种版本
const armTeam = t => t.some(m => m.src.mg) ? [] : t.flatMap((m, i) => gemsFor(m).map(g => t.map((x, k) => k === i ? { ...m, src: armed(m.src, g) } : x)));
const asTeam = ms => ms.map(m => ({ p: m.p || m.src, src: m.src, lv: m.lv }));
function planTeam() {
  const goal = teamGoal(), { cap, foes, left } = goal, by = goByNow(), aim = AIMS[by], opt = { oneLegend: $("#oneLegend").checked, current: state.team.map(m => m.id) };
  const { own, current: cur, mine: every } = myMons(cap), pref = prefNow(every, opt.oneLegend), { mine, held } = armBest(pref.pool, own, foes, cap, by === "long" ? longOf : by === "region" ? localOf : null), known1 = mine.filter(m => !m.unk), back = t => t.map(m => held.get(m.src.id));
  const pool = up => known1.map(m => { const lv = Math.max(m.lv, Math.min(cap, m.lv + up)); return { p: stageAt(m.src, lv), src: m.src, lv }; }), all99 = mine.map(m => fullOf(m, cap));
  const keep6 = state.keepSix && cur.length > 0, candy = state.candy || "all", grade = (ms, runs) => gradeTeam(asTeam(ms), foes, cap, left, runs), before = cur.length ? grade(cur) : null;
  Object.assign(opt, { must: pref.must, fix: pref.on });
  // 现在的队伍不合要求时，先照要求换成最接近的一队，后面都和它比
  const stay = keep6 || !cur.length || pref.ok(cur), sure = all99.filter(m => !m.unk), worth = m => memberScore(m.p ? m : fullOf(m, cap), foes).score, kept = stay ? cur : cur.filter(m => !pref.no(m)), near = stay ? [] : back(seatTeam(kept, sure, pref.must, worth, opt.oneLegend));
  const seats = stay ? [] : seatTeam(kept, sure, pref.must, worth, opt.oneLegend, false), tries = seats.length < 6 ? [...pool(0)].sort((a, b) => worth(b) - worth(a)).slice(0, 10).map(c => seatTeam([...seats, c], sure, [], worth, opt.oneLegend)).filter(t => new Set(t.map(m => m.src.family)).size === t.length).map(back) : [];
  const from = stay ? cur : near, base = stay ? before : grade(near);
  // 长远的目标阵容：不计花费，都练满。比现在的队伍差的不要
  const ideal = keep6 ? [] : back(by === "region" ? conquerTeam(all99, left, localOf, longOf, opt) : by === "long" ? longTeam(all99, longOf, opt) : by === "mix" ? balancedTeam(all99, foes, longOf, opt).team : []);
  const idealGrade = ideal.length ? grade(ideal) : null, target = idealGrade && (!base || !fallOf(base, idealGrade, aim.keep) && !lostMain(base, idealGrade, aim.main)) ? ideal : [];
  // 要比的几种：按现在到练满的不同等级各挑一队；往目标阵容只换一部分
  // 别的“看重”会挑的队伍也拿来比，免得选了这一种反而不如那一种
  const others = keep6 || by === "now" ? [] : [...(by === "mix" ? [] : [back(balancedTeam(all99, foes, longOf, opt).team)]), ...(by === "long" ? [] : [back(longTeam(all99, longOf, opt))])];
  const prize = by === "region" ? localOf : longOf, some = cur.length && !keep6 ? [ideal, ...others].filter(t => t.length).flatMap(t => partSwaps(from, t.filter(m => !m.unk || cur.includes(m)), prize, opt.oneLegend)) : [];
  let teams = [...(stay ? [] : [near, ...tries]), ...(ideal.length ? [ideal] : []), ...others, ...(keep6 ? [] : [0, 2, 5, 10, 99].map(k => back(recommend(pool(k), foes, opt)?.team || [])))].filter(t => t.length && t.every(m => !m.unk));
  if (pref.on && !keep6) { teams = teams.filter(pref.ok); some.splice(0, some.length, ...some.filter(pref.ok)); if (!teams.length && (!stay || !cur.length)) return { none: true }; }
  const longAvg = ms => ms.reduce((a, m) => a + longOf(m.src), 0) / ms.length, memo = new Map(), quick = ms => { const k = ms.map(m => `${keyOf(m.p || m.src)}:${m.lv}`).join(); if (!memo.has(k)) memo.set(k, grade(ms, SIM.mid)); return memo.get(k); };
  const rule = { current: cur, stay, arm: armTeam, block: base ? t => lostMain(base, quick(t), aim.main) : null, fence: base && aim.keep.length ? t => fallOf(base, quick(t), aim.keep) : null,
    ...(by === "region" ? { now: 0.5, goal: t => 0.7 * quick(t).avg + 0.3 * quick(t).min } : by === "long" ? { now: 0.3, goal: longAvg } : by === "mix" ? { now: 1, goal: t => 0.5 * longAvg(t) + 0.3 * quick(t).full } : {}) };
  const money = state.budget ?? state.money ?? 0, res = { items: candy === "all" ? state.items : { ...state.items, [RARE]: 0, ...(candy === "none" ? Object.fromEntries(Object.keys(CANDY).map(k => [k, 0])) : {}) }, money, badges: candy === "none" ? -1 : badgesNow(), regions: REGIONS.slice(0, genNow()), shop: shopNow(), max: !state.thrift, ahead: left.slice(1, 4).flatMap(foesOf) };
  let r = boostPlan([...teams, ...some], foes, cap, res, rule), enough = null;
  const same = () => ({ ...rule, arm: null, current: r.same ? cur : [] });
  if (!state.thrift) { const x = boostPlan([r.start], foes, cap, { ...res, max: false }, same()); if (x.rate >= Math.min(97, r.rate - 2)) enough = x; } // 只为过这一章要花多少
  else if (r.spent > 0) for (const f of [0, 0.25, 0.5, 0.75]) { const x = boostPlan([r.start], foes, cap, { ...res, money: Math.round(r.spent * f) }, same()); if (x.rate >= r.rate - 2) { r = x; break; } }
  const after = grade(r.team), up = r.start.filter(m => cur.length && !opt.current.includes(m.src.id)), later = target.filter(m => !r.team.some(x => x.src.id === m.src.id));
  // 选了不换人，也算一下换了会怎样：都按练满比
  let swap = null;
  if (keep6) { const best = recommend(all99, foes, opt), rate = best ? winRate(best.team, foes) : 0, ins = best ? best.team.filter(m => !cur.some(c => c.src.id === m.src.id)) : []; swap = { rate, ins, win: ins.length > 0 && rate - Math.max(after.full, before.full) >= 3 }; }
  planTeam.last = { r, res, cap, target: target.map(m => m.src.id), before, after };
  prefDirty = false;
  return { ...goal, by, opt, own, cur, pref, stay, keep6, candy, r, res, money, enough, before, after, up, later, target, idealGrade, swap, prize,
    gem: r.team.find(m => m.src.mg && !own.get(m.src.id)?.src.mg) || null, evoNow: r.start.filter(m => stageAt(m.src, m.lv) !== m.src), fed: r.team.filter(m => Object.keys(m.use).length), low: r.team.filter(m => m.lv < cap) };
}

// ---- 上半页：现在的阵容怎么样 ----
// 三个评分，和下面“看重”的几种一一对应；现在选的那种会描边
function gradeRow(g, left) {
  const cell = (aims, name, n, note) => { const d = el("div", { className: "gcell" }, el("span", { className: `grade ${toneOf(n)}`, textContent: grade(n) }), el("b", { textContent: name }), el("small", { textContent: note })); d.dataset.aims = aims; return d; };
  const row = el("div", { className: "grades" }, cell("now mix", "过这一章", g.full, `练满约 ${g.full}%`), left.length > 1 ? cell("region mix", `打通${state.region}`, g.avg, `${left.length} 场平均 ${g.avg}%`) : null, cell("long mix", "长期培养", g.long, `平均 ${g.long} 分`)); markAim(row); return row;
}
const markAim = (box = document) => { const by = goByNow(); box.querySelectorAll(".gcell").forEach(c => c.classList.toggle("aim", c.dataset.aims.split(" ").includes(by))); };
// 剩下的每一场：trips 是几支队伍的成绩，一列一支
function tripTable(left, heads, cols) {
  return el("table", { className: "cmp", id: cols.length > 1 && heads[1] === "调整后" ? "tripCmp" : "tripNow" }, el("tr", {}, el("th"), ...heads.map(t => el("th", { textContent: t }))),
    left.map((l, k) => el("tr", {}, el("th", {}, `第${l[3]}章 ${l[1].replace(/^\d+ /, "")}${k ? "" : "（正在打）"}`, cols[cols.length - 1][k] < 60 && mostly(l) ? el("small", { textContent: `对手多是${mostly(l)}系` }) : null), ...cols.map(c => el("td", { className: toneOf(c[k]), textContent: `${c[k]}%` })))));
}
function drawNow() {
  const { lg, cap, foes, left, name } = teamGoal(), { current } = myMons(cap), team = asTeam(current), srcs = current.map(m => m.src), g = gradeTeam(team, foes, cap, left);
  const mems = team.map(m => { const at = { ...atFull(m.p, m.lv, cap), src: m.p }; return { ...memberScore(at, foes), at }; });
  const why = whyEach(mems.map(m => m.at), srcs, foes, left.slice(1).filter((_, k) => g.trip[k + 1].rate >= 60)); // 打不过的那几场，不说靠谁
  drawNow.last = g;
  const say = g.now >= 75 ? "现在就能过" : g.now >= TRY ? "有机会，但还不稳" : g.full >= 75 ? "阵容够用，差的是等级" : g.full >= 50 ? "练满有机会，但还不稳" : "这一章靠这六只很难过";
  const open = [...new Set(foes.map(f => f.p.name))].filter(n => !why.some(w => w.best.includes(n))), low = srcs.reduce((a, b) => longOf(b) < longOf(a) ? b : a), risky = g.trip.slice(1).filter(x => x.rate < 60);
  // 要晚上、要某个同伴才能进化的：上面按已经进化算，没进化是多少也说清楚，免得和提醒页对不上
  const cond = team.filter(m => evoNeeds(m.p, atFull(m.p, m.lv, cap).p)), plain = cond.length ? winRate(team.map(m => ({ p: grown(m.p, Math.max(cap, m.lv)), lv: Math.max(cap, m.lv) })), foes) : 0;
  const notes = [cond.length ? `练满 ${g.full}% 是当${cond.map(m => `${m.p.name}已经进化成${atFull(m.p, m.lv, cap).p.name}`).join("、")}算的（${[...new Set(cond.map(m => evoNeeds(m.p, atFull(m.p, m.lv, cap).p)))].join("；")}）。没进化的话约 ${plain}%。` : null,
    open.length ? `没有谁占得了${open.join("、")}的便宜，要靠几只接力。` : "对手每一只都有占优的。",
    left.length > 1 ? risky.length ? `往后最难的是${g.hard.name}，约 ${g.min}%；不到六成的有 ${risky.length} 场。` : "往后每一场，练满了都有六成以上。" : null,
    longOf(low) >= 75 ? "每一只都值得一直养。" : `最不值得久养的是${low.name}（长期 ${longOf(low)} 分）。`];
  const road = left.length > 1 ? el("details", { className: "fold", id: "tripFold", open: true }, el("summary", { textContent: `${state.region}剩下每一场的通关率` }), tripTable(left, lg ? ["现在去打", "练满再打"] : ["练满再打"], [...(lg ? [left.map((l, k) => k ? winRate(team.map(m => ({ p: m.p, lv: m.lv })), foesOf(l), SIM.mid) : g.now)] : []), g.trip.map(x => x.rate)]), el("p", { className: "hint", textContent: "练满：每一场都练到当时的等级上限再打。" })) : null;
  $("#nowOut").replaceChildren(...[
    el("h2", { textContent: "现在的阵容" }),
    el("div", { className: "score" }, el("div", {}, el("b", { textContent: say }), el("p", { textContent: `打${name}：现在约 ${g.now}%，都练到 Lv.${cap} 约 ${g.full}%。${lg ? "" : retryText(g.now)}` }))),
    gradeRow(g, left),
    el("ul", { className: "tips" }, notes.filter(Boolean).map(t => el("li", { textContent: t }))), fresh ? null : el("p", { className: "hint", textContent: STALE }), autoNote(), gemReady(current).length ? el("p", { className: "note gemNote", textContent: `你有${gemReady(current).map(gemName).join("、")}还没用，上面没算它。用上以后怎么样，看下面“怎么调整”。` }) : null,
    g.full < 60 && !lg ? el("div", { className: "note", id: "whyLow" }, el("b", { textContent: `为什么练满也只有 ${g.full}%` }), el("ul", { className: "tips" }, whyLines(mems.map(m => m.at), foes, cap).map(t => el("li", { textContent: t })))) : null,
    el("details", { className: "fold", id: "eachMon" }, el("summary", { textContent: "每一只的作用" }), list(team.map((m, i) => {
      const x = mems[i], later = [...new Set(why[i].later)];
      return item(m.p, m.p.name, [`Lv.${m.lv}`, x.at.p !== m.p ? `，练上去会进化成${x.at.p.name}。${needTag(m.p, x.at.p)}` : "", later.length ? el("span", { className: "because", textContent: `往后打${later.slice(0, 2).join("、")}${later.length > 2 ? ` 等 ${later.length} 场` : ""}靠它。` }) : ""], points(x.score, m.p),
        reason(x.at, foes), el("p", { textContent: `这一章对 ${x.beats}/${foes.length} 只对手占优。` + (why[i].drop >= 8 ? "队里这一章特别靠它。" : "") }), longNode(m.p));
    })), el("p", { className: "hint", textContent: "“本章”看单只对这组对手的表现；写着地区名的，看这个地区还没打的守关战；“长期”看全部六个地区。后两个按最终能养成的样子算，没算地区锁定和异色。" })),
    lg ? null : el("details", { className: "fold" }, el("summary", { textContent: "这一章要走的路" }), roadBox(team, foes, "按现在的等级马上去打。") || el("p", { className: "hint", textContent: "自定义的对手没有路线。" })), road
  ].filter(Boolean));
}

// ---- 下半页：怎么调整 ----
const nameItems = o => Object.entries(o).filter(x => x[1]).map(([k, n]) => `${nameOf(k)}×${n}`).join("、");
const plainRow = (p, title, text, num) => el("div", { className: "item plain" }, pic(p), el("span", { className: "main" }, el("b", { textContent: title }), el("small", { textContent: text })), num);
// 前后对照：每种“看重”都列同样几行，标出盯着哪一项、哪几项保证不变差
function compareTable({ by, lg, cap, before: a, after: b, left, name }) {
  const row = (key, label, x, y, u) => { const { main, keep } = AIMS[by], fell = x !== null && y < x - SLACK, rose = x === null || y > x + SLACK;
    return el("tr", { className: key === main ? "aim" : "" }, el("th", {}, label, key === main ? el("span", { className: "tag have-yes", textContent: "看重这项" }) : keep.includes(key) ? el("span", { className: "tag", textContent: "保住", title: "最多掉两个百分点，模拟本来就有这点起伏" }) : null),
      el("td", { textContent: x === null ? "—" : `${x}${u}` }), el("td", { className: fell ? "bad" : rose ? "good" : "", textContent: `${y}${u}` })); };
  const of = k => a && a[k];
  return el("table", { className: "cmp", id: "cmp" }, el("tr", {}, el("th"), el("th", { textContent: "现在" }), el("th", { textContent: "调整后" })),
    row("now", `${lg ? `打${name}` : "这一章"}，马上打`, of("now"), b.now, "%"), row("full", `${lg ? `打${name}` : "这一章"}，练满 Lv.${cap}`, of("full"), b.full, "%"),
    left.length > 1 ? row("avg", `打通${state.region}，剩 ${left.length} 场平均`, of("avg"), b.avg, "%") : null, left.length > 1 ? row("min", "其中最难的一场", of("min"), b.min, "%") : null, row("long", "平均长期分", of("long"), b.long, ""));
}
// 调整前后，剩下每一场练满再打的通关率。喂糖果只是练得快，练满以后是一样的
function tripDiff({ before: a, after: b, left, up }) {
  if (left.length < 2 || !a) return null;
  if (!up.length && a.trip.every((x, k) => x.rate === b.trip[k].rate)) return el("p", { className: "hint", id: "tripSame", textContent: "阵容没变，练满以后每一场的通关率和上面“现在的阵容”里一样。糖果只是让你更快练满。" });
  const n = b.trip.filter((x, k) => x.rate > a.trip[k].rate + SLACK).length, m = b.trip.filter((x, k) => x.rate < a.trip[k].rate - SLACK).length;
  return el("details", { className: "fold", open: true }, el("summary", { textContent: `${state.region}剩下每一场，练满再打：${n || m ? [n && `${n} 场更好`, m && `${m} 场更难`].filter(Boolean).join("，") : "都差不多"}` }), tripTable(left, ["现在", "调整后"], [a.trip.map(x => x.rate), b.trip.map(x => x.rate)]));
}
// 一句话结论，放在最上面
function planSay({ lg, before: a, after: b, up, evoNow, fed, low, by, gem }) {
  if (!up.length && !evoNow.length && !fed.length && !gem) return low.length ? `不用换人，继续练级就行：练满约 ${b.full}%。` : "现在的队伍就很好，不用动。";
  const lead = by === "long" ? `平均长期分 ${a && a.long !== b.long ? `${a.long} → ` : ""}${b.long}。` : by === "region" && b.avg !== null ? `打通${state.region}平均 ${a && a.avg !== b.avg ? `${a.avg}% → ` : ""}${b.avg}%。` : "";
  return lead + (b.now >= 75 ? `照下面做完就能去打，约 ${b.now}%。` : b.now >= TRY ? `照下面做完约 ${b.now}%，有机会但还不稳${b.full > b.now + SLACK ? `，练满约 ${b.full}%` : ""}。${lg ? "" : retryText(b.now)}` : b.full >= 75 && low.length ? `照下面做完约 ${b.now}%，还要练级，练满约 ${b.full}%。` : `照下面做完约 ${b.now}%${b.full > b.now ? `，练满约 ${b.full}%` : ""}，还是不稳。`);
}
// 设谁当伙伴，和“提醒”页同一套算法。返回 {nodes: 这一步的内容, time: 联盟要挂多久}
function buddyStep({ r, lg, cap, foes, cur, later, low, after, fed, up, evoNow }) {
  let time = null, nodes = null;
  // 设谁当伙伴：还过不了就选能最快过关的；已经够了就给以后要换上的那只（不上场也能练）
  if (state.region !== "自定义") {
    const team = r.team.map(m => ({ src: m.p, lv: m.lv, xp: m.xp ? m.xp / needOf(m.p, m.lv) * 100 : 0 })), wait = later.filter(m => !m.unk && m.lv < cap), want = goalNum();
    const mine = r.team.find(m => m.src.id === state.buddy), mineId = mine ? mine.p.id : state.buddy; // 刚进化的也认得是同一只
    let who = null, text = "", keep = false;
    if (lg) {
      const g = leagueNow(team, mineId), was = cur.length ? leagueNow(cur.map(m => ({ src: m.src, lv: m.lv, xp: m.xp }))).now.ms : null, go = g.move || g.now, say = ms => ms === null ? "—" : ms < Infinity ? `约 ${spanOf(ms)}` : "48 小时也打不完", best = g.move ? g.move.ms : g.now.ms;
      const aw = awayNow(team, g.now.buddy), aw0 = cur.length ? awayNow(cur.map(m => ({ src: m.src, lv: m.lv, xp: m.xp }))) : null, hard = x => x.steps.some(s => !s.ok), tot = x => hard(x) ? "光练级过不了全部" : `约 ${spanOf(x.total)}`;
      // 模拟是一级一级跳着看的，差几分钟不算变化
      const near = (a, b) => Math.abs(a - b) < Math.max(10 * 60000, a * 0.05), t0 = was, t1 = g.now.ms, w0 = aw0 && !hard(aw0) ? aw0.total : null, w1 = hard(aw) ? null : aw.total;
      const diff = (a, b, f) => a === null || a === b ? [el("b", { textContent: f(b) })] : a < Infinity && b < Infinity && near(a, b) ? [el("b", { textContent: f(b) }), "，和调整前差不多"] : [el("b", { textContent: `${f(a)} → ${f(b)}` })], slower = (t0 < Infinity && t0 !== null && t1 > t0 && !near(t0, t1)) || (w0 !== null && w1 > w0 && !near(w0, w1));
// 黑屏挂只要知道打当前这个还要多久；整个联盟的放后面当参考
      const s1 = aw.steps[0], s0 = aw0 && aw0.steps[0], boss = leagueName(lg.list[s1.k]), one = s => !s.ms ? s.ok ? "现在就够了" : "练满也不够" : s.ok ? `约 ${spanOf(s.ms)}` : "光练级不够", same = !s0 || one(s0) === one(s1);
      time = el("div", { className: "note", id: "lgTime" }, el("p", {}, `切走挂，${goalText(s1.k)}再回来打${boss}：`, ...(s0 && s0.ok && s1.ok && s0.ms && s1.ms ? diff(s0.ms, s1.ms, x => `约 ${spanOf(x)}`) : [el("b", { textContent: same ? one(s1) : `${one(s0)} → ${one(s1)}` })]), !s1.ms && s1.ok && aw.out ? `。接着切走挂，到能打${leagueName(lg.list[aw.out.k])}约 ${spanOf(aw.out.ms)}。` : "。"),
        el("p", { className: "hint" }, "整个联盟：切走挂一段一段打，一共要挂 ", ...(w0 !== null && w1 !== null ? diff(w0, w1, x => `约 ${spanOf(x)}`) : [el("b", { textContent: tot(aw) })]), "；一直开着，", ...diff(t0, t1, say), "打完。和“提醒”页是同一个算法。"),
        slower ? el("p", { textContent: up.length ? "变久是因为换上的等级低，要先练起来。" : "变久是因为进化以后要练到的强度不一样。" }) : null);
      if (best < Infinity && go.buddy) {
        keep = !g.move; const m = team.find(x => x.src.id === go.buddy); who = { src: m.src, lv: m.lv };
        text = keep ? `现在就是它，接着用。${g.swap ? `一直不换约 ${spanOf(g.now.ms)}打完联盟，按时换约 ${spanOf(g.swap.ms)}：约 ${spanOf(g.swap.swapAt)}后它练到上限，换成${byId.get(g.swap.to).name}。` : `约 ${spanOf(g.now.ms)}打完联盟。`}` : `打完联盟：${g.move.saves ? `约 ${spanOf(g.move.base)} → ${spanOf(g.move.ms)}` : `约 ${spanOf(g.move.ms)}`}。队里的伙伴战斗经验 +30%，${koText(m.src.id, m.lv)}。`;
      }
    } else if (low.length && (after.now < want || !wait.length)) {
      const { plan, buddy, bench, args, opt, endOf } = buddyFor(team, foes, cap, mineId), go = plan.move || plan.now, end = endOf(go.log), alone = endOf(awayPlan(team, ...args, { ...opt, buddy, bench }));
      if (end && (plan.move || buddy)) {
        keep = !plan.move; const src = plan.move ? plan.move.m.src : byId.get(buddy), lv = (team.find(m => m.src.id === src.id) || state.box && { lv: state.box[src.id] }).lv, goal = want > 100 ? "全队练满" : `练到 ${want}%`;
        who = { src, lv }; text = (keep ? `现在就是它，接着用。${goal}：${alone - end >= 5 * 60000 ? `一直不换约 ${spanOf(alone)}，按时换约 ${spanOf(end)}` : `约 ${spanOf(end)}`}。` : `${goal}：${plan.move.saves ? `约 ${spanOf(endOf(plan.now.log))} → ${spanOf(end)}` : `约 ${spanOf(end)}`}。`)
          + swapText(go, end) + (keep ? "" : `队里的伙伴战斗经验 +30%，${koText(src.id, lv)}。`);
      }
    } else if (wait.length) {
      const args = [...roadBand(cap), cap, landNow()], opt = { rate: state.xpRate, boost: expBerry(Date.now()) };
      const b = wait.map(m => { const log = awayPlan(team, ...args, { ...opt, bench: { src: m.src, lv: m.lv, xp: m.xp || 0 } }), full = log.find(x => x.bench.lv >= cap); return { m, ms: full ? full.ms : Infinity }; }).sort((x, y) => x.ms - y.ms)[0];
      who = b.m; keep = who.src.id === state.buddy; text = `它现在还不能上场，但伙伴不在队里也能练：${koText(who.src.id, who.lv)}。${b.ms < 72 * 3600000 ? `一直打着，约 ${spanOf(b.ms)}能到 Lv.${cap}。` : "它的家族比较稀有，会慢一些。"}`;
    }
    const id = who && (r.team.find(m => m.p === who.src) || who).src.id;
    if (who) nodes = [keep ? "伙伴不用换" : "设个伙伴", list([plainRow(who.src, `${who.src.name} 当伙伴`, text + (keep ? "" : SET_BUDDY + "。"))]),
      keep ? null : el("button", { id: "setBuddy", textContent: "设好了", onclick: () => { state.buddy = id; save(); drawBuddy(); runPlan(); } }),
      el("p", { className: "hint", textContent: `${state.buddy ? `按现在的伙伴是${byId.get(state.buddy).name}算。` : "还不知道你现在的伙伴是谁。"}和“提醒”页用同一套算法${fed.length || up.length || evoNow.length ? "，这里是照上面的步骤做完以后的" : ""}。` })];
  }
  return { nodes, time };
}
// 钱和糖果花得怎么样
function moneyTips({ r, cap, fed, candy, enough, money }) {
  const tips = [], kept = Object.keys(CANDY).filter(k => candy !== "none" && r.items[k] > 0).map(k => `${nameOf(k)}×${r.items[k]}`);
  const full = r.team.every(m => m.lv >= cap);
  if (full && fed.length) tips.push(`六只都练到了这一章的上限 Lv.${cap}，再喂会浪费。`);
  else if (!fed.length && r.start.every(m => m.lv >= cap)) tips.push(`六只都已经到这一章的上限 Lv.${cap}，现在喂糖果会浪费，所以没让你买。打完这一章、上限提高后再来算一次。`);
  if (r.spent) tips.push(`花 ${yen(r.spent)} 金币，剩 ${yen(money - r.spent)}。` + (!state.thrift && enough && enough.spent < r.spent ? `只求过这一章的话，${enough.spent ? `花 ${yen(enough.spent)} 就够` : "不花金币也够"}。` : ""));
  else if (!money) tips.push(state.money === null ? "还没读到金币，所以没算购买。" : "金币预算是 0，所以没算购买。");
  else if (candy === "none") tips.push("按你的选择，没买也没喂糖果。");
  else if (state.thrift) tips.push(r.rate >= 97 ? "不需要买糖果，不花金币就够过关了。" : "再买糖果也帮不上多少，金币先留着。");
  else if (full) { if (fed.length) tips.push("不需要买糖果，手上的就够把六只喂到上限。"); }
  else tips.push("金币不够再升一级，先留着。");
  const usedRare = r.team.reduce((a, m) => a + (m.use[RARE] || 0), 0), keptRare = candy !== "all" ? state.items[RARE] || 0 : r.items[RARE] || 0, b = badgesNow();
  if (usedRare) tips.push(`神奇糖果用了 ${usedRare} 颗，都用在最费经验的几级，一颗约省 ${yen(rareWorth(cap - 1, b))} 金币。`);
  if (keptRare) tips.push(`神奇糖果×${keptRare} ${candy !== "all" ? "按你的选择留着" : "这次不用，留着更值"}：现在一颗约顶 ${yen(rareWorth(cap - 1, b))} 金币，到 Lv.80 约顶 ${yen(rareWorth(80, 8))}。`);
  if (kept.length) tips.push(`用不上的 ${kept.join("、")} 先留着。`);
  return tips;
}
// 还能用道具进化、但这次没安排的，说清楚为什么
function evoLeft({ r, res, money }) {
  const wait = r.team.flatMap(m => m.p.next.filter(q => q.item && EVO_ITEMS[q.item] && !(r.items[q.item] > 0)).map(q => {
    const [name, price] = EVO_ITEMS[q.item], who = `${m.p.name}→${q.name} 要${name}`;
    if (!price) return `${who}：商店不卖`;
    if (!evoOpen(q.item, res.regions, res.shop)) return evoOnce(q.item) ? `${who}：商店还没开卖，要先在冒险里找到第一个` : `${who}：到${EVO_ITEMS[q.item][2] || "后面"}才开卖`;
    return price > money - r.spent ? r.spent ? `${who}（${yen(price)}）：这次的钱花在别处更划算` : `${who}（${yen(price)}）：还差 ${yen(price - money)} 金币` : `${who}（${yen(price)}）：进化后对目标帮助不大，没安排`;
  }));
  return wait;
}
// 照你的要求做了什么、代价多大
function prefSay({ pref, keep6, stay, before, after, lg }) {
  if (keep6 || !state.want.length && !state.skip.length) return null;
  const t = [pref.must.length && `一定用上${namesOf(pref.must)}`, state.skip.length && `不用${namesOf(state.skip)}`].filter(Boolean).join("；"), low = (a, b) => a - b > SLACK, dear = !stay && before && (low(before.full, after.full) || low(before.now, after.now)), to = (a, b) => a === b ? `${a}%` : `${a}% → ${b}%`;
  return el("div", { className: "note", id: "prefSay" }, t ? el("p", { textContent: `照你的要求：${t}。` }) : null,
    dear ? el("p", { textContent: `和现在的队伍比，${lg ? "这一场" : "这一章"}的通关率：马上打 ${to(before.now, after.now)}，练满 ${to(before.full, after.full)}。` }) : null,
    pref.lost.length ? el("p", { textContent: `${namesOf(pref.lost)}现在用不了（盒子里没有、不属于这个地区，或者没读到等级），这次没算。` }) : null,
    pref.twin.length ? el("p", { textContent: `${namesOf(pref.twin)}和前面选的不能同队（同一家族，或者传说超过 1 只），这次没放。` }) : null);
}
const lvNow = m => Math.max(...Object.values(state.mons).filter(x => !x.lock && x.id === m.src.id).map(x => x.lv), state.team.find(x => x.id === m.src.id)?.lv || 0) || m.lv;
// 同一家族在别的地区还有一只：说清楚用的是哪只
function twinSay(team) {
  const far = Object.values(state.mons).filter(m => m.lock === "region"), a = team.filter(m => far.some(x => byId.get(x.id).family === m.src.family)).map(m => ({ m, x: far.filter(x => byId.get(x.id).family === m.src.family).reduce((p, q) => q.lv > p.lv ? q : p) })); if (!a.length) return null;
  return el("p", { className: "hint", id: "twinSay", textContent: `${a.map(({ m, x }) => `${m.src.name}说的是这个地区 Lv.${lvNow(m)} 的那只，不是别的地区 Lv.${x.lv} 的${byId.get(x.id).name}`).join("；")}。别的地区的现在上不了场，不会拿来推荐。` });
}
function drawPlan(d) {
  if (d.none) { finish("grow"); return $("#growOut").replaceChildren(el("p", { className: "note", id: "prefNone", textContent: "照这些要求凑不出队伍。在上面“想用谁、不想用谁”里取消几个再算。" })); }
  const { lg, cap, foes, by, opt, cur, keep6, candy, r, before, after, up, later, target, idealGrade, swap, prize, evoNow, fed, low, pref, stay, gem } = d;
  const old = m => r.start[r.team.indexOf(m)], pct = m => m.xp >= 1 && m.lv < cap ? `（经验 ${Math.round(m.xp)}%）` : ""; // 同一种带了两只也不会认错
  const names = nameItems, row = plainRow, steps = []; let no = 0; const step = (t, ...k) => steps.push(el("h2", { textContent: `${++no}. ${t}` }), ...k.filter(Boolean));
  if (up.length) step(`换人，共 ${up.length} 只`, ...swapList(asTeam(cur), r.team, foes, secondFor(by), 9, (a, b) => !!a && pref.no(a) || pref.must.includes(b.src.id)), fed.length ? el("p", { className: "hint", textContent: "上面的数字已经算上了下面的进化和喂糖果。" }) : null);
  if (evoNow.length) step("先进化，不花东西", list(evoNow.map(m => row(stageAt(m.src, m.lv), `${m.src.name} → ${stageAt(m.src, m.lv).name}`, `Lv.${m.lv} 已经够了${evoNeeds(m.src, stageAt(m.src, m.lv)) ? "。" + evoNeeds(m.src, stageAt(m.src, m.lv)) : ""}`))));
  if (Object.keys(r.buy).length) step(`去商店买，共 ${yen(r.spent)} 金币`, el("p", { textContent: `${names(r.buy)}。` }));
  if (fed.length) step("这样喂", list(fed.map(m => { const s0 = old(m), p0 = stageAt(m.src, s0.lv);
    return row(m.p, `${p0.name} Lv.${s0.lv} → ${m.p !== p0 ? m.p.name + " " : ""}Lv.${m.lv}`, `${pct(s0)}${m.use[RARE] && m.mid > s0.lv ? `先喂 ${names({ ...m.use, [RARE]: 0 })} 到 Lv.${m.mid}，再用神奇糖果×${m.use[RARE]}` : names(m.use)}${m.p !== p0 && !m.evo.length ? `，途中会进化${evoNeeds(p0, m.p) ? "。" + evoNeeds(p0, m.p) : ""}` : ""}`); })));
  if (gem) { const g = gem.src.mg, b = byId.get(foeOf(g).base), ready = gem.p.mega;
    step(ready ? `给${b.name}用超级石` : `${b.name}的超级石先留着`, list([row(armed(b, g), `${gemName(g)} → ${foeOf(g).name}`, ready ? "你有这颗，还没用。在游戏“收藏 → 超级石”里用在它身上，之后一直是 Mega，随时能取下，不花钱。上面的数字已经算上了。" : `等${gem.p.name}进化成${b.name}${b.item ? "" : `（Lv.${b.minLv}）`}就能用，练满的数字已经算上了。`)]), el("p", { className: "hint", textContent: "一队最多一只 Mega，这只最合适。" })); }
  const pin = state.berries.find(b => b.key === "pinap-berry");
  if (low.length) step(after.now >= 95 ? "打怪练级（可以不练）" : "剩下的靠打怪练", el("p", { textContent: `${low.map(m => `${m.p.name}还差 ${cap - m.lv} 级`).join("，")}。全部练到 Lv.${cap}，这一章约 ${after.full}%。练之前先吃经验果子（凰梨果）${pin?.qty != null ? `，你有 ${pin.qty} 个` : ""}：战斗经验 +25%，对糖果没用。` }));
  // 目标里还没换上的：写清楚替谁、差几级、要多少金币
  if (later.length && cur.length) {
    const cost = m => { if (m.unk) return 0; let need = 0; for (let l = m.lv; l < cap; l++) need += needOf(m.src, l); return need ? fundXp(Math.ceil(need), {}, Infinity, badgesNow()).pay : 0; };
    step(`以后再换上，共 ${later.length} 只`,
      el("p", { textContent: `它们更适合“${byName(by)}”，但现在等级不够，换了不划算。有空再练，练好了再换。都换好、练满以后：这一章约 ${idealGrade.full}%${idealGrade.avg !== null ? `，打通${state.region}平均 ${idealGrade.avg}%` : ""}，长期 ${idealGrade.long} 分。` }),
      list(swapSome(r.team, target, later, prize).pairs.map(([o, m]) => row(m.src, m.src.name + (m.unk ? "" : ` Lv.${m.lv}`), `${o ? `以后替下${o.p.name}。` : ""}${m.unk ? "没读到等级" : m.lv < cap ? `到 Lv.${cap} 还差 ${cap - m.lv} 级，全靠买糖果约 ${yen(cost(m))} 金币` : "等级已经够了"}`))));
  }
  const bud = buddyStep(d); if (bud.nodes) step(...bud.nodes);
  const tips = moneyTips(d), wait = evoLeft(d);
  for (const m of r.team) for (const q of m.p.next) if (q.party && !hasMate(q.party) && q.minLv <= m.lv) tips.push(`${m.p.name}还能进化成${q.name}，但${evoNeed(q)}。想要的话先去抓一只，“速查”里写了在哪里抓。`);
  const warnFull = stay && before && up.length && before.full - after.full > SLACK ? `换完以后，练满反而比现在的队伍低（${before.full}% → ${after.full}%）。只适合急着马上打；有空练级的话别换，或者选“边过边养”。` : by === "long" && after.full < 75 ? "这六只是为以后养的，眼前这一章可能过不去。急着过关就选“过这一章”。" : "";
  finish("grow"); drawPref();
  // 名字写现在手上的那只，会养成谁另写一行。只写养成以后的名字，会以为说的是别的地区那只
  const card = (p, lv, tag, was, id) => el("div", { className: "mem" }, pic(p), el("b", { textContent: p.id !== id ? byId.get(id).name : p.name }), p.id !== id && el("small", { className: "into", textContent: `养成${p.name}` }), el("small", { textContent: was && was !== lv ? `Lv.${was} → ${lv}` : `Lv.${lv}` }), tag && el("span", { className: "tag have-yes", textContent: tag }),
    keep6 ? null : pref.must.includes(id) ? el("small", { textContent: "你指定的" }) : el("button", { className: "nope", textContent: "不想用", ariaLabel: `不想用${byId.get(id).name}，重新算`, onclick: () => { setPref(id, "skip"); regrow(); } }));
  const changed = up.length || evoNow.length || fed.length || gem;
  $("#growOut").replaceChildren(...[
    el("h2", { textContent: changed ? "调整后的阵容" : keep6 || candy === "none" ? "照你选的，没有别的要做" : "不用调整" }), el("p", { id: "planSay", textContent: planSay(d) }),
    changed || !cur.length ? el("div", { className: "lineup" }, r.team.map(m => card(m.p, m.lv, cur.length && !opt.current.includes(m.src.id) ? "换上" : m === gem && m.p.mega && m.p === m.src ? "用超级石" : m.p !== m.src ? "进化" : m.lv !== old(m).lv ? "升级" : null, old(m).lv, m.src.id))) : null,
    twinSay(r.team), prefSay(d), compareTable(d), tripDiff(d), warnFull ? el("p", { className: "note", id: "warnFull", textContent: warnFull }) : null,
    changed && low.length ? el("p", { className: "hint", textContent: "“马上打”是换人、进化、喂完糖果就去，不算之后打怪练的级。" }) : null,
    swap ? el("p", { id: "swapSay", className: "note" }, swap.win ? ["要是愿意换，练满后约能到 ", el("b", { textContent: `${swap.rate}%` }), `：换上${swap.ins.map(m => m.src.name).join("、")}。想看怎么换，上面选“可以换”。`] : "这一章换人也不会更好，用现在的六只就行。") : null,
    ...steps, tips.length ? el("ul", { className: "tips" }, tips.map(t => el("li", { textContent: t }))) : null,
    changed || lg ? el("details", { className: "fold" }, el("summary", { textContent: lg ? "调整后整个联盟的把握" : "调整后这一章要走的路" }), lg ? leagueBox(cur, r.team, lg) : roadBox(r.team, foes)) : null, bud.time,
    wait.length ? el("details", { className: "fold" }, el("summary", { textContent: `还能用道具进化的（${wait.length}）` }), el("ul", { className: "tips" }, wait.map(t => el("li", { textContent: t })))) : null,
    wishFold(foes, cap, false),
    el("details", { className: "fold" }, el("summary", { textContent: "这些数字怎么来的" }), el("p", { className: "hint", textContent: "按游戏自己的战斗公式和每只的招式，把整章从头模拟到尾 2000 次，路上的对手也算，并假设开着“自动切换”（默认就是开的）。路上遇到谁是随机的，也没算天气，所以还是估计。等级差一两级，通关率可能差很多。换人、购买和喂糖果都要你自己在游戏里点。" }))
  ].filter(Boolean));
}
