// ---------- 导出给攻略站 ----------
// 攻略站“我的 Box”（https://eeeeeeeedison.github.io/pokecatch-online-guide/tools/box）收的 pc-box-1 格式。
// 在游戏页面里跑，只读那一项存档，当场挑成下面这些再带回来：宝可梦、图鉴、精英打到几档、地下通道开了几个坑。
// 不带训练家名字和编号、登录信息、每只的内部编号、好友，也不带能推算地下通道开箱结果的东西
function boxForGuide() {
  try {
    const s = JSON.parse(localStorage.getItem("gachamon-save-v1")), z = s?.fmt === 2 && s.mz, obj = x => x && typeof x === "object" && !Array.isArray(x) ? x : {};
    const raw = z ? (z.m || []).map(a => Array.isArray(a) ? { uid: a[0], id: a[1], level: a[2], reg: a[4] == null ? undefined : z.r?.[a[4]], ...(a[7] || {}) } : a) : s?.mons; if (!Array.isArray(raw)) return null;
    const KEYS = ["atk", "spa", "def", "spd", "spe"], int = (v, a, b) => Math.min(b, Math.max(a, Math.floor(+v) || 0)), mons = [], at = new Map(), run = s.candy?.run;
    const row = (m, source, more) => { if (!m?.id || m.lent) return; const h = KEYS.includes(m.taste?.h) ? m.taste.h : "", up = {}; for (const k of KEYS) { const v = +m.taste?.up?.[k]; if (k !== h && v > 0) up[k] = Math.min(25, v); }
      mons.push({ id: +m.id, level: int(m.level, 1, 100), rank: int(m.rank, 0, 5), shiny: !!m.shiny, source, ...more, away: (m.reg === "kanto2" ? "johto" : m.reg || "kanto") === s.link?.to, up, h, ban: (Array.isArray(m.ban) ? m.ban : []).filter(k => typeof k === "string" && /^[a-z0-9-]+$/.test(k)) }); };
    for (const m of raw) { if (m?.uid != null && m.id && !m.lent) at.set(m.uid, mons.length); row(m, "box"); }
    for (const x of s.under?.slots || []) for (const m of x?.mons || []) row(m, "under");
    // 培育屋：辅助的标出来能不能取。影响蛋的那几种（和比克提尼、蒂安希）放上去要待满 4 小时
    const pen = (s.pension?.mons || []).filter(x => x?.mon && !at.has(x.mon.uid)), tick = s.lastTick ?? s.pension?.tick, HOLD = [132, 113, 440, 242, 241, 115, 517, 765, 494, 719];
    let laid = false; for (const x of pen) { const lay = !!x.lay && !laid && +x.mon.id === 132; if (lay) laid = true; row(x.mon, "daycare", lay ? { lay: true } : x.sup && !x.lay ? { support: !x.at || !HOLD.includes(+x.mon.id) ? "ready" : !Number.isFinite(tick) ? "unknown" : tick >= x.at + 4 * 36e5 ? "ready" : "locked" } : {}); }
    // 图鉴：异色看第 4 项；明暗只看现在手上有没有
    const dex = obj(s.dex), shinyIn = v => Array.isArray(v) ? v[3] : v?.shiny, num = a => [...new Set(a.map(Number))].filter(Number.isInteger), shinyDex = num(Object.keys(dex).filter(k => shinyIn(dex[k])));
    const seen = s.seen ? Object.keys(s.seen).filter(k => s.seen[k]) : (z?.s || []), moving = [s.tradeOut, s.tradeIn, ...(s.worldOuts || []), ...(s.mktOut || [])].map(x => x?.mon).filter(Boolean), all = [...mons, ...moving];
    const held = new Set(all.map(m => +m.id)), glow = new Set(all.filter(m => m.shiny).map(m => +m.id)); for (const a of [held, glow]) if ([...a].some(i => i >= 49301 && i <= 49317)) a.add(493);
    const known = num([...Object.keys(dex), ...seen]), caught = known.filter(i => dex[i] && held.has(i)), past = num([...shinyDex, ...Object.keys(obj(s.seenShiny)).filter(k => s.seenShiny[k])]);
    // 精英：每个神兽打到几档、哪几档的奖励拿过
    const T = [1, 2, 3, 4, 5], zones = {}, leagues = {}, REG = [["kanto", 13, "Maître"], ["johto", 29, "Maître Johto"], ["hoenn", 47, "Maître Hoenn"], ["sinnoh", 64, "Maître Sinnoh"], ["unova", 82, "Maître Unys"], ["kalos", 100, "Maître Kalos"]], badges = s.adv?.badges || [];
    for (const [k, v] of Object.entries(obj(s.elite))) if (v && /^[1-9]\d*$/.test(k)) { const got = T.map(i => ["gem", "item", "frame", "capture", "shiny"].includes(v.got?.[i]) ? v.got[i] : ""); zones[k] = { best: int(v.r ? v.r.t : v.t, 0, 5), got, captured: !!v.mc?.caught || got[0] === "capture" }; }
    for (const [k, v] of Object.entries(obj(s.eliteLeague))) if (v && REG.some(r => r[0] === k)) { const best = int(v.t, 0, 5); leagues[k] = { best, gems: T.map((i, n) => n < best ? v.gems?.[i] === null ? null : v.gems?.[i] ?? "" : "") }; }
    const u = s.under, mine = a => [...new Set((Array.isArray(a) ? a : []).filter(x => at.has(x)).map(x => at.get(x)))], extra = int(u?.extra, 0, 3), slots = Math.min(4, Math.max(1 + extra, u?.slots?.length || 0));
    const want = num([s.tradeOut, ...(s.worldOuts || [])].filter(o => o?.mon?.shiny && Number.isInteger(o.want) && o.want > 0).map(o => o.want)), busy = run ? raw.filter(m => at.has(m?.uid) && run.mons?.some(x => x?.src === m.uid)).map(m => at.get(m.uid)) : null;
    return { format: "pc-box-1", ownedOnly: true, mons, shinyDex, ...(want.length ? { pendingShiny: want } : {}), dexDisplay: { caught, seen: known.filter(i => !caught.includes(i)), shiny: { caught: [...glow], seen: past.filter(i => !glow.has(i)) } },
      eliteProgress: { zones, leagues, ...(s.adv ? { access: { underground: badges.includes("Forêt"), regions: REG.filter(r => s.adv.unlocked > r[1] || badges.includes(r[2])).map(r => r[0]), forms: [386, 38601, 38602, 38603].every(i => !!dex[i]) } } : {}) },
      autoSwitch: s.autoSwitch !== false, linkTo: s.link?.to ?? null, ...(u ? { underground: { extra, slots, best: int(u.best, 0, 1e6), ...(u.top !== undefined ? { top: int(u.top, 0, 1e6) } : {}), assignments: { road: mine(s.road), raid: [...new Set(Object.entries(obj(s.eventTeams)).flatMap(([k, t]) => k.startsWith("raid:") ? mine(t) : []))], drafts: Array.from({ length: slots }, (_, i) => mine(s.eventTeams?.["under:" + i])) } } } : {}), ...(busy ? { factoryIndices: busy } : {}) };
  } catch { return null; }
}
// 存档原文，一个字不改。里面有训练家名字和编号，所以只在点“复制存档”时读，放进剪贴板就算完，小参谋自己不留
function rawSave() { try { const t = localStorage.getItem("gachamon-save-v1"); return t && /"(mons|mz)"/.test(t) ? t : null; } catch { return null; } }
const exportSay = t => { $("#exportNote").textContent = t; };
// 在开着的游戏页面里跑一下 func，拿到第一个有内容的
async function fromGame(func, good) {
  const tabs = (await chrome.tabs.query({})).filter(t => HOSTS.test(t.url || "")); if (!tabs.length) { exportSay("没找到游戏页面。先打开游戏，进到你的存档里，再点一次。"); return null; }
  for (const t of tabs.sort((a, b) => b.active - a.active)) { let x = null; try { x = (await chrome.scripting.executeScript({ target: { tabId: t.id }, func }))[0]?.result; } catch { /* 这一页读不了就试下一页 */ } if (good(x)) return x; }
  exportSay("没读到存档。等游戏完全打开后再点一次。"); return null;
}
$("#exportBox").onclick = async () => {
  const box = await fromGame(boxForGuide, x => x?.mons.length); if (!box) return;
  const d = new Date(), name = `pokecatch-box-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}.json`, a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(box)], { type: "application/json" })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); $("#openBox").hidden = false; exportSay(`已导出 ${box.mons.length} 只，文件在“下载”里：${name}。在攻略站点“导入 JSON 文件”，选它就行。`);
};
$("#copySave").onclick = async () => {
  const text = await fromGame(rawSave, x => !!x); if (!text) return;
  try { await navigator.clipboard.writeText(text); } catch { const box = el("textarea", { value: text }); document.body.append(box); box.select(); const ok = document.execCommand("copy"); box.remove(); if (!ok) return exportSay("没复制成功。点一下小参谋的空白处，再点一次。"); }
  $("#openBox").hidden = false; exportSay("存档已复制。在攻略站展开“已有 JSON 或无法使用书签”，粘贴进去，点“读取并预览”。里面有你的训练家名字和编号，别发给别人。");
};
$("#openBox").onclick = () => chrome.tabs.create({ url: "https://eeeeeeeedison.github.io/pokecatch-online-guide/tools/box" });
