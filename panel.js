// ---------- 启动 ----------
const WITH_FOES = ["team", "trade"]; // 这几页的结果和对手有关
// 两种模式各自的页签。不在页签里的页（比如收集模式下查宝可梦）从别处打开，最上面有返回
const NAV = { road: ["guide", "team", "trade", "dex", "berry"], hunt: ["today", "legend", "bloc", "shiny", "trade", "dex", "berry"] }, PAGE_NAMES = { guide: "指引", team: "队伍", trade: "交换", dex: "速查", berry: "提醒", today: "今天", legend: "神兽", shiny: "异色", diary: "手账", bloc: "方块", mon: "养成档案" };
let pageNow = "", backTo = null; // backTo：{id, top} 从哪一页、滚到哪过来的
function openPage(id) { const from = { id: pageNow, top: scrollY }; switchTab(id, from.id && from.id !== id ? from : null); }
function switchTab(id, back = null) {
  const nav = NAV[modeNow()], last = pageNow; if (!back && !nav.includes(id)) back = { id: nav.includes(last) ? last : nav[0], top: 0 };
  pageNow = id; backTo = back; dexDirect = false; document.querySelectorAll(".warn").forEach(x => x.remove());
  document.querySelectorAll("section").forEach(s => s.hidden = s.id !== id);
  document.querySelectorAll("nav button").forEach(b => { b.hidden = !nav.includes(b.dataset.tab); b.ariaSelected = b.dataset.tab === id; });
  $("#backBar").hidden = !back; if (back) $("#backBar button").textContent = `← 返回${PAGE_NAMES[back.id]}`;
  $("#foeBox").hidden = modeNow() === "hunt" && id !== "team" || !WITH_FOES.includes(id);
  if (id === "team") { drawGrowOpts(); renderRes(); }
  redrawHunt(); $("#openDiary").hidden = id === "diary"; if (id === "diary") drawDiary(); $("#openBloc").hidden = id === "bloc" || modeNow() === "hunt";
  if (id === "dex") renderDex(); if (id === "mon") drawMon();
  if (id === "trade") { drawMood(); drawSwapKind(); }
  if (id === "berry") { drawHuntBells(); // 有旧结论时顺手看一眼队伍，换过人就重算
    renderBerries(); renderAfk(); drawLast(); chrome.runtime.sendMessage({ to: "back", do: "seen" }).catch(() => {});
    if (state.afk && state.tab !== "berry") freshen().then(() => renderAfk());
  }
  if (id === "guide") { renderGuide(); checkGame(); }
  if (state.tab !== id && nav.includes(id)) { state.tab = id; save(); }
  scrollTo(0, 0);
}
setInterval(() => { if (!$("#guide").hidden) checkGame(); }, 2000);
document.querySelectorAll("nav button").forEach(b => b.onclick = () => switchTab(b.dataset.tab));
$("#backBar button").onclick = () => { const { id, top } = backTo; switchTab(id); scrollTo(0, top); };
$("#find").onclick = () => { if (pageNow !== "dex") openPage("dex"); $("#q").value = ""; renderDex(); $("#q").focus(); };
$("#names").append(...DEX.map(p => el("option", { value: p.name, label: p.en })));
(async () => {
  Object.assign(state, await chrome.storage.local.get(Object.keys(state)));
  if (!["here", "mine"].includes(state.dexView)) state.dexView = "here"; // 3.2 起神兽、异色有自己的页。要赶在画任何一页之前改
  if (state.paceV !== 3) { state.paceV = 3; state.xpRate = 1; state.track = null; } // 3.3 起经验速度换了算法，旧的校准作废
  state.team = state.team.slice(0, 6);
  rebuildBox();
  thumbs = (await chrome.storage.local.get("thumbs")).thumbs || {};
  $("#ver").textContent = `小参谋 ${chrome.runtime.getManifest().version}，按游戏 v0.6.35 适配，核对到 v0.6.354`;
  state.berries ??= [{ id: "exp", key: "pinap-berry", name: "经验果子（凰梨果）", end: 0 }, { id: "coin", key: "lansat-berry", name: "金币果子（兰萨果）", end: 0 }];
  for (const b of state.berries) b.key ??= { exp: "pinap-berry", coin: "lansat-berry" }[b.id]; // 旧版本存下的数据补上编号
  state.berries = state.berries.filter(b => b.key);
  for (const [id, key, name] of [["exp", "pinap-berry", "经验果子"], ["coin", "lansat-berry", "金币果子"]]) if (!state.berries.some(b => b.key === key)) state.berries.push({ id, key, name, end: 0 });
  $("#region").value = state.region; $("#ahead").value = state.ahead;
  if (state.afk?.stay) { const a = state.afk; a.early = a.end; a.end = a.stay.at; a.rate = a.stay.rate; a.swaps = a.swaps.slice(0, 1).map(s => ({ ...s, save: Math.round((a.end - a.early) / 60000) })); delete a.stay; scheduleAfk(); save(); } // 旧版记的两个通关时间，改成按没换的那个
  drawBells();
  if (state.tSort === "top") state.tSort = "long";
  state.candy ??= (await chrome.storage.local.get("saveRare")).saveRare ? "norare" : "all";
  setSim(state.slow); $(`#slowBy [value="${+state.slow}"]`).checked = true;
  $("#tSort").value = state.tSort; setTradeView(state.tView); $("#tSil").checked = state.tSil;
  if (state.tab === "grow") state.tab = "team"; if (state.tab === "box") { state.tab = "dex"; state.dexView = "mine"; } // 2.6 起变强并进队伍，盒子并进速查
  if (state.afkGoal === "50" && !state.goalCustom) state.afkGoal = "auto"; // 2.8.1 短暂有过的 50% 一档换成“建议”
  fillLeaders(); renderFoes(); drawMode();
  const nav = NAV[modeNow()]; switchTab(nav.includes(state.tab) && Object.keys(state.box).length ? state.tab : nav[0]); // 没用过的人先看指引
})();
