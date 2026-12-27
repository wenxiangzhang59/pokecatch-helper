const $ = s => document.querySelector(s);
const COLORS = ["#6f6f5c","#a8372f","#5f6fc0","#8a3f8a","#94712a","#7d6c2f","#66761a","#5e4c86","#5c6f7c","#bd4f14","#2c68bd","#3c7a30","#8d6b00","#c03a68","#2b7f86","#5a3fc4","#54453a","#b0457f"];
const HOSTS = /^https:\/\/pokecatch-online\.(app|pages\.dev|netlify\.app)\//;
const state = { mons: {}, box: {}, locked: {}, team: [], cap: null, follow: false, title: "", berries: null, notify: true, tab: null, done: {}, goBy: "now", tView: "all", ahead: 5, region: "关都", leader: 0, tSort: "rec", tNo: false, tSil: false, items: {}, itemsAt: 0, found: [], far: null, mood: null, autoOff: false, dex: [], money: null, budget: null, thrift: false, candy: null, keepSix: false, slow: false, teamAt: 0, afk: null, afkGoal: "90", afkMute: false, afkOff: false, berryOff: false, xpRate: 1, buddy: null, buddyMute: false, dexView: "here", wildSeen: null, leagueTop: null };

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
const others = new BroadcastChannel("pokecatch-box"), SHARED = ["mons", "team", "afk", "afkGoal", "afkMute", "afkOff", "buddyMute", "buddy", "berries", "berryOff", "ahead", "notify", "xpRate"], shared = () => Object.fromEntries(SHARED.map(k => [k, state[k]]));
const save = () => { others.postMessage(shared()); return chrome.storage.local.set(state); };
others.onmessage = e => { Object.assign(state, e.data); rebuildBox(); renderBox(); if (state.berries && !$("#berry").hidden) { berrySig = ""; drawBells(); $("#ahead").value = state.ahead; renderBerries(); renderAfk(); } };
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
const longOf = p => LONG[p.id][0];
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

// ---------- 读取页面 ----------
// 在游戏页里运行一次：只看章节、野生宝可梦和交换页的挂单，这几样存档里没有。不点击、不修改
function collectGame() {
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (!e.checkVisibility || e.checkVisibility({ visibilityProperty: true })); };
  const idOf = e => {
    const i = e?.querySelector("img[data-id]") || [...(e?.querySelectorAll("img") || [])].find(x => /\/pokemon\//.test(x.getAttribute("src") || ""));
    return i ? i.dataset.id || (i.getAttribute("src").match(/\/pokemon\/(?:[\w-]+\/)*(\d+)\.\w+/) || [])[1] || null : null;
  };
  // 把页面上已经加载好的小图复制一份（画在不进页面的画布上，不联网、不改页面）
  const cache = new Map();
  const srcOf = e => {
    const i = e?.querySelector("img[data-id]") || [...(e?.querySelectorAll("img") || [])].find(x => /\/pokemon\//.test(x.getAttribute("src") || ""));
    if (!i || !i.complete || !i.naturalWidth || i.naturalWidth > 256) return null;
    if (!cache.has(i.src)) {
      try {
        const c = document.createElement("canvas");
        c.width = i.naturalWidth; c.height = i.naturalHeight;
        c.getContext("2d").drawImage(i, 0, 0);
        cache.set(i.src, c.toDataURL());
      } catch { cache.set(i.src, null); }
    }
    return cache.get(i.src);
  };
  const txt = e => (e?.textContent || "").replace(/\s+/g, " ").trim();
  const all = q => [...document.querySelectorAll(q)].filter(vis);
  const chap = document.querySelector("#chapter-btn");
  const wild = [...document.querySelectorAll(".zone-cell[data-id]")].filter(e => vis(e) && !e.classList.contains("off"))
    .map(e => ({ id: e.dataset.id, src: srcOf(e), t: e.title || "", pct: parseFloat(txt(e.querySelector(".zone-pct")).replace(/[^\d.]/g, "")) || 0 }));
  const side = b => b && { id: idOf(b), src: srcOf(b), unknown: b.classList.contains("unknown"), any: b.classList.contains("any"), have: b.classList.contains("have"), missing: b.classList.contains("missing"), shiny: !!b.querySelector(".shiny-ico") };
  // 按屏幕上的位置算第几排、左起第几个（自己的挂单也占位置，和眼睛数的一致）
  const place = q => {
    const pos = new Map(), rows = [];
    for (const e of all(q).map(e => [e, e.getBoundingClientRect()]).sort((a, b) => a[1].top - b[1].top)) {
      const last = rows[rows.length - 1];
      if (last && e[1].top - last[0][1].top < e[1].height / 2) last.push(e); else rows.push([e]);
    }
    rows.forEach((r, i) => r.sort((a, b) => a[1].left - b[1].left).forEach(([e], j) => pos.set(e, { row: i + 1, col: j + 1, solo: r.length === 1 && rows.every(x => x.length === 1) })));
    return pos;
  };
  const cellAt = place(".ot-cell.ot-sp");
  const offersIn = (scope, not = "") => { const at = place(scope + ".ot-tile" + not); return all(scope + ".ot-tile" + not).filter(e => !e.matches(".own, .done")).map((e, i) => ({
    at: i + 1, pos: at.get(e), get: side(e.querySelector(".ot-box.get")), give: side(e.querySelector(".ot-box.give")), can: !e.classList.contains("off") && !e.querySelector(".ot-box.give.missing"), wait: e.classList.contains("wait"), who: txt(e.querySelector(".ot-who"))
  })).filter(o => o.get); };
  const offers = offersIn("", ":not(.ot-dr-list *)");
  // 点开某一只后弹出的抽屉：拿不同的宝可梦换这一只
  const dr = all(".ot-dr-list")[0], drawer = dr ? { get: side(dr.parentElement.querySelector(".mvd-head .ot-box.get")), offers: offersIn(".ot-dr-list ") } : null;
  // “你交出…”：选了哪一只（公告板只剩它能换到的）；没选时，列表上写着你的每一只有几人想要
  const set = all("#ot-give.set")[0], give = set && idOf(set) ? { id: idOf(set), shiny: !!set.querySelector(".shiny-ico") } : null;
  const wanted = [...document.querySelectorAll("#ot-give .ot-gdd .ot-grow:not(.fav)")].map(e => ({ id: e.dataset.id, shiny: !!e.querySelector(".shiny-ico"), n: +(txt(e.querySelector(".ot-sp-can")).match(/\d+/) || [0])[0] }));
  const picking = all(".ot-pickdlg").length > 0, species = all(".ot-cell.ot-sp").map((e, i) => ({ at: i + 1, pos: cellAt.get(e), get: side(e.querySelector(".ot-box.get")), note: txt(e.querySelector(".ot-cell-s")), can: e.classList.contains("can") || !!e.querySelector(".ot-box.have") })).filter(o => o.get);
  const scr = document.querySelector(".screen.active");
  const page = { titled: document.body.classList.contains("titled"), id: scr ? scr.id.replace("screen-", "") : "", name: txt(document.querySelector("#tabs [data-screen].active .l")) };
  // 交换页上写着的行情标签：m0 冷清、m1 平稳、m2 活跃、m3 火爆
  const pill = all(".mkt-pill")[0], mood = pill ? +(pill.className.match(/\bm([0-3])\b/) || [])[1] : NaN;
  // 顺便收下看得到的小图，侧边栏里显示用
  const seen = new Set(), imgs = all("img").filter(i => { const k = i.getAttribute("src") || ""; return /\/pokemon\//.test(k) && !/shiny/.test(k) && !i.closest(".unknown") && !seen.has(k) && seen.add(k); }).slice(0, 400).map(i => ({ id: idOf(i.parentElement), src: srcOf(i.parentElement) }));
  return { page, title: chap ? txt(chap.querySelector("small")) + " " + txt(chap.querySelector("b")) : "", titleLv: txt(chap?.querySelector(".ac-lvl")), wild, offers, species, drawer, picking, give, wanted, imgs, mood };
}
// 读游戏存在这个浏览器里的存档。只读这一项，只挑下面这些内容带回来：宝可梦、队伍、伙伴、金币、道具、果子、打到第几章
// 从不写入；登录信息存在别的项里，不碰；团体战、抽取之类的记录也不带回来
function collectSave(evoItems) {
  try {
    const text = localStorage.getItem("gachamon-save-v1"); if (!text) return null;
    const s = JSON.parse(text), z = s?.fmt === 2 && s.mz, num = v => Number.isFinite(v) ? v : 0;
    if (!z && !Array.isArray(s?.mons)) return null;
    // 省空间的写法：每一只是 [编号, 图鉴号, 等级, 经验, 地区第几个, 地点, 时间, 其余]
    const mons = z ? (z.m || []).map(a => Array.isArray(a) ? { uid: a[0], id: a[1], level: a[2], xp: a[3], reg: a[4] == null ? undefined : z.r?.[a[4]], ...(a[7] || {}) } : a) : s.mons;
    const slim = (m, out) => m && m.id && m.uid && !m.lent ? { uid: String(m.uid), id: m.id, lv: num(m.level), raw: num(m.xp), rank: num(+m.rank), shiny: !!m.shiny, reg: m.reg === "kanto2" ? "johto" : m.reg || "kanto", out } : null;
    const list = [...mons.map(m => slim(m, false)), ...(s.pension?.mons || []).map(x => slim(x?.mon, true)), ...(s.under?.slots || []).flatMap(x => x?.mons || []).map(m => slim(m, true)),
      ...[s.tradeOut, ...(s.worldOuts || []), ...(s.mktOut || [])].map(x => slim(x?.mon, true))].filter(Boolean);
    if (!list.length) return null;
    return { mons: list, team: (s.team || []).map(String), buddy: s.buddy?.uid ? String(s.buddy.uid) : "", money: Number.isFinite(s.money) ? s.money : null,
      items: Object.fromEntries(Object.entries(s.items || {}).filter(x => Number.isFinite(x[1]))), buffs: Object.values(s.buffs || {}).filter(b => b?.key && Number.isFinite(b.until) && (!b.side || !s.link || b.side === s.link.side)).map(b => ({ key: b.key, until: b.until })),
      link: s.link ? { to: s.link.to, side: s.link.side } : null, chapter: s.adv?.chapter ?? null, unlocked: s.adv?.unlocked ?? null, autoSwitch: s.autoSwitch !== false, dex: Object.keys(s.dex || {}).map(Number).filter(Boolean), found: evoItems.filter(k => s.adv?.gifts?.[k]) }; // found：哪些进化道具已经在冒险里找到过，找到过商店才卖
  } catch { return null; }
}
// 只看交换页有没有变（选了哪只、列了几个、点开了谁），变了才认真读一遍
function peekTrade() {
  const q = s => document.querySelector(s), n = s => document.querySelectorAll(s).length, id = e => e?.querySelector("img[data-id]")?.dataset.id || "";
  if (!q("#screen-trade.active, .screen.active .ot-cell, .screen.active #ot-give")) return "";
  return [id(q("#ot-give.set")), !!q("#ot-give.set .shiny-ico"), n("#ot-give .ot-grow"), [...document.querySelectorAll("#ot-give .ot-gdd .ot-sp-can")].map(e => e.textContent).join(), n(".ot-cell.ot-sp"), id(q(".ot-cell.ot-sp")), n(".ot-tile"), id(q(".mvd-head")), n(".ot-dr-list .ot-tile")].join("|");
}
// 读游戏从服务器取回来、存在这个浏览器里的挂单。只读，不向服务器要任何东西；挂单人的名字不带回来
// wants：想要我手上宝可梦的挂单 [得到谁, 给谁, 几单, 异色]，在交换页点过“你交出…”搜索框才有，15 分钟内有效
// open：最近 5 分钟点开过的宝可梦，每条挂单要什么 [得到谁, 给谁, 几单, 异色]
function collectBook() {
  const out = { wants: [], wantsAt: [0, 0], open: [], openAt: 0 }, now = Date.now(), read = head => Object.keys(localStorage).filter(k => k.startsWith(head)).map(k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } });
  for (const box of read("pokecatch-trades-w-")) for (const [k, v] of Object.entries(box)) {
    const shiny = k.endsWith(":1") ? 1 : 0; if (!Array.isArray(v?.rows) || !(now - v.at < 15 * 60000)) continue;
    for (const x of v.rows) if (x?.[2] > 0) out.wants.push([+x[0], +x[1], +x[2], shiny]); out.wantsAt[shiny] = Math.max(out.wantsAt[shiny], v.at);
  }
  for (const box of read("pokecatch-trades-sh-")) for (const [k, v] of Object.entries(box)) {
    if (!Array.isArray(v?.offers) || !(now - v.at < 5 * 60000)) continue; const n = {};
    for (const o of v.offers) if (o && !(new Date(o.expires_at) <= now)) n[o.want_id] = (n[o.want_id] || 0) + 1;
    for (const id in n) out.open.push([parseInt(k), +id, n[id], k.endsWith(":1") ? 1 : 0]); out.openAt = Math.max(out.openAt, v.at);
  }
  return out;
}
// 读之前先看游戏停在哪一页，不对就在按钮下面说清楚该去哪
const PAGE = {
  adventure: { name: "冒险", go: "点游戏左上角的章节卡片（窄窗口点“冒险”），回到冒险画面" },
  trade: { name: "交换", go: "在游戏菜单里点“娱乐 → 交换”" }
};
function warn(btn, ...kids) {
  const at = $(btn).closest(".two") || $(btn).closest("#ctx") || $(btn);
  document.querySelectorAll(".warn").forEach(x => x.remove());
  if (kids.length) at.after(el("div", { className: "warn", role: "alert" }, kids));
}
// ok：要看画面的，写能读的页面；不写就是读存档，停在哪一页都行；返回 null 表示没读成，提示已经写好
async function readPage(btn, ok) {
  warn(btn);
  const g = await runInGame(btn); if (!g) return null;
  if (g.page.titled) return warn(btn, el("b", { textContent: "游戏还在标题画面" }), el("p", { textContent: "先进入你的存档，再点一次。" })), null;
  if (!ok && !g.saved) return warn(btn, el("b", { textContent: "没读到你的存档" }), el("p", { textContent: "先在游戏里进入存档，走几步再点一次。要是一直这样，可能是游戏改了存档格式，等小参谋更新。" })), null;
  g.wrong = !!ok && !!g.page.id && !ok.includes(g.page.id); // 认不出页面时（游戏改版）不拦
  g.where = PAGE[g.page.id]?.name || g.page.name || "别的";
  return g;
}
const wrongPage = (btn, g, ok) => warn(btn, el("b", { textContent: `游戏现在停在“${g.where}”页，这里读不了` }), el("p", { textContent: `${ok.map(k => PAGE[k].go).join("，或者")}，再点一次。` }));
const chapKey = () => leagueAt() ? `${state.region}|联盟` : `${state.region}|${state.leader}`; // 联盟会自己往下打，算同一件事
// 把存档里的内容记下来。每次都是全部，直接换掉旧的
function takeSave(g, s) {
  const onSide = m => !s.link || (s.link.side === "from" ? m.reg !== s.link.to : m.reg === s.link.to), at = parseChapter(g.title), reg = at?.region || state.region;
  const pct = m => m.lv >= 100 ? 0 : Math.min(99, Math.max(0, m.raw / (xpNeed(m.lv) * (REGION_XP[reg] || 1) * 1.5 ** m.rank) * 100)), mons = {}, has = new Map(s.mons.map(m => [m.uid, m]));
  for (const m of s.mons) { const id = baseId(m.id); if (id && m.lv) mons[m.uid] = { id, lv: m.lv, lock: !onSide(m) ? "region" : m.out ? "out" : "", shiny: m.shiny, xp: pct(m) }; }
  if (!Object.keys(mons).length) return;
  g.saved = { all: Object.keys(mons).length, ok: Object.values(mons).filter(m => !m.lock).length };
  state.mons = mons; state.team = s.team.map(u => mons[u]).filter(Boolean).slice(0, 6).map(m => ({ id: m.id, lv: m.lv, xp: m.xp })); state.teamAt = Date.now();
  state.buddy = mons[s.buddy]?.id ?? null;
  if (s.money !== null) state.money = s.money;
  state.items = Object.fromEntries([...Object.keys(CANDY), RARE, ...Object.keys(EVO_ITEMS)].map(k => [k, s.items[k] || 0])); state.itemsAt = Date.now(); state.found = s.found; state.autoOff = s.autoSwitch === false; state.dex = s.dex || [];
  // 最远打到第几章。章节号之间就差这么多；超出这个地区，说明这个地区打完了
  const no = +(g.title.match(/(\d+)/) || [])[1];
  if (at && no && s.unlocked !== null && s.chapter !== null) {
    let n = no + Math.max(0, s.unlocked - s.chapter), c; const of = n => { const c = parseChapter(g.title.replace(/\d+/, n)); return c && c.region === reg && c.chapter > 0 && c.chapter <= CHAPTERS[reg] ? c : null; };
    c = of(n); while (c && c.leader < 0 && n > no) c = of(--n); // 有的章节没有守关对手，往前找
    state.far = { region: reg, at: c ? c.leader : LEADERS.filter(l => l[0] === reg).length };
  }
  rebuildBox(); syncBerries(s.buffs, s.items);
}
async function loadSave(tabId) {
  const [x] = await chrome.scripting.executeScript({ target: { tabId }, func: collectSave, args: [Object.keys(EVO_ITEMS)] }); return x?.result || null;
}
async function runInGame(btn) {
  const tabs = (await chrome.tabs.query({})).filter(t => HOSTS.test(t.url || ""));
  const tab = tabs.find(t => t.active) || tabs[0];
  if (!tab) {
    if (btn) warn(btn, el("b", { textContent: "没找到游戏页面" }), el("p", { textContent: "先打开游戏并进入存档，再点一次。" }), el("button", { textContent: "打开游戏", onclick: () => chrome.tabs.create({ url: "https://pokecatch-online.app/" }) }));
    else toast("没找到游戏页面，请先在 Edge 里打开游戏");
    return null;
  }
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: collectGame }), g = r.result;
    keepThumbs([...g.imgs, ...g.wild, ...g.offers.flatMap(o => [o.get, o.give]), ...g.species.map(o => o.get), ...(g.drawer?.offers || []).map(o => o.give)]);
    if (g.page.titled) return g; g.tab = tab.id;
    const s = await loadSave(tab.id); if (s) takeSave(g, s);
    if (g.wild.length) state.wildSeen = { title: g.title, list: g.wild.map(w => ({ id: baseId(w.id), pct: w.pct })).filter(w => byId.has(w.id)).filter((w, i, a) => a.findIndex(x => x.id === w.id) === i).sort((a, b) => b.pct - a.pct) }; // 速查用
    if (g.mood >= 0) { state.mood = { lv: g.mood, at: Date.now() }; drawMood(); }
    if (state.follow) applyChapter(g); // 手动选了别的对手时不改动
    if (g.saved) { backFromAfk(); freshAfk(); renderBox(); }
    save(); return g;
  } catch (e) { console.warn(e); if (btn) warn(btn, el("b", { textContent: "读取失败" }), el("p", { textContent: "刷新一下游戏页面，再点一次。" })); else toast("读取失败：刷新游戏页后再试"); return null; }
}
const lvOf = s => levelIn(s) ?? (+(s.match(/(\d{1,3})\D*$/) || [])[1] || null);

