// 公用的小工具、记下来的数据
const $ = s => document.querySelector(s);
// 哪里出错了就写在最上面，附一键复制。不写的话画面只画一半，看着像没内容
function oops(err) {
  const text = String(err?.stack || err?.message || err || ""); if (!text || /ResizeObserver|Extension context|message channel|Receiving end/.test(text)) return; const box = document.querySelector("#oops"); if (!box || !box.hidden) return;
  const ver = chrome.runtime.getManifest().version, all = `小参谋 ${ver}\n${text.replace(/chrome-extension:\/\/\w+\//g, "")}`, copy = Object.assign(document.createElement("button"), { textContent: "复制错误内容", onclick: () => navigator.clipboard.writeText(all).then(() => { copy.textContent = "复制好了"; }) }), shut = Object.assign(document.createElement("button"), { textContent: "知道了", onclick: () => { box.hidden = true; } });
  box.replaceChildren(Object.assign(document.createElement("b"), { textContent: "小参谋这里出错了，下面可能没画完整" }), Object.assign(document.createElement("p"), { textContent: "先点一次“读取游戏”试试。还不行的话，点复制，发给帮你做插件的人。" }), copy, " ", shut); box.hidden = false;
}
addEventListener("error", e => oops(e.error || e.message)); addEventListener("unhandledrejection", e => oops(e.reason));
const COLORS = ["#6f6f5c","#a8372f","#5f6fc0","#8a3f8a","#94712a","#7d6c2f","#66761a","#5e4c86","#5c6f7c","#bd4f14","#2c68bd","#3c7a30","#8d6b00","#c03a68","#2b7f86","#5a3fc4","#54453a","#b0457f"];
const HOSTS = /^https:\/\/pokecatch-online\.(app|pages\.dev|netlify\.app)\//;
const state = { mons: {}, bloc: null, blocView: "foe", swapShiny: true, swapFight: false, sBook: null, gemBag: {}, use: null, route: null, monId: "", feed: null, box: {}, locked: {}, team: [], cap: null, follow: false, title: "", berries: null, notify: true, tab: null, done: {}, goBy: "now", tView: "all", ahead: 5, region: "关都", leader: 0, tSort: "rec", tNo: false, tSil: false, items: {}, itemsAt: 0, found: [], far: null, mood: null, autoOff: false, dex: [], money: null, budget: null, thrift: false, candy: null, keepSix: false, slow: false, teamAt: 0, afk: null, afkGoal: "auto", goalFix: "90", goalCustom: false, goalLast: null, dexOwn: "all", afkMute: false, afkOff: false, berryOff: false, xpRate: 1, paceV: 0, track: null, seen: null, buddy: null, buddyMute: false, dexView: "here", leagueTop: null, want: [], skip: [], gems: { n: [], s: [] }, mode: "road", modeAsk: false, hunt: null, huntId: 0, huntGoal: 0, shinyShow: "raid", shinyReg: "", huntBell: { egg: true, raid: true, zone: true }, huntPlans: [], diary: null, notes: [], legendShow: "open", link: null };

// 小工具：全部用 DOM 接口拼，不用 innerHTML，页面文字不会被当成代码
function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false));
  return n;
}
const badge = t => { const n = el("span", { className: "t", textContent: TYPES[t] }); n.style.setProperty("--c", COLORS[t]); return n; };
const badges = ts => ts.length ? ts.flatMap(t => [badge(t), " "]) : ["无"];
// 图片：从已打开的游戏页面里取来存在本机，只在这里显示
let thumbs = {};
function pic(p, { src = thumbs[p.id] || thumbs[p.base], sil = false, big = false } = {}) {
  return el("span", { className: "pic" + (sil ? " dark" : "") + (big ? " bigpic" : "") },
    src ? el("img", { src, alt: sil ? `${p.name}的剪影` : p.name }) : el("small", { textContent: "暂无图" }));
}
// 没登记的：左边是游戏里看到的剪影（方便去页面上找），右边是它真正的样子
const twin = (p, { src = thumbs[p.id], sil = false, big = false } = {}) => !sil || !src ? pic(p, { src, sil, big }) : el("span", { className: "twin" + (big ? " bigtwin" : "") },
  el("span", {}, pic(p, { src, sil: true }), el("small", { textContent: "游戏里" })), el("span", {}, pic(p, { src }), el("small", { textContent: "真身" })));
