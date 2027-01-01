// ---------- 收集模式：今天 ----------
// 今天该做的事，一件一张卡片；做完的、不用管的收到下面
let todayRun = 0;
function drawToday() {
  const out = $("#today"), h = huntInfo(), run = ++todayRun, alive = () => run === todayRun && pageNow === "today";
  const foot = el("button", { className: "footlink", textContent: "说明、名词解释、清空重来", onclick: () => openPage("guide") });
  if (!h) return out.replaceChildren(el("p", { className: "lead", textContent: "打开游戏、进入存档，然后读取一次。这里会写出今天该打谁、孵谁、抓谁。" }), needBox("还没读取过。"), foot);
  const todo = [], done = [], card = (p, title, tag, lines, btn, run, ok) => { const c = el("div", { className: "todo" + (ok ? " ok" : "") }, p ? pic(p) : el("span", { className: "pic" }), el("div", {}, el("small", { textContent: tag }), el("b", { textContent: title }), ...lines.filter(Boolean).map(t => typeof t === "string" ? el("p", { textContent: t }) : t)), btn ? el("button", { className: ok ? "" : "primary", textContent: btn, onclick: run }) : null); (ok ? done : todo).push(c); return c; };
  const later = (job, say) => { const p = el("p", { textContent: "正在算打赢的机会…" }); jobs.push(async () => { const r = await job(); if (alive()) r ? say(p, r) : p.remove(); }); return p; }, jobs = [];
  // 1. 团体战
  if (h.badges.includes(BADGE.关都)) {
    const d = raidToday(), p = d?.id && byId.get(d.id), have = p && d.got.has(d.id), go = () => shinyFor("raid"), tag = "每日异色团体战";
    if (!p) card(null, "还没读到今天打谁", tag, ["在游戏里打开团体战页看一眼，再点右上角“读取游戏”。"], null);
    else if (d.done) card(p, `异色${p.name}抓到了`, tag, ["明天换下一只。"], null, null, true);
    else card(p, `异色${p.name}`, tag, [have ? "这只异色你已经有了，看看要不要重抽。" : `你缺这只，${clock(Date.now() + parisLeft())} 前有效。`, raidZone(d.id) && later(() => raidCalc(d, alive), (el, { r }) => { el.textContent = r.win < 0.005 ? "手上的还打不过它。" : `${r.win >= 0.995 ? "几乎必赢" : `打赢 ${winText(r.win)}`}，${avg(raidMs(r, d.tried))}抓到。`; })], "怎么打", go, false);
  }
  // 宝可方块首领
  const bf = blocToday(); if (bf?.open) {
    const p = bf.z?.p; if (!p) card(byId.get(143), "还没读到今天是谁", "宝可方块首领", ["在游戏里打开团体战页看一眼，再读取一次。"], "看看方块", () => openPage("bloc"));
    else if (!bf.left) card(p, "今天打过了", "宝可方块首领", [bf.b.last?.day === bf.day ? `拿到 ${blocGot(bf.b.last)}。` : ""], "看看喂谁", () => { state.blocView = "feed"; openPage("bloc"); }, null, true);
    else card(p, `${p.name}，${blocTaste(bf.foe.taste)}`, "宝可方块首领", [`今天还能打 ${bf.left} 次，${clock(Date.now() + parisLeft())} 前有效。`, blocPool().length && later(() => blocCalc(bf, alive), (el, { best }) => { el.textContent = `大概能拿 ${blocGot(best.r)}。`; })], "看怎么配队", () => { state.blocView = "foe"; openPage("bloc"); });
  }
  // 2. 培育屋
  const e = eggState(h), first = e.inside.find(m => m.shiny)?.p || e.inside[0]?.p || byId.get(DITTO), full = e.full && e.ready;
  card(first, e.ready ? `${e.ready} 个蛋能开了` : e.warn ? "放得不太对" : "正在下蛋，不用管", "培育屋", [full && "窝满了，不开就不会再下蛋。", e.warn, !e.ready && e.next && `下一个蛋 ${clock(e.next.at)} 能开。`], e.warn ? "怎么放" : "看看", () => shinyFor("egg"), !e.ready && !e.warn);
  // 3. 正在抓的神兽
  const rows = zoneRows(), g = rows.find(r => r.z.id === state.huntGoal), see = r => () => huntFor(r.z.id), pickOne = () => { state.legendShow = "open"; state.huntId = 0; save(); switchTab("legend"); };
  if (!g) { const n = rows.filter(r => r.open && !r.own).length; card(byId.get(150), n ? "挑一只神兽来抓" : "现在能去的都有了", "神兽", [n ? `有 ${n} 只能去、你还没有。点开一只，选“就抓它”。` : "看看还没开放的里哪只最近。"], "去挑", n ? pickOne : () => { state.legendShow = "lock"; state.huntId = 0; save(); switchTab("legend"); }); }
  else if (g.own) card(g.z.p, `${g.z.name}已经有了`, "正在抓的神兽", ["要是刚抓到的，恭喜！可以换下一只了。"], "换一只", pickOne);
  else card(g.z.p, g.z.name, "正在抓的神兽", [placeOf(g.z), g.z.when && whenNote(g.z), g.open ? huntPool(g.z).length > 0 && later(() => huntCalc(g.z, alive), (el, { best: { r } }) => { el.textContent = r.win < 0.005 ? "手上的还打不过它，点进去看练谁。" : `${r.win >= 0.995 ? "几乎必赢" : `打赢 ${winText(r.win)}`}，${avg(huntMs(g.z, r, triesOf(g.z)))}抓到。`; }) : `还差：${g.left.map(n => n.t).join("；")}`], "怎么配队", see(g), g.open && !zoneOpen(g.z));
  // 排好的清单：现在该做哪一步
  const step = routeNext(); if (step && !(step.k === "catch" && g?.z.id === step.z)) { const z = step.k === "catch" && ZONES.find(z => z.id === step.z), m = step.k === "raise" && state.mons[step.uid], p = z ? z.p : m ? mineSrc(m) : byId.get(step.id); card(p, `${z ? "去抓" : m ? "练" : "抓来练："}${p.name}`, "先抓谁 · 现在该做的一步", [step.help?.length ? `做完以后，有 ${step.help.length} 只神兽会更快抓到。` : ""], "看清单", () => { state.legendShow = "route"; state.huntId = 0; save(); switchTab("legend"); }); }
  // 4. 只有满月、新月才开的，今晚正好能去
  for (const r of rows) if (r.open && !r.own && r !== g && "FW".includes(r.z.when || "-") && zoneOpen(r.z)) card(r.z.p, `今晚能抓${r.z.name}`, r.z.when === "F" ? "满月" : "新月", ["错过要再等几天。"], "怎么配队", see(r));
  const near = rows.filter(r => !r.open && !r.own && r !== g && r.near >= 0.6).sort((a, b) => b.near - a.near).slice(0, 3), dex = shinyDex(shinyBase(h.shiny)), held = shinyBase(h.held), grow = Object.entries(dex).flatMap(([reg, x]) => shinyWays(x.miss, held).grow.map(y => ({ ...y, reg })));
  out.replaceChildren(...[...todo,
    near.length && el("h2", { textContent: "快要开放的神兽" }), near.length && el("div", { className: "list" }, near.map(r => el("button", { className: "lrow", onclick: see(r) }, pic(r.z.p), el("span", { className: "main" }, el("b", { textContent: r.z.name }), el("small", { textContent: "差：" + r.left.map(n => n.t + (n.need > 1 ? ` ${n.have.toLocaleString()}/${n.need.toLocaleString()}` : "")).join("；") })), el("span", { className: "arrow", textContent: "›" })))),
    grow.length && el("h2", { textContent: "顺手能补的异色" }), grow.length && el("div", { className: "list" }, el("button", { className: "lrow", onclick: () => { state.shinyReg = grow[0].reg; shinyFor("gap"); } }, pic(grow[0].from), el("span", { className: "main" }, el("b", { textContent: `把手上的异色养上去，能多 ${grow.length} 种` }), el("small", { textContent: grow.slice(0, 3).map(y => `${y.from.name} → ${y.p.name}`).join("，") + (grow.length > 3 ? " 等" : "") })), el("span", { className: "arrow", textContent: "›" }))),
    done.length && el("h2", { textContent: "今天不用管的" }), ...done, foot].filter(Boolean));
  (async () => { for (const j of jobs) { if (!alive()) return; await j(); } })();
}