// ---------- 指引 ----------
const finish = k => { if (!state.done[k]) { state.done[k] = true; save(); } };
const needBox = why => el("div", { className: "need" }, el("span", { textContent: why }), el("button", { textContent: "读取游戏", onclick: () => $("#readChapter").click() }));
function goStep(tab, btn) { switchTab(tab); if (btn) $(btn).click(); }
let gameOpen = false;
async function checkGame() {
  const now = (await chrome.tabs.query({})).some(t => HOSTS.test(t.url || ""));
  if (now !== gameOpen) { gameOpen = now; renderGuide(); }
}
function renderGuide() {
  const boxN = Object.keys(state.box).length;
  const steps = [
    { ok: gameOpen, name: "打开游戏", did: "游戏已经打开", how: "在 Edge 里打开游戏并进入你的存档。小参谋可以一直开在旁边。", btn: "打开游戏", run: () => chrome.tabs.create({ url: "https://pokecatch-online.app/" }) },
    { ok: boxN > 0 && !!state.title && state.follow, name: "读取游戏", did: `正在打：${state.title}，有 ${boxN} 种宝可梦能用`, how: "游戏停在哪一页都行，点一下就好。你的宝可梦、队伍、背包、果子和打到哪了，一次全部读完。", btn: "读取游戏", run: async () => { await readHere(false); renderGuide(); } },
    { ok: state.done.rate, name: "给现在的队伍打分", did: "打过分了", how: "会告诉你能不能过这一章、先换谁。", btn: "给队伍打分", run: () => goStep("team", "#rate") },
    { ok: state.done.grow, name: "看看怎么变强", did: "算过了", how: "会告诉你换谁、喂谁、买什么最划算。", btn: "去变强页", run: () => goStep("grow") },
    { ok: state.done.trade, name: "看看哪些交换值得", did: "看过交换了", how: "在游戏里点“娱乐 → 交换”，再点下面。然后在游戏里点“你交出…”，挑一只你不心疼的，这里就会写出它能换到谁，从上往下越来越不推荐。", btn: "读取交换页", run: () => goStep("trade", "#readTrade") },
    { ok: state.done.berry, name: "离开前算一下多久回来", did: "算过了", how: "不玩的时候游戏会自己练级。点一下，算出多久后回来最合适，到点弹通知。果子快到期也会提醒。", btn: "去提醒页", run: () => goStep("berry") }
  ];
  const cur = steps.findIndex(x => !x.ok), n = steps.filter(x => x.ok).length;
  $("#steps").replaceChildren(...steps.map((x, i) => el("li", { className: x.ok ? "ok" : i === cur ? "cur" : "" },
    el("span", { className: "mark", textContent: x.ok ? "✓" : i + 1 }),
    el("div", {}, el("b", { textContent: x.name }),
      x.ok ? el("small", { textContent: x.did }) : i === cur ? [el("p", { textContent: x.how }), el("button", { className: "primary", textContent: x.btn, onclick: x.run })] : null),
    x.ok && i ? el("button", { className: "again", textContent: "再来一次", title: x.how, onclick: x.run }) : null)),
    n === steps.length ? el("li", { className: "end" }, el("span", { className: "mark", textContent: "★" }), el("div", {}, el("b", { textContent: "都会用了" }), el("small", { textContent: "平时直接点想看的那一页就行，每次计算前都会自动读最新的。只有交换要先停在游戏的交换页。" }))) : "");
}

$("#reset").onclick = async () => {
  if (!confirm("清空小参谋读过的所有内容？\n包括盒子、队伍、章节、交换列表、果子时间和图片。\n排序、通知这些设置会保留，游戏存档不受影响。")) return;
  state.berries.forEach(b => { b.end = 0; delete b.qty; });
  Object.assign(state, { mons: {}, leagueTop: null, mood: null, team: [], cap: null, follow: false, title: "", done: {}, region: "关都", leader: 0, items: {}, itemsAt: 0, found: [], far: null, money: null, budget: null, thrift: false, candy: "all", keepSix: false, afk: null, xpRate: 1, buddy: null }); drawGrowOpts(); scheduleAfk();
  rebuildBox(); tradeRows = []; pairs.clear(); asked.clear(); wantMe = null; pickRows = pickOf = null; setTradeView("all"); drawPick(); thumbs = {};
  await chrome.storage.local.remove("thumbs"); await save();
  $("#region").value = state.region; $("#custom").value = ""; $("#q").value = $("#give").value = $("#get").value = "";
  for (const id of ["#chapterOut", "#tradeOut"]) $(id).replaceChildren();
  $("#tradeBar").hidden = true;
  fillLeaders(); renderBox(); renderFoes(); renderGuide(); scrollTo(0, 0); toast("已清空，从第一步重新开始");
};

// ---------- 盒子 ----------
function renderBox() {
  const ids = Object.keys(state.box).map(Number).sort((a, b) => (state.box[b] || 0) - (state.box[a] || 0) || a - b), all = Object.values(state.mons), of = k => all.filter(m => m.lock === k);
  $("#boxCount").textContent = all.length ? `共 ${all.length} 只，能上场 ${of("").length} 只（${ids.length} 种）` : "";
  $("#boxNone").replaceChildren(ids.length ? "" : needBox("还不知道你有哪些宝可梦。"));
  const best = ids.map(id => byId.get(id)).sort((a, b) => longOf(b) - longOf(a)).filter((p, i, a) => a.findIndex(q => q.family === p.family) === i).slice(0, 8);
  $("#longBox").hidden = $("#boxAll").hidden = !ids.length;
  $("#longList").replaceChildren(list(best.map(p => item(p, p.name, state.box[p.id] ? `Lv.${state.box[p.id]}` : null, points(null, p), longNode(p), el("button", { textContent: "这是谁", onclick: () => showDex(p) })))));
  const chips = a => el("div", { className: "chips" }, a.map(([id, lv]) => el("button", { className: "chip", textContent: `${byId.get(id).name}${lv ? ` Lv.${lv}` : ""}`, onclick: () => showDex(byId.get(id)) })));
  const off = (k, t) => { const a = of(k); return a.length ? el("details", { className: "fold" }, el("summary", { textContent: `${t} ${a.length} 只` }), chips(a.sort((x, y) => y.lv - x.lv).map(m => [m.id, m.lv]))) : ""; };
  $("#boxList").replaceChildren(chips(ids.map(id => [id, state.box[id]])), off("region", "被地区锁定，现在不能上场的"), off("out", "在培育屋、地下通道或交换里的"));
}

// ---------- 配队 ----------
const REGIONS = [...new Set(LEADERS.map(l => l[0]))];
function fillLeaders() {
  const list = LEADERS.filter(l => l[0] === state.region);
  $("#leader").replaceChildren(...list.map((l, i) => el("option", { value: i, textContent: l[1] })));
  $("#leader").hidden = state.region === "自定义";
  $("#customWrap").hidden = state.region !== "自定义";
  if (state.leader >= list.length) state.leader = 0;
  if (list.length) $("#leader").value = state.leader;
}
function currentFoes() {
  if (state.region !== "自定义") {
    const l = LEADERS.filter(x => x[0] === state.region)[state.leader];
    return foesOf(l);
  }
  return $("#custom").value.split(/[，,、;；\n]+/).map(s => {
    const m = s.trim().match(/^(.*?)\s*(\d+)?$/);
    const p = lookup(m[1]);
    return p && { p, lv: Math.min(100, Math.max(1, +m[2] || 50)) };
  }).filter(Boolean);
}
function renderFoes() {
  renderCtx(); renderVerdict(); renderDex(); renderBox(); if (tradeRows.length) drawTrade(); drawPick();
  setTeamView("");
  $("#growOut").replaceChildren(); renderRes();
  $("#teamOut").replaceChildren(el("p", { className: "hint", textContent: "“给队伍打分”：这一章、打通本地区、长期培养三个分一起看，并建议换谁。“从盒子推荐”：从你有的宝可梦里挑最合适的六只。" }));
  $("#foes").replaceChildren(el("div", { className: "chips" }, currentFoes().map(f =>
    el("span", { className: "chip" }, `${f.p.name} ${f.lv} `, badges(f.p.types)))));
}
$("#region").append(...[...REGIONS, "自定义"].map(r => el("option", { textContent: r })));
$("#region").onchange = e => { state.follow = false; state.title = ""; $("#chapterOut").replaceChildren(); state.region = e.target.value; state.leader = 0; save(); fillLeaders(); renderFoes(); };
$("#leader").onchange = e => { state.follow = false; state.title = ""; $("#chapterOut").replaceChildren(); state.leader = +e.target.value; save(); renderFoes(); };
$("#custom").oninput = () => { state.follow = false; state.title = ""; renderFoes(); };

function setCustom(foes) {
  state.region = "自定义"; $("#region").value = "自定义"; fillLeaders();
  $("#custom").value = foes.map(f => `${f.p.name} ${f.lv}`).join("，"); renderFoes();
}
function applyChapter(g) {
  const out = $("#chapterOut"), c = parseChapter(g.title);
  const wild = [...g.wild].sort((a, b) => b.pct - a.pct).map(w => {
    const p = byId.get(baseId(w.id)), r = w.t.match(/(\d+)\s*[-–]\s*(\d+)/);
    return p && { p, lv: r ? +r[2] : levelIn(w.t) || 50 };
  }).filter(Boolean).filter((f, i, a) => a.findIndex(x => x.p === f.p) === i).slice(0, 6);
  const before = `${state.region}|${state.leader}|${$("#custom").value}`;
  let note = "";
  if (c) {
    if (c.leader >= 0) {
      const caps = (g.titleLv.match(/\d+/g) || []).map(Number).filter(n => n <= 100);
      Object.assign(state, { region: c.region, leader: c.leader, cap: caps.length ? { region: c.region, leader: c.leader, lv: Math.max(...caps) } : null });
      $("#region").value = c.region; fillLeaders();
    } else {
      note = "这一章没有固定的守关对手" + (wild.length ? "，先按这里的野生宝可梦算。" : "，请在下面选一个对手。");
      if (wild.length) setCustom(wild);
    }
  } else {
    const id = findNames(g.title)[0];
    if (!id) return false;
    setCustom([{ p: byId.get(id), lv: lvOf(g.titleLv) || 50 }]);
  }
  state.follow = true; state.title = g.title; save();
  if (before !== `${state.region}|${state.leader}|${$("#custom").value}`) renderFoes(); else renderCtx();
  out.replaceChildren(...[note && el("p", { textContent: note })].filter(Boolean));
  return true;
}
// 右上角“读取游戏”：全部更新一遍。游戏停在交换页的话，接着看交换
async function readHere(jump = true) {
  const g = await readPage("#readChapter"); if (!g) return;
  const got = applyChapter(g); staleGrow(); berrySig = ""; if (!$("#berry").hidden) { renderBerries(); renderAfk(); } if (!$("#dex").hidden) renderDex();
  if (jump && g.page.id === "trade") { switchTab("trade"); return $("#readTrade").click(); }
  toast(`${got ? "" : "没认出现在是哪一章，其他"}读好了：${g.saved.all} 只宝可梦，能上场 ${g.saved.ok} 只`);
}
$("#readChapter").onclick = () => readHere();
// 这一章要走的路：每段打谁、通过率多少，标出最难的一段
function roadBox(team, foes, note = "") {
  if (!foes.segs) return null;
  const rs = segRates(team, foes), low = Math.min(...rs.map(s => s.rate));
  const text = (s, k) => [s.wild && `${s.wild} 场野生`, s.men && `${s.men} 个训练家`, s.gym && `${s.gym} 个道馆训练家`, s.boss && foeName()].filter(Boolean).join(" → ");
  return el("div", { className: "road" }, el("b", { textContent: "这一章要走的路" }), el("small", { textContent: note + (rs.length > 1 ? "每段之间会回血，段内不回血" : "中间没有回血点，要一口气打完") }),
    el("ol", {}, rs.map((s, k) => el("li", { className: s.rate === low && low < 95 ? "hard" : "" }, el("span", {}, text(s, k), s.count ? el("small", { textContent: `，路上约 ${s.count} 只` }) : null), el("b", { className: toneOf(s.rate), textContent: `${s.rate}%` })))),
    low < 95 ? el("p", { className: "hint", textContent: (rs.length > 1 ? "标出来的是最难的一段。" : "") + "倒光了会从这一章开头重来，页面开着就会自动再试。" }) : null);
}
const foeName = () => state.region === "自定义" ? (state.title || "自定义对手") : LEADERS.filter(l => l[0] === state.region)[state.leader][1].replace(/^\d+ /, "");
function renderCtx() {
  const auto = state.follow && state.title;
  $("#ctxText").replaceChildren(el("b", { textContent: state.region === "自定义" ? foeName() : `${state.region} · ${foeName()}` }),
    el("small", { textContent: (auto ? `正在打：${state.title}` : "手动选的对手") + `，按 Lv.${currentFoes().length ? capFor(currentFoes()) : "?"} 算` }));
}

function reason(m, foes) {
  const good = foes.filter(f => m.p.types.some(t => eff(t, f.p.types) > 1)).map(f => f.p.name);
  const risk = foes.filter(f => f.p.types.some(t => eff(t, m.p.types) > 1)).map(f => f.p.name);
  const u = a => [...new Set(a)].join("、");
  return [good.length ? el("p", {}, el("span", { className: "good", textContent: "克制：" }), u(good)) : el("p", { textContent: "没有属性克制，靠自身数值" }),
    risk.length ? el("p", {}, el("span", { className: "bad", textContent: "要小心：" }), u(risk)) : null];
}
const capFor = foes => state.region === "自定义" ? Math.max(...foes.map(f => f.lv)) : capOf(leadersLeft()[0]);
// 我有哪些、现在几级：每种取等级最高、能用的那一只，队伍里的以队伍读到的为准。所有页面都从这里取
// unk：没读到等级。current：队伍，按位置
function myMons(cap) {
  const own = new Map(); for (const [id, lv] of Object.entries(state.box)) own.set(+id, { src: byId.get(+id), lv: lv || 1, xp: 0, unk: !lv });
  for (const m of Object.values(state.mons)) { const o = own.get(m.id); if (o && !m.lock && (m.lv || 0) >= o.lv) o.xp = m.xp || 0; }
  const current = state.team.map(m => { const lv = m.lv || state.box[m.id]; return { src: byId.get(m.id), lv: lv || cap, xp: m.xp || 0, unk: !lv }; });
  for (const id of new Set(state.team.map(m => m.id))) own.set(id, current.filter(m => m.src.id === id).reduce((a, b) => b.lv > a.lv ? b : a));
  for (const m of [...own.values(), ...current]) if (m.lv >= cap) m.xp = 0;
  return { own, current, mine: oneEach([...own.values()], cap, new Set(state.team.map(m => m.id))) };
}
const nowOf = (m, cap) => ({ p: m.src, src: m.src, lv: m.unk ? cap : m.lv }), fullOf = (m, cap) => atFull(m.src, m.unk ? cap : m.lv, cap);
const genNow = () => Math.max(1, REGIONS.indexOf(state.region) + 1 || 6);
// 一行一只，点开看细节
const item = (p, title, sub, num, ...more) => el("details", { className: "item" },
  el("summary", {}, pic(p), el("span", { className: "main" }, el("b", { textContent: title }), " ", badges(p.types), sub && el("small", {}, sub)), num),
  el("div", { className: "more" }, more));
const numBox = (n, label) => el("span", { className: `num ${toneOf(n)}` }, String(n), el("small", { textContent: label }));
const points = (n, p) => [n === null ? null : numBox(n, "本章"), localOf(p) === null ? null : numBox(localOf(p), state.region), numBox(longOf(p), "长期")];
const list = kids => el("div", { className: "list" }, kids);
const summaryCard = (rate, now, cap, text) => el("div", { className: "score" }, el("span", { className: `grade ${toneOf(rate)}`, textContent: grade(rate) }),
  el("div", {}, el("b", { className: toneOf(rate), textContent: `通关率约 ${rate}%` }), el("small", { textContent: `　练到 Lv.${cap}` }),
    el("p", {}, now === null ? "" : `现在的等级约 ${now}%。`, text)));
// 模拟都假设开着“自动切换”；存档里写着关了的话提醒一句
const autoNote = () => state.autoOff ? el("div", { className: "note" }, el("p", { textContent: "你在游戏里关了“自动切换”，实际会比这里算的难。打开它，会自动派克制对手的上场。" })) : null;
const aboutScore = () => el("details", { className: "fold" }, el("summary", { textContent: "分数怎么来的" }),
  el("p", { className: "hint", textContent: "模拟把这一章从头走到尾 2000 次得出，路上的对手也算。“本章”分看单只对这组对手的表现，满分 100。写着地区名的那一列，算的是这个地区从当前章节起还没打的守关战。“长期”分算的是六个地区全部 100 场守关战。这两个分都是后期的仗占比更大，88 就是超过 88% 的最终形态；没进化的按最终能养成的样子算。血量、伤害、馆主加成和自动派人都照游戏的公式，招式用同属性的平均强度。没算地区锁定、异色加成、Mega、异常状态和路上的消耗。" }));