function keepThumbs(list) {
  let n = 0;
  for (const x of list) { const id = x?.src && !x.shiny && +x.id; if (byId.has(id) && thumbs[id] !== x.src) { thumbs[id] = x.src; n++; } }
  if (n) chrome.storage.local.set({ thumbs });
}
let toastTimer;
function toast(s) { const t = $("#toast"); t.textContent = s; t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 3200); }
// 同时开着几个侧边栏时互相同步盒子和提醒，免得旧的把新的盖掉
const others = new BroadcastChannel("pokecatch-box"), SHARED = ["mons", "team", "afk", "afkGoal", "goalFix", "goalCustom", "goalLast", "afkMute", "afkOff", "buddyMute", "buddy", "berries", "berryOff", "ahead", "notify", "xpRate"], shared = () => Object.fromEntries(SHARED.map(k => [k, state[k]]));
const save = () => { others.postMessage(shared()); return chrome.storage.local.set(state); };
others.onmessage = e => { Object.assign(state, e.data); rebuildBox(); renderDex(); if (state.berries && !$("#berry").hidden) { berrySig = ""; drawBells(); $("#ahead").value = state.ahead; renderBerries(); renderAfk(); } };
// 每一只都按游戏里的编号记在 mons 里；box（种类→最高等级）和 locked 由它推出来
function rebuildBox() {
  state.box = {}; state.locked = {};
  const put = (id, lv) => { state.box[id] = Math.max(state.box[id] || 0, lv || 0) || null; };
  const all = Object.values(state.mons);
  all.filter(m => !m.lock).forEach(m => put(m.id, m.lv));
  all.filter(m => m.lock && !(m.id in state.box)).forEach(m => { if (state.locked[m.id] !== "out") state.locked[m.id] = m.lock; });
}
const owned = () => new Set(Object.keys(state.box).map(Number));
const known = () => new Set([...owned(), ...Object.keys(state.locked).map(Number)]); // 包括被锁住、外派中的
// 有没有这只：已有 / 有小形态 / 有但锁着 / 没有
function have(p) {
  if (p.id in state.box) return { t: "已有" + (state.box[p.id] ? ` Lv.${state.box[p.id]}` : ""), k: "yes" };
  const inTeam = state.team.find(m => m.id === p.id); if (inTeam) return { t: "在队伍里", k: "yes" };
  let pre = p.from && byId.get(p.from);
  for (; pre; pre = pre.from && byId.get(pre.from)) if (pre.id in state.box) return { t: `已有${pre.name}` + (state.box[pre.id] ? ` Lv.${state.box[pre.id]}` : ""), k: "yes" };
  const lock = state.locked[p.id]; if (lock) return { t: lock === "out" ? "已有，外派中" : "已有，地区锁定", k: "lock" };
  return { t: "没有", k: "no" };
}
const haveTag = p => { const h = have(p); return el("span", { className: `tag have-${h.k}`, textContent: h.t }); };
// 长期培养分
const longOf = p => longRow(p)[0];
// 本地区分：当前地区从正在打的这一章起，往后还剩的守关战。自定义对手时没有
const capHere = () => state.cap?.region === state.region && state.cap.leader === state.leader ? state.cap.lv : 0; // 从游戏里读到的上限
// 联盟：正在打第几个（没在联盟是 -1）；打到过第几个。输了会退回第一个，但等级上限不退
const leagueAt = () => { const l = state.region !== "自定义" && LEADERS.filter(x => x[0] === state.region)[state.leader], list = l && leagueOf(l); return list ? { list, at: list.indexOf(l) } : null; };
// 最远打到第几个：存档里写着（farLeader），或者自己选过（leagueTop）
const farLeader = () => state.far?.region === state.region ? state.far.at : -1;
const leagueTop = () => { const g = leagueAt(); if (!g) return 0; capFix.l = null; const first = state.leader - g.at, seen = farLeader() - first;
  return Math.min(g.list.length - 1, Math.max(g.at, seen >= g.at ? seen : state.leagueTop?.region === state.region ? state.leagueTop.at : 0)); };
// 回头打前面的章节时，等级上限还是按最远打到的算
const farCap = () => { const k = farLeader(); if (k <= state.leader) return 0; const l = LEADERS.filter(x => x[0] === state.region)[k]; capFix.l = null; return l ? capOf(l) : 100; };
const leagueCap = () => { const g = leagueAt(); if (!g) return 0; const k = leagueTop(); capFix.l = null; return capOf(g.list[k]); };
const leadersLeft = () => { const a = LEADERS.filter(l => l[0] === state.region).slice(state.leader); capFix.l = null; const open = a.length ? Math.max(capHere(), leagueCap(), farCap()) : 0; if (open) { capFix.lv = Math.max(open, capOf(a[0])); capFix.l = a[0]; } return a; };
const localOf = p => state.region === "自定义" ? null : aheadScore(p, state.region, state.leader);
function longNode(p) {
  const r = LONG[p.id], f = byId.get(r[7]), by = REGIONS.map((n, i) => [n, r[i + 1]]).sort((a, b) => b[1] - a[1]);
  const n = localOf(p), left = leadersLeft().length;
  return el("p", {}, n === null ? null : [`${state.region}剩下 ${left} 场 `, el("b", { className: toneOf(n), textContent: `${n} 分` }), "。"], "长期（全部六个地区）", el("b", { className: toneOf(r[0]), textContent: `${r[0]} 分` }), `，${longWord(r[0])}` + (f === p ? "。" : `，养成${f.name}${(k => k.length ? `（要用${k.join("、")}）` : "")(pathTo(p, f).slice(1).filter(x => x.item).map(x => EVO_ITEMS[x.item][0]))}。`),
    `${by[0][0]} ${by[0][1]} 最强，${by[5][0]} ${by[5][1]} 最弱。`);
}
function lookup(s) {
  s = (s || "").trim();
  if (!s) return null;
  const exact = NAME_INDEX.get(s) ?? EN_INDEX.get(norm(s));
  if (exact) return byId.get(exact);
  const hits = DEX.filter(p => p.name.includes(s) || p.tw.includes(s) || (s.length > 2 && norm(p.en).startsWith(norm(s))));
  return hits.length === 1 ? hits[0] : null;
}
