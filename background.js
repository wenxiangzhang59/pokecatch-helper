// 点工具栏图标：打开侧边栏；浏览器不支持侧边栏时改为新标签页
chrome.action.onClicked.addListener((tab) => {
  const fallback = () => chrome.tabs.create({ url: "panel.html" });
  if (!chrome.sidePanel?.open) return fallback();
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(fallback);
});

// 果子到期提醒：只弹通知，不碰游戏
chrome.alarms.onAlarm.addListener(async (a) => {
  if (!a.name.startsWith("berry:")) return;
  const id = a.name.slice(6);
  const { berries = [], notify = true } = await chrome.storage.local.get(["berries", "notify"]);
  if (!notify) return;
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