const wishFold = (foes, cap, open) => {
  const wish = wishlist(new Set([...known(), ...state.team.map(m => m.id)]), foes, cap, genNow());
  return wish.length ? el("details", { className: "fold", open }, el("summary", { textContent: "你还没有、值得抓或换的" }),
    list(wish.map(({ p }) => item(p, p.name, haveTag(p), points(memberScore({ p, lv: cap }, foes).score, p), reason({ p }, foes), longNode(p), el("button", { textContent: "这是谁", onclick: () => showDex(p) })))),
    el("p", { className: "hint", textContent: "不一定在当前章节就能抓到。" })) : null;
};
// 当前显示的是哪种结果：打分还是推荐
let teamMode = "";
function setTeamView(v) {
  teamMode = v; $("#rate").classList.toggle("primary", v !== "go"); $("#go").classList.toggle("primary", v === "go"); placeBy();
}
// “看重”和计算设置两页共用一份，切到哪页就挪到哪页
function placeBy() {
  const grow = !$("#grow").hidden; $(grow ? "#growBy" : "#teamBy").append($("#by")); $(grow ? "#growSet" : "#teamSet").append($("#calcSet"));
  $("#by").hidden = !grow && !teamMode; $("#sameWrap").hidden = grow;
  $("#goRegion").hidden = state.region === "自定义"; $("#goRegion span").textContent = `打通${state.region}`;
  $(`#goBy [value=${goByNow()}]`).checked = true;
  $("#goByHint").textContent = {
    now: "只看眼前这一章，挑通关率最高的六只，不管以后用不用得上。",
    region: `把${state.region}从这一章起剩下的 ${leadersLeft().length} 场都算上，挑全程最稳的六只。差别不大时，优先留以后用得上的。`,
    mix: "先保证这一章能过，再尽量换成以后也用得上的。通关率最多比最强阵容低 10%。",
    long: "不管这一章，按全部六个地区挑最值得一直养的六只。"
  }[goByNow()];
}
// 自定义对手没有地区可言，选了“打通地区”也先按过这一章算
const goByNow = () => state.goBy === "region" && state.region === "自定义" ? "now" : state.goBy;
$("#slowBy").onchange = e => { state.slow = e.target.value === "1"; setSim(state.slow); save(); if (!$("#grow").hidden) regrow(); else if (teamMode) $(teamMode === "go" ? "#go" : "#rate").click(); };
// 后台帮手：几份互不相干的模拟分给几个核心同时算，最多用一半核心，不和游戏抢。用不了就返回 null，由页面自己算
let crew = [], crewOff = false; const CREW_MAX = Math.min(6, Math.floor((navigator.hardwareConcurrency || 2) / 2));
function helpers(jobs, tick = () => {}) {
  if (crewOff || CREW_MAX < 2 || jobs.length < 2) return Promise.resolve(null);
  return new Promise(ok => {
    const out = Array(jobs.length).fill(null), team = crew.splice(0, Math.min(CREW_MAX, jobs.length)); let next = 0, done = 0, over = false;
    const end = () => { if (over) return; over = true; crew.push(...team.filter(w => w.live)); clearTimeout(helpers.idle); helpers.idle = setTimeout(() => { crew.splice(0).forEach(w => w.terminate()); }, 120000); ok(out); }; // 两分钟没活就让它们散了
    const give = w => { if (next < jobs.length) { const id = next++; w.id = id; w.postMessage({ id, job: jobs[id] }); } };
    const lost = w => { w.live = false; w.terminate(); done++; if (!team.some(x => x.live)) { crewOff = true; end(); } else if (done >= jobs.length) end(); };
    while (team.length < Math.min(CREW_MAX, jobs.length)) { try { const w = new Worker("worker.js"); w.live = true; team.push(w); } catch { crewOff = true; break; } }
    if (!team.length) return ok(null);
    for (const w of team) { w.onerror = () => lost(w); w.onmessage = ({ data }) => { out[data.id] = data.out; done++; tick(done); if (done >= jobs.length) end(); else give(w); }; give(w); }
  });
}
// 先把“模拟中”画出来，再开始算
function simulating(out, what, run) {
  const small = el("small", { textContent: what + (state.slow ? "。选了“更准”，会久一些，请等一下" : "") });
  out.replaceChildren(el("div", { className: "sim", role: "status" }, el("i"), el("span", {}, el("b", { textContent: "模拟中…" }), small)));
  const me = out.firstChild, t = Date.now(); let left = 8; // 最多交出去几轮
  const go = async () => {
    if (out.firstChild !== me) return;
    try { drain.ask = left-- > 0 && !crewOff && CREW_MAX >= 2; try { run(); } finally { drain.ask = false; } }
    catch (e) {
      if (e?.jobs) { const got = await helpers(e.jobs, n => { small.textContent = `联盟打很多遍（${n}/${e.jobs.length}）`; }); if (got) e.jobs.forEach((j, k) => got[k] && jobDone.set(jobKey(j), got[k])); else left = 0; return go(); }
      console.warn(e); simulating.err = String(e.stack || e); return out.replaceChildren(el("div", { className: "note" }, el("p", { textContent: "这次没算出来，再点一次试试。一直这样的话，告诉作者。" })));
    }
    simulating.ms = Date.now() - t; const f = out.lastElementChild; if (f && simulating.ms > 1500) out.append(el("p", { className: "hint", textContent: `这次算了 ${(simulating.ms / 1000).toFixed(1)} 秒（${state.slow ? "慢一点，更准" : "快一点"}，可在“计算设置”里换）。` }));
  };
  requestAnimationFrame(() => setTimeout(go, 0));
}
$("#go").onclick = async () => {
  if (!currentFoes().length) return toast("先选要打的对手");
  await freshen();
  setTeamView("go");
  simulating($("#teamOut"), state.goBy === "region" ? "把剩下的每一场都打几百遍，大约几秒" : "每种搭配打几百遍", goNow);
};
// 按“看重什么”从盒子里挑六只。“给队伍打分”的换人建议和“从盒子推荐”都用它，答案一样
function chooseSix(by, foes, cap) {
  const opt = { oneLegend: $("#oneLegend").checked, current: state.team.map(m => m.id) }, useCap = $("#sameLv").checked, { mine: kept } = myMons(cap), poolAt = c => kept.map(m => c ? fullOf(m, cap) : nowOf(m, cap));
  if (by === "region") return { team: conquerTeam(poolAt(true), leadersLeft(), localOf, longOf, opt), far: false };
  if (by === "long") return { team: longTeam(poolAt(true), longOf, opt), far: false };
  const build = c => by === "mix" ? balancedTeam(poolAt(c), foes, longOf, opt) : recommend(poolAt(c), foes, opt);
  let r = build(useCap || by === "mix"), far = false; // 边过边养是为了往后，按练满来比
  if (!useCap && by === "now" && r.rate < 25) { far = true; r = build(true); } // 等级差太多时，改挑练满后最强的
  return { team: r.team, far, live: by === "now" && !useCap && !far }; // live：按现在的等级挑的，换人也按现在的等级比
}
const goNow = () => {
  const foes = currentFoes(), out = $("#teamOut");
  const cap = capFor(foes), ids = Object.keys(state.box).map(Number), useCap = $("#sameLv").checked;
  if (!ids.length) return out.replaceChildren(...[needBox("推荐要从你有的宝可梦里挑，先去读取一下。"), wishFold(foes, cap, true)].filter(Boolean));
  const unknown = ids.filter(id => !state.box[id]).length;
  const { own, current } = myMons(cap), by = goByNow(), scoreOf = by === "region" ? localOf : longOf, r = chooseSix(by, foes, cap), far = r.far;
  goNow.last = r.team.map(m => m.src.id);
  const top = r.team.map(m => fullOf(own.get(m.src.id), cap)), now = r.team.map(m => nowOf(own.get(m.src.id), cap));
  const srcs = r.team.map(m => m.src), left = state.region === "自定义" ? [] : leadersLeft();
  const why = whyEach(top, srcs, foes, by === "region" ? left : by === "long" || by === "mix" ? LEADERS : []);
  const cur = state.team.map(m => m.id), used = srcs.map(p => p.id);
  const down = cur.filter(id => !used.includes(id)).map(id => byId.get(id).name), up = used.filter(id => !cur.includes(id)).map(id => byId.get(id).name);
  const diff = !cur.length ? "" : !up.length ? "和你现在的队伍一样，不用换人。" : `和现在比：换上 ${up.join("、")}` + (down.length ? `，换下 ${down.join("、")}。` : "。");
  // 整队的理由：用这种挑法看重的那个数，和现在的队伍比
  const rate = winRate(top, foes), curSrc = cur.map(id => byId.get(id)), curTop = current.map(m => fullOf(m, cap)), curRate = cur.length ? winRate(curTop, foes) : null;
  const avg = (a, f) => Math.round(a.reduce((x, p) => x + f(p), 0) / a.length), from = (a, b, u) => a === null || !up.length ? `${b}${u}` : `${a}${u} → ${b}${u}`;
  const reasons = [];
  if (by === "region") {
    const t = tour(srcs, left), c = cur.length && up.length ? tour(curSrc, left) : null, hard = t.reduce((a, b) => b.rate < a.rate ? b : a), mean = x => avg(x, y => y.rate);
    reasons.push(`${state.region}剩下 ${left.length} 场平均通关率 ${from(c && mean(c), mean(t), "%")}。`, hard.rate >= 95 ? "每一场都很稳。" : `最难的是${hard.name}，约 ${hard.rate}%。`);
  } else {
    if (by === "now" && !useCap && !far) {
      reasons.push(`按现在的等级，这一章通关率 ${from(cur.length ? winRate(current.map(m => nowOf(m, cap)), foes) : null, winRate(now, foes), "%")}。`);
    } else if (by !== "long") reasons.push(`这一章通关率 ${from(curRate, rate, "%")}（都练到 Lv.${cap}）。`);
    if (by !== "now") reasons.push(`平均长期 ${from(cur.length ? avg(curSrc, longOf) : null, avg(srcs, longOf), " 分")}。`);
    if (by === "long" && rate < 75) reasons.push(`这一章只有约 ${rate}%，先过关的话选“过这一章”。`);
  }
  const hit = new Set(why.flatMap(w => w.best)), open = [...new Set(foes.map(f => f.p.name))].filter(n => !hit.has(n));
  reasons.push(open.length ? `没有谁特别擅长对付${open.join("、")}，要靠几只接力。` : "对手每一只都有擅长对付它的。");
  const names = a => [...new Set(a)], few = (a, n = 3) => a.slice(0, n).join("、") + (a.length > n ? ` 等 ${a.length} 个` : "");
  const whyText = (w, p) => {
    const t = [], lt = names(w.later);
    if (w.best.length) t.push(`队里最会打${few(names(w.best))}`);
    if (w.drop >= 8) t.push("这一章特别靠它");
    if (lt.length) t.push(`${by === "region" ? "往后" : "长远看，"}打${few(lt, 2)}靠它`);
    if (by !== "now" && t.length < 2 && longOf(p) >= 75) t.push(`长期 ${longOf(p)}，值得养`);
    if (!t.length) t.push(w.beats === foes.length ? "对谁都占优" : w.beats ? `对 ${w.beats} 只对手占优` : "补位用，不占优");
    return t.slice(0, 2).join("；") + "。";
  };
  out.replaceChildren(...[
    el("h2", { textContent: "从盒子里挑出的推荐阵容" }),
    by !== "now" || useCap || far ? el("p", { className: "hint", textContent: `这是目标：假设每只都练到 Lv.${cap}，不管要花多少糖果。手上的东西现在够换谁，看“变强”页。` }) : null, diff && !up.length ? el("p", { textContent: diff }) : null,
    summaryCard(rate, winRate(now, foes), cap, far ? "等级还差得多，照这套练级。" : "游戏会自动派最合适的上场，站位不用管。"),
    cur.length && up.length ? el("div", {}, el("h2", { textContent: `换人，共 ${up.length} 只` }), swapList(r.live ? current.map(m => nowOf(m, cap)) : curTop, r.live ? now : top, foes, secondFor(by))) : null,
    el("div", { className: "why" }, el("b", { textContent: "为什么这么挑" }), el("ul", {}, reasons.map(t => el("li", { textContent: t })))),
    unknown ? el("p", { className: "hint", textContent: `有 ${unknown} 只没读到等级，按 Lv.${cap} 算，会偏乐观。` }) : null,
    list(now.map((m, i) => item(m.p, m.p.name, [cur.length && !cur.includes(m.p.id) ? el("span", { className: "tag have-yes", textContent: "换上" }) : null, " ", `现在 Lv.${m.lv}` + (m.lv < cap ? `，还要练 ${cap - m.lv} 级` : "") + (top[i].p !== m.p ? `，会进化成${top[i].p.name}。${needTag(m.p, top[i].p)}` : ""), el("span", { className: "because", textContent: whyText(why[i], srcs[i]) })], points(memberScore(top[i], foes).score, m.p), reason(top[i], foes), longNode(m.p)))),
    wishFold(foes, cap, false), aboutScore()
  ].filter(Boolean));
};

// ---------- 现在怎么变强：换人、进化、喂糖果、买东西 ----------
const nameOf = k => k === RARE ? "神奇糖果" : CANDY[k]?.name || EVO_ITEMS[k]?.[0] || k, yen = n => n.toLocaleString("en-US");
const badgesNow = () => state.region === "自定义" ? 3 : LEADERS.filter(l => l[0] === state.region).slice(0, Math.max(state.leader, farLeader())).filter(l => /^\d/.test(l[1])).length;
// 商店能买什么不用去看：糖果按徽章数开卖，50 万的进化道具要先在冒险里找到过第一个，这两样存档里都有
const shopNow = () => state.itemsAt ? { open: Object.fromEntries(Object.keys(EVO_ITEMS).filter(evoOnce).map(k => [k, state.found.includes(k)])) } : null;
function renderRes() {
  const cash = state.budget ?? state.money, has = [...Object.keys(CANDY), RARE, ...Object.keys(EVO_ITEMS)].filter(k => state.items[k] > 0), sold = Object.keys(CANDY).filter(k => CANDY[k].badges <= badgesNow()), evo = state.found.filter(k => EVO_ITEMS[k]?.[1]);
  $("#resSum").replaceChildren(el("b", { textContent: "能用的资源" }), el("small", { textContent: !state.itemsAt ? "还没读取" : `金币 ${yen(cash ?? 0)}${state.budget === null ? "" : "（自己定的预算）"}，${has.length ? has.slice(0, 3).map(k => `${nameOf(k)}×${state.items[k]}`).join("、") + (has.length > 3 ? ` 等 ${has.length} 样` : "") : "背包里没有糖果和进化道具"}` }));
  const line = (k, v) => el("p", {}, el("b", { textContent: k + "：" }), v);
  $("#res").replaceChildren(
    state.itemsAt ? line("背包", has.length ? has.map(k => `${nameOf(k)}×${state.items[k]}`).join("、") : "没有糖果和进化道具") : "",
    state.itemsAt ? line("商店能买", `${sold.map(k => `${nameOf(k)}（${yen(CANDY[k].price)}）`).join("、")}${evo.length ? `；找到过所以开卖的进化道具：${evo.map(nameOf).join("、")}` : ""}`) : "",
    el("div", { className: "resgrid" }, el("label", {}, el("span", { textContent: "最多花多少金币" }), el("input", { type: "number", min: 0, value: state.budget ?? "", placeholder: state.money === null ? "全部" : `全部 ${yen(state.money)}`, ariaLabel: "金币预算", onchange: e => { state.budget = e.target.value === "" ? null : Math.max(0, Math.round(+e.target.value || 0)); save(); renderRes(); staleGrow(); } }))),
    el("fieldset", { className: "seg" }, el("legend", { textContent: "花法" }), [[false, "全部用上"], [true, "够过关就停"]].map(([v, t]) => el("label", {}, el("input", { type: "radio", name: "thrift", checked: !!state.thrift === v, onchange: () => { state.thrift = v; save(); regrow(); } }), el("span", { textContent: t })))));
}
// 换不换、用不用糖果：放在最上面，改了马上重算
const drawGrowOpts = () => { $(`#growSwap [value="${state.keepSix ? 0 : 1}"]`).checked = true; $(`#growCandy [value="${state.candy}"]`).checked = true; };
$("#growSwap").onchange = e => { state.keepSix = e.target.value === "0"; save(); regrow(); };
$("#growCandy").onchange = e => { state.candy = e.target.value; save(); regrow(); };
// 资源变了：旧结果留着看，但说清楚已经过时，等你自己点重算
function staleGrow() {
  renderRes(); if (!$("#growOut h2") || $("#growOut .stale")) return;
  $("#growOut").prepend(el("div", { className: "note stale" }, el("p", { textContent: "资源或设置有变化，下面是之前算的。点“算怎么变强”重新算。" })));
}
// 换选项：已经有结果就直接重算，没有就等你点
const regrow = () => $("#growOut h2") ? $("#boost").click() : renderRes();
// 每次计算前先读最新的；游戏没开就用上次的。返回这次有没有读到
async function freshen() {
  if (!(await chrome.tabs.query({})).some(t => HOSTS.test(t.url || ""))) return false;
  const g = await runInGame(); return !!g?.saved;
}
const STALE = "没连上游戏，用的是上次读到的。想要最准，先打开游戏再点一次。";
$("#boost").onclick = async () => {
  if (!currentFoes().length) return toast("先选要打的对手");
  boostNow.fresh = await freshen(); renderRes();
  if (!Object.keys(state.box).length) return $("#growOut").replaceChildren(needBox("要先知道你有哪些宝可梦，才能算怎么变强。"));
  simulating($("#growOut"), "试各种换人、进化和喂糖果的组合，大约几秒", boostNow);
};
// 谁换谁。before：现在的通关率；second：看重的另一个数 {label, unit, of(队伍)}
function swapList(from, to, foes, second, max = 9) {
  const rateOf = t => winRate(t.map(m => ({ p: m.p, lv: m.lv })), foes), before = rateOf(from);
  const rows = pairSwaps(from, to, t => rateOf(t) + (second ? second.of(t) : 0)).map(x => ({ ...x, rate: rateOf(x.team), more: second && Math.round(second.of(x.team)) }));
  rows.forEach((x, i) => { x.wait = i < rows.length - 1 && x.rate < Math.min(before, 95) - 3; }); // 只换到这里会变弱
  let n = Math.min(max, rows.length); while (n < rows.length && rows[n - 1].wait) n++; // 要成对换的不拆开
  return [rows.length > 1 ? el("p", { className: "hint", textContent: "从上往下作用越来越小，不想全换就只换前几个。" }) : null,
    list(rows.slice(0, n).map(x => el("div", { className: "item plain" }, x.out && pic(x.out.p), x.out && el("span", { className: "arrow", textContent: "→" }), pic(x.in.p),
      el("span", { className: "main" }, el("b", { textContent: x.out ? `${x.out.src.name} 换成 ${x.in.src.name}` : `空位加上 ${x.in.src.name}` }), x.in.p !== x.in.src && el("span", { className: "tag", textContent: `养成${x.in.p.name}` }), longOf(x.in.src) < 50 && el("span", { className: "tag have-lock", textContent: "只当过渡，别花糖果养" }),
        el("small", { textContent: x.wait ? "要和下一个一起换，只换到这里会变弱" : `换到这里：这一章 ${x.rate}%` + (second ? `，${second.label} ${x.more}${second.unit}` : "") }), needTag(x.in.src, x.in.p) && el("small", { textContent: needTag(x.in.src, x.in.p) })))))].filter(Boolean);
}
const secondFor = by => by === "region" ? { label: `${state.region}剩下的平均`, unit: "%", of: t => { const r = tour(t.map(m => m.p), leadersLeft()).map(x => x.rate); return r.reduce((a, b) => a + b, 0) / r.length; } }
  : by === "long" || by === "mix" ? { label: "平均长期", unit: " 分", of: t => t.reduce((a, m) => a + longOf(m.src), 0) / t.length } : null;
