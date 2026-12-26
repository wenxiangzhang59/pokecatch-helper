// 点工具栏图标：打开侧边栏；浏览器不支持侧边栏时改为新标签页
chrome.action.onClicked.addListener((tab) => {
  const fallback = () => chrome.tabs.create({ url: "panel.html" });
  if (!chrome.sidePanel?.open) return fallback();
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(fallback);
});

// 果子到期、挂机到点：只弹通知，不碰游戏
chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name === "afk" || a.name === "afk2") { // afk2：中途没换伙伴时的时间
    const { afk, afkMute, afkOff, notify = true } = await chrome.storage.local.get(["afk", "afkMute", "afkOff", "notify"]);
    if (!notify || afkOff || afkMute || !afk) return;
    const late = a.name === "afk2", stay = afk.stay, rate = late ? stay?.rate : afk.rate, at = stay && new Date(stay.at);
    if (late && !stay) return;
    chrome.notifications.create("afk", {
      type: "basic",
      iconUrl: "icon.png",
      title: rate >= 70 ? `${!late && stay ? "换过伙伴的话，" : ""}可以回来打${afk.boss}了` : "挂机到点了，回来看看",
      message: `估计通关率约 ${rate}%。` + (!late && stay ? `中途没换伙伴就只有约 ${stay.then}%，${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")} 再叫你一次。` : late ? "这是按没换伙伴算的。" : "") + (rate >= 70 ? "让游戏停在冒险画面并且看得见，会自己打馆主。" : "先回来收经验，再到小参谋看看怎么变强。"),
      priority: 2,
      requireInteraction: true
    });
    return;
  }
  if (a.name.startsWith("buddy:")) { // 伙伴练满了，该换下一只
    const { afk, buddyMute, afkOff, notify = true } = await chrome.storage.local.get(["afk", "buddyMute", "afkOff", "notify"]), s = afk?.swaps?.[+a.name.slice(6)];
    if (!notify || afkOff || buddyMute || !s) return;
    chrome.notifications.create("buddy", {
      type: "basic",
      iconUrl: "icon.png",
      title: `该换伙伴了：换成${s.toName}`,
      message: `${s.fromName}应该练满了。在游戏里点开${s.toName}的详情，点爱心球图标。换好后回小参谋重新算一次。`,
      priority: 2,
      requireInteraction: true
    });
    return;
  }
  if (!a.name.startsWith("berry:")) return;
  const id = a.name.slice(6);
  const { berries = [], berryOff, notify = true } = await chrome.storage.local.get(["berries", "berryOff", "notify"]);
  if (!notify || berryOff) return;
  const b = berries.find((x) => x.id === id);
  if (!b || !b.end || b.mute) return;
  const left = Math.round((b.end - Date.now()) / 60000);
  chrome.notifications.create("berry-" + id, {
    type: "basic",
    iconUrl: "icon.png",
    title: left > 0 ? `${b.name}还剩约 ${left} 分钟` : `${b.name}到时间了`,
    message: "记得回游戏里自己吃一个，再到小参谋点“读取剩余时间”。",
    priority: 2
  });
});
// 点通知：切到已经打开的游戏页，没有就打开
chrome.notifications.onClicked.addListener(async (id) => {
  chrome.notifications.clear(id);
  const [tab] = await chrome.tabs.query({ url: chrome.runtime.getManifest().host_permissions });
  if (!tab) return chrome.tabs.create({ url: "https://pokecatch-online.app/" });
  await chrome.tabs.update(tab.id, { active: true });
  chrome.windows.update(tab.windowId, { focused: true });
});
