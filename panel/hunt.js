// ---------- 收集模式 ----------
// 通关以后用：挑一只神兽，看能不能去、还差什么、手上最好的六只是谁、平均多久抓到
const modeNow = () => state.mode === "hunt" ? "hunt" : "road";
const secOf = id => modeNow() === "hunt" && id === "team" ? "hunt" : id;
function setMode(m) {
  state.mode = m; if (m === "hunt") state.modeAsk = false; save(); drawMode(); switchTab(state.tab || "guide"); scrollTo(0, 0);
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

async function drawHunt(force) {
  const raid = state.huntWhat === "raid"; $(`#huntWhat [value="${raid ? "raid" : "legend"}"]`).checked = true; $("#huntWho").hidden = raid; if (raid) return drawRaid(force);
  const out = $("#huntOut"), h = huntInfo(), run = ++huntRun;
  if (!h) { $("#huntPick").replaceChildren(); return out.replaceChildren(needBox("先读取一次游戏，才知道你有谁、能去哪。")); }
  const rows = zoneRows(), pick = rows.find(r => r.z.id === state.huntId) || rows.filter(r => r.open && !r.own)[0] || rows.filter(r => !r.own).sort((a, b) => b.near - a.near)[0] || rows[0];
  const group = (label, a) => a.length ? el("optgroup", { label }, a.map(r => el("option", { value: r.z.id, textContent: `${r.z.name} · ${r.z.roam ? r.z.reg : r.z.at}`, selected: r === pick }))) : null;
  $("#huntPick").replaceChildren(...[group("现在能去，还没有", rows.filter(r => r.open && !r.own)), group("还没开放", rows.filter(r => !r.open && !r.own).sort((a, b) => b.near - a.near)), group("已经有了", rows.filter(r => r.own))].filter(Boolean));
  const { z, needs, own, open } = pick, pool = huntPool(z), sign = z.id + "|" + poolSign(pool), tries = triesOf(z);
  const head = [el("div", { className: "score" }, pic(z.p), el("div", {}, el("b", { textContent: z.name }), " ", own ? el("span", { className: "tag have-yes", textContent: "✓ 已经有了" }) : open ? el("span", { className: "tag have-yes", textContent: "现在能去" }) : el("span", { className: "tag have-lock", textContent: "还没开放" }), el("p", { textContent: placeOf(z) }), z.when ? el("small", { textContent: whenNote(z) }) : null)),
    !open && el("div", { className: "why" }, el("b", { textContent: "还差什么" }), needList(needs))].filter(Boolean);
  if (!pool.length) return out.replaceChildren(...head, el("p", { textContent: "这个地区现在没有你能用的宝可梦。" }));
  let got = !force && huntMemo.get(sign);
  if (!got) {
    out.replaceChildren(...head, el("div", { className: "sim", role: "status" }, el("i"), el("span", {}, el("b", { textContent: "模拟中…" }), el("small", { textContent: "从你的宝可梦里挑打它最好的六只，要几秒" }))));
    const best = await huntSim(huntSteps(z, pool), () => run === huntRun); if (!best || run !== huntRun) return;
    const cur = state.team.filter(m => m.lv).map(m => ({ p: mineSrc(m), lv: m.lv, shiny: !!m.shiny })), now = cur.length ? bossRate(cur, z, 1000) : null;
    // 现在不稳的话，再看练到 100 级能选出什么
    let top = null; if (best.r.win < 0.8 && pool.some(m => m.lv < 100)) { top = await huntSim(huntSteps(z, pool.map(maxed)), () => run === huntRun); if (run !== huntRun) return; if (top && top.r.win < best.r.win + 0.02) top = null; }
    if (now && cur.length === best.team.length && (now.win > best.r.win || now.win === best.r.win && now.left <= best.r.left)) { best.team = cur; best.r = now; }
    if (huntMemo.size > 200) huntMemo.clear(); huntMemo.set(sign, got = { best, top, now, cur });
  }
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
    el("p", { className: "hint", textContent: "没算抓捕果子。蔓莓果能让抓到的机会多 25%，金蔓莓果多 50%，准备连着打的时候再吃。" }),
    el("button", { textContent: "看全部神兽", onclick: () => { state.dexView = "legend"; $("#q").value = ""; switchTab("dex"); } })].filter(Boolean));
}
function needList(needs) {
  return el("ul", {}, needs.map(n => { const ok = n.have >= n.need; return el("li", { className: ok ? "good" : "" }, `${ok ? "✓ " : ""}${n.t}`, n.need > 1 && !ok ? `（${n.have.toLocaleString()} / ${n.need.toLocaleString()}）` : "", !ok && n.how ? el("small", { className: "because", textContent: n.how }) : null,
    !ok && n.miss?.length ? n.miss.length <= 6 ? el("small", { className: "because" }, "还缺：", missLinks(n.miss)) : el("details", {}, el("summary", { textContent: `还缺哪 ${n.miss.length} 只` }), el("small", {}, missLinks(n.miss))) : null); }));
}
const missLinks = ids => ids.flatMap((i, k) => { const p = byId.get(i), z = zoneOf(i); return [k ? "、" : "", el("a", { href: "#", textContent: p?.name || z?.name || i, onclick: e => { e.preventDefault(); z ? huntFor(z.id) : p && showDex(p); } })]; });
function huntFor(id) { state.huntId = id; state.huntWhat = "legend"; state.mode = "hunt"; state.modeAsk = false; save(); drawMode(); switchTab("team"); }
$("#huntWhat").onchange = e => { state.huntWhat = e.target.value; save(); drawHunt(); };
$("#huntPick").onchange = e => { state.huntId = +e.target.value; save(); drawHunt(); };
$("#huntGo").onclick = async () => { const b = $("#huntGo"); b.disabled = true; try { if (!await freshen()) toast(STALE); } finally { b.disabled = false; } drawHunt(true); };