// 联盟里拿哪一个当目标：从正在打的往后，第一个还没有九成把握的
function leagueAim({ list: ls, at }) {
  const t = myMons(capFor(currentFoes())).current.map(m => ({ p: m.src, lv: m.lv })), k = ls.findIndex((l, i) => i >= at && winRate(t, foesOf(l), SIM.mid) < Math.min(90, +state.afkGoal || 90));
  return foesOf(ls[k < 0 ? ls.length - 1 : k]);
}
function boostNow() {
  const lg = leagueAt(), cap = capFor(currentFoes()), foes = lg ? leagueAim(lg) : currentFoes(), out = $("#growOut"), by = goByNow(), opt = { oneLegend: $("#oneLegend").checked, current: state.team.map(m => m.id) };
  const { own, current: cur, mine } = myMons(cap), known1 = mine.filter(m => !m.unk), back = t => t.map(m => own.get(m.src.id));
  const pool = up => known1.map(m => { const lv = Math.max(m.lv, Math.min(cap, m.lv + up)); return { p: stageAt(m.src, lv), src: m.src, lv }; }), all99 = mine.map(m => fullOf(m, cap));
  const candy = state.candy || "all", keep6 = state.keepSix && cur.length > 0; // 不换：只在现在这几只里想办法
  const aimTeam = keep6 ? [] : by === "region" ? conquerTeam(all99, leadersLeft(), localOf, longOf, opt) : by === "long" ? longTeam(all99, longOf, opt) : by === "mix" ? balancedTeam(all99, foes, longOf, opt).team : [];
  const teams = [...(aimTeam.length ? [aimTeam] : []),
    ...(keep6 ? [] : [0, 2, 5, 10, 99].map(k => recommend(pool(k), foes, opt)?.team || []))];
  // 目标阵容：和“队伍”页“从盒子推荐”是同一套（都假设练满）。等级不够时先只换几只，剩下的以后再换
  const target = back(aimTeam), prize = by === "region" ? localOf : longOf, some = cur.length && !keep6 ? [target, ...(by === "mix" ? [back(longTeam(all99, longOf, opt))] : [])].flatMap(t => partSwaps(cur, t.filter(m => !m.unk || cur.includes(m)), prize, opt.oneLegend)) : [];
  // 看重的目标，都折成 0–100
  const tourOf = ms => { const t = tour(ms.map(m => m.p || m.src), leadersLeft()).map(x => x.rate); return { avg: Math.round(t.reduce((a, b) => a + b, 0) / t.length), min: Math.min(...t) }; }, longAvg = ms => ms.reduce((a, m) => a + longOf(m.src), 0) / ms.length;
  const aim = { current: cur, ...(by === "region" ? { now: 0.5, goal: ps => { const t = tourOf(ps); return 0.7 * t.avg + 0.3 * t.min; } } : by === "long" ? { now: 0.3, goal: longAvg } : by === "mix" ? { now: 1, goal: ps => 0.5 * longAvg(ps) } : {}) };
  const money = state.budget ?? state.money ?? 0, res = { items: candy === "all" ? state.items : { ...state.items, [RARE]: 0, ...(candy === "none" ? Object.fromEntries(Object.keys(CANDY).map(k => [k, 0])) : {}) }, money, badges: candy === "none" ? -1 : badgesNow(), regions: REGIONS.slice(0, genNow()), shop: shopNow(), max: !state.thrift, ahead: state.region === "自定义" ? [] : leadersLeft().slice(1, 4).flatMap(foesOf) };
  let r = boostPlan([...teams.map(back).filter(t => t.every(m => !m.unk)), ...some], foes, cap, res, aim), enough = null;
  const same = () => ({ ...aim, current: r.same ? cur : [] });
  if (!state.thrift) { const x = boostPlan([r.start], foes, cap, { ...res, max: false }, same()); if (x.rate >= Math.min(97, r.rate - 2)) enough = x; } // 只为过这一章要花多少
  else if (r.spent > 0) for (const f of [0, 0.25, 0.5, 0.75]) { const x = boostPlan([r.start], foes, cap, { ...res, money: Math.round(r.spent * f) }, same()); if (x.rate >= r.rate - 2) { r = x; break; } }
  const lvNow = a => a.map(m => ({ p: m.src, lv: m.lv })), before = cur.length ? winRate(lvNow(cur), foes) : null;
  const free = winRate(r.start.map(m => ({ p: stageAt(m.src, m.lv), lv: m.lv })), foes);
  const used = r.start.map(m => m.src.id), up = r.start.filter(m => cur.length && !opt.current.includes(m.src.id)).map(m => m.src.name);
  const evoNow = r.start.filter(m => stageAt(m.src, m.lv) !== m.src), fed = r.team.filter(m => Object.keys(m.use).length), left = r.team.filter(m => m.lv < cap);
  const pct = m => m.xp >= 1 && m.lv < cap ? `（经验 ${Math.round(m.xp)}%）` : "";
  const names = o => Object.entries(o).filter(x => x[1]).map(([k, n]) => `${nameOf(k)}×${n}`).join("、"), row = (p, title, text, num) => el("div", { className: "item plain" }, pic(p), el("span", { className: "main" }, el("b", { textContent: title }), el("small", { textContent: text })), num);
  boostNow.last = { r, res, cap, target: target.map(m => m.src.id) }; const old = m => r.start[r.team.indexOf(m)]; // 同一种带了两只也不会认错
  const steps = [], tips = []; let no = 0; const step = (t, ...k) => steps.push(el("h2", { textContent: `${++no}. ${t}` }), ...k.filter(Boolean));
  if (up.length) step(`换人，共 ${up.length} 只`, ...swapList(cur.map(m => ({ src: m.src, p: m.src, lv: m.lv })), r.team, foes, secondFor(by)), fed.length ? el("p", { className: "hint", textContent: "上面的数字已经算上了下面的进化和喂糖果。" }) : null);
  if (evoNow.length) step("先进化，不花东西", list(evoNow.map(m => row(stageAt(m.src, m.lv), `${m.src.name} → ${stageAt(m.src, m.lv).name}`, `Lv.${m.lv} 已经够了${evoNeeds(m.src, stageAt(m.src, m.lv)) ? "。" + evoNeeds(m.src, stageAt(m.src, m.lv)) : ""}`))));
  if (Object.keys(r.buy).length) step(`去商店买，共 ${yen(r.spent)} 金币`, el("p", { textContent: `${names(r.buy)}。` }));
  if (fed.length) step("这样喂", list(fed.map(m => { const s0 = old(m), p0 = stageAt(m.src, s0.lv);
    return row(m.p, `${p0.name} Lv.${s0.lv} → ${m.p !== p0 ? m.p.name + " " : ""}Lv.${m.lv}`, `${pct(s0)}${m.use[RARE] && m.mid > s0.lv ? `先喂 ${names({ ...m.use, [RARE]: 0 })} 到 Lv.${m.mid}，再用神奇糖果×${m.use[RARE]}` : names(m.use)}${m.p !== p0 && !m.evo.length ? `，途中会进化${evoNeeds(p0, m.p) ? "。" + evoNeeds(p0, m.p) : ""}` : ""}`); })));
  const pin = state.berries.find(b => b.key === "pinap-berry");
  const maxed = left.length ? winRate(r.team.map(m => atFull(m.p, m.lv, cap)), foes) : r.rate, maxNow = cur.length ? winRate(cur.map(m => fullOf(m, cap)), foes) : null;
  // 不换的时候也说一句换了会怎样：都按练满比
  let swapSay = null;
  if (keep6 && Object.keys(state.box).length) {
    const best = recommend(all99, foes, opt), rate = best ? winRate(best.team, foes) : 0, ins = best ? best.team.filter(m => !cur.some(c => c.src === m.src)) : [], win = rate - Math.max(maxed, maxNow ?? 0);
    swapSay = el("p", { id: "swapSay", className: "note" }, ins.length && win >= 3 ? [`要是愿意换，练满后约能到 `, el("b", { textContent: `${rate}%` }), `：换上${ins.map(m => m.src.name).join("、")}。想看怎么换，上面选“可以换”。`] : "这一章换人也不会更好，用现在的六只就行。");
  }
  if (left.length) step(r.rate >= 95 ? "打怪练级（可以不练）" : "剩下的靠打怪练", el("p", { textContent: r.rate >= 95 ? `上面的 ${r.rate}% 没算这一步，不练也能过这一章。想练满的话：` : `上面的 ${r.rate}% 没算这一步。全部练到上限 Lv.${cap}，大约能到 ${Math.max(maxed, r.rate)}%。` }), el("p", { textContent: `${left.map(m => `${m.p.name}还差 ${cap - m.lv} 级`).join("，")}。练之前先吃经验果子（凰梨果）${pin?.qty != null ? `，你有 ${pin.qty} 个` : ""}：战斗经验 +25%，对糖果没用。` }));
  // 目标里还没换上的：写清楚替谁、差几级、要多少金币
  const later = target.filter(m => !r.team.some(x => x.src === m.src)); // 下面设伙伴也要用
  if (later.length && cur.length) {
    const all = winRate(target.map(m => ({ p: stageAt(m.src, m.lv), lv: m.lv })), foes), goalName = by === "region" ? `打通${state.region}` : "长期培养";
    const cost = m => { if (m.unk) return 0; let need = 0; for (let l = m.lv; l < cap; l++) need += xpNeed(l); return need ? fundXp(Math.ceil(need), {}, Infinity, badgesNow()).pay : 0; };
    step(`以后再换上，共 ${later.length} 只`,
      el("p", { textContent: `这几只更适合${goalName}，但现在换不划算：${all < r.rate - 3 ? `目标阵容按现在的等级马上去打，这一章只有 ${all}%。` : ""}${later.reduce((a, m) => a + cost(m), 0) > money ? "手上的金币也不够把它们都练起来。" : ""}先用上面的队伍过关，有空再练，练好了再换。` }),
      list(swapSome(r.team, target, later, prize).pairs.map(([o, m]) => row(m.src, m.src.name + (m.unk ? "" : ` Lv.${m.lv}`), `${o ? `以后替下${o.p.name}。` : ""}${m.unk ? "没读到等级" : m.lv < cap ? `到 Lv.${cap} 还差 ${cap - m.lv} 级，全靠买糖果约 ${yen(cost(m))} 金币` : "等级已经够了"}`))));
    if (!up.length) tips.push("这次不用换人，先把现在的六只练强。更适合以后的，列在最下面“以后再换上”。");
  }
  let lgTime = null;
  // 设谁当伙伴：还过不了就选能最快过关的；已经够了就给以后要换上的那只（不上场也能练）
  if (state.region !== "自定义") {
    const team = r.team.map(m => ({ src: m.p, lv: m.lv, xp: m.xp ? m.xp / xpNeed(m.lv) * 100 : 0 })), wait = later.filter(m => !m.unk && m.lv < cap), want = state.afkGoal === "full" ? 101 : +state.afkGoal;
    const mine = r.team.find(m => m.src.id === state.buddy), mineId = mine ? mine.p.id : state.buddy; // 刚进化的也认得是同一只
    let who = null, text = "", keep = false;
    if (lg) {
      const g = leagueNow(team, mineId), was = cur.length ? leagueNow(cur.map(m => ({ src: m.src, lv: m.lv, xp: m.xp }))).now.ms : null, go = g.move || g.now, say = ms => ms === null ? "—" : ms < Infinity ? `约 ${spanOf(ms)}` : "48 小时也打不完", best = g.move ? g.move.ms : g.now.ms;
      const aw = awayNow(team, g.now.buddy), aw0 = cur.length ? awayNow(cur.map(m => ({ src: m.src, lv: m.lv, xp: m.xp }))) : null, hard = x => x.steps.some(s => !s.ok), tot = x => hard(x) ? "光练级过不了全部" : `约 ${spanOf(x.total)}`;
      lgTime = el("div", { className: "note" }, el("p", {}, "一直开着，打完整个联盟：", el("b", { textContent: was !== null && was !== g.now.ms ? `${say(was)} → ${say(g.now.ms)}` : say(g.now.ms) }), "。"), el("p", {}, `切走挂，${GOAL_TEXT[state.afkGoal]}再回来打，一共要挂：`, el("b", { textContent: aw0 && tot(aw0) !== tot(aw) ? `${tot(aw0)} → ${tot(aw)}` : tot(aw) }), "。和“提醒”页是同一个算法。"), g.now.ms < aw.total ? el("p", { textContent: OPEN_WHY }) : null);
      if (best < Infinity && go.buddy) {
        keep = !g.move; const m = team.find(x => x.src.id === go.buddy); who = { src: m.src, lv: m.lv };
        text = keep ? `现在就是它，接着用。${g.swap ? `一直不换约 ${spanOf(g.now.ms)}打完联盟，按时换约 ${spanOf(g.swap.ms)}：约 ${spanOf(g.swap.swapAt)}后它练到上限，换成${byId.get(g.swap.to).name}。` : `约 ${spanOf(g.now.ms)}打完联盟。`}` : `打完联盟：${g.move.saves ? `约 ${spanOf(g.move.base)} → ${spanOf(g.move.ms)}` : `约 ${spanOf(g.move.ms)}`}。队里的伙伴战斗经验 +30%，${koText(m.src.id, m.lv)}。`;
      }
    } else if (left.length && (r.rate < want || !wait.length)) {
      const { plan, buddy, bench, args, opt, endOf } = buddyFor(team, foes, cap, mineId), go = plan.move || plan.now, end = endOf(go.log), alone = endOf(awayPlan(team, ...args, { ...opt, buddy, bench }));
      if (end && (plan.move || buddy)) {
        keep = !plan.move; const src = plan.move ? plan.move.m.src : byId.get(buddy), lv = (team.find(m => m.src === src) || state.box && { lv: state.box[src.id] }).lv, goal = want > 100 ? "全队练满" : `练到 ${want}%`;
        who = { src, lv }; text = (keep ? `现在就是它，接着用。${goal}：${alone - end >= 5 * 60000 ? `一直不换约 ${spanOf(alone)}，按时换约 ${spanOf(end)}` : `约 ${spanOf(end)}`}。` : `${goal}：${plan.move.saves ? `约 ${spanOf(endOf(plan.now.log))} → ${spanOf(end)}` : `约 ${spanOf(end)}`}。`)
          + swapText(go, end) + (keep ? "" : `队里的伙伴战斗经验 +30%，${koText(src.id, lv)}。`);
      }
    } else if (wait.length) {
      const args = [...roadBand(cap), cap, state.region], opt = { rate: state.xpRate, boost: expBerry(Date.now()) };
      const b = wait.map(m => { const log = awayPlan(team, ...args, { ...opt, bench: { src: m.src, lv: m.lv, xp: m.xp || 0 } }), full = log.find(x => x.bench.lv >= cap); return { m, ms: full ? full.ms : Infinity }; }).sort((x, y) => x.ms - y.ms)[0];
      who = b.m; keep = who.src.id === state.buddy; text = `它现在还不能上场，但伙伴不在队里也能练：${koText(who.src.id, who.lv)}。${b.ms < 72 * 3600000 ? `一直打着，约 ${spanOf(b.ms)}能到 Lv.${cap}。` : "它的家族比较稀有，会慢一些。"}`;
    }
    const id = who && (r.team.find(m => m.p === who.src) || who).src.id;
    if (who) step(keep ? "伙伴不用换" : "设个伙伴", list([row(who.src, `${who.src.name} 当伙伴`, text + (keep ? "" : SET_BUDDY + "。"))]),
      keep ? null : el("button", { id: "setBuddy", textContent: "设好了", onclick: () => { state.buddy = id; save(); drawBuddy(); $("#boost").click(); } }),
      el("p", { className: "hint", textContent: `${state.buddy ? `按现在的伙伴是${byId.get(state.buddy).name}算。` : "还不知道你现在的伙伴是谁。"}和“提醒”页用同一套算法${fed.length || up.length || evoNow.length ? "，这里是照上面的步骤做完以后的" : ""}。` }));
  }
  const kept = Object.keys(CANDY).filter(k => candy !== "none" && r.items[k] > 0).map(k => `${nameOf(k)}×${r.items[k]}`);
  const full = r.team.every(m => m.lv >= cap);
  if (full && fed.length) tips.push(`六只都练到了这一章的上限 Lv.${cap}，再喂会浪费。`);
  else if (!fed.length && r.start.every(m => m.lv >= cap)) tips.push(`六只都已经到这一章的上限 Lv.${cap}，现在喂糖果会浪费，所以没让你买。打完这一章、上限提高后再来算一次。`);
  if (r.spent) tips.push(`花 ${yen(r.spent)} 金币，剩 ${yen(money - r.spent)}。` + (!state.thrift && enough && enough.spent < r.spent ? `只求过这一章的话，${enough.spent ? `花 ${yen(enough.spent)} 就够` : "不花金币也够"}。` : ""));
  else if (!money) tips.push(state.money === null ? "还没读到金币，所以没算购买。" : "金币预算是 0，所以没算购买。");
  else if (candy === "none") tips.push("按你的选择，没买也没喂糖果。");
  else if (state.thrift) tips.push(r.rate >= 97 ? "不需要买糖果，不花金币就够过关了。" : "再买糖果也帮不上多少，金币先留着。");
  else if (full) { if (fed.length) tips.push("不需要买糖果，手上的就够把六只喂到上限。"); }
  else tips.push("金币不够再升一级，先留着。");
  const usedRare = r.team.reduce((a, m) => a + (m.use[RARE] || 0), 0), keptRare = candy !== "all" ? state.items[RARE] || 0 : r.items[RARE] || 0, b = badgesNow();
  if (usedRare) tips.push(`神奇糖果用了 ${usedRare} 颗，都用在最费经验的几级，一颗约省 ${yen(rareWorth(cap - 1, b))} 金币。`);
  if (keptRare) tips.push(`神奇糖果×${keptRare} ${candy !== "all" ? "按你的选择留着" : "这次不用，留着更值"}：现在一颗约顶 ${yen(rareWorth(cap - 1, b))} 金币，到 Lv.80 约顶 ${yen(rareWorth(80, 8))}。`);
  // 还能用道具进化、但这次没安排的，说清楚为什么
  const wait = r.team.flatMap(m => m.p.next.filter(q => q.item && EVO_ITEMS[q.item] && !(r.items[q.item] > 0)).map(q => {
    const [name, price] = EVO_ITEMS[q.item], who = `${m.p.name}→${q.name} 要${name}`;
    if (!price) return `${who}：商店不卖`;
    if (!evoOpen(q.item, res.regions, res.shop)) return evoOnce(q.item) ? `${who}：商店还没开卖，要先在冒险里找到第一个` : `${who}：到${EVO_ITEMS[q.item][2] || "后面"}才开卖`;
    return price > money - r.spent ? r.spent ? `${who}（${yen(price)}）：这次的钱花在别处更划算` : `${who}（${yen(price)}）：还差 ${yen(price - money)} 金币` : `${who}（${yen(price)}）：进化后对目标帮助不大，没安排`;
  }));
  for (const m of r.team) for (const q of m.p.next) if (q.party && !hasMate(q.party) && q.minLv <= m.lv) tips.push(`${m.p.name}还能进化成${q.name}，但${evoNeed(q)}。想要的话先去抓一只，“速查”里写了在哪里抓。`);
  if (kept.length) tips.push(`用不上的 ${kept.join("、")} 先留着。`);
  if (before !== null && r.rate < before) tips.push(`这一章会低 ${before - r.rate}%，但还是能过，换来的是后面更强。只想过这一章就不用换。`);
  if (by !== "now" && r.rate < 75) tips.push("这六只是为以后养的，眼前这一章可能过不去。急着过关就选“过这一章”。");
  finish("grow");
  // 优化前后对照
  const card = (p, lv, tag, was) => el("div", { className: "mem" }, pic(p), el("b", { textContent: p.name }), el("small", { textContent: was && was !== lv ? `Lv.${was} → ${lv}` : `Lv.${lv}` }), tag && el("span", { className: "tag have-yes", textContent: tag }));
  const changed = up.length || evoNow.length || fed.length;
  const after = r.team.map(m => card(m.p, m.lv, cur.length && !opt.current.includes(m.src.id) ? "换上" : m.p !== m.src ? "进化" : m.lv !== old(m).lv ? "升级" : null, old(m).lv));
  const line = (label, a, b, u) => el("tr", {}, el("th", { textContent: label }), el("td", { textContent: a === null ? "—" : `${a}${u}` }), el("td", { className: a === null || b >= a ? "good" : "bad", textContent: `${b}${u}` }));
  const ps = r.team, cp = cur, ta = by === "region" && cur.length ? tourOf(cp) : null, tb = by === "region" ? tourOf(ps) : null, la = cur.length ? Math.round(longAvg(cp)) : null, lb = Math.round(longAvg(ps));
  out.replaceChildren(...[
    el("h2", { textContent: changed ? "优化后预览" : keep6 || candy === "none" ? "照你选的，没有别的要做" : "现在的队伍就很好，不用动" }),
    changed && cur.length ? el("div", { className: "lineup was" }, el("span", { className: "cap", textContent: "现在" }), cur.map(m => card(m.src, m.lv))) : null,
    el("div", { className: "lineup" }, changed ? el("span", { className: "cap", textContent: "优化后" }) : null, after),
    el("table", { className: "cmp" }, el("tr", {}, el("th"), el("th", { textContent: "现在" }), el("th", { textContent: "优化后" })),
      line(lg ? `打赢${leagueName(lg.list.find(l => foesOf(l) === foes))}` : "这一章通关率", before, r.rate, "%"), line(`都练满 Lv.${cap} 后`, maxNow, Math.max(maxed, r.rate), "%"), tb ? line(`${state.region}剩下的平均`, ta && ta.avg, tb.avg, "%") : null, tb ? line("其中最难的一场", ta && ta.min, tb.min, "%") : null, by === "mix" || by === "long" ? line("平均长期分", la, lb, "") : null),
    swapSay, lg ? leagueBox(cur, r.team, lg) : roadBox(r.team, foes), lgTime,
    changed ? el("p", { className: "hint", textContent: `“优化后”是照下面步骤换人、进化、喂完糖果就去打${left.length ? "，不算之后打怪练的级" : ""}。${free === before ? "" : `只换人和进化是 ${free}%。`}` }) : null,
    autoNote(), tips.length ? el("ul", { className: "tips" }, tips.map(t => el("li", { textContent: t }))) : null, ...steps,
    wait.length ? el("details", {}, el("summary", { textContent: `还能用道具进化的（${wait.length}）` }), el("ul", { className: "tips" }, wait.map(t => el("li", { textContent: t })))) : null,
    el("p", { className: "hint", textContent: boostNow.fresh ? "宝可梦、背包和金币都是刚刚读到的。" : STALE }),
    el("p", { className: "hint", textContent: "按游戏自己的战斗公式和每只的招式，把整章从头模拟到尾，并假设开着“自动切换”（默认就是开的）。路上遇到谁是随机的，也没算天气，所以还是估计。等级差一两级，通关率可能差很多。换人、购买和喂糖果都要你自己在游戏里点。" })
  ].filter(Boolean));
}
document.querySelectorAll("#goBy input").forEach(x => x.onchange = () => { state.goBy = x.value; save(); placeBy();
  if (!$("#grow").hidden) { if (teamMode) { setTeamView(""); $("#teamOut").replaceChildren(); } regrow(); } else { $("#growOut").replaceChildren(); $(teamMode === "rate" ? "#rate" : "#go").click(); }
});

