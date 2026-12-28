// ---------- 启动 ----------
const WITH_FOES = ["team", "trade"]; // 这几页的结果和对手有关
function switchTab(id) {
  document.querySelectorAll(".warn").forEach(x => x.remove());
  document.querySelectorAll("section").forEach(s => s.hidden = s.id !== secOf(id));
  document.querySelectorAll("nav button").forEach(b => b.ariaSelected = b.dataset.tab === id);
  $("#foeBox").hidden = !WITH_FOES.includes(secOf(id));
  if (secOf(id) === "hunt") drawHunt(); else if (id === "team") { drawGrowOpts(); renderRes(); }
  if (id === "dex") renderDex();
  if (id === "trade") drawMood();
  if (id === "berry") { // 有旧结论时顺手看一眼队伍，换过人就重算
    renderBerries(); renderAfk(); drawLast(); chrome.runtime.sendMessage({ to: "back", do: "seen" }).catch(() => {});
    if (state.afk && state.tab !== "berry") freshen().then(() => renderAfk());
  }
  if (id === "guide") { renderGuide(); checkGame(); }
  if (state.tab !== id) { state.tab = id; save(); }
  scrollTo(0, 0);
}
setInterval(() => { if (!$("#guide").hidden) checkGame(); }, 2000);
document.querySelectorAll("nav button").forEach(b => b.onclick = () => switchTab(b.dataset.tab));
$("#names").append(...DEX.map(p => el("option", { value: p.name, label: p.en })));
(async () => {
  Object.assign(state, await chrome.storage.local.get(Object.keys(state)));
  state.team = state.team.slice(0, 6);
  rebuildBox();
  thumbs = (await chrome.storage.local.get("thumbs")).thumbs || {};
  $("#ver").textContent = `小参谋 ${chrome.runtime.getManifest().version}，按游戏 v0.6.35 适配`;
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
  switchTab(state.tab && Object.keys(state.box).length ? state.tab : "guide"); // 没用过的人先看指引
})();