// 速查里的神兽清单：能去的先写上大概赢面和时间，一只一只算出来就填上
const quickMemo = new Map();
function drawLegends(out) {
  const h = huntInfo(), run = ++listRun; if (!h) return out.replaceChildren(needBox("先读取一次游戏，才知道你有谁、能去哪。"));
  const rows = zoneRows(), show = state.legendShow || "open", sets = { open: rows.filter(r => r.open && !r.own), lock: rows.filter(r => !r.open && !r.own).sort((a, b) => b.near - a.near), own: rows.filter(r => r.own) }, list = sets[show];
  const val = r => quickMemo.get(r.z.id + "|" + poolSign(huntPool(r.z)));
  const say = (r, v) => !v ? r.wait ? "排队算…" : "" : v.win < 0.005 ? "现在打不过" : `${v.win >= 0.995 ? "几乎必赢" : `打赢 ${winText(v.win)}`}，${avg(huntMs(r.z, v, triesOf(r.z)))}`;
  if (show === "open") list.sort((a, b) => { const x = val(a), y = val(b); return (x ? huntMs(a.z, x, triesOf(a.z)) : 9e15) - (y ? huntMs(b.z, y, triesOf(b.z)) : 9e15) || 0; });
  const seg = el("fieldset", { className: "seg", id: "legendSeg" }, el("legend", { textContent: "看" }), [["open", "能去的"], ["lock", "还没开放"], ["own", "已经有"]].map(([k, t]) => el("label", {}, el("input", { type: "radio", name: "lgs", value: k, checked: k === show, onchange: () => { state.legendShow = k; save(); drawLegends(out); } }), el("span", { textContent: `${t} ${sets[k].length}` }))));
  const row = r => { const v = val(r); r.wait = show === "open"; r.cell = el("small", { textContent: show === "open" ? say(r, v) : show === "lock" ? "差：" + r.left.map(n => n.t + (n.need > 1 ? ` ${n.have.toLocaleString()}/${n.need.toLocaleString()}` : "")).join("；") : "" });
    return el("button", { className: "lrow", onclick: () => huntFor(r.z.id) }, pic(r.z.p), el("span", { className: "main" }, el("b", { textContent: r.z.name }), el("small", { textContent: placeOf(r.z) + (r.z.when ? `，${WHEN_TXT[r.z.when].replace(/（.*/, "")}` : "") }), r.cell), el("span", { className: "arrow", textContent: "›" })); };
  out.replaceChildren(seg, el("p", { className: "hint", textContent: show === "open" ? "时间是一直用最快速度打，平均多久抓到一只，按你手上最好的六只粗算。点进去看配队和准数。到处跑的没算等它出现的时间。" : show === "lock" ? "快做完的排前面。点进去看还差什么。" : "点进去可以再抓一只，比如换只更好的。" }),
    list.length ? el("div", { className: "list" }, list.map(row)) : el("p", { textContent: show === "open" ? "现在能去的都抓到了。看看“还没开放”里哪只最近。" : show === "lock" ? "全部开放了。" : "还没有神兽。" }));
  if (show !== "open") return;
  (async () => {
    let fresh = 0; for (const r of [...list]) {
      const pool = huntPool(r.z), k = r.z.id + "|" + poolSign(pool); if (quickMemo.has(k)) continue; if (!pool.length) { r.cell.textContent = "这个地区没有能用的宝可梦"; continue; }
      r.cell.textContent = "正在算…"; const g = await huntSim(huntSteps(r.z, pool, false), () => run === listRun && !$("#dex").hidden); if (run !== listRun || !g) return;
      quickMemo.set(k, g.r); fresh++; r.cell.textContent = say(r, g.r);
    }
    if (fresh && run === listRun) drawLegends(out); // 全部算完再按时间排一次，算的时候不跳来跳去
  })();
}

