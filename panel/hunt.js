// ---------- 收集模式 ----------
// 通关以后用：挑一只神兽，看能不能去、还差什么、手上最好的六只是谁、平均多久抓到
const modeNow = () => state.mode === "hunt" ? "hunt" : "road";
function setMode(m) {
  state.mode = m; if (m === "hunt") state.modeAsk = false; planHunt(); save(); drawMode(); renderCtx(); switchTab(NAV[m].includes(state.tab) ? state.tab : NAV[m][0]);
}
function drawMode() {
  const m = modeNow(); document.body.dataset.mode = m;
  document.querySelectorAll("#mode button").forEach(b => b.ariaPressed = b.dataset.mode === m);
  const done = state.hunt?.badges?.includes(BADGE.卡洛斯) && m === "road" && state.modeAsk;
  $("#modeAsk").replaceChildren(...done ? [el("p", {}, el("b", { textContent: "六个联盟都打通了，恭喜！" }), "接下来可以切到“收集”，帮你挑神兽、配抓神兽的队。随时能切回来。"),
    el("button", { className: "primary", textContent: "切到收集", onclick: () => setMode("hunt") }), el("button", { textContent: "先不用", onclick: () => { state.modeAsk = false; save(); drawMode(); } })] : []); $("#modeAsk").hidden = !done;
}
document.querySelectorAll("#mode button").forEach(b => b.onclick = () => setMode(b.dataset.mode));

const huntInfo = () => state.hunt && state.hunt.own ? state.hunt : null;
const zoneMine = (z, h) => h.own.includes(z.id);
// 每个区域现在的样子：own 有了，open 能去，否则 needs 里写着还差什么
function zoneRows() {
  const h = huntInfo(); if (!h) return [];
  return ZONES.map(z => { const needs = huntNeeds(z, h), left = needs.filter(n => n.have < n.need); return { z, needs, left, own: zoneMine(z, h), open: !left.length, near: needs.reduce((a, n) => a + n.have / n.need, 0) / (needs.length || 1) }; });
}
// 能上场的：每种取最强的一只。神兽在哪个地区，就用那边能用的
function huntPool(z) {
  const same = !state.link || (state.link.side === "from") !== (state.link.to === z.reg), best = new Map();
  for (const m of Object.values(state.mons)) {
    if (!m.lv || m.lock === "out" || (m.lock === "region") === same) continue; const src = mineSrc(m), v = ownPower(m) * (m.shiny ? 1.05 : 1), k = src.mg ? src.key || keyOf(src) : m.id, o = best.get(k);
    if (!o || v > o.v) best.set(k, { p: src, lv: m.lv, shiny: !!m.shiny, v });
  }
  return [...best.values()];
}
const poolSign = pool => pool.map(m => `${keyOf(m.p)}.${m.lv}${m.shiny ? "s" : ""}`).sort().join();
const triesOf = z => huntInfo()?.tries?.[z.base] || 0;
const huntLong = ms => ms === Infinity ? "" : longText(ms).replace(/^约 /, "");
const avg = ms => { const t = huntLong(ms); return `平均${/^\d/.test(t) ? " " : ""}${t}`; };
const winText = w => w >= 0.995 ? "几乎必赢" : w < 0.005 ? "打不过" : `${Math.max(1, Math.round(w * 100))}%`;
const whenNote = z => { if (!z.when) return ""; const open = zoneOpen(z); if (open) return `${WHEN_TXT[z.when]}，现在开着`; const t = new Date(zoneNext(z)), days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return `${WHEN_TXT[z.when]}，下次${days < 1 ? "今天" : days === 1 ? "明天" : `${t.getMonth() + 1} 月 ${t.getDate()} 日`} ${t.getHours()} 点`; };
const placeOf = z => z.roam ? `在${z.reg}各章到处跑，每次停 15 分钟` : `${z.reg} · ${z.at}`;

// 算一支队要几秒，分小段跑，页面不卡。同一个盒子算过的记着
const huntMemo = new Map(); let huntRun = 0, listRun = 0;
async function huntSim(g, alive) { for (;;) { const t = performance.now(); let r; do r = g.next(); while (!r.done && performance.now() - t < 14); if (r.done) return r.value; await new Promise(f => setTimeout(f)); if (!alive()) return null; } }
const maxed = m => m.lv >= 100 ? m : { p: stageAt(m.p, 100), lv: 100, shiny: m.shiny, was: m };

