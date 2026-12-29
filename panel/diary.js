// ---------- 手账 ----------
// 没什么用，就是想把一路上的事记下来：和谁走到现在、每一章第几次才过、第一只异色是哪天遇到的
// 在游戏页里跑一次。只在打开手账时读，只读存档里和回忆有关的几样，不改，也不带走名字和登录信息
function collectDiary() {
  try {
    const s = JSON.parse(localStorage.getItem("gachamon-save-v1")), z = s.fmt === 2 && s.mz, num = v => Number.isFinite(+v) ? +v : 0, born = u => /^[0-9a-z]{8}/.test(u) ? parseInt(u.slice(0, 8), 36) : NaN;
    const mons = (z ? (z.m || []).map(a => Array.isArray(a) ? { uid: a[0], id: a[1], level: a[2], reg: z.r?.[a[4]], caughtAt: born(String(a[0])) + num(a[6]), ...(a[7] || {}) } : a) : s.mons || []).concat((s.pension?.mons || []).map(x => x?.mon)).filter(m => m?.id && !m.lent);
    const slim = m => m && { id: m.id, lv: num(m.level), shiny: !!m.shiny, at: num(m.caughtAt) > 1.6e12 ? num(m.caughtAt) : 0, wins: num(m.wins), egg: !!m.egg, reg: m.reg || "kanto" }, by = new Map(mons.map(m => [m.uid, m])), top = (a, f) => slim(a.reduce((x, y) => !x || f(y) > f(x) ? y : x, null)), dated = mons.filter(m => num(m.caughtAt) > 1.6e12);
    const gyms = {}; for (const [ch, x] of Object.entries(s.adv?.gyms || {})) { const a = Object.values(x || {}); if (a.length) gyms[ch] = { won: a.every(g => g.w), lost: a.reduce((n, g) => n + num(g.l), 0), lv: num(a.at(-1).lv), mons: Object.entries(a.at(-1).m || {}).filter(([, r]) => num(r?.[0]) > 0).map(([id]) => +id) }; }
    const first = Object.entries(s.dex || {}).map(([id, d]) => [+id, num(Array.isArray(d) ? d[1] : d?.firstAt)]).filter(x => x[1] > 1.6e12).sort((a, b) => a[1] - b[1]);
    return { at: Date.now(), team: (s.team || []).map(u => slim(by.get(u))).filter(Boolean), old: top(dated, m => -m.caughtAt), brave: top(mons, m => num(m.wins)), shiny: top(dated.filter(m => m.shiny), m => -m.caughtAt), first: first.slice(0, 1).concat(first.slice(-1)), kinds: first.length, n: mons.length, gyms, done: num(s.adv?.unlocked), time: s.adv?.chTime || {}, ko: num(s.stats?.ko), caught: num(s.stats?.caught), hatched: num(s.stats?.hatched), evo: num(s.stats?.evolutions) };
  } catch { return null; }
}
const STORY_AT = { 关都: 0, 城都: 14, 丰缘: 31, 神奥: 48, 合众: 66, 卡洛斯: 84 }; // 每个地区第 1 章在整个故事里排第几（从 0 数）
const dayOf = t => { const d = new Date(t); return `${d.getMonth() + 1} 月 ${d.getDate()} 日`; }, daysSince = t => Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
const monOf = m => byId.get(baseId(m.id)), withDays = t => { const n = daysSince(t); return n < 1 ? "今天刚来" : `一起走了 ${n} 天`; };
let stampOn = "", diaryRun = 0;
async function drawDiary(read = true) {
  const out = $("#diary"), run = ++diaryRun;
  if (read) {
    if (!state.diary) out.replaceChildren(el("p", { className: "lead", textContent: "正在翻你的存档…" }));
    try { const tab = (await chrome.tabs.query({})).find(t => HOSTS.test(t.url || "")), [x] = tab ? await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: collectDiary }) : []; if (x?.result?.n) { state.diary = x.result; save(); } } catch (e) { console.warn(e); }
    if (run !== diaryRun || pageNow !== "diary") return;
  }
  const d = state.diary; if (!d) return out.replaceChildren(el("p", { className: "lead", textContent: "打开游戏、进入存档，再回来翻开它。" }));
  const start = d.first[0], names = a => a.map(id => byId.get(baseId(id))?.name).filter(Boolean).join("、");
  // 封面
  const cover = el("div", { className: "cover" }, el("h2", { textContent: "手账" }), start ? el("p", { textContent: `${dayOf(start[1])}，你和${byId.get(baseId(start[0]))?.name || "它"}出发了。` }) : null, start ? el("p", { className: "big", textContent: `今天是第 ${daysSince(start[1]) + 1} 天` }) : null,
    el("p", { textContent: `遇见了 ${d.kinds} 种宝可梦，打倒 ${d.ko.toLocaleString()} 只${d.evo ? `，看着它们进化了 ${d.evo.toLocaleString()} 次` : ""}${d.hatched ? `，孵出 ${d.hatched} 个蛋` : ""}。` }));
  // 现在的六只：每只一句话，挑它最特别的地方说
  const max = f => d.team.reduce((a, m) => f(m) > f(a) ? m : a, d.team[0]), oldest = max(m => m.at ? -m.at : -Infinity), bravest = max(m => m.wins), newest = max(m => m.at), low = max(m => -m.wins);
  const line = m => m === bravest && m.wins ? "队里赢得最多的就是它。" : m === oldest && m.at ? "队里跟你最久的。" : m === newest && m.at && daysSince(m.at) < 3 ? "刚来不久，还在认路。" : m === low ? "上场不多，在旁边看得很认真。" : m.shiny ? "颜色和别的不一样，它自己好像知道。" : m.egg ? "是你孵出来的。" : m.lv >= 100 ? "已经练到头了，还是愿意陪你走。" : "";
  const pals = el("div", { className: "pals" }, d.team.map(m => el("div", { className: "pal" }, pic(monOf(m)), el("div", {}, el("b", { textContent: (m.shiny ? "异色" : "") + monOf(m).name }), el("p", { textContent: `${m.at ? `${dayOf(m.at)}${m.egg ? "孵出来" : "遇到"}，${withDays(m.at)}。` : ""}${m.wins ? `上场赢了 ${m.wins.toLocaleString()} 场。` : ""}` }), line(m) ? el("small", { textContent: line(m) }) : null))));
  // 集章册：一章一个章，写着第几次过的。没打到的是空圈
  const rows = Object.entries(STORY_AT).map(([r, off]) => ({ r, list: LEADERS.filter(l => l[0] === r).map(l => { const ch = off + l[3] - 1, g = d.gyms[ch], ok = ch < d.done || !!g?.won; return { l, ch, g, ok, now: ch === d.done && !ok, key: String(ch) }; }) })).filter(x => x.list.some(y => y.ok || y.now)).reverse(); // 正在走的地区放最前面
  const all = rows.flatMap(x => x.list), known = all.filter(x => x.ok && x.g), hard = known.reduce((a, x) => !a || x.g.lost > a.g.lost ? x : a, null), once = known.filter(x => !x.g.lost).length, who = x => x.l[1].replace(/^\d+ /, ""), long = all.filter(x => x.ok && d.time[x.ch]).reduce((a, x) => !a || d.time[x.ch] > d.time[a.ch] ? x : a, null);
  const stamp = x => { const n = who(x).split(" ").at(-1), t = foeOf(x.l[2].at(-1)[0]).types[0], b = el("button", { className: "stamp" + (x.ok ? "" : " blank") + (stampOn === x.key ? " on" : ""), title: x.l[1], onclick: () => { stampOn = stampOn === x.key ? "" : x.key; const y = scrollY; drawDiary(false).then(() => scrollTo(0, y)); } }, el("b", { textContent: n }), el("small", { textContent: x.ok ? !x.g ? "过了" : x.g.lost ? `第 ${x.g.lost + 1} 次` : "一次过" : x.now ? "正在打" : "" })); b.style.setProperty("--c", COLORS[t]); b.style.setProperty("--r", `${(x.ch * 37 % 17) - 8}deg`); return b; };
  const story = x => { const g = x.g, m = d.time[x.ch]; return !x.ok ? `${who(x)}还在前面等你。${g?.lost ? `已经试过 ${g.lost} 次了，下一次说不定就是它。` : ""}` : `${x.l[0]}第 ${x.l[3]} 章，${who(x)}。${!g ? "这一章没留下记录，但你打过去了。" : `${g.lost ? `输了 ${g.lost} 次，第 ${g.lost + 1} 次过的` : "一次就过了"}${g.lv ? `，那时平均 ${g.lv} 级` : ""}。`}${m ? `在这一章待了${spanOf(m)}。` : ""}${g?.mons.length ? `赢下来的是：${names(g.mons)}。` : ""}`; };
  const book = rows.map(({ r, list }) => el("div", { className: "leaf" }, el("h3", {}, r, el("small", { textContent: `${list.filter(x => x.ok).length} / ${list.length}` })), el("div", { className: "stamps" }, list.map(stamp)), list.some(x => x.key === stampOn) ? el("p", { className: "tale", textContent: story(list.find(x => x.key === stampOn)) }) : null));
  const things = [d.old && `陪你最久的是${monOf(d.old).name}，${dayOf(d.old.at)}来的，${withDays(d.old.at)}。`, d.brave?.wins && `赢得最多的是${monOf(d.brave).name}，${d.brave.wins.toLocaleString()} 场。`, d.shiny && `手上最早的一只异色是${monOf(d.shiny).name}，${dayOf(d.shiny.at)}。那天运气真好。`,
    hard?.g.lost ? `最难的一关是${hard.l[0]}的${who(hard)}，输了 ${hard.g.lost} 次，还是过了。` : "", once ? `有 ${once} 关是一次就过的。` : "", long && `待得最久的是${long.l[0]}第 ${long.l[3]} 章，${spanOf(d.time[long.ch])}。`].filter(Boolean);
  // 自己写一句
  const box = el("input", { id: "noteIn", maxLength: 80, placeholder: "今天想记点什么？" }), add = () => { const t = box.value.trim(); if (!t) return; state.notes = [{ at: Date.now(), t }, ...state.notes].slice(0, 200); save(); drawDiary(false); };
  box.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) add(); };
  out.replaceChildren(cover, el("h2", { textContent: "现在一起走的" }), pals, el("h2", { textContent: "盖过的章" }), el("p", { className: "hint", textContent: "点一个章，看那时候的事。" }), ...book, things.length ? el("h2", { textContent: "记得的几件事" }) : "", things.length ? el("ul", { className: "things" }, things.map(t => el("li", { textContent: t }))) : "",
    el("h2", { textContent: "自己写一句" }), el("div", { className: "row" }, box, el("button", { textContent: "写上", onclick: add })), ...state.notes.map(n => el("p", { className: "note1" }, el("small", { textContent: dayOf(n.at) }), n.t, el("button", { title: "擦掉这一句", ariaLabel: "擦掉这一句", textContent: "×", onclick: () => { state.notes = state.notes.filter(x => x !== n); save(); drawDiary(false); } }))),
    el("p", { className: "hint end", textContent: "都只存在你这个浏览器里。" }));
}
$("#openDiary").onclick = () => { if (pageNow !== "diary") openPage("diary"); };