// 某只（按等级上限内能进化到的形态）打当前对手有多强
function versus(p) {
  const foes = currentFoes(); if (!foes.length) return null;
  const cap = capFor(foes), at = stageAt(p, cap), n = memberScore({ p: at, lv: cap }, foes).score;
  return { n, node: el("p", {}, `打${foeName()}：`, el("b", { className: toneOf(n), textContent: `${n} 分` }), at === p ? `（练到 Lv.${cap}）` : `（练到 Lv.${cap}，进化成${at.name}）`, needTag(p, at)) };
}
// 打分：这一章、打通本地区、长期，三样一起给；换人建议跟着“看重什么”走
$("#rate").onclick = async () => {
  const ok = await freshen(); if (!currentFoes().length) return toast("先填要打的对手");
  setTeamView("rate");
  if (!state.team.length) return $("#teamOut").replaceChildren(needBox("还不知道你的队伍。"));
  simulating($("#teamOut"), "这一章、往后每一章和长期都看一遍，大约几秒", () => rateNow(ok));
};
// 守关对手里至少一半是同一个属性，就写出来，方便知道为什么难
const mostly = l => { const n = {}; l[2].forEach(([id]) => foeOf(id).types.forEach(t => { n[t] = (n[t] || 0) + 1; })); const t = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; return n[t] * 2 >= l[2].length && l[2].length > 1 ? TYPES[t] : ""; };
function rateNow(ok) {
  const out = $("#teamOut"), foes = currentFoes(), cap = capFor(foes), lg = leagueAt(), by = goByNow();
  const { own, current } = myMons(cap), team = current.map(m => nowOf(m, cap)), srcs = current.map(m => m.src), r = reviewTeam(team, foes, cap);
  const left = state.region === "自定义" ? [] : leadersLeft(), trip = tour(srcs, left), mean = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length), avg = trip.length ? mean(trip.map(x => x.rate)) : null, hard = trip.length ? trip.reduce((a, b) => b.rate < a.rate ? b : a) : null;
  const long = mean(srcs.map(longOf)), low = srcs.reduce((a, b) => longOf(b) < longOf(a) ? b : a), weak = trip.slice(1).filter(x => x.rate < 60);
  const why = whyEach(r.members.map(m => m.at), srcs, foes, left.slice(1).filter((_, k) => trip[k + 1].rate >= 60)); // 打不过的那几场，不说靠谁
  finish("rate");
  const mark = (n, name, big, unit, sub) => el("div", { className: "mark3" }, el("span", { className: `grade ${toneOf(n)}`, textContent: grade(n) }), el("div", {}, el("b", { textContent: name }), el("p", { textContent: sub })), el("span", { className: `num ${toneOf(n)}` }, `${n}${unit}`, el("small", { textContent: big })));
  const says = r.now >= 75 ? "现在的等级就能过。" : r.rate >= 75 ? `现在约 ${r.now}%，等级不够，先练级。` : `现在约 ${r.now}%。练满也难过，要换人。`;
  const cards = el("div", { className: "marks" },
    mark(r.rate, `这一章：${foeName()}`, `练到 Lv.${cap}`, "%", says),
    trip.length > 1 ? mark(avg, `打通${state.region}：剩 ${trip.length} 场`, "平均", "%", `${hard.rate >= 90 ? "每一场都稳。" : `最难的是${hard.name}，约 ${hard.rate}%。`}${weak.length > 1 ? `往后有 ${weak.length} 场不到六成。` : ""}`) : null,
    mark(long, "长期培养", "平均", " 分", longOf(low) >= 75 ? "每一只都值得一直养。" : `最低的是${low.name}（${longOf(low)} 分），以后可以先换它。`));
  const road = trip.length > 1 ? el("details", { className: "fold", open: true }, el("summary", { textContent: "往后每一场的把握" }), el("p", { className: "hint", textContent: "用现在这六只，每一场都练到当时的等级上限再打。" }),
    el("ol", { className: "trip" }, trip.map((x, k) => { const n = k ? x.rate : r.rate; return el("li", {}, el("span", {}, x.name + (k ? "" : "（正在打）"), n < 60 && mostly(left[k]) ? el("small", { textContent: `对手多是${mostly(left[k])}系` }) : null), el("i", { className: toneOf(n), style: `--w:${n}%` }), el("b", { className: toneOf(n), textContent: `${n}%` })); }))) : null;
  // 换人：和“从盒子推荐”同一套，最多先列三个
  const pick = Object.keys(state.box).length ? chooseSix(by, foes, cap) : { team: [] }, goal = pick.team.map(m => m.src), at = pick.live ? nowOf : fullOf, to = goal.map(p => at(own.get(p.id), cap)), from = current.map(m => at(m, cap)), enough = by === "now" && team.length === 6 && (pick.live ? r.now : r.rate) >= 95, ups = enough ? [] : goal.filter(p => !srcs.includes(p)); rateNow.goal = goal.map(p => p.id); rateNow.enough = enough;
  const byName = { now: "过这一章", region: `打通${state.region}`, mix: "边过边养", long: "长期培养" }[by];
  out.replaceChildren(...[
    el("h2", { textContent: "你现在队伍的评分" }), cards, ok ? null : el("p", { className: "hint", textContent: STALE }), autoNote(),
    el("h2", { textContent: ups.length ? `先换这些（看重${byName}）` : `换人（看重${byName}）` }),
    ...(!Object.keys(state.box).length ? [needBox("还不知道你有哪些宝可梦，没法建议换谁。")] : !ups.length ? [el("p", { textContent: enough ? "这一章已经很稳，不用换人。想为以后打算，就在上面选别的“看重”。" : "盒子里没有更合适的，不用换人。" })] : [
      ...swapList(from, to, foes, secondFor(by), 3), el("p", { className: "hint", textContent: (pick.live ? `按现在的等级比，不换的话这一章约 ${r.now}%。` : `按都练到等级上限比，不换的话这一章约 ${r.rate}%${by === "region" ? `，${state.region}剩下的平均 ${avg}%` : by === "now" ? "" : `，平均长期 ${long} 分`}。`) + "想换别的目标，改上面的“看重”。" }), el("button", { className: "wide", id: "seeAll", textContent: "看完整的推荐阵容和理由", onclick: () => $("#go").click() })]),
    lg ? leagueBox(current, null, lg) : roadBox(team, foes, "按现在的等级马上去打。"), road,
    el("h2", { textContent: "每一只" }),
    list(team.map((m, i) => {
      const mem = r.members[i], later = [...new Set(why[i].later)];
      return item(m.p, m.p.name, [`Lv.${m.lv}`, mem.at.p !== m.p ? `，练上去会进化成${mem.at.p.name}。${needTag(m.p, mem.at.p)}` : "", later.length ? el("span", { className: "because", textContent: `往后打${later.slice(0, 2).join("、")}${later.length > 2 ? ` 等 ${later.length} 场` : ""}靠它。` }) : ""], points(mem.score, m.p),
        reason(mem.at, foes), el("p", { textContent: `这一章对 ${mem.beats}/${foes.length} 只对手占优。` + (why[i].drop >= 8 ? "队里这一章特别靠它。" : "") }), longNode(m.p));
    })),
    wishFold(foes, cap, false), aboutScore()
  ].filter(Boolean));
}

// ---------- 交换 ----------
function renderVerdict() {
  const a = lookup($("#give").value), b = lookup($("#get").value), out = $("#verdict");
  if (!a || !b) return out.replaceChildren();
  if (a.legend || b.legend) return out.replaceChildren(el("h2", { className: "bad", textContent: "换不了" }), el("p", { textContent: "传说和幻之宝可梦不能交换。" }));
  const n = dealOf(b, a), side = (label, p, why) => el("div", { className: "item plain" }, pic(p), el("span", { className: "main" }, `${label} `, el("b", { textContent: p.name }), " ", badges(p.types), el("small", { textContent: why.join("；") + "。" })));
  out.replaceChildren(el("h2", { className: recOf(n)[2], textContent: `${recOf(n)[1]}（${n} 分）` }), list([side("得到", b, tradeValue(b, known()).why), side("给出", a, giveCost(a).why)]));
}
$("#give").oninput = $("#get").oninput = renderVerdict;
// 推荐度 0–100：得到的那只对你值多少，减去给出那只的代价，50 是不赚不亏
const REC = [[80, "强烈推荐", "good"], [65, "推荐", "good"], [45, "可以考虑", "mid"], [0, "不推荐", "bad"]];
const recOf = n => REC.find(r => n >= r[0]);
let tradeRows = [], pickRows = null, pickOf = null;
const hardOf = p => { let r = p; while (r.from) r = byId.get(r.from); return r.rate <= 45 ? 15 : r.rate <= 90 ? 8 : 0; };
// 要给的那只你自己有几只（只数同样颜色、现在能用的）
function countTag(q, shiny, can) {
  const all = Object.values(state.mons).filter(m => m.id === q.id && !!m.shiny === shiny), n = all.filter(m => !m.lock).length, locked = all.length - n;
  const t = n ? `你有 ${n} 只` : locked ? "你有，但用不了" : can ? "你有，几只没读到" : "你没有";
  return el("span", { className: `tag have-${n ? "yes" : locked || can ? "lock" : "no"}`, textContent: t + (n && locked ? `，另 ${locked} 只锁着` : "") });
}
// 给出 q 的代价，越低越不心疼。换异色必须给异色，换普通必须给普通，所以只数同样颜色、没锁住的
function giveCost(q, shiny = false) {
  const all = Object.values(state.mons).filter(m => m.id === q.id), mine = all.filter(m => !m.lock && !!m.shiny === shiny);
  const n = mine.length || (!shiny && !all.length && q.id in state.box ? 1 : 0);
  const inTeam = state.team.filter(m => m.id === q.id).length, long = longOf(q), hard = hardOf(q), why = [];
  const spare = n > 1 && n > inTeam; // 有多余的，给出去一只不影响
  const lv = spare ? Math.min(...mine.map(m => m.lv || 1)) : Math.max(0, ...mine.map(m => m.lv || 0));
  let cost = 0.5 * long + hard + 0.1 * lv;
  if (spare) { cost = cost * 0.45; why.push("有多的，给一只不影响，给等级最低的"); }
  else if (inTeam) { cost += 25; why.push("正在队伍里，给了要另找人补"); }
  else if (n === 1) { cost += 8; why.push(shiny ? "你只有这一只异色" : "你只有这一只"); }
  if (shiny) why.push("要给的是异色，很难得，想清楚再换");
  why.push(`长期 ${long}，${longWord(long)}`, hard === 15 ? "野外很难再抓" : hard ? "再抓要花点时间" : "野外容易再抓");
  return { cost, why, spare, inTeam: !!inTeam };
}
function getWorth(p, unknown) {
  const h = have(p).k, fam = [...known()].some(id => byId.get(id).family === p.family), vs = versus(p);
  return 0.5 * longOf(p) + hardOf(p) + (h === "no" && !fam ? 15 : h === "no" ? 7 : 0) + (unknown ? 6 : 0) + (vs ? Math.max(-6, Math.min(8, (vs.n - 55) / 5)) : 0);
}
// 没有写明要给什么时，按给出一只普通的（代价 32）估
const dealOf = (p, q, unknown, shiny = false) => Math.round(Math.max(0, Math.min(100, 50 + getWorth(p, unknown) - (q ? giveCost(q, shiny).cost : 32))));
// 没登记的剪影不显示异色标记，要看给出的那一边
const isShiny = o => !!(o.get?.shiny || o.give?.shiny);
function rateTrade(r) { return { ...r, v: tradeValue(r.p, known(), false, r.unknown), vs: versus(r.p), rec: dealOf(r.p, r.q, r.unknown, isShiny(r.o)) }; }
// 把游戏存下来的挂单并进页面上看到的。同一只只占一行：挑最划算的给法，别的给法放在里面
let book = null;
function addBook(rows, b) {
  const by = new Map(), key = (p, shiny) => `${p.id}|${shiny ? 1 : 0}`, mineOf = (q, shiny) => Object.values(state.mons).some(m => m.id === q.id && !m.lock && !!m.shiny === !!shiny);
  const take = (list, all) => { for (const [a, c, n, shiny] of list) {
    const p = byId.get(baseId(a)), q = byId.get(baseId(c)); if (!p || !q || p.legend || q.legend) continue;
    const k = key(p, shiny), x = by.get(k) || { p, shiny, gives: new Map(), asks: new Map() }; by.set(k, x);
    if (mineOf(q, shiny)) { if (!x.gives.has(q.id)) x.gives.set(q.id, { q, n }); } else if (all) x.asks.set(q.id, { q, n });
  } };
  take(b.wants, false); take(b.open, true);
  for (const x of by.values()) {
    const seen = rows.filter(r => r.p === x.p && isShiny(r.o) === !!x.shiny), unknown = state.dex.length ? !state.dex.includes(x.p.id) : !!seen[0]?.unknown;
    const gives = [...x.gives.values()].map(g => ({ ...g, rec: dealOf(x.p, g.q, unknown, !!x.shiny) })).sort((a, b) => b.rec - a.rec), asks = [...x.asks.values()];
    if (seen.some(r => r.q)) { // 页面上已经写着给谁：补上页面没显示的给法
      const r = seen.find(r => r.can) || seen[0]; r.more = gives.filter(g => !seen.some(y => y.q === g.q)); r.asks = asks; continue;
    }
    if (!gives.length && !seen.length) { if (asks.length) rows.push({ p: x.p, q: null, o: { get: { id: x.p.id, shiny: !!x.shiny } }, can: false, unknown, at: 9e5, asks, note: "你没有对方要的" }); continue; }
    const row = seen[0] || { p: x.p, o: { get: { id: x.p.id, shiny: !!x.shiny } }, unknown, at: 9e5 }; if (!seen.length) rows.push(row);
    if (gives.length) { row.q = gives[0].q; row.o = { ...row.o, get: { ...row.o.get, shiny: !!x.shiny }, give: { id: gives[0].q.id, shiny: !!x.shiny } }; row.can = true; row.more = gives.slice(1); }
    row.asks = asks;
  }
  return rows;
}
// 看过的“给谁能换到谁”先记着，10 分钟内都算数：[得到谁, 给谁, 几单, 异色] → 什么时候看到的
const PAIR_MS = 10 * 60000; let pairs = new Map(), wantMe = null, asked = new Map();
function keepPairs(g) {
  const add = (get, give, shiny) => { if (get && give) pairs.set(`${get}|${give}|${shiny ? 1 : 0}`, Date.now()); };
  if (g.give) { asked.set(`${g.give.id}|${g.give.shiny ? 1 : 0}`, Date.now()); g.species.forEach(o => add(o.get.id, g.give.id, g.give.shiny)); }
  if (g.drawer) g.drawer.offers.forEach(o => o.can && add((o.get || g.drawer.get)?.id, o.give?.id, o.get?.shiny || o.give?.shiny));
  if (g.wanted.length) wantMe = { at: Date.now(), list: g.wanted.filter(w => w.n) };
  for (const [k, at] of pairs) if (Date.now() - at > PAIR_MS) pairs.delete(k);
}
const pairList = () => [...pairs.keys()].map(k => { const [a, b, c] = k.split("|").map(Number); return [a, b, 1, c]; });
// auto：跟着游戏画面自己更新的那种，不弹提示、不换页
async function readTrades(auto = false) {
  const g = await readPage("#readTrade", ["trade"]); if (!g) return false;
  book = null; try { const [x] = await chrome.scripting.executeScript({ target: { tabId: g.tab }, func: collectBook }); book = x?.result || null; } catch (e) { console.warn(e); }
  // 剪影不带异色标记：看“你交出…”那边是不是异色
  if (g.give ? g.give.shiny : g.wanted.length && g.wanted.every(w => w.shiny)) g.species.forEach(o => { o.get.shiny = true; });
  if (!g.wrong) keepPairs(g);
  const all = { wants: [...(book?.wants || []), ...pairList()], open: book?.open || [] }, kept = all.wants.length || all.open.length;
  if (g.wrong && !kept) { if (!auto) wrongPage("#readTrade", g, ["trade"]); return false; }
  if (g.drawer && !auto) { showPick(g.drawer); return true; }
  const mon = x => x?.id ? byId.get(baseId(x.id)) : null;
  const make = (o, i) => { const p = mon(o.get); return p && !p.legend && { p, q: mon(o.give), o, can: o.can, wait: o.wait, note: o.note, unknown: !!o.get.unknown, at: o.at ?? i }; };
  let rows = g.offers.map(make).filter(Boolean);
  if (!rows.length) rows = g.species.map(make).filter(Boolean);
  if (!auto && !rows.length && !kept && !g.wanted.length) {
    if (g.picking) warn("#readTrade", el("b", { textContent: "游戏正开着选宝可梦的窗口" }), el("p", { textContent: "那里列的是你能要的种类，不是别人的挂单。先关掉它，回到公告板再点一次。" }));
    else if (g.page.id) warn("#readTrade", el("b", { textContent: "没看到挂单" }), el("p", { textContent: "如果停在“我的交换”，先切到公告板。也可能还在加载，或者筛选后一个都没有。等一下再点一次。" }));
    return false;
  }
  const seen = new Set(); rows = rows.sort((a, b) => b.can - a.can).filter(r => { const k = `${r.p.id}|${r.q?.id}|${isShiny(r.o)}`; return !seen.has(k) && seen.add(k); });
  if (kept) rows = addBook(rows, all);
  tradeRows = rows; finish("trade"); if (!auto) setTradeView("all"); drawTrade(); return true;
}
// 点过一次“读取交换页”以后，就跟着游戏画面更新：每秒多看一眼有没有变，变了才读。3 分钟没动静、离开这一页就停
let follow = null;
const stopFollow = () => { if (follow) clearInterval(follow.timer); follow = null; drawFollow(); };
const drawFollow = () => { $("#follow").replaceChildren(follow ? el("div", { className: "follow", role: "status" }, el("i"), el("span", { textContent: "正在跟着游戏画面更新，不用再点读取" }), el("button", { textContent: "停", onclick: stopFollow })) : ""); };
async function startFollow() {
  if (follow) clearInterval(follow.timer);
  const f = follow = { sig: null, last: Date.now(), busy: false }; drawFollow();
  f.timer = setInterval(async () => {
    if (f.busy || follow !== f) return; if ($("#trade").hidden || Date.now() - f.last > 3 * 60000) return stopFollow(); f.busy = true;
    try {
      const tabs = (await chrome.tabs.query({})).filter(t => HOSTS.test(t.url || "")), tab = tabs.find(t => t.active) || tabs[0]; if (!tab) return stopFollow();
      const [x] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: peekTrade }), sig = x?.result || "";
      if (sig && f.sig !== null && sig !== f.sig) { f.last = Date.now(); await readTrades(true); } if (sig) f.sig = sig;
    } catch (e) { console.warn(e); } finally { f.busy = false; }
  }, 1200);
}
$("#readTrade").onclick = async () => { if (await readTrades()) startFollow(); };
// 你的哪些有人想要。先列给出去最不心疼的，点过的打勾
function wantBox() {
  const list = (wantMe && Date.now() - wantMe.at < 15 * 60000 ? wantMe.list : []).map(w => ({ ...w, q: byId.get(baseId(w.id)) })).filter(w => w.q).map(w => ({ ...w, cost: giveCost(w.q, w.shiny).cost, done: Date.now() - (asked.get(`${w.id}|${w.shiny ? 1 : 0}`) || 0) < PAIR_MS }));
  if (!list.length) return el("div", { className: "note" }, el("b", { textContent: "不用把每一种都点开" }), el("ol", { className: "how" }, ["在游戏交换页点一下“你交出…”搜索框，这里会列出你的哪些宝可梦有人想要。", "在游戏的那个列表里点其中一只，这里就写出它能换到谁。想看别的，再点下一只。"].map(t => el("li", { textContent: t }))));
  list.sort((a, b) => a.done - b.done || a.cost - b.cost);
  const left = list.filter(w => !w.done).length;
  return el("details", { className: "wants fold", open: left > 0 }, el("summary", { textContent: `你有 ${list.length} 种有人想要${left ? `，还有 ${left} 种没看` : "，都看过了"}` }),
    el("p", { className: "hint", textContent: "越靠前，给出去越不心疼。在游戏的“你交出…”列表里点它，下面就会写出能换到谁。" }),
    el("div", { className: "chips" }, list.slice(0, 40).map(w => el("span", { className: `chip${w.done ? " done" : ""}`, textContent: `${w.done ? "✓ " : ""}${w.shiny ? "异色" : ""}${w.q.name}，${w.n} 人想要` }))));
}