// 打这只神兽：手上最好的六只 best、练到 100 级后的 top、现在这支队 now
async function huntCalc(z, alive) {
  const pool = huntPool(z), cur = state.team.filter(m => m.lv).map(m => ({ p: mineSrc(m), lv: m.lv, shiny: !!m.shiny })), sign = `${z.id}|${poolSign(pool)}|${poolSign(cur)}`, old = huntMemo.get(sign); if (old || !pool.length) return old || null;
  const best = await huntSim(huntSteps(z, pool), alive); if (!best || !alive()) return null; const now = cur.length ? bossRate(cur, z, 1000) : null;
  // 现在不稳的话，再看练到 100 级能选出什么
  let top = null; if (best.r.win < 0.8 && pool.some(m => m.lv < 100)) { top = await huntSim(huntSteps(z, pool.map(maxed)), alive); if (!alive()) return null; if (top && top.r.win < best.r.win + 0.02) top = null; }
  if (now && cur.length === best.team.length && (now.win > best.r.win || now.win === best.r.win && now.left <= best.r.left)) { best.team = cur; best.r = now; }
  if (huntMemo.size > 200) huntMemo.clear(); const got = { best, top, now, cur }; huntMemo.set(sign, got); return got;
}
const simBox = text => el("div", { className: "sim", role: "status" }, el("i"), el("span", {}, el("b", { textContent: "模拟中…" }), el("small", { textContent: text })));
const huntOut = el("div", { id: "huntOut", ariaLive: "polite" }); // 点开的那只的详情，挂在清单里那一行下面
async function drawHunt() {
  const out = huntOut, run = ++huntRun, r0 = zoneRows().find(r => r.z.id === state.huntId); if (!r0) return;
  const { z, needs, own, open } = r0, tries = triesOf(z), goal = state.huntGoal === z.id;
  const head = [el("button", { id: "goal", className: goal ? "" : "primary", textContent: goal ? "★ 正在抓它，点这里取消" : "就抓它，放到“今天”", onclick: () => { state.huntGoal = goal ? 0 : z.id; planHunt(); save(); drawLegends(); } }), z.when ? el("p", { textContent: whenNote(z) }) : null,
    !open && !own && el("div", { className: "why" }, el("b", { textContent: "还差什么" }), needList(needs))].filter(Boolean);
  if (!huntPool(z).length) return out.replaceChildren(...head, el("p", { textContent: "这个地区现在没有你能用的宝可梦。" }));
  out.replaceChildren(...head, simBox("从你的宝可梦里挑打它最好的六只，要几秒"));
  const got = await huntCalc(z, () => run === huntRun && pageNow === "legend"); if (!got || run !== huntRun) return;
  const { best, top, now, cur } = got, r = best.r, ms = huntMs(z, r, tries), outs = cur.filter(m => !best.team.some(x => x.p.id === m.p.id)), ins = best.team.filter(m => !cur.some(x => x.p.id === m.p.id));
  const mem = (m, note) => el("div", { className: "mem" + (note ? " new" : "") }, pic(m.p), el("b", { textContent: m.p.name }), el("small", { textContent: `Lv.${m.lv}${m.p.rank ? ` ${m.p.rank} 阶` : ""}${m.shiny ? " 异色" : ""}` }), note ? el("span", { className: "tag best", textContent: note }) : null);
  const per = Math.round(100 / huntOdds(z, tries)) / 100, weak = r.win < 0.005;
  out.replaceChildren(...[...head,
    el("div", { className: "score" }, el("div", {}, el("b", { className: r.win >= 0.7 ? "good" : r.win >= 0.3 ? "mid" : "bad", textContent: weak ? "手上的还打不过它" : r.win >= 0.995 ? "几乎必赢" : `打赢的机会 ${winText(r.win)}` }),
      weak ? el("p", { textContent: `最好的六只打到最后，它平均还剩 ${Math.max(1, Math.round(r.left * 100))}% 的血。` }) : el("p", { textContent: ms < Infinity ? `一直用最快速度打，${avg(ms)}抓到。` : "" }),
      weak ? null : el("small", { textContent: `打赢一次投一个球，平均 ${Math.round(per)} 个球中一个${tries ? `，你已经扔了 ${tries} 个` : ""}。运气有好有坏，多等两三倍时间也正常。` }))),
    now && cur.length && best.team !== cur && ins.length ? el("p", { className: "hint", textContent: `你现在的队伍打它：${winText(now.win)}${now.win >= 0.005 ? `，${avg(huntMs(z, now, tries))}` : ""}。` }) : null,
    el("h2", { textContent: weak ? "最接近的六只" : ins.length ? "换成这六只" : "就用现在这六只" }),
    el("div", { className: "lineup" }, best.team.map(m => mem(m, ins.includes(m) ? "换上" : ""))),
    ins.length && cur.length ? el("div", { className: "swaps" }, el("ol", {}, ins.map((m, i) => el("li", { textContent: outs[i] ? `${outs[i].p.name} → ${m.p.name}` : `加上${m.p.name}` })))) : null,
    r.aura > 1.03 ? el("p", { className: "hint", textContent: `队里有进阶过的普通宝可梦，它会跟着变强：血多 ${Math.round((r.aura - 1) * 100)}%，打人疼 ${Math.round((r.aura ** 2 - 1) * 100)}%。已经算进去了。异色的不会让它变强。` }) : null,
    top ? el("details", { className: "fold", open: r.win < 0.3 }, el("summary", { textContent: `练到 100 级后：${winText(top.r.win)}${top.r.win >= 0.005 ? `，${avg(huntMs(z, top.r, tries))}` : ""}` }),
      el("p", { className: "hint", textContent: "这六只最值得练，进化也算上了：" }), el("div", { className: "lineup" }, top.team.map(m => mem(m, m.was ? m.was.p.id === m.p.id ? `现在 ${m.was.lv} 级` : `从${m.was.p.name}练` : "")))) : null,
    z.path.length ? el("p", { className: "hint", textContent: "进去要先连打 4 场野生，中间不回血，也算进去了。" }) : z.roam ? el("p", { className: "hint", textContent: "时间只算碰上以后在打的时间，等它出现的时间没算。" }) : null,
    el("p", { className: "hint", textContent: "没算抓捕果子。蔓莓果能让抓到的机会多 25%，金蔓莓果多 50%，准备连着打的时候再吃。" })].filter(Boolean));
}
function needList(needs) {
  return el("ul", {}, needs.map(n => { const ok = n.have >= n.need; return el("li", { className: ok ? "good" : "" }, `${ok ? "✓ " : ""}${n.t}`, n.need > 1 && !ok ? `（${n.have.toLocaleString()} / ${n.need.toLocaleString()}）` : "", !ok && n.how ? el("small", { className: "because", textContent: n.how }) : null,
    !ok && n.miss?.length ? n.miss.length <= 6 ? el("small", { className: "because" }, "还缺：", missLinks(n.miss)) : el("details", {}, el("summary", { textContent: `还缺哪 ${n.miss.length} 只` }), el("small", {}, missLinks(n.miss))) : null); }));
}
const missLinks = ids => ids.flatMap((i, k) => { const p = byId.get(i), z = zoneOf(i); return [k ? "、" : "", el("a", { href: "#", textContent: p?.name || z?.name || i, onclick: e => { e.preventDefault(); z ? huntFor(z.id) : p && showDex(p); } })]; });
function huntFor(id) { const r = zoneRows().find(r => r.z.id === id); state.huntId = id; if (r) state.legendShow = r.own ? "own" : r.open ? "open" : "lock"; state.mode = "hunt"; state.modeAsk = false; save(); drawMode(); switchTab("legend"); $(`[data-zone="${id}"]`)?.scrollIntoView({ block: "start" }); }