// ---------- 收集模式的提醒 ----------
// 算出下面几件事各在什么时候，存下来由 background.js 到点弹。只在收集模式下排
const HUNT_BELLS = { egg: "蛋能开了", raid: "今天的异色团体战快换了，还没抓到", zone: "想抓的神兽开门了" };
function planHunt() {
  const h = huntInfo(), on = state.huntBell, now = Date.now(), out = []; if (!h || modeNow() !== "hunt") { state.huntPlans = []; return; }
  const e = eggState(h); if (on.egg && !e.ready && e.next) out.push({ name: "egg", at: e.next.at, title: `培育屋有蛋能开了`, message: `${e.full ? "窝满了，不开就不会再下蛋。" : ""}开完再放着就行。` });
  const d = h.badges.includes(BADGE.关都) ? raidToday() : null, p = d?.id && byId.get(d.id);
  if (on.raid && p && !d.done && !d.got.has(d.id)) { const z = raidZone(d.id), got = z && huntMemo.get(`raid${d.id}|${poolSign(raidPool(d, matesOf(d)))}|${poolSign(matesOf(d))}`), need = got && got.r.win > 0.005 ? raidMs(got.r, d.tried) : 3 * 36e5, at = now + parisLeft() - Math.max(1.5 * 36e5, Math.min(6 * 36e5, need * 1.3)); if (at > now) out.push({ name: "raid", at, title: `今天的异色${p.name}还没抓到`, message: `你缺这只，${clock(now + parisLeft())} 换下一只。平均要${got ? huntLong(need).replace(/^(?=\d)/, " ") : "几个小时"}，现在开始比较来得及。` }); }
  if (on.zone) for (const r of zoneRows()) if (r.open && !r.own && r.z.when && !zoneOpen(r.z) && (r.z.id === state.huntGoal || "FW".includes(r.z.when))) { const at = zoneNext(r.z); if (at) out.push({ name: `zone${r.z.id}`, at, title: `${r.z.name}那里开门了`, message: `${placeOf(r.z)}，${WHEN_TXT[r.z.when]}。${"FW".includes(r.z.when) ? "错过要再等几天。" : ""}` }); }
  state.huntPlans = out.map(x => ({ ...x, key: `${x.name}|${x.at}` }));
}
function drawHuntBells() {
  const box = $("#huntBells"); box.hidden = modeNow() !== "hunt"; if (box.hidden) return; planHunt(); save();
  const next = k => { const a = state.huntPlans.filter(x => x.name.startsWith(k)).sort((x, y) => x.at - y.at)[0]; return !state.huntBell[k] ? "关着" : a ? `下次 ${clockOf(a.at)}${k === "zone" ? `，${a.title.replace("那里开门了", "")}` : ""}` : { egg: "没有在孵的蛋，或者已经有能开的了", raid: "今天不用提醒", zone: "正在抓的那只一直能去，或者还没选" }[k]; };
  box.replaceChildren(el("div", { className: "headset" }, el("h2", { textContent: "收集提醒" })), el("div", { className: "list" }, Object.entries(HUNT_BELLS).map(([k, t]) => el("label", { className: "item plain" }, el("span", { className: "main" }, el("b", { textContent: t }), el("small", { textContent: state.notify ? next(k) : "全部通知关着" })), el("input", { type: "checkbox", checked: state.huntBell[k], disabled: !state.notify, ariaLabel: t, onchange: e => { state.huntBell = { ...state.huntBell, [k]: e.target.checked }; drawHuntBells(); } })))));
}