const where = r => r.o.pos && el("p", {}, "在游戏里找：", el("b", { textContent: r.o.pos.solo ? `从上往下第 ${r.o.pos.row} 个` : `第 ${r.o.pos.row} 排，左起第 ${r.o.pos.col} 个` }), r.o.who ? `，挂单人 ${r.o.who}` : "");
// ---------- 点开的这只：给哪只最划算 ----------
function setTradeView(v) {
  state.tView = v; save();
  $("#allView").hidden = v !== "all"; $("#pickView").hidden = v !== "pick";
  $(`#tView [value=${v}]`).checked = true;
}
document.querySelectorAll("#tView input").forEach(x => x.onchange = () => { setTradeView(x.value); if (x.value === "pick") drawPick(); });
function showPick(d) {
  const first = d.get?.id ? d.get : d.offers[0]?.get, p = first?.id && byId.get(baseId(first.id));
  setTradeView("pick");
  if (!p || !d.offers.length) { pickRows = null; drawPick(); return toast(p ? "挂单还没加载出来，等一下再读" : "没认出你点开的是哪只"); }
  pickOf = { p, src: first.src, unknown: !!first.unknown, shiny: d.offers.some(isShiny) || !!first.shiny };
  const m = new Map();
  for (const o of d.offers) { // 要同一只的挂单合并，留第一个能换的
    const q = o.give?.id ? byId.get(baseId(o.give.id)) : null, k = q ? q.id : "any", old = m.get(k);
    if (!old) m.set(k, { q, o, can: o.can, wait: o.wait, n: 1 }); else { old.n++; if (o.can && !old.can) Object.assign(old, { o, can: true, wait: o.wait }); }
  }
  pickRows = [...m.values()]; finish("trade"); drawPick();
}
function drawPick() {
  const out = $("#pickOut");
  if (!pickRows) return out.replaceChildren(el("p", { className: "hint", textContent: "在游戏的交换页点开想要的那只，等右边的挂单列表出来，再点上面的“读取交换页”。会告诉你给哪只最划算。" }));
  const { p, unknown } = pickOf, rows = pickRows.map(r => ({ ...r, c: r.q && giveCost(r.q, pickOf.shiny), rec: r.q ? dealOf(p, r.q, unknown, pickOf.shiny) : null })).sort((a, b) => (b.rec ?? -1) - (a.rec ?? -1));
  const can = rows.filter(r => r.can), no = rows.filter(r => !r.can), best = can.find(r => r.q);
  const draw = r => el("details", { className: "item" + (r.can ? "" : " off") },
    el("summary", {}, r.q ? twin(r.q, { src: r.o.give.src, sil: r.o.give.unknown }) : el("span", { className: "pic", textContent: "?" }),
      el("span", { className: "main" }, el("b", { textContent: r.q ? `给 ${pickOf.shiny ? "异色" : ""}${r.q.name}` : "给一只他缺的异色" }), " ", r.q && badges(r.q.types), r.q && countTag(r.q, pickOf.shiny, r.can), r === best && el("span", { className: "tag have-yes best", textContent: "最划算" }), r.wait && el("span", { className: "tag have-lock", textContent: "要等冷却" }),
        el("small", { textContent: (r.q ? r.c.why[0] : "由你自己挑一只") + (r.n > 1 ? `，有 ${r.n} 个人要` : "") })),
      r.rec !== null && el("span", { className: `num ${recOf(r.rec)[2]}` }, String(r.rec), el("small", { textContent: recOf(r.rec)[1] }))),
    el("div", { className: "more" }, where(r), r.q && el("p", { textContent: r.c.why.join("；") + "。" }), r.q && el("button", { textContent: "这是谁", onclick: () => showDex(r.q) })));
  const say = !best ? "这里没有你现在能换的。" : best.rec >= 65 ? `给 ${best.q.name} 最划算，可以换。` : best.rec >= 45 ? `最好的是给 ${best.q.name}，不赚不亏，看你想不想要。` : `都不太划算，最不亏的是给 ${best.q.name}，建议再等等。`;
  out.replaceChildren(...[
    el("div", { className: "score" }, twin(p, { src: pickOf.src, sil: unknown, big: true }), el("div", {}, el("small", { textContent: "你想要的" }), el("div", {}, el("b", { textContent: p.name }), " ", badges(p.types), haveTag(p), pickOf.shiny && el("span", { className: "tag", textContent: "异色" })), el("p", { textContent: say }))),
    owned().size ? null : needBox("还不知道你有哪些宝可梦，结果会不准。"),
    el("details", { className: "fold" }, el("summary", { textContent: `${p.name} 值不值得要` }), versus(p)?.node, longNode(p), el("p", { textContent: tradeValue(p, known(), false, unknown).why.join("；") + "。" })),
    can.length ? el("h2", { className: "good", textContent: `能给的 ${can.length} 种` }) : null,
    can.length ? Object.assign(list(can.map(draw)), { className: "list canlist" }) : null,
    no.length ? el("details", { className: "fold", open: !can.length }, el("summary", { textContent: `你给不了的 ${no.length} 种` }), list(no.map(draw))) : null
  ].filter(Boolean));
}
function drawTrade() {
  const all = tradeRows.map(rateTrade), out = $("#tradeOut");
  const by = { rec: (a, b) => b.rec - a.rec || b.can - a.can, vs: (a, b) => (b.vs?.n || 0) - (a.vs?.n || 0) || b.rec - a.rec, long: (a, b) => longOf(b.p) - longOf(a.p) || b.rec - a.rec, page: (a, b) => a.at - b.at }[state.tSort];
  const rows = all.filter(r => !state.tSil || r.unknown).sort(by);
  $("#tradeBar").hidden = false;
  const group = draw => {
    const can = rows.filter(r => r.can), no = rows.filter(r => !r.can);
    if (!rows.length) return [el("p", { className: "hint", textContent: state.tSil ? "没有剪影，去掉勾选看看。" : "还没有能列出来的。" })];
    return [
      el("h2", { className: "good", textContent: `能换的 ${can.length} 条` }),
      can.length ? Object.assign(list(can.slice(0, 60).map(draw)), { className: "list canlist" }) : el("p", { className: "hint", textContent: "这一页没有你现在能换的。" }),
      no.length ? el("details", { className: "fold", open: state.tNo || !can.length, ontoggle: e => { if (can.length && state.tNo !== e.target.open) { state.tNo = e.target.open; save(); } } },
        el("summary", { textContent: `现在换不了 ${no.length} 条` }), list(no.slice(0, 60).map(draw))) : null
    ];
  };
  const num = r => state.tSort === "vs" && r.vs ? el("span", { className: `num ${toneOf(r.vs.n)}` }, String(r.vs.n), el("small", { textContent: "打对手" }))
    : state.tSort === "long" ? numBox(longOf(r.p), "长期")
    : el("span", { className: `num ${recOf(r.rec)[2]}` }, String(r.rec), el("small", { textContent: recOf(r.rec)[1] }));
  out.replaceChildren(...[
    owned().size ? null : needBox("还不知道你有哪些宝可梦，推荐度会不准。"), wantBox(),
    ...group(r => el("details", { className: "item" + (r.can ? "" : " off") },
      el("summary", {}, twin(r.p, { src: r.o.get.src, sil: r.unknown, big: true }),
        el("span", { className: "main" }, el("b", { textContent: r.p.name }), " ", badges(r.p.types), isShiny(r.o) && el("span", { className: "tag", textContent: "异色" }), r.unknown && el("span", { className: "tag sil", textContent: "剪影" }), have(r.p).k !== "no" && haveTag(r.p),
          el("small", {}, r.q ? [`给 ${r.q.name}${r.wait ? "，还要等冷却" : ""} `, countTag(r.q, isShiny(r.o), r.can), r.more?.length ? `，另有 ${r.more.length} 种给法` : ""] : r.note || "")), num(r)),
      el("div", { className: "more" },
        where(r),
        r.q && el("div", { className: "swaprow" }, pic(r.p, { src: r.o.get.src }), "⇄", pic(r.q, { src: r.o.give.src }), el("span", { textContent: `要给 ${r.q.name} ` }), countTag(r.q, isShiny(r.o), r.can)),
        r.more?.length ? el("div", { className: "more-gives" }, el("b", { textContent: "还可以给：" }), r.more.slice(0, 12).map(g => el("div", { className: "swaprow" }, pic(g.q), el("span", { className: "main", textContent: g.q.name }), countTag(g.q, isShiny(r.o), true), el("span", { className: `num ${recOf(g.rec)[2]}` }, String(g.rec), el("small", { textContent: recOf(g.rec)[1] }))))) : null,
        r.asks?.length ? el("p", { textContent: `对方还想要（你没有）：${r.asks.slice(0, 10).map(x => x.q.name).join("、")}${r.asks.length > 10 ? ` 等 ${r.asks.length} 种` : ""}。` }) : null,
        r.vs && r.vs.node, longNode(r.p), el("p", { textContent: r.v.why.join("；") + "。" }), r.q && el("p", { textContent: `给出${r.q.name}：${giveCost(r.q, isShiny(r.o)).why.join("；")}。` }),
        el("button", { textContent: "这是谁", onclick: () => showDex(r.p) }))))
  ].filter(Boolean));
}
$("#tSort").onchange = e => { state.tSort = e.target.value; save(); drawTrade(); };
$("#tSil").onchange = e => { state.tSil = e.target.checked; save(); drawTrade(); };

// 行情：只写游戏交换页上现在显示的，不推算以后的。每个整点会变，过了整点就不算数
const MOODS = [["市场冷清", "bad", "异色单成交约慢四成，系统给你的异色报价也少。不急的话，先别挂异色。"], ["市场平稳", "mid", "正常速度。挂不挂都行。"], ["市场活跃", "good", "异色单成交约快 1.6 倍，系统给你的异色报价也更多。适合挂异色。"], ["市场火爆", "good", "异色单成交约快 2.5 倍，系统给你的异色报价最多。想挂异色就趁现在。"]];
const HOUR = 3600000;
function drawMood() {
  const m = state.mood, out = $("#mood"), end = m && (Math.floor(m.at / HOUR) + 1) * HOUR, left = end && end - Date.now();
  if (!m) return out.replaceChildren();
  if (left <= 0) return out.replaceChildren(el("p", { className: "hint", textContent: "行情过了整点已经变了，点上面的按钮重新读。" }));
  const [name, tone, text] = MOODS[m.lv];
  out.replaceChildren(el("div", { className: "mood" }, el("b", { className: tone, textContent: name }), el("small", { textContent: `${clockOf(end)} 会变，还有 ${spanOf(left)}` }), el("p", { textContent: text + "普通交换不受影响。" })));
}
setInterval(() => { if (!$("#trade").hidden) drawMood(); }, 20000);

// ---------- 速查 ----------
hasMate = id => id in state.box || state.team.some(m => m.id === id);
// 在哪里抓：现在去得了的排前面，按出现率从高到低
const farChapter = () => { const l = LEADERS.filter(x => x[0] === state.region); return l.length ? (l[Math.max(state.leader, farLeader())] || [, , , CHAPTERS[state.region]])[3] : 0; };
function whereNode(p) {
  const src = whereRoot(p), wild = whereWild(src), other = whereOther(src), far = farChapter(), far0 = Object.keys(CHAPTERS).slice(0, REGIONS.indexOf(state.region)).reduce((a, r) => a + CHAPTERS[r], 0);
  const ahead = x => Math.max(0, x.no - far0 - far); // 还要往后走几章才到
  const rank = x => x.region !== state.region ? 2 : x.chapter <= far ? 0 : 1, rows = [], seen = new Map();
  for (const x of [...wild].sort((a, b) => rank(a) - rank(b) || ahead(a) - ahead(b) || b.pct - a.pct)) {
    const k = [x.region, x.chapter, x.name.replace(/（.*/, ""), x.pct, x.when].join(); if (!seen.has(k)) { seen.set(k, x); rows.push(x); }
  }
  const line = x => el("li", {}, el("span", {}, `${x.region}第${x.chapter}章 `, el("b", { textContent: x.name }), x.when ? `，${x.when}` : ""), el("span", { className: "pct", textContent: x.pct ? `约 ${x.pct}%` : "" }));
  const groups = [["现在就能去", rows.filter(x => !rank(x))], [far ? `${state.region}后面的章节` : "", rows.filter(x => rank(x) === 1)], [far ? "别的地区" : "", rows.filter(x => rank(x) === 2)]].filter(g => g[1].length);
  const block = ([name, xs]) => { const top = xs.slice(0, 5), more = xs.slice(5); return [name && el("p", { className: "hint", textContent: name }), el("ul", { className: "spots" }, top.map(line)), more.length ? el("details", {}, el("summary", { textContent: `还有 ${more.length} 处` }), el("ul", { className: "spots" }, more.map(line))) : null]; };
  const here = groups[0]?.[0] === "现在就能去", main = here ? groups.slice(0, 1) : groups.slice(0, 2), rest = groups.slice(main.length), need = evoNeeds(src, p), path = pathTo(src, p).slice(1);
  return el("div", { id: "where" }, ...[el("h2", { textContent: "在哪里抓" }),
    src !== p && el("p", {}, `${p.name}没有固定能抓到的地方。先弄到`, el("a", { href: "#", textContent: src.name, onclick: e => { e.preventDefault(); showDex(src); } }), `，再${path.map(q => q.item ? `用${EVO_ITEMS[q.item][0]}进化成${q.name}` : q.party ? `进化成${q.name}` : `练到 Lv.${q.minLv} 进化成${q.name}`).join("，再")}。${need ? need + "。" : ""}`),
    src !== p && el("p", { className: "hint", textContent: `${src.name}在这些地方：` }),
    ...main.flatMap(block), other.length && el("ul", { className: "spots" }, other.map(t => el("li", {}, el("span", { textContent: t })))),
    rest.length && el("details", { className: "elsewhere" }, el("summary", { textContent: `${rest.map(g => g[0]).join("和")}（${rest.reduce((a, g) => a + g[1].length, 0)} 处）` }), ...rest.flatMap(block).filter(Boolean)),
    wild.length ? el("p", { className: "hint", textContent: "百分比是那条路上碰到它的大概机会，照游戏 v0.6.35 的数据。别的地区要先开放才能去。" }) : null].filter(Boolean));
}
const needTag = (p, q) => { const t = evoNeeds(p, q); return t ? `${q.name}${t}。` : ""; };
function showDex(p) { if (p.mega) p = byId.get(p.base); switchTab("dex"); $("#q").value = p.name; renderDex(); scrollTo(0, 0); }
let dexTop = 0, dexAll = false; // 从列表点进去之前滚到哪了；我的宝可梦是否全部展开
function dexTile(p, note) {
  return el("button", { onclick: () => { dexTop = scrollY; showDex(p); } }, pic(p), el("span", { textContent: p.name }), badges(p.types), note ? el("small", { textContent: note }) : null);
}
const dexTiles = rows => el("div", { className: "dexgrid" }, rows.map(([p, note]) => dexTile(p, note)));
// 不知道名字时：按“这一章会遇到的”和“我有的”列出来点
function drawDexPick() {
  $(`#dexView [value="${state.dexView}"]`).checked = true;
  const out = $("#dexGrid"), typed = $("#q").value.trim();
  $("#dexView").hidden = !!typed;
  if (typed) { // 只记得一两个字
    const s = norm(typed), hits = DEX.filter(p => p.name.includes(typed) || p.tw.includes(typed) || (s.length > 1 && norm(p.en).includes(s))).sort((a, b) => !!state.box[b.id] - !!state.box[a.id] || a.id - b.id);
    return out.replaceChildren(hits.length ? el("p", { className: "hint", textContent: `名字里有“${typed}”的 ${hits.length} 只${hits.length > 60 ? "，先列 60 只" : ""}：` }) : el("p", { textContent: `没有名字里带“${typed}”的，换个字试试。` }), dexTiles(hits.slice(0, 60).map(p => [p, state.box[p.id] ? "你有" : ""])));
  }
  if (state.dexView === "here") {
    const foes = currentFoes().filter((f, i, a) => a.findIndex(x => x.p === f.p) === i), w = state.wildSeen, fresh = w && state.title && w.title === state.title;
    const read = el("button", { id: "dexRead", className: "wide", textContent: fresh ? "重新读取野生宝可梦" : "读取这一章的野生宝可梦", onclick: readWild });
    return out.replaceChildren(...[state.region !== "自定义" && el("h2", { textContent: `${foeName()}的队伍` }), state.region !== "自定义" && dexTiles(foes.map(f => [f.p, `Lv.${f.lv}`])),
      el("h2", { textContent: "这里的野生宝可梦" }), fresh ? dexTiles(w.list.map(x => [byId.get(x.id), `${x.pct ? `${x.pct}%，` : ""}${state.box[x.id] ? "你有" : "没有"}`])) : el("p", { className: "hint", textContent: "还没读到。让游戏停在冒险画面，再点下面的按钮。" }), read].filter(Boolean));
  }
  const team = [...new Set(state.team.map(m => m.id))], rest = Object.keys(state.box).map(Number).filter(id => !team.includes(id)).sort((a, b) => (state.box[b] || 0) - (state.box[a] || 0) || a - b), show = dexAll ? rest : rest.slice(0, 30);
  const lv = id => { const l = state.team.find(m => m.id === id)?.lv || state.box[id]; return l ? `Lv.${l}` : ""; };
  if (!team.length && !rest.length) return out.replaceChildren(needBox("还不知道你有哪些宝可梦。"));
  out.replaceChildren(...[team.length && el("h2", { textContent: "队伍里的" }), team.length && dexTiles(team.map(id => [byId.get(id), lv(id)])),
    rest.length ? el("h2", { textContent: `盒子里的 ${rest.length} 种，等级高的在前` }) : null, rest.length && dexTiles(show.map(id => [byId.get(id), lv(id)])),
    rest.length > show.length && el("button", { id: "dexMore", className: "wide", textContent: `显示剩下的 ${rest.length - show.length} 种`, onclick: () => { dexAll = true; drawDexPick(); } })].filter(Boolean));
}
async function readWild() {
  const g = await readPage("#dexRead", ["adventure"]); if (!g) return;
  if (!g.wild.length) return warn("#dexRead", el("b", { textContent: "没读到野生宝可梦" }), el("p", { textContent: `${PAGE.adventure.go}，再点一次。` }));
  if (!state.follow) applyChapter(g);
  save(); drawDexPick(); toast(`读到 ${state.wildSeen.list.length} 种`);
}
$("#dexView").onchange = e => { state.dexView = e.target.value; save(); drawDexPick(); };
function renderDex() {
  const p = lookup($("#q").value), out = $("#dexOut"); $("#dexPick").hidden = !!p;
  if (!p) { drawDexPick(); return out.replaceChildren(); }
  const d = defenses(p), chain = [];
  let root = p; while (root.from) root = byId.get(root.from);
  (function walk(n, depth) { chain.push([n, depth]); n.next.forEach(x => walk(x, depth + 1)); })(root, 0);
  const lvl = p.bst >= 580 ? "顶级" : p.bst >= 500 ? "强" : p.bst >= 420 ? "中等" : "偏弱";
  const role = p.stats[1] > p.stats[3] * 1.15 ? "物理输出" : p.stats[3] > p.stats[1] * 1.15 ? "特殊输出" : "攻击均衡";
  const kv = (k, v) => [el("span", { textContent: k }), el("span", {}, v)];
  out.replaceChildren(el("button", { id: "dexBack", textContent: "← 返回列表", onclick: () => { $("#q").value = ""; renderDex(); scrollTo(0, dexTop); dexTop = 0; } }), el("div", {},
    el("div", { className: "dexhead" }, pic(p, { big: true }), el("span", {}, el("b", { textContent: p.name }), el("small", { textContent: `#${p.id} ${p.en}` }), el("br"), badges(p.types))),
    el("p", { textContent: `${p.legend ? "传说/幻之宝可梦，不能交换。" : ""}种族值 ${p.bst}，${lvl}；${role}，${p.stats[5] >= 95 ? "速度快" : p.stats[5] <= 50 ? "速度慢" : "速度一般"}。` }),
    el("div", { className: "kv" },
      kv("打谁疼", badges(strongVs(p))), kv("特别怕（4 倍）", badges(d.x4)), kv("怕（2 倍）", badges(d.x2)), kv("抗打", badges(d.half)), kv("完全免疫", badges(d.zero)),
      kv("进化家族", chain.flatMap(([n, k], i) => [i ? (k ? " → " : " / ") : "", n === p ? el("b", { textContent: n.name }) : el("a", { href: "#", textContent: n.name, onclick: e => { e.preventDefault(); showDex(n); } }), n.trade ? "（交换进化）" : "", k && evoNeed(n) ? `（${n.party ? "" : n.item ? "" : `Lv.${n.minLv}，`}${evoNeed(n).replace(/（.*）/, "")}）` : ""])),
      kv("我的盒子", haveTag(p))),
    versus(p)?.node, longNode(p), whereNode(p),
    el("a", { href: `https://wiki.52poke.com/wiki/${encodeURIComponent(p.name)}`, target: "_blank", rel: "noreferrer", textContent: "看图片和详细资料（神奇宝贝百科）" })));
}
$("#q").oninput = renderDex;