// 神兽页：一张清单，点一行就在下面展开怎么配队。能去的先写上大概赢面和时间，一只一只算出来就填上
const quickMemo = new Map();
function drawLegends() {
  const out = $("#legend"), h = huntInfo(), run = ++listRun; huntRun++; if (!h) return out.replaceChildren(needBox("先读取一次游戏，才知道你有谁、能去哪。"));
  const rows = zoneRows(), show = state.legendShow || "route", sets = { open: rows.filter(r => r.open && !r.own), lock: rows.filter(r => !r.open && !r.own).sort((a, b) => b.near - a.near), own: rows.filter(r => r.own) }, list = sets[show];
  const val = r => quickMemo.get(r.z.id + "|" + poolSign(huntPool(r.z)));
  const say = (r, v) => !v ? "排队算…" : v.win < 0.005 ? "现在打不过" : `${v.win >= 0.995 ? "几乎必赢" : `打赢 ${winText(v.win)}`}，${avg(huntMs(r.z, v, triesOf(r.z)))}抓到`;
  if (show === "open") list.sort((a, b) => { const x = val(a), y = val(b); return (x ? huntMs(a.z, x, triesOf(a.z)) : 9e15) - (y ? huntMs(b.z, y, triesOf(b.z)) : 9e15) || 0; });
  const seg = el("fieldset", { className: "seg", id: "legendSeg" }, el("legend", { hidden: true, textContent: "看哪些" }), [["route", "先抓谁"], ["open", "能去的"], ["lock", "还没开放"], ["own", "已经有"]].map(([k, t]) => el("label", {}, el("input", { type: "radio", name: "lgs", value: k, checked: k === show, onchange: () => { state.legendShow = k; save(); drawLegends(); } }), el("span", { textContent: sets[k] ? `${t} ${sets[k].length}` : t }))));
  if (show === "route") { out.replaceChildren(seg, el("div", { id: "routeBox" })); return drawRoute(); }
  const row = r => {
    const on = state.huntId === r.z.id; r.cell = el("small", { textContent: show === "open" ? say(r, val(r)) : show === "lock" ? "差：" + r.left.map(n => n.t + (n.need > 1 ? ` ${n.have.toLocaleString()}/${n.need.toLocaleString()}` : "")).join("；") : "" });
    const b = el("button", { className: "lrow" + (on ? " on" : ""), ariaExpanded: String(on), onclick: () => { const y = b.getBoundingClientRect().top; state.huntId = on ? 0 : r.z.id; save(); drawLegends(); const n = $(`[data-zone="${r.z.id}"]`); if (n) scrollBy(0, n.getBoundingClientRect().top - y); } }, pic(r.z.p), el("span", { className: "main" }, el("b", { textContent: r.z.name }), state.huntGoal === r.z.id ? el("span", { className: "tag best", textContent: "★ 正在抓" }) : null, el("small", { textContent: placeOf(r.z) + (r.z.when ? `，${WHEN_TXT[r.z.when].replace(/（.*/, "")}` : "") }), r.cell), el("span", { className: "arrow", textContent: on ? "▾" : "›" }));
    b.dataset.zone = r.z.id; return on ? [b, huntOut] : [b];
  };
  out.replaceChildren(seg, el("p", { className: "hint", textContent: show === "open" ? "点一只，看怎么配队。时间按手上最好的六只、一直用最快速度打粗算，到处跑的没算等它出现的时间。" : show === "lock" ? "快做完的排前面。点一只，看还差什么、现在能不能打过。" : "点一只可以再抓，比如换只更好的。" }),
    list.length ? el("div", { className: "list" }, list.map(row)) : el("p", { textContent: show === "open" ? "现在能去的都抓到了。看看“还没开放”里哪只最近。" : show === "lock" ? "全部开放了。" : "还没有神兽。" }));
  if (list.some(r => r.z.id === state.huntId)) drawHunt();
  if (show !== "open") return;
  (async () => {
    let fresh = 0; for (const r of [...list]) {
      const pool = huntPool(r.z), k = r.z.id + "|" + poolSign(pool); if (quickMemo.has(k)) continue; if (!pool.length) { r.cell.textContent = "这个地区没有能用的宝可梦"; continue; }
      r.cell.textContent = "正在算…"; const g = await huntSim(huntSteps(r.z, pool, false), () => run === listRun && pageNow === "legend"); if (run !== listRun || !g) return;
      quickMemo.set(k, g.r); fresh++; r.cell.textContent = say(r, g.r);
    }
    if (fresh && run === listRun && !state.huntId) drawLegends(); // 全部算完再按时间排一次；正开着看的不动，免得跳走
  })();
}
// 停在收集模式的哪一页就重画哪一页
function redrawHunt() { if (pageNow === "today") drawToday(); if (pageNow === "legend") drawLegends(); if (pageNow === "shiny") drawShiny(); if (pageNow === "bloc") drawBloc(); if (pageNow === "trade") drawSwapKind(); if (modeNow() === "hunt") renderCtx(); }