// 指引页在收集模式下的步骤
function renderHuntGuide() {
  const h = huntInfo(), rows = zoneRows(), n = f => rows.filter(f).length, go = n(r => r.open && !r.own), z = zoneOf(state.huntId);
  const steps = [
    { ok: gameOpen, name: "打开游戏", did: "游戏已经打开", how: "在 Edge 里打开游戏并进入你的存档。", btn: "打开游戏", run: () => chrome.tabs.create({ url: "https://pokecatch-online.app/" }) },
    { ok: !!h, name: "读取游戏", did: `神兽有了 ${n(r => r.own)} 种，现在能去抓的还有 ${go} 种`, how: "点一下，就知道你有哪些神兽、哪些地方开了。", btn: "读取游戏", run: async () => { await readHere(false); renderGuide(); } },
    { ok: !!z, name: "挑一只神兽", did: `在抓：${z?.name}`, how: go ? "清单里写着每只大概多久能抓到，挑一只想要的。" : "现在能去的都有了，看看还没开放的里哪只最近。", btn: "看神兽清单", run: () => { state.dexView = "legend"; $("#q").value = ""; switchTab("dex"); } },
    { ok: state.done.raid === parisDay(), name: "看今天的异色团体战", did: "今天看过了", how: "每天一只异色首领，今天不打就换了。去看值不值得打、出哪两只。", btn: "看今天打谁", run: () => { state.done.raid = parisDay(); state.huntWhat = "raid"; save(); switchTab("team"); } },
    { ok: state.done.egg === parisDay(), name: "看看培育屋", did: "今天看过了", how: "让异色一直下蛋，补图鉴最稳。去看现在放得对不对、接下来孵谁。", btn: "看培育屋", run: () => { state.done.egg = parisDay(); state.dexView = "shiny"; state.shinyShow = "egg"; $("#q").value = ""; save(); switchTab("dex"); } },
    { ok: false, name: "照着配队去抓神兽", how: "队伍页写着换哪六只、打赢的机会、平均多久抓到。换好以后开着打就行。", btn: "去队伍页", run: () => { state.huntWhat = "legend"; save(); switchTab("team"); } }
  ], cur = steps.findIndex(x => !x.ok);
  $("#steps").replaceChildren(...steps.map((x, i) => el("li", { className: x.ok ? "ok" : i === cur ? "cur" : "" }, el("span", { className: "mark", textContent: x.ok ? "✓" : i + 1 }),
    el("div", {}, el("b", { textContent: x.name }), x.ok ? el("small", { textContent: x.did }) : i === cur ? [el("p", { textContent: x.how }), el("button", { className: "primary", textContent: x.btn, onclick: x.run })] : null),
    x.ok && i ? el("button", { className: "again", textContent: i === 2 ? "换一只" : "再来一次", onclick: x.run }) : null)));
}