// ---------- 果子 ----------
// 三层开关：全部通知 → 挂机 / 果子各一个总开关 → 里面单个的。关上层不会改下层的选择
const afkOn = () => state.notify && !state.afkOff, berryOn = () => state.notify && !state.berryOff, buddyOn = () => afkOn() && !state.buddyMute;
function drawBells() {
  $("#notify").checked = state.notify; $("#aheadWrap").hidden = !berryOn();
  for (const [id, on] of [["#afkAll", afkOn()], ["#berryAll", berryOn()]]) { $(id).checked = on; $(id).disabled = !state.notify; }
}
const MAIN_BERRIES = ["pinap-berry", "lansat-berry"];
const BERRY_NAMES = { "pinap-berry": "经验果子（凰梨果）", "lansat-berry": "金币果子（兰萨果）", "razz-berry": "蔓莓果", "cheri-berry": "樱子果", "bluk-berry": "墨莓果", "nanab-berry": "蕉香果", "enigma-berry": "谜芝果", "starf-berry": "星桃果", "rowap-berry": "雾莲果", "pomeg-berry": "榴石果" };
// buffs：存档里正在生效的 [{key, until}]；没列出来的就是没在生效
function syncBerries(buffs, items) {
  if (!state.berries) return; const now = Date.now();
  for (const x of buffs) if (x.until > now && !state.berries.some(b => b.key === x.key)) state.berries.push({ id: x.key, key: x.key, name: BERRY_NAMES[x.key] || x.key });
  for (const b of state.berries) { const x = buffs.find(y => y.key === b.key); b.end = x && x.until > now ? x.until : 0; b.qty = items[b.key] || 0; }
  if (!$("#berry").hidden) renderBerries();
}
function renderBerries() {
  const pad = n => String(n).padStart(2, "0"), now = Date.now();
  // 经验和金币一直显示，其他果子只在生效时显示
  const show = state.berries.filter(b => MAIN_BERRIES.includes(b.key) || b.end > now).sort((a, b) => (b.end > now) - (a.end > now));
  const clock = b => { const s = Math.ceil(Math.max(0, (b.end || 0) - now) / 1000); return s ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : "没在生效"; };
  // 每秒只改时间文字；内容变了才重画，免得正要点的开关被换掉
  const sig = JSON.stringify([berryOn(), show.map(b => [b.key, b.qty, !!b.mute, b.end > now])]);
  if (sig === berrySig) return document.querySelectorAll("#berries .time").forEach((e, k) => { e.textContent = clock(show[k]); });
  berrySig = sig;
  $("#berries").replaceChildren(list(show.map(b => { const name = b.name.replace(/（.*）/, ""); return el("div", { className: "item plain" },
    el("span", { className: "main" }, el("b", { textContent: name }), el("small", { textContent: b.qty != null ? `背包剩 ${b.qty} 个` : "" })),
    el("span", { className: "time" + (b.end > now ? "" : " idle"), textContent: clock(b) }),
    berryOn() && el("label", { className: "bell" }, el("input", { type: "checkbox", checked: !b.mute, ariaLabel: `${name}到期提醒`, onchange: e => {
      b.mute = !e.target.checked; save(); berrySig = ""; renderBerries(); toast(`${name}${b.mute ? "不再提醒" : "到期会提醒"}`);
    } }), " 提醒")); })));
}
let berrySig = "";
// 单个都关着时，开总开关就全部打开，不然开了也没反应
const wakeBerries = () => { if (berryOn() && state.berries.every(b => b.mute)) state.berries.forEach(b => { b.mute = false; }); };
const wakeAfk = () => { if (afkOn() && state.afkMute && state.buddyMute) state.afkMute = state.buddyMute = false; };
function applyBells(text) {
  if (state.afk?.end > Date.now()) planAfk(); else scheduleAfk();
  drawBells(); berrySig = ""; save(); renderBerries(); renderAfk(); toast(text);
}
$("#notify").onchange = e => { state.notify = e.target.checked; wakeBerries(); wakeAfk(); applyBells(state.notify ? "已开启通知" : "已关闭全部通知"); };
$("#afkAll").onchange = e => { state.afkOff = !e.target.checked; wakeAfk(); applyBells(state.afkOff ? "挂机和换伙伴都不提醒了，时间照样能算" : "挂机提醒已开启"); };
$("#berryAll").onchange = e => { state.berryOff = !e.target.checked; wakeBerries(); applyBells(state.berryOff ? "果子到期不提醒了，倒计时照样能看" : "果子提醒已开启"); };
$("#ahead").onchange = e => { state.ahead = Math.min(60, Math.max(0, +e.target.value || 0)); e.target.value = state.ahead; save(); };
$("#loud").onchange = e => { chrome.storage.local.set({ mute: !e.target.checked }); toast(e.target.checked ? "到点会响一声" : "到点只弹窗，不出声"); };
$("#tryBell").onclick = async () => { const r = await chrome.runtime.sendMessage({ to: "back", do: "try" }).catch(e => String(e)), ok = r === true && await chrome.notifications.getPermissionLevel() === "granted"; $("#tryNote").hidden = false; $("#tryBad").hidden = ok; };
// 上次什么时候叫过你
async function drawLast() { const { lastBell: l, mute = false } = await chrome.storage.local.get(["lastBell", "mute"]); $("#loud").checked = !mute; $("#lastBell").textContent = l ? `上次叫你：${clockOf(l.at)}，${l.title}` : ""; }
chrome.storage.onChanged.addListener(c => { if (c.lastBell) drawLast(); });
setInterval(() => { if (!$("#berry").hidden) { renderBerries(); tickAfk(); } }, 1000);

