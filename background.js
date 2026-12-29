// 点工具栏图标：打开侧边栏；浏览器不支持侧边栏时改为新标签页
chrome.action.onClicked.addListener((tab) => {
  const fallback = () => chrome.tabs.create({ url: "panel.html" });
  if (!chrome.sidePanel?.open) return fallback();
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(fallback);
});

// ---------- 到点提醒：只弹通知，不碰游戏 ----------
// 什么时候该叫，全由这里照存下来的数据排；页面只管存数据。每件事只叫一次，叫过的记在 told 里
const KEYS = ["notify", "afk", "afkMute", "afkOff", "buddyMute", "berries", "berryOff", "ahead", "huntPlans"];
const worth = a => a.rate >= Math.min(45, (a.want || 50) - 5); // 和 panel/remind.js 的 worthIt 一样
function plans({ notify = true, afk, afkMute, afkOff, buddyMute, berries, berryOff, ahead = 5, huntPlans }) {
  const out = [], H = 3600000;
  if (afk?.end) out.push({ name: "afk", end: true, key: `afk|${afk.end}`, at: afk.end, late: 12 * H, on: notify && !afkOff && !afkMute,
    title: worth(afk) ? `可以回来打${afk.boss}了` : "挂机到点了，回来看看",
    message: (afk.rate ? `估计通关率约 ${afk.rate}%。` : "") + (worth(afk) ? "让游戏停在冒险画面并且看得见，会自己打。" : "先回来收经验，再到小参谋重新算一次。") + (afk.kind === "league" ? "一直开着挂的话不用管。" : "") });
  (afk?.swaps || []).forEach((s, k) => out.push({ name: "buddy:" + k, swap: s, key: `buddy|${s.at}|${s.to}`, at: s.at, late: 12 * H, on: notify && !afkOff && !buddyMute, // 伙伴练满了，该换下一只
    title: `该换伙伴了：换成${s.toName}`,
    message: `${s.fromName}应该练满了。在游戏里点开${s.toName}的详情，点爱心球图标。换好后回小参谋点“换好了，重新算”${s.save ? `，能提前约 ${s.save} 分钟通关` : ""}。` }));
  for (const p of huntPlans || []) out.push({ ...p, name: `hunt:${p.name}`, late: 2 * H, on: notify });
  for (const b of berries || []) if (b.end) {
    const left = Math.round((b.end - Date.now()) / 60000);
    out.push({ name: "berry:" + b.id, key: `berry|${b.id}|${b.end}`, at: b.end - ahead * 60000, late: ahead * 60000 + 2 * H, on: notify && !berryOff && !b.mute,
      title: left > 0 ? `${b.name}还剩约 ${left} 分钟` : `${b.name}到时间了`, message: "记得回游戏里自己吃一个，再到小参谋点“读取游戏”。" });
  }
  return out;
}
// 每次用新编号：编号一样的话，上一条还留在通知中心时，Windows 会悄悄换掉它而不弹出来
async function ring(kind, title, message) {
  const all = await chrome.notifications.getAll(); await Promise.all(Object.keys(all).filter(id => id.split("-")[0] === kind).map(id => chrome.notifications.clear(id)));
  await chrome.notifications.create(`${kind}-${Date.now()}`, { type: "basic", iconUrl: "icon.png", title, message, priority: 2, requireInteraction: true });
  chrome.action.setBadgeBackgroundColor({ color: "#c0392b" }); chrome.action.setBadgeText({ text: "!" });
  const { mute = false } = await chrome.storage.local.get("mute"); if (!mute) await beep().catch(e => console.warn(e));
}
// 响一声：打全屏游戏时 Windows 会自动开勿扰，弹窗出不来，声音还听得见
async function beep() {
  if (!chrome.offscreen) return;
  if (!(await chrome.offscreen.hasDocument())) await chrome.offscreen.createDocument({ url: "sound.html", reasons: ["AUDIO_PLAYBACK"], justification: "到点响一声" });
  await chrome.runtime.sendMessage({ to: "sound" });
}
// 叫之前先看一眼存档（只读这个浏览器里的，不联网）：游戏正开着玩的话，存档比估算准。切走了存档不动，就按估算叫
async function peek() {
  const look = async () => {
    const [tab] = (await chrome.tabs.query({ url: chrome.runtime.getManifest().host_permissions })).filter(t => !t.discarded); if (!tab) return null;
    const [x] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => { try {
      const s = JSON.parse(localStorage.getItem("gachamon-save-v1")), u = s.buddy?.uid, m = s.fmt === 2 && s.mz ? (s.mz.m || []).map(a => Array.isArray(a) ? { uid: a[0], id: a[1], level: a[2] } : a) : s.mons, b = u && m.find(x => x?.uid === u);
      return { tick: s.lastTick, chap: s.adv?.chapter, id: b?.id, lv: b?.level };
    } catch { return null; } } }); return x?.result || null;
  };
  const g = await Promise.race([look().catch(() => null), new Promise(ok => setTimeout(() => ok(null), 3000))]); return g && Date.now() - g.tick < 3 * 60000 ? g : null;
}
const isMon = (raw, id) => raw === id || Math.floor(raw / 100) === id || /^7\d{4}$/.test(raw) && +String(raw).slice(1, 4) === id; // 特殊形态和 Mega 也算同一只
let line = Promise.resolve();
const sync = () => line = line.then(async () => {
  const s = await chrome.storage.local.get([...KEYS, "told"]), told = s.told || {}, now = Date.now(), want = new Map(), due = []; let dirty = false; const live = s.afk && s.afk.chap != null && (s.afk.end > now - 60000 || s.afk.swaps?.some(x => x.at <= now && !told[`buddy|${x.at}|${x.to}`])) ? await peek() : null;
  for (const p of plans(s)) {
    if (told[p.key]) continue;
    if (live && (p.swap || p.end)) {
      if (live.chap !== s.afk.chap || p.swap && live.id && !isMon(live.id, p.swap.from)) { told[p.key] = now; dirty = true; continue; } // 这一章已经打过了，或者伙伴已经换了
      if (p.swap && live.id) { if (live.lv >= s.afk.cap) p.at = Math.min(p.at, now); else if (p.at <= now) { if (p.on) want.set(p.name, now + 2 * 60000); continue; } } // 早满了早叫，还没满就等等
    }
    if (p.at > now) { if (p.on) want.set(p.name, p.at); continue; }
    told[p.key] = now; dirty = true; if (p.on && now - p.at < p.late) due.push(p); // 关着的、过了太久的，不再补叫
  }
  for (const [k, t] of Object.entries(told)) if (now - t > 3 * 86400000) { delete told[k]; dirty = true; }
  if (dirty) await chrome.storage.local.set({ told, ...(due.length ? { lastBell: { at: now, title: due[due.length - 1].title } } : {}) });
  for (const a of await chrome.alarms.getAll()) if (a.name === "tick" ? !want.size : !want.has(a.name)) await chrome.alarms.clear(a.name);
  for (const [name, when] of want) { const a = await chrome.alarms.get(name); if (!a || Math.abs(a.scheduledTime - when) > 500) await chrome.alarms.create(name, { when }); }
  const each = live ? 2 : 5, was = await chrome.alarms.get("tick"); if (want.size && was?.periodInMinutes !== each) await chrome.alarms.create("tick", { periodInMinutes: each }); // 有事等着时每 5 分钟核对一次（游戏开着时 2 分钟），闹钟万一丢了也能补上
  for (const p of due) await ring(p.name.split(":")[0], p.title, p.message);
}).catch(e => console.warn(e));
chrome.alarms.onAlarm.addListener(sync);
chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && KEYS.some(k => k in c)) sync(); });
chrome.runtime.onInstalled.addListener(sync); // 重新加载插件会丢掉闹钟，照存的数据补上
chrome.runtime.onStartup.addListener(sync);
chrome.runtime.onMessage.addListener((m, _, done) => {
  if (m?.to !== "back") return;
  if (m.do === "try") { ring("try", "这是试弹的提醒", "能看到这个弹窗，到点就能叫到你。").then(() => done(true), e => done(String(e))); return true; }
  if (m.do === "seen") chrome.action.setBadgeText({ text: "" });
});
// 点通知：切到已经打开的游戏页，没有就打开
chrome.notifications.onClicked.addListener(async (id) => {
  chrome.notifications.clear(id); chrome.action.setBadgeText({ text: "" });
  const [tab] = await chrome.tabs.query({ url: chrome.runtime.getManifest().host_permissions });
  if (!tab) return chrome.tabs.create({ url: "https://pokecatch-online.app/" });
  await chrome.tabs.update(tab.id, { active: true });
  chrome.windows.update(tab.windowId, { focused: true });
});