// ---------- 挂机提醒 ----------
// 只在你点的时候读一次队伍，算好时间后交给浏览器闹钟；不碰游戏，也不在后台看游戏
const spanOf = ms => { const m = Math.max(1, Math.round(ms / 60000)), h = Math.floor(m / 60); return (h ? `${h} 小时` : "") + (h && m % 60 ? " " : "") + (m % 60 || !h ? `${m % 60} 分钟` : ""); };
const clockOf = t => { const d = new Date(t), n = new Date(), day = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(n).setHours(0, 0, 0, 0)) / 864e5); return (day === 1 ? "明天 " : day > 1 ? `${day} 天后 ` : "") + `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };
const scheduleAfk = () => save(); // 闹钟由 background.js 照存下来的数据排，这里只管存
const roadBand = cap => { const i = state.leader - 1, prev = i >= 0 ? capOf(LEADERS.filter(l => l[0] === state.region)[i]) : 2; return [Math.min(prev, cap - 1), cap - 1]; };
const SET_BUDDY = "在游戏里点开它的详情，点爱心球图标就行";
// 之后几点换谁，两页写法一样
const swapText = (plan, end) => plan.swaps.filter(s => s.ms < end - 5 * 60000).map((s, k, all) => `${k ? "再过" : "约"} ${spanOf(s.ms - (k ? all[k - 1].ms : 0))}${k ? "，" : "后它练满，"}换成${byId.get(s.to).name}。`).join("");
const koText = (id, lv) => `全队每打倒 ${buddyGoal(id, lv)} 只，它就额外得一份经验`;
const berryAt = from => { const b = state.berries.find(x => x.key === "pinap-berry"); return b && b.end > from ? { end: b.end, from } : null; }, expBerry = from => berryBoost(berryAt(from));
$("#goAfk").onclick = async () => {
  planAfk.id = (planAfk.id || 0) + 1; planAfk.t0 = Date.now(); planAfk.busy = true; afkBusy("读取你的存档"); // 正在算的那次作废
  const id = planAfk.id, stop = () => { if (id === planAfk.id) { afkIdle(); renderAfk(); } }, g = await readPage("#goAfk"); if (!g) return stop();
  if (state.region === "自定义" || !state.title || !state.follow) applyChapter(g); // 挂机练的一定是游戏里正在打的那一章
  if (state.region === "自定义" || !state.title) return stop(), warn("#goAfk", el("b", { textContent: "没认出你在打哪一章" }), el("p", { textContent: PAGE.adventure.go + "，再点一次。" }));
  if (!state.team.length) return stop(), warn("#goAfk", el("b", { textContent: "你的队伍是空的" }), el("p", { textContent: "先在游戏里放几只宝可梦进队伍，再点一次。" }));
  finish("berry");
  planAfk(true);
};
// 该设谁当伙伴、之后换谁。“变强”和“挂机提醒”都从这里拿，条件一样答案就一样
const buddyFor = (...a) => precise(() => drain(buddyForSteps(...a)));
// 选“快一点”时，伙伴和联盟也用准的算，免得两页答案不一样
const precise = f => { const was = { ...SIM }; setSim(true); try { return f(); } finally { Object.assign(SIM, was); } };
function* buddyForSteps(team, foes, cap, buddyId = state.buddy) {
  const now = Math.min(Date.now(), state.teamAt || Date.now()), args = [...roadBand(cap), cap, state.region], opt = { rate: state.xpRate, boost: expBerry(now) }, want = state.afkGoal === "full" ? 101 : +state.afkGoal;
  const at = (t, n = SIM.full) => reaches(t.map(m => ({ p: m.src, lv: m.lv })), foes, n, want), reach = t => at(t, SIM.mid); // 粗算，挑伙伴用
  // 现在的伙伴：在队里，或者在盒子里（只拿打倒奖励）
  const inTeam = team.some(m => m.src.id === buddyId), mine = !inTeam && buddyId && myMons(cap).own.get(buddyId), bench = mine && !mine.unk && mine.lv < cap ? { src: mine.src, lv: mine.lv, xp: mine.xp } : null, buddy = inTeam || bench ? buddyId : null;
  const plan = yield* buddySteps(team, args, opt, reach, { buddy, bench, relay: buddyOn() });
  return { want, args, opt, buddy, bench, plan, endOf: log => endOfLog(log, t => at(t)) };
}
// 按现在记着的队伍算一遍。时间从读到队伍那一刻起算，计算花掉的时间自动扣掉
// 联盟要开着挂：关掉或切走只会在当前房间练级，不碰天王本人，也不会往下打
const leagueNow = (...a) => precise(() => drain(leagueNowSteps(...a)));
function* leagueNowSteps(team, buddyId = state.buddy) {
  const g = leagueAt(), now = Math.min(Date.now(), state.teamAt || Date.now());
  const plan = yield* leagueSteps(team, g.list, g.at, leagueTop(), { rate: state.xpRate, berry: berryAt(now) }, { buddy: buddyId, relay: buddyOn() });
  return { ...plan, ...g, from: now };
}
// 切走挂的话，每个对手各要挂多久
const awayNow = (...a) => precise(() => drain(awayNowSteps(...a)));
function* awayNowSteps(team, buddyId = state.buddy) {
  const g = leagueAt(), now = Math.min(Date.now(), state.teamAt || Date.now());
  return yield* awaySteps(team, g.list, g.at, leagueTop(), state.afkGoal === "full" ? 101 : +state.afkGoal, { rate: state.xpRate, boost: expBerry(now), buddy: buddyId, relay: buddyOn() });
}
const awayText = s => !s ? "已经打过" : !s.ms ? s.ok ? "现在就能打" : "练满也难" : `${spanOf(s.ms)}${s.ok ? "" : "，也难"}`;
const leagueName = l => l[1].replace(/^(\S+) (.+)$/, "$2");
// 每个对手的把握。a、b：[{src|p, lv}]，b 是优化后
function leagueBox(a, b, { list: ls, at }, away = null) {
  const rates = t => t && t.length ? ls.map(l => winRate(t.map(m => ({ p: m.p || m.src, lv: m.lv })), foesOf(l))) : null, x = rates(a), y = b && rates(b), all = r => r && Math.round(r.reduce((v, n) => v * n / 100, 100));
  const cell = v => el("td", { className: v === null ? "" : toneOf(v), textContent: v === null ? "—" : `${v}%` }), row = (n, i, u, w) => el("tr", {}, el("th", { textContent: n }), cell(u), b ? cell(w) : null, away ? el("td", { className: "wait", textContent: i < 0 ? `共约 ${spanOf(away.total)}` : awayText(away.steps.find(s => s.k === i)) }) : null);
  return el("div", { className: "road league" }, el("b", { textContent: "整个联盟，每一个的通关率" }), el("small", { textContent: "按现在的等级马上去打。含门口四个训练家，每个对手之间会回血" }),
    el("table", { className: "cmp" }, b ? el("tr", {}, el("th"), el("th", { textContent: "现在" }), el("th", { textContent: "优化后" })) : away ? el("tr", {}, el("th"), el("th", { textContent: "现在" }), el("th", { textContent: "切走要挂" })) : null, ls.map((l, i) => row(leagueName(l) + (i === at ? "（正在打）" : ""), i, x && x[i], y && y[i])), row("从头一口气打完", -1, all(x), all(y))));
}
const GOAL_TEXT = { 90: "练到有 90% 把握", 70: "练到有 70% 把握", full: "全部练满" };
const OPEN_WHY = "一直开着更快：不用等练够，边练边试，输了也有经验，多打几次就过了。";
const LEAGUE_HOW = first => `要开着游戏挂：停在冒险画面、一直看得见、开最快速度，并把设置里的“黑屏时间”关掉。赢一个会自动打下一个，输了退回${first}自动重来，等级不会掉。`;
function* planLeague() {
  const seen = myMons(capFor(currentFoes())).current, team = seen.map(m => ({ src: m.src, lv: m.lv, xp: m.xp })), g = yield* leagueNowSteps(team), { now: n, swap, move, from } = g, ok = n.ms < Infinity;
  const slim = t => t.map(m => ({ id: m.src.id, lv: m.lv, xp: m.xp })), nameId = id => byId.get(id).name;
  const tip = move ? { id: move.m.src.id, lv: move.m.lv, why: ok ? move.saves ? `更快：约 ${spanOf(move.base)} → ${spanOf(move.ms)}。` : `最划算：约 ${spanOf(move.ms)}。` : `更好：约 ${spanOf(move.ms)}能打完。`, next: "" } : null;
  yield* warmLeague(team, g.list);
  const away = yield* awayNowSteps(team, n.buddy), o = away.out, ms = o ? Math.min(o.ms, AWAY.maxMs) : 0, foe = o && leagueName(g.list[o.k]), use = o && o.swap && o.swap.ms < ms - 5 * 60000 ? o.swap : null; // 换伙伴的提醒按切走挂算；一直开着的另写一句
  state.afk = { from, end: ms ? from + ms : 0, need: o ? o.ms : 0, open: ok ? { at: from + n.ms, lo: n.lo < Infinity ? from + n.lo : 0, hi: n.hi < Infinity ? from + n.hi : 0, need: n.ms, swap: swap ? { at: from + swap.swapAt, name: nameId(swap.to), save: n.ms - swap.ms } : null } : null, away: { steps: away.steps, total: away.total }, goal: foe, long: !!o && o.ms > AWAY.maxMs, title: state.title, key: chapKey(), boss: foe || `${state.region}联盟`, last: leagueName(g.list.at(-1)),
    start: 0, rate: o && o.ms <= AWAY.maxMs ? o.rate : 0, top: 0, kind: "league", cap: g.cap, at: g.at, room: leagueName(g.list[g.at]), stuckAt: g.at === leagueTop() && !away.steps[0].ms && away.steps[0].ok && g.at < g.list.length - 1,
    team: slim(team), then: slim(team), snap: false, buddy: n.buddy, tip, early: use ? from + use.end : 0, swaps: use ? [{ at: from + use.ms, from: n.buddy, to: use.to, fromName: nameId(n.buddy), toName: nameId(use.to), save: Math.round((o.ms - use.end) / 60000) }] : [] };
}
// 每个对手的通关率先算好，画卡片时就不用再等
function* warmLeague(team, list) { for (const l of list) { yield `看看打${leagueName(l)}的把握`; winRate(team.map(m => ({ p: m.src, lv: m.lv })), foesOf(l)); } }
// 一小步一小步地算，每步之间把进度写出来，侧边栏不会卡住。中途又点了一次，就丢掉旧的重新算
// 停下来的时候别的页面可能也在算，所以两个全局设置（SIM、capFix）每一步都换进换出
const pause = () => new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); }); // 不用 setTimeout：切走以后浏览器会把它拖得很慢
const afkBusy = text => {
  const out = $("#afkOut"); let box = out.querySelector(".sim");
  if (!box) out.replaceChildren(box = el("div", { className: "sim", role: "status" }, el("i"), el("span", {}, el("b"), el("small"))));
  const s = Math.floor((Date.now() - planAfk.t0) / 1000); box.querySelector("b").textContent = `正在算${s ? `，已经 ${s} 秒` : "…"}`; if (text) box.querySelector("small").textContent = text;
  $("#goAfk").textContent = "正在算，请等一下…"; $("#goAfk").setAttribute("aria-busy", "true");
};
const afkIdle = () => { planAfk.busy = false; $("#goAfk").textContent = "我要离开了，算算多久"; $("#goAfk").removeAttribute("aria-busy"); };
async function planAfk(asked = false) {
  const id = planAfk.id = (planAfk.id || 0) + 1; if (!planAfk.busy) planAfk.t0 = Date.now(); planAfk.busy = true; planAfk.asked = asked || !!planAfk.asked;
  afkBusy("准备中"); await pause(); if (id !== planAfk.id) return;
  const g = leagueAt() ? planLeague() : planRoad(); let fix = { ...capFix }, last = Date.now(), text = "", got;
  try {
    for (;;) {
      const mine = { ...capFix }; Object.assign(capFix, fix); let x; try { x = precise(() => g.next(got)); got = undefined; } finally { fix = { ...capFix }; Object.assign(capFix, mine); }
      if (x.done) break;
      if (x.value.jobs) { const { jobs, text: t } = x.value; afkBusy(t); got = await helpers(jobs, n => id === planAfk.id && afkBusy(`${t}（${n}/${jobs.length}）`)); if (id !== planAfk.id) return; last = Date.now(); continue; }
      text = x.value || text;
      if (Date.now() - last > 40) { afkBusy(text); await pause(); if (id !== planAfk.id) return; last = Date.now(); }
    }
  } catch (e) { console.warn(e); afkIdle(); planAfk.asked = false; $("#afkOut").replaceChildren(el("div", { className: "note" }, el("p", { textContent: "这次没算出来，再点一次试试。" }))); return; }
  const sec = Math.max(1, Math.round((Date.now() - planAfk.t0) / 1000)), tell = planAfk.asked; planAfk.asked = false; afkIdle();
  if (state.afk) Object.assign(state.afk, { doneAt: Date.now(), sec }); scheduleAfk(); save(); renderAfk();
  if (tell) { toast(`算好了，用了 ${sec} 秒`); const c = $("#afkOut .afk"); if (c) { c.classList.add("fresh"); if (!$("#berry").hidden) c.scrollIntoView({ block: "nearest", behavior: "smooth" }); } }
}
function* planRoad() {
  const foes = currentFoes(), cap = capFor(foes), now = Math.min(Date.now(), state.teamAt || Date.now()), seen = myMons(cap).current;
  const team = seen.map(m => ({ src: m.src, lv: m.lv, xp: m.xp })), rateOf = t => winRate(t.map(m => ({ p: m.src, lv: m.lv })), foes);
  yield "看看现在打不打得过";
  const start = rateOf(team), { want, plan: { now: { log, swaps }, move }, args, opt, buddy, bench, endOf } = yield* buddyForSteps(team, foes, cap);
  // 两次提醒：该换伙伴的时间；按“没换”算、练够了的时间。换好点一下就从那时起重新算
  const swapped = endOf(log), alone = swaps.length ? awayPlan(team, ...args, { ...opt, buddy, bench }) : log, first = swaps[0], worth = !!first && first.ms < swapped - 5 * 60000 && endOf(alone) - swapped >= 5 * 60000;
  yield "看看练到几级能过"; const hit = alone[firstReach(alone, t => reaches(t.map(m => ({ p: m.src, lv: m.lv })), foes, SIM.full, want))] || null;
  const most = AWAY.maxMs, end = alone[alone.length - 1], best = hit || end, ms = Math.min(best.ms, most), then = alone.filter(x => x.ms <= ms).pop();
  const tip = best.ms && move ? { id: move.m.src.id, lv: move.m.lv, why: move.saves ? `更快：约 ${spanOf(swapped)} → ${spanOf(endOf(move.log))}。` : `最划算：约 ${spanOf(endOf(move.log))}。`, next: swapText(move, endOf(move.log)) } : null;
  const slim = t => t.map(m => ({ id: m.src.id, lv: m.lv, xp: m.xp }));
  state.afk = { from: now, end: ms ? now + ms : 0, need: best.ms, title: state.title, key: chapKey(), boss: foeName(), start, rate: rateOf(then.team), top: rateOf(end.team), kind: !best.ms ? (start >= want || state.afkGoal === "full" && start >= 70 ? "ready" : "stuck") : !hit && state.afkGoal !== "full" ? "stuck" : best.ms > most ? "long" : hit ? "hit" : state.afkGoal === "full" && end.team.every(m => m.lv >= cap) ? "full" : "stuck",
    cap, team: slim(team), then: slim(then.team), snap: true, buddy, tip,
    early: worth ? now + swapped : 0, swaps: worth ? [{ at: now + first.ms, from: first.from, to: first.to, fromName: byId.get(first.from).name, toName: byId.get(first.to).name, save: Math.round((endOf(alone) - swapped) / 60000) }] : [] };
}
// 队伍换了人，或者“现在就能打/打不过”的结论所用的等级变了：旧结论作废，按新队伍重算
function freshAfk() {
  const a = state.afk; if (!a || !state.team.length || a.key !== chapKey()) return;
  const ids = t => t.map(m => m.id).sort((x, y) => x - y).join(), lvs = t => t.map(m => `${m.id}:${m.lv}`).sort().join();
  if (a.end > Date.now() && (a.buddy || null) !== (state.buddy || null) || ids(a.team) !== ids(state.team) || (!a.end && lvs(a.team) !== lvs(state.team))) planAfk();
}
// 联盟一直开着挂的话，什么时候打完。只写出来，不弹通知
const openLine = a => el("div", { className: "time none" }, el("span", { className: "what", textContent: "打完联盟" }), el("div", {}, el("b", { textContent: `约 ${clockOf(a.open.at)}` }), el("p", { textContent: `一直开着、游戏没被盖住时看这个。大约还要 ${spanOf(a.open.need)}${a.open.lo && a.open.hi ? `（${clockOf(a.open.lo)} 到 ${clockOf(a.open.hi)}）` : ""}。不弹通知。${a.open.need < a.need ? OPEN_WHY : ""}${a.open.swap ? `约 ${clockOf(a.open.swap.at)}把伙伴换成${a.open.swap.name}，能省约 ${spanOf(a.open.swap.save)}。` : ""}` })));
// 两个时间分两行写：该换伙伴、回来通关，各自倒计时。不用换也写出来，免得分不清
function afkTimes(a) {
  const s = a.swaps?.[0], due = s && s.at <= Date.now(), lg = a.kind === "league", goal = lg ? a.long || a.rate < 70 ? "回来收经验" : `回来打${a.goal}` : a.kind === "long" ? "回来收经验" : a.rate >= 70 ? `回来打${a.boss}` : "回来看看";
  const line = (name, at, note, cls = "", ...more) => el("div", { className: "time " + cls }, el("span", { className: "what", textContent: name }), el("div", {}, el("b", { textContent: at ? clockOf(at) : buddyOn() && !a.tip ? "不用换" : "—" }), at && at > Date.now() ? Object.assign(el("small", { className: "left" }), { at }) : null, el("p", { textContent: note }), ...more));
  const gain = s ? `按时换能省约 ${spanOf(s.save * 60000)}，${a.kind === "long" || a.long ? "能更快练到" : `提前到约 ${clockOf(a.early)}`}。` : "";
  const none = !buddyOn() ? "换伙伴的提醒关着。" : !a.buddy ? a.tip ? "还不知道你现在的伙伴是谁，先看下面的建议。" : "没有伙伴，也不用设。" : a.tip ? `现在是${byId.get(a.buddy).name}。有更快的，看下面。` : lg ? `回来之前一直用${byId.get(a.buddy).name}就行。` : `一直用${byId.get(a.buddy).name}就行。`;
  return el("div", { className: "times" },
    s ? line("换伙伴", s.at, (due ? `${s.fromName}练满了，现在去换成${s.toName}。` : `${s.fromName}到时练满，换成${s.toName}。`) + gain, due ? "due" : "", due ? el("button", { textContent: "换好了，重新算", onclick: () => { state.buddy = s.to; staleGrow(); save(); $("#goAfk").click(); } }) : null) : line("换伙伴", 0, none, "none"),
    line(goal, a.end, lg ? `切走、打别的游戏时看这个。${a.long ? "一次最多补算 8 小时，先回来收一次。" : `到时约 ${a.rate}%。`}${afkOn() && !state.afkMute ? "到点会叫你。" : "提醒关着，到时不会叫你。"}${s ? "这是按没换伙伴算的。" : ""}` : s ? "按一直不换伙伴算的。换好后点一下，这个时间会改。" : afkOn() && !state.afkMute ? "到时弹通知叫你。" : "提醒关着，到时不会叫你。"),
    lg && a.open ? openLine(a) : null);
}
function renderAfk() {
  if (planAfk.busy) return drawBuddy();
  const a = state.afk, out = $("#afkOut"); $(`#afkGoal [value="${state.afkGoal}"]`).checked = true;
  drawBuddy(); if (!a) return out.replaceChildren();
  const lead = `${a.boss}：现在 ${a.start}%`, ups = a.team.map((m, i) => a.then[i].lv > m.lv ? `${byId.get(m.id).name} ${m.lv}→${a.then[i].lv}` : null).filter(Boolean), over = a.end && a.end <= Date.now();
  const stay = "让游戏停在冒险画面，并且一直看得见（可以缩小放旁边，别切标签、别最小化、别被别的窗口整个挡住），走到馆主面前会自己打。";
  const lg = a.kind === "league" && leagueAt();
  const say = lg ? over ? [a.rate >= 70 ? `可以回来打${a.goal}了` : "到时间了，回来收经验", [a.rate >= 70 ? `让游戏露出来，它会自己打。赢了会自动进下一个房间：想接着挂就这时切走，再点上面的按钮算下一个要挂多久。` : "先等它补算完，再点上面的按钮重新算。"]]
    : [a.end ? "" : a.open ? "现在就能一路打完，不用挂" : "照现在这支队伍，很难打完", [a.stuckAt && a.end ? `走之前最好先开着打赢${a.room}，等级上限会放开，经验也更多。赢了再切走。` : "", a.open ? LEAGUE_HOW(leagueName(lg.list[0])).replace("要开着游戏挂：", "一直开着挂：") : `一直开着挂 48 小时，多半也打不到${a.last}。先去“变强”页看看换谁、进化谁。`, a.end ? `切走挂：只在${a.room}那里打门口的训练家练级，不打本人，所以要回来推。` : ""]]
    : a.kind === "ready" ? ["现在就能打，不用挂机", [`${lead}。${stay}`]]
    : !a.end ? ["光练级打不过", [`${lead}，六只都已经到上限 Lv.${a.cap} 了。去“变强”页看看换谁、进化谁。`]]
    : over ? ["到时间了，回去看看", [`${a.boss}：估计已经练到 ${a.rate}%。${a.rate >= 70 ? stay : ""}`, "先在游戏里等它补算完经验，再点上面的按钮重新算，就知道练得够不够。"]]
    : [`大约 ${spanOf(a.end - a.from)}后回来（${clockOf(a.end)}）`, [`${lead}，到时约 ${a.rate}%。`,
      a.kind === "long" ? `要练到你选的程度约需 ${spanOf(a.need)}，但游戏一次最多补算 8 小时，所以到 8 小时先叫你回来收一次。` : a.kind === "stuck" && a.top >= 70 ? `练满也只到 ${a.top}%，没有你选的那么稳，但可以试：没过会从这一章开头自动再来。想更稳就去“变强”页看看换谁。` : a.kind === "stuck" ? `光练级不够：全部练到上限 Lv.${a.cap} 也只有 ${a.top}%。先去“变强”页看看换谁、进化谁，会快得多。${a.need > AWAY.maxMs ? "真要挂的话，游戏一次最多补算 8 小时，到时叫你。" : ""}` : a.kind === "full" ? `六只那时都到上限 Lv.${a.cap}。` : "",
      ups.length ? `升级：${ups.join("，")}。` : ""]];
  out.replaceChildren(el("div", { className: "afk" + (over || a.kind === "ready" ? " now" : "") }, a.doneAt ? el("p", { className: "done", textContent: `✓ ${clockOf(a.doneAt)} 算好的，用了 ${a.sec} 秒` }) : null, autoNote(), a.end && !over ? afkTimes(a) : el("b", { textContent: say[0] }), lg && !a.end && a.open ? el("div", { className: "times" }, openLine(a)) : null, say[1].filter(Boolean).map(t => el("p", { textContent: t })),
    el("p", { className: "hint", textContent: `按 ${clockOf(a.from)} 读到的队伍算：${a.team.map(m => byId.get(m.id).name + m.lv).join("、")}。换了人要重新算。` }),
    lg && !over ? el("div", { className: "far" }, el("label", {}, "最远打到过 ", el("select", { id: "leagueFar", onchange: e => { state.leagueTop = { region: state.region, at: +e.target.value }; state.far = null; renderCtx(); planAfk(); toast("已按这个上限重新算"); } }, lg.list.map((l, i) => i < lg.at ? null : el("option", { value: i, selected: i === leagueTop(), textContent: leagueName(l) })))),
      el("p", { className: "hint", textContent: `等级上限按最远打到过的算，现在是 Lv.${a.cap}，被打回前面也不会降。${farLeader() >= state.leader ? "这是从存档里读到的。" : "不对就自己改一下。"}` })) : null,
    lg && !over ? leagueBox(a.team.map(m => ({ src: byId.get(m.id), lv: m.lv })), null, lg, a.away) : null,
    a.tip && !over ? el("div", { className: "tip" }, el("p", {}, "把 ", el("b", { textContent: byId.get(a.tip.id).name }), ` 设成伙伴${a.tip.why}${a.tip.next || ""}队里的伙伴战斗经验 +30%，${koText(a.tip.id, a.tip.lv)}。${SET_BUDDY}。`),
      el("button", { textContent: "设好了，按这个算", onclick: () => { state.buddy = a.tip.id; staleGrow(); planAfk(); toast("已按新的伙伴重新算"); } })) : null,
    a.kind === "stuck" || lg && !a.open ? el("button", { textContent: "去变强页", onclick: () => switchTab("grow") }) : null,
    a.end && !over ? el("div", { className: "set" }, el("label", { className: "bell" }, el("input", { type: "checkbox", id: "afkBell", checked: afkOn() && !state.afkMute, disabled: !afkOn(), onchange: e => { state.afkMute = !e.target.checked; scheduleAfk(); save(); renderAfk(); toast(state.afkMute ? "到时不提醒" : "到时会提醒"); } }), afkOn() ? " 到时弹通知" : " 提醒关着，到时不会弹通知"),
      el("button", { textContent: "取消", onclick: () => { state.afk = null; scheduleAfk(); save(); renderAfk(); } })) : null,
    !!a.end && el("p", { className: "hint", textContent: state.xpRate === 1 ? "这是估算，可能差几成。挂机回来后再算一次，下次会更准。" : "这是估算，已经按你上次实际涨的经验校准过。" })));
  tickAfk();
}
// 现在的伙伴：读到就自动选上，也可以自己选
function drawBuddy() {
  const ids = [...new Set(state.team.map(m => m.id))], b = state.buddy, box = b && !ids.includes(b) ? [b] : [];
  $("#buddyPick").replaceChildren(el("option", { value: "", textContent: "没有 / 不知道" }), ...[...ids, ...box].map(id => el("option", { value: id, textContent: byId.get(id).name + (box.includes(id) ? "（在盒子里）" : "") })));
  $("#buddyPick").value = b || ""; $("#buddyBell").checked = buddyOn(); $("#buddyBell").disabled = !afkOn();
}
$("#buddyPick").onchange = e => { state.buddy = +e.target.value || null; staleGrow(); save(); if (state.afk?.end > Date.now()) planAfk(); };
$("#buddyBell").onchange = e => { state.buddyMute = !e.target.checked; save(); if (state.afk?.end > Date.now()) planAfk(); toast(state.buddyMute ? "不提醒换伙伴，时间按一直用同一只算" : "伙伴练满会提醒你换"); };
// 每秒只改倒计时；到点了、到了该换伙伴的时候才重画
function tickAfk() {
  const a = state.afk, left = [...document.querySelectorAll("#afkOut .left")]; if (!a || !left.length) return;
  if (a.end <= Date.now() || a.swaps?.[0]?.at <= Date.now() && !document.querySelector("#afkOut .time.due")) return renderAfk();
  left.forEach(n => { n.textContent = `还有 ${spanOf(n.at - Date.now())}`; });
}
$("#afkGoal").onchange = e => { state.afkGoal = e.target.value; staleGrow(); save(); if (state.afk || planAfk.busy) $("#goAfk").click(); };
// 挂机回来读到队伍：换了章节就取消；还是这一章就拿实际涨的经验校准速度
function backFromAfk() {
  const a = state.afk; if (!a) return;
  if (state.follow && a.key !== chapKey()) { if (a.end > Date.now()) toast("已经换了章节，上一章的挂机提醒取消了"); state.afk = null; scheduleAfk(); renderAfk(); return; }
  const ms = Math.min(Date.now() - a.from, AWAY.maxMs); if (!a.snap || ms < 20 * 60000 || a.key !== chapKey()) return;
  // 比较还没到上限的那几只一共涨了多少，反推速度倍数
  const pairs = a.team.map(m => [m, state.team.find(x => x.id === m.id)]).filter(([m, t]) => t && t.lv && t.lv < a.cap && t.lv >= m.lv && m.id !== a.buddy && !(a.swaps || []).some(s => s.to === m.id)); // 伙伴涨得特别快，不拿来比
  if (pairs.length < 2) return;
  const start = a.team.map(s => ({ src: byId.get(s.id), lv: s.lv, xp: s.xp })), boost = expBerry(a.from), total = f => pairs.reduce((x, [m, t]) => x + f(m, t), 0), real = total((m, t) => xpGained(m, t));
  const guess = r => { // 模拟到同样的时间，最后不满一级的零头也算上
    let t = start.map(m => ({ ...m })), got = 0; const log = awayPlan(t, ...roadBand(a.cap), a.cap, state.region, { rate: r, boost, limit: ms, buddy: a.buddy });
    log.forEach((x, k) => { const to = k + 1 < log.length ? log[k + 1].ms : ms, v = xpPerHour(x.team.map(m => ({ p: m.src, lv: m.lv })), ...roadBand(a.cap), state.region) * r / 3600000; for (let q = x.ms; q < to; q += 60000) got += v * Math.min(60000, to - q) * boost(q); });
    return got * pairs.length;
  };
  if (real < guess(0.2)) return; // 还没补算完
  a.snap = false; if (real > guess(3)) return; // 差太多，多半是喂了糖果，不算
  let lo = 0.2, hi = 3; for (let k = 0; k < 14; k++) { const r = Math.sqrt(lo * hi); if (guess(r) < real) lo = r; else hi = r; }
  const r = Math.sqrt(lo * hi); state.xpRate = state.xpRate === 1 ? r : Math.sqrt(state.xpRate * r);
}

// ---------- 启动 ----------
const WITH_FOES = ["team", "grow", "trade", "dex"]; // 这几页的结果和对手有关
function switchTab(id) {
  document.querySelectorAll(".warn").forEach(x => x.remove());
  document.querySelectorAll("section").forEach(s => s.hidden = s.id !== id);
  document.querySelectorAll("nav button").forEach(b => b.ariaSelected = b.dataset.tab === id);
  $("#foeBox").hidden = !WITH_FOES.includes(id);
  if (id === "team" || id === "grow") placeBy();
  if (id === "grow") renderRes();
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
  state.candy ??= (await chrome.storage.local.get("saveRare")).saveRare ? "norare" : "all"; drawGrowOpts();
  setSim(state.slow); $(`#slowBy [value="${+state.slow}"]`).checked = true;
  $("#tSort").value = state.tSort; $(`#goBy [value=${state.goBy}]`).checked = true; setTradeView(state.tView); $("#tSil").checked = state.tSil;
  fillLeaders(); renderBox(); renderFoes();
  switchTab(state.tab && Object.keys(state.box).length ? state.tab : "guide"); // 没用过的人先看指引
})();
