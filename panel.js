const $ = s => document.querySelector(s);
const COLORS = ["#6f6f5c","#a8372f","#5f6fc0","#8a3f8a","#94712a","#7d6c2f","#66761a","#5e4c86","#5c6f7c","#bd4f14","#2c68bd","#3c7a30","#8d6b00","#c03a68","#2b7f86","#5a3fc4","#54453a","#b0457f"];
const HOSTS = /^https:\/\/pokecatch-online\.(app|pages\.dev|netlify\.app)\//;
const state = { mons: {}, manual: {}, legacy: null, box: {}, locked: {}, team: [], cap: null, follow: false, title: "", berries: null, notify: true, tab: null, done: {}, goBy: "now", tView: "all", ahead: 5, region: "关都", leader: 0, tSort: "rec", tNo: false, tSil: false, items: {}, itemsAt: 0, money: null, budget: null, thrift: false, saveRare: false, slow: false, shop: null, teamAt: 0, afk: null, afkGoal: "90", afkMute: false, afkOff: false, berryOff: false, xpRate: 1, buddy: null, buddyMute: false, dexView: "here", wildSeen: null, leagueTop: null };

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
function pic(p, { src = thumbs[p.id], sil = false, big = false } = {}) {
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
// 同时开着几个侧边栏时互相同步盒子，免得旧的把新的盖掉
const others = new BroadcastChannel("pokecatch-box"), shared = () => ({ mons: state.mons, manual: state.manual, legacy: state.legacy, team: state.team });
const save = () => { others.postMessage(shared()); return chrome.storage.local.set(state); };
others.onmessage = e => { Object.assign(state, e.data); rebuildBox(); renderBox(); };
// 每一只都按游戏里的编号记在 mons 里；box（种类→最高等级）和 locked 由它推出来
function rebuildBox() {
  state.box = {}; state.locked = {};
  const put = (id, lv) => { state.box[id] = Math.max(state.box[id] || 0, lv || 0) || null; };
  Object.entries(state.manual).forEach(([id, lv]) => put(id, lv));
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
// 练到上限的，游戏会把经验条画满：谁没到 100 级却是满格，上限就是它的等级，也就知道最远打到了哪一个。认不出返回 -1
const leagueSeen = g => {
  const full = state.team.filter(m => m.lv && m.lv < 100 && m.xp >= 99.9); if (!full.length) return -1;
  const lv = Math.max(...full.map(m => m.lv)), k = g.list.findIndex(l => capOf(l) === lv);
  return state.team.some(m => m.lv > lv || m.lv === lv && m.xp > 0 && m.xp < 99.9) ? -1 : k < 0 ? -1 : Math.max(k, g.at);
};
const leagueTop = () => { const g = leagueAt(); if (!g) return 0; capFix.l = null; if (state.leagueTop?.sure && state.leagueTop.region === state.region) return Math.min(g.list.length - 1, Math.max(g.at, state.leagueTop.at)); const seen = leagueSeen(g); if (seen >= 0) return seen; let k = Math.max(g.at, state.leagueTop?.region === state.region ? Math.min(state.leagueTop.at, g.list.length - 1) : 0); capFix.l = null; while (k < g.list.length - 1 && state.team.some(m => { const c = capOf(g.list[k]); return m.lv > c || m.lv === c && m.xp > 0 && m.xp < 99.9; })) k++; return k; }; // 等级超过上限、或到了这个等级还在涨经验，说明早就打过去了
const keepTop = () => { if (leagueAt()) state.leagueTop = { ...(state.leagueTop?.sure && state.leagueTop.region === state.region && { sure: true }), region: state.region, at: leagueTop() }; }; // 记住，以后没有谁满格时也还知道
const leagueCap = () => { const g = leagueAt(); if (!g) return 0; const k = leagueTop(); capFix.l = null; return capOf(g.list[k]); };
const leadersLeft = () => { const a = LEADERS.filter(l => l[0] === state.region).slice(state.leader); capFix.l = null; const open = a.length ? Math.max(capHere(), leagueCap()) : 0; if (open) { capFix.lv = Math.max(open, capOf(a[0])); capFix.l = a[0]; } return a; };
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
// 这个函数在游戏页里运行一次：只收集可见文字，不点击、不修改、不读存档
function collectText() {
  const out = [], seen = new Set();
  const ctxOf = e => {
    const list = [];
    for (let n = e, i = 0; n && i < 5; n = n.parentElement, i++) {
      const s = (n.innerText || "").replace(/\s+/g, " ").trim();
      if (s.length > 90) break;
      if (s && s !== list[list.length - 1]) list.push(s);
    }
    return list; // 由小到大的几层上下文
  };
  const push = (e, t) => {
    t = (t || "").replace(/\s+/g, " ").trim();
    if (!t || t.length > 120 || out.length >= 6000) return;
    const ctx = ctxOf(e), key = t + "|" + ctx;
    if (!seen.has(key)) { seen.add(key); out.push({ t, ctx }); }
  };
  for (const e of document.body.querySelectorAll("*")) {
    if (["SCRIPT", "STYLE", "NOSCRIPT"].includes(e.tagName)) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || (e.checkVisibility && !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))) continue;
    for (const c of e.childNodes) if (c.nodeType === 3) push(e, c.data);
    for (const a of ["title", "aria-label", "alt"]) if (e.hasAttribute(a)) push(e, e.getAttribute(a));
  }
  return out;
}
// 读取游戏里带编号的格子。剪影只是图片加了遮罩，编号仍在图片地址里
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
  const xpOf = e => parseFloat(e.querySelector("[class*=xp] > div, [class*=xp] > i")?.style.width) || 0; // 经验条走了百分之几
  const chap = document.querySelector("#chapter-btn");
  const mons = all(".pc-cell:not(.ghost), .slot.filled").filter(e => !e.closest("#pen-grid, [id^=evt-], [id^=screen-e]") && !e.classList.contains("lent")).map(e => ({
    uid: e.dataset.uid || "", id: idOf(e), src: srcOf(e), shiny: !!e.querySelector(".shiny-ico"), xp: xpOf(e), t: (e.title || "") + " " + txt(e.querySelector(".lvl, .lv")),
    lock: e.dataset.out === "team" ? "" : e.classList.contains("ug-out") ? "out" : e.matches(".away, .evt-lock") ? "region" : ""
  }));
  // 当前队伍：优先读正式队伍栏；滚动后出现的迷你栏是同一支队伍，不能重复算
  const teamEls = ["#team-slots .slot.filled", "#team-mini .slot.filled", ".tr-row[data-team-uid]", ".slot.filled[data-team-uid]"].map(q => [...document.querySelectorAll(q)].filter(vis)).find(x => x.length) || [];
  const team = [...new Map(teamEls.map(e => [e.dataset.teamUid || e.dataset.uid || e, e])).values()].slice(0, 6)
    .map(e => ({ id: idOf(e), src: srcOf(e), shiny: !!e.querySelector(".shiny-ico"), xp: xpOf(e), buddy: !!e.querySelector(".slot-buddy, .dc-buddy.on"), t: txt(e.querySelector(".lv, .tr-lv")) }));
  // 伙伴的爱心标记只有“队伍/电脑”页上有：队伍格子里，或者电脑的格子里
  const buddySeen = teamEls.length > 0 && !!teamEls[0].closest("#team-slots"), pcBuddy = idOf(all(".pc-cell").find(e => e.querySelector(".buddy-ic")));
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
  const picking = all(".ot-pickdlg").length > 0, species = all(".ot-cell.ot-sp").map((e, i) => ({ at: i + 1, pos: cellAt.get(e), get: side(e.querySelector(".ot-box.get")), note: txt(e.querySelector(".ot-cell-s")), can: e.classList.contains("can") || !!e.querySelector(".ot-box.have") })).filter(o => o.get);
  // 果子：右上角正在生效的倒计时，以及背包里的数量
  const arena = document.querySelector("#arena");
  const buffs = { seen: !!arena && vis(arena) && !document.body.classList.contains("titled"), on: [...document.querySelectorAll("#buff-stack .buff-pill")].map(e => ({ key: e.dataset.k, name: e.getAttribute("aria-label") || "", t: txt(e.querySelector("b")) })),
    bag: [...document.querySelectorAll("#bag-panel .bag-cell[data-k$='-berry']")].map(e => ({ key: e.dataset.k, qty: +txt(e.querySelector(".bag-qty")).replace(/\D/g, "") || 0 })) };
  if (!buffs.seen) buffs.on = []; // 不在冒险画面时，藏着的倒计时可能是旧的
  const scr = document.querySelector(".screen.active");
  const page = { titled: document.body.classList.contains("titled"), id: scr ? scr.id.replace("screen-", "") : "", name: txt(document.querySelector("#tabs [data-screen].active .l")) };
  const cash = txt(document.querySelector("#money")), unit = /[万萬]/.test(cash) ? 1e4 : /[亿億]/.test(cash) ? 1e8 : /[mM]/.test(cash) ? 1e6 : /[kK]/.test(cash) ? 1e3 : 0;
  const money = !/\d/.test(cash) ? null : unit ? Math.round(parseFloat(cash.replace(/[^\d.]/g, "")) * unit) : +cash.replace(/\D/g, "");
  // 打开着的背包窗口：糖果和进化道具
  const cells = all(".bag-modal .bag-cell[data-k]"), bag = cells.length ? Object.fromEntries(cells.map(e => [e.dataset.k, +txt(e.querySelector(".bag-qty")).replace(/\D/g, "") || 0])) : null;
  // 商店页：每件商品开没开、已有几个、没开的话写着什么条件
  const goods = all("#shop-grid .sh-item[data-id]"), selling = goods.some(e => e.classList.contains("sh-sell"));
  const shop = goods.length ? { selling, list: Object.fromEntries(goods.map(e => [e.dataset.id, { open: !e.classList.contains("locked"), n: /\d/.test(txt(e.querySelector(".have, .sh-owned b"))) ? +txt(e.querySelector(".have, .sh-owned b")).replace(/\D/g, "") : null, why: txt(e.querySelector(".sh-find, .sh-lock")) }])) } : null;
  return { page, buddySeen, pcBuddy, money, bag, shop, buffs, title: chap ? txt(chap.querySelector("small")) + " " + txt(chap.querySelector("b")) : "", titleLv: txt(chap?.querySelector(".ac-lvl")), mons, team, wild, offers, species, drawer, picking };
}
// 读游戏存在这个浏览器里的存档。只读这一项，只挑下面这些内容带回来：宝可梦、队伍、伙伴、金币、道具、果子、打到第几章
// 从不写入；登录信息存在别的项里，不碰；团体战、抽取之类的记录也不带回来
function collectSave() {
  try {
    const text = localStorage.getItem("gachamon-save-v1"); if (!text) return null;
    const s = JSON.parse(text), z = s?.fmt === 2 && s.mz, num = v => Number.isFinite(v) ? v : 0;
    if (!z && !Array.isArray(s?.mons)) return null;
    // 省空间的写法：每一只是 [编号, 图鉴号, 等级, 经验, 地区第几个, 地点, 时间, 其余]
    const mons = z ? (z.m || []).map(a => Array.isArray(a) ? { uid: a[0], id: a[1], level: a[2], xp: a[3], reg: a[4] == null ? undefined : z.r?.[a[4]], ...(a[7] || {}) } : a) : s.mons;
    const slim = (m, out) => m && m.id && m.uid && !m.lent ? { uid: String(m.uid), id: m.id, lv: num(m.level), raw: num(m.xp), rank: num(+m.rank), shiny: !!m.shiny, reg: m.reg || "kanto", out } : null;
    const list = [...mons.map(m => slim(m, false)), ...(s.pension?.mons || []).map(x => slim(x?.mon, true)), ...(s.under?.slots || []).flatMap(x => x?.mons || []).map(m => slim(m, true)),
      ...[s.tradeOut, ...(s.worldOuts || []), ...(s.mktOut || [])].map(x => slim(x?.mon, true))].filter(Boolean);
    if (!list.length) return null;
    return { mons: list, team: (s.team || []).map(String), buddy: s.buddy?.uid ? String(s.buddy.uid) : "", money: Number.isFinite(s.money) ? s.money : null,
      items: Object.fromEntries(Object.entries(s.items || {}).filter(x => Number.isFinite(x[1]))), buffs: Object.values(s.buffs || {}).filter(b => b?.key && Number.isFinite(b.until) && (!b.side || !s.link || b.side === s.link.side)).map(b => ({ key: b.key, until: b.until })),
      link: s.link ? { to: s.link.to, side: s.link.side } : null, chapter: s.adv?.chapter ?? null, unlocked: s.adv?.unlocked ?? null };
  } catch { return null; } // 格式变了就当没有，照旧看画面
}
// 读之前先看游戏停在哪一页，不对就在按钮下面说清楚该去哪
const PAGE = {
  team: { name: "队伍/电脑", go: "在游戏菜单里点“队伍/电脑”" },
  adventure: { name: "冒险", go: "点游戏左上角的章节卡片（窄窗口点“冒险”），回到冒险画面" },
  trade: { name: "交换", go: "在游戏菜单里点“娱乐 → 交换”" },
  shop: { name: "商店", go: "在游戏菜单里点“商店”" }
};
function warn(btn, ...kids) {
  const at = $(btn).closest(".two") || $(btn).closest("#ctx") || $(btn);
  document.querySelectorAll(".warn").forEach(x => x.remove());
  if (kids.length) at.after(el("div", { className: "warn", role: "alert" }, kids));
}
// ok：能读的页面；返回 null 表示没读成，提示已经写好
async function readPage(btn, ok) {
  warn(btn);
  const g = await runInGame(collectGame, btn); if (!g) return null;
  if (g.page.titled) return warn(btn, el("b", { textContent: "游戏还在标题画面" }), el("p", { textContent: "先进入你的存档，再点一次。" })), null;
  g.wrong = !!g.page.id && !ok.includes(g.page.id); // 认不出页面时（游戏改版）不拦
  g.where = PAGE[g.page.id]?.name || g.page.name || "别的";
  return g;
}
const wrongPage = (btn, g, ok) => warn(btn, el("b", { textContent: `游戏现在停在“${g.where}”页，这里读不了` }), el("p", { textContent: `${ok.map(k => PAGE[k].go).join("，或者")}，再点一次。` }));
const chapKey = () => leagueAt() ? `${state.region}|联盟` : `${state.region}|${state.leader}`; // 联盟会自己往下打，算同一件事
// 把存档里的内容并进这次读到的 g。画面上看得到的（队伍、经验条、果子倒计时）更新鲜，以画面为准
function takeSave(g, s) {
  const onSide = m => !s.link || (s.link.side === "from" ? m.reg !== s.link.to : m.reg === s.link.to), reg = parseChapter(g.title)?.region || state.region;
  const pct = m => m.lv >= 100 ? 100 : Math.min(99, Math.max(0, m.raw / (xpNeed(m.lv) * (REGION_XP[reg] || 1) * 1.5 ** m.rank) * 100)), mons = {};
  for (const m of s.mons) {
    const id = baseId(m.id); if (!id || !m.lv) continue; const old = state.mons[m.uid], force = m.out && old?.force;
    mons[m.uid] = { id, lv: m.lv, lock: !onSide(m) ? "region" : m.out && !force ? "out" : "", shiny: m.shiny, xp: pct(m), ...(force && { force: true }) };
  }
  if (!Object.keys(mons).length) return;
  g.saved = { all: Object.keys(mons).length, ok: Object.values(mons).filter(m => !m.lock).length, fresh: Object.keys(mons).filter(u => !mons[u].lock && !(u in state.mons)).length };
  if (state.legacy) state.manual = {}; state.legacy = false; state.mons = mons; rebuildBox();
  const has = new Map(s.mons.map(m => [m.uid, m]));
  if (!g.team.length) g.team = s.team.map(u => has.get(u)).filter(Boolean).slice(0, 6).map(m => ({ id: String(m.id), src: null, shiny: m.shiny, xp: pct(m), buddy: false, t: `Lv.${m.lv}` }));
  const pal = has.get(s.buddy); g.pal = pal ? baseId(pal.id) : null;
  if (s.money !== null) g.money = s.money;
  state.items = Object.fromEntries([...Object.keys(CANDY), RARE, ...Object.keys(EVO_ITEMS)].map(k => [k, s.items[k] || 0])); state.itemsAt = Date.now();
  if (!g.buffs.seen) { g.buffs.on = s.buffs.filter(b => b.until > Date.now()).map(b => { const t = Math.floor((b.until - Date.now()) / 1000), two = n => String(n).padStart(2, "0"); return { key: b.key, name: "", t: `${Math.floor(t / 3600)}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}` }; }); g.buffs.all = true; }
  g.buffs.bag = (state.berries || []).filter(b => b.key).map(b => ({ key: b.key, qty: s.items[b.key] || 0 }));
  g.ahead = s.unlocked !== null && s.chapter !== null ? Math.max(0, s.unlocked - s.chapter) : null; // 最远打到的，比正在打的靠后几章
}
async function runInGame(func, btn) {
  const tabs = (await chrome.tabs.query({})).filter(t => HOSTS.test(t.url || ""));
  const tab = tabs.find(t => t.active) || tabs[0];
  if (!tab) {
    if (btn) warn(btn, el("b", { textContent: "没找到游戏页面" }), el("p", { textContent: "先打开游戏并进入存档，再点一次。" }), el("button", { textContent: "打开游戏", onclick: () => chrome.tabs.create({ url: "https://pokecatch-online.app/" }) }));
    else toast("没找到游戏页面，请先在 Edge 里打开游戏");
    return null;
  }
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func });
    const g = r.result;
    if (g?.mons && !g.page.titled) { const [x] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: collectSave }).catch(() => []); if (x?.result) takeSave(g, x.result); }
    if (g?.mons) {
      keepThumbs([...g.mons, ...g.team, ...g.wild, ...g.offers.flatMap(o => [o.get, o.give]), ...g.species.map(o => o.get), ...(g.drawer?.offers || []).map(o => o.give)]);
      if (g.team.length) { // 顺手记下当前队伍，评分要用
        state.team = g.team.map(m => ({ id: m.id && baseId(m.id), lv: lvOf(m.t), xp: m.xp })).filter(m => m.id); state.teamAt = Date.now();
        if (g.saved) state.buddy = g.pal;
        else if (g.buddySeen) { // 都没看到标记：原来那只在队里就是没有伙伴了；在电脑里可能只是没翻到，不改
          const seen = g.team.find(m => m.buddy)?.id || g.pcBuddy; if (seen) state.buddy = baseId(seen); else if (state.team.some(m => m.id === state.buddy)) state.buddy = null;
        }
        save();
      }
      if (g.money !== null && !g.page.titled) state.money = g.money;
      if (g.bag) { state.items = g.bag; state.itemsAt = Date.now(); }
      // 已经记过的，顺手更新等级、进化和锁定状态
      let changed = false; g.nowLocked = 0;
      for (const m of g.mons) {
        const old = state.mons[m.uid], id = m.id && baseId(m.id); if (!old || !id) continue;
        const lv = lvOf(m.t) || old.lv, lock = old.force && m.lock === "out" ? "" : m.lock;
        if (old.id !== id || old.lv !== lv || old.lock !== lock || !!old.shiny !== m.shiny || (m.xp && old.xp !== m.xp)) { if (lock && !old.lock) g.nowLocked++; Object.assign(old, { id, lv, lock, shiny: m.shiny, xp: m.xp }); changed = true; }
      }
      if (changed) { rebuildBox(); save(); renderBox(); }
      syncBerries(g.buffs);
      if (g.wild.length) state.wildSeen = { title: g.title, list: g.wild.map(w => ({ id: baseId(w.id), pct: w.pct })).filter(w => byId.has(w.id)).filter((w, i, a) => a.findIndex(x => x.id === w.id) === i).sort((a, b) => b.pct - a.pct) }; // 速查用
      if (state.follow) applyChapter(g); // 手动选了别的对手时不改动
      if (g.team.length) { backFromAfk(); freshAfk(); }
      if (g.shop) {
        for (const [k, x] of Object.entries(g.shop.list)) if (x.n !== null) state.items[k] = x.n;
        if (g.shop.selling) for (const k of [...Object.keys(CANDY), RARE, ...Object.keys(EVO_ITEMS)]) { if (!g.shop.list[k] && (k === RARE || CANDY[k] || EVO_ITEMS[k][1])) state.items[k] = 0; } // “出售”里没有就是一个都没有
        else state.shop = { at: Date.now(), for: state.follow && parseChapter(g.title) ? chapKey() : "", open: Object.fromEntries(Object.entries(g.shop.list).map(([k, x]) => [k, x.open])), why: Object.fromEntries(Object.entries(g.shop.list).filter(x => x[1].why).map(([k, x]) => [k, x.why])) };
        save();
      }
    }
    return g;
  } catch (e) { if (btn) warn(btn, el("b", { textContent: "读取失败" }), el("p", { textContent: "刷新一下游戏页面，再点一次。" })); else toast("读取失败：刷新游戏页后再试"); return null; }
}
async function readText() {
  const r = await runInGame(collectText);
  if (!r) return null;
  const m = parseBlocks(r);
  if (!m.size) toast("这一页没认出宝可梦。先在游戏里打开对应的页面");
  return m;
}
const lvOf = s => levelIn(s) ?? (+(s.match(/(\d{1,3})\D*$/) || [])[1] || null);

// ---------- 指引 ----------
const finish = k => { if (!state.done[k]) { state.done[k] = true; save(); } };
const needBox = why => el("div", { className: "need" }, el("span", { textContent: why }), el("button", { textContent: "去读取盒子", onclick: () => switchTab("box") }));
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
    { ok: !!state.title && state.follow, name: "告诉小参谋你打到哪了", did: `正在打：${state.title}`, how: "让游戏停在冒险画面（能看到队伍在走路的那一页），然后点下面。以后打到新章节，点右上角的“读取当前页”就会更新。", btn: "读取当前章节", run: async () => { await readHere(false); renderGuide(); } },
    { ok: boxN > 0, name: "记下你有哪些宝可梦", did: `已经记下 ${boxN} 种`, how: "游戏停在哪一页都行，点一下，从存档里一次读完全部。", btn: "读取我的宝可梦", run: () => goStep("box", "#readBox") },
    { ok: state.done.rate, name: "给现在的队伍打分", did: "打过分了", how: "停在“队伍/电脑”页或冒险画面都行。会告诉你能不能过这一章、先换谁。", btn: "给队伍打分", run: () => goStep("team", "#rate") },
    { ok: state.done.grow, name: "看看怎么变强", did: "算过了", how: "先读一次商店（背包会自动读），再点“算怎么变强”。会告诉你换谁、喂谁、买什么最划算。", btn: "去变强页", run: () => goStep("grow") },
    { ok: state.done.trade, name: "看看哪些交换值得", did: "看过交换了", how: "在游戏里点“娱乐 → 交换”，再点下面。绿框里的是你现在能换的，从上往下越来越不推荐。想换哪只，就在游戏里点开它再读一次，会告诉你给哪只最划算。", btn: "读取交换页", run: () => goStep("trade", "#readTrade") },
    { ok: state.done.berry, name: "盯着果子的时间", did: "读过果子了", how: "回到冒险画面，再点下面。快到期会弹通知，吃还是要你自己吃。同一页还能算挂机多久后回来打馆主。", btn: "读取果子时间", run: () => goStep("berry", "#readBerry") }
  ];
  const cur = steps.findIndex(x => !x.ok), n = steps.filter(x => x.ok).length;
  $("#steps").replaceChildren(...steps.map((x, i) => el("li", { className: x.ok ? "ok" : i === cur ? "cur" : "" },
    el("span", { className: "mark", textContent: x.ok ? "✓" : i + 1 }),
    el("div", {}, el("b", { textContent: x.name }),
      x.ok ? el("small", { textContent: x.did }) : i === cur ? [el("p", { textContent: x.how }), el("button", { className: "primary", textContent: x.btn, onclick: x.run })] : null),
    x.ok && i ? el("button", { className: "again", textContent: "再来一次", title: x.how, onclick: x.run }) : null)),
    n === steps.length ? el("li", { className: "end" }, el("span", { className: "mark", textContent: "★" }), el("div", {}, el("b", { textContent: "都会用了" }), el("small", { textContent: "平时只要记住右上角的“读取当前页”：游戏停在哪一页，它就读哪一页，并跳到对应的功能。" }))) : "");
}

$("#reset").onclick = async () => {
  if (!confirm("清空小参谋读过的所有内容？\n包括盒子、队伍、章节、交换列表、果子时间和图片。\n排序、通知这些设置会保留，游戏存档不受影响。")) return;
  state.berries.forEach(b => { b.end = 0; delete b.qty; schedule(b); });
  Object.assign(state, { mons: {}, manual: {}, legacy: false, team: [], cap: null, follow: false, title: "", done: {}, region: "关都", leader: 0, items: {}, itemsAt: 0, money: null, budget: null, thrift: false, saveRare: false, shop: null, afk: null, xpRate: 1, buddy: null }); scheduleAfk();
  rebuildBox(); tradeRows = []; pickRows = pickOf = null; setTradeView("all"); drawPick(); thumbs = {};
  await chrome.storage.local.remove("thumbs"); await save();
  $("#region").value = state.region; $("#custom").value = ""; $("#q").value = $("#give").value = $("#get").value = "";
  for (const id of ["#boxPreview", "#chapterOut", "#tradeOut"]) $(id).replaceChildren();
  clearPend(); $("#tradeBar").hidden = true;
  fillLeaders(); renderBox(); renderFoes(); renderGuide(); scrollTo(0, 0); toast("已清空，从第一步重新开始");
};

// ---------- 盒子 ----------
function renderBox() {
  const ids = Object.keys(state.box).map(Number).sort((a, b) => a - b);
  const count = Object.values(state.mons).filter(m => !m.lock).length;
  const total = Object.keys(state.mons).length;
  $("#boxCount").textContent = total ? `共记了 ${total} 只，能上场 ${count} 只（${ids.length} 种）` : `${ids.length} 种`;
  const best = ids.map(id => byId.get(id)).sort((a, b) => longOf(b) - longOf(a)).filter((p, i, a) => a.findIndex(q => q.family === p.family) === i).slice(0, 8);
  // 只有名字、对不上具体哪一只的：手动加的，或者旧版本在别的页面误读进来的
  const seen = new Set(Object.values(state.mons).map(m => m.id)), loose = total ? Object.keys(state.manual).map(Number).filter(id => !seen.has(id)) : [];
  $("#loose").hidden = !loose.length;
  $("#loose").replaceChildren(...(loose.length ? [el("b", { textContent: `有 ${loose.length} 种不确定是不是你的` }), el("p", { textContent: `${loose.slice(0, 8).map(id => byId.get(id).name).join("、")}${loose.length > 8 ? " 等" : ""}。读盒子时没见过它们，可能是在别的页面误读的，或者你手动加的。` }),
    el("button", { textContent: "都去掉", onclick: () => { loose.forEach(id => delete state.manual[id]); rebuildBox(); save(); renderBox(); toast(`去掉了 ${loose.length} 种`); } })] : []));
  $("#longBox").hidden = !ids.length;
  $("#longList").replaceChildren(list(best.map(p => item(p, p.name, state.box[p.id] ? `Lv.${state.box[p.id]}` : null, points(null, p), longNode(p), el("button", { textContent: "这是谁", onclick: () => showDex(p) })))));
  $("#boxList").replaceChildren(
    ids.length ? el("div", { className: "chips" }, ids.map(id => el("span", { className: "chip" },
      byId.get(id).name + (state.box[id] ? ` Lv.${state.box[id]}` : ""),
      el("button", { textContent: "×", ariaLabel: `移除${byId.get(id).name}`, onclick: () => {
        delete state.manual[id]; for (const u in state.mons) if (state.mons[u].id === id && !state.mons[u].lock) delete state.mons[u];
        rebuildBox(); save(); renderBox();
      } }))))
      : el("p", { className: "hint", textContent: "还是空的。" }),
    ids.length ? el("button", { textContent: "清空盒子", onclick: () => { if (confirm("清空小参谋里记录的盒子？不影响游戏。")) { state.mons = {}; state.manual = {}; rebuildBox(); save(); renderBox(); } } }) : "");
}
// 边滚边读：每次读到的先累计在 pend 里，最后点一次确认才写进盒子。关掉侧边栏也不丢（浏览器关掉才清）
let pend = { mons: {}, reads: 0, now: 0, add: 0, locked: 0 };
const keepPend = () => chrome.storage.session?.set({ pend }).catch(() => {});
const clearPend = () => { pend = { mons: {}, reads: 0, now: 0, add: 0, locked: 0 }; keepPend(); $("#boxPreview").replaceChildren(); $("#readBox").textContent = "读取我的宝可梦"; };
const isNew = ([u, m]) => m.text ? !(m.id in state.manual) : !(u in state.mons);
const pendList = () => Object.entries(pend.mons).filter(([, m]) => !m.drop);
$("#readBox").onclick = async () => {
  const g = await readPage("#readBox", ["team"]); if (!g) return;
  if (g.saved) { // 存档里是全部，不用滚，也不用确认
    clearPend(); renderBox(); const x = g.saved; toast(`读到全部 ${x.all} 只`);
    return $("#boxPreview").replaceChildren(el("div", { className: "note" }, el("p", { textContent: `从存档读到全部 ${x.all} 只，能上场 ${x.ok} 只${x.all > x.ok ? "。其余的被地区锁定，或者在培育屋、地下通道、交换里" : ""}。` })), state.done.rate ? "" : el("button", { className: "wide", textContent: "下一步：给队伍打分", onclick: () => goStep("team", "#rate") }));
  }
  if (g.wrong) return wrongPage("#readBox", g, ["team"]);
  if (g.page.id && !g.mons.length) return warn("#readBox", el("b", { textContent: "这一页没看到宝可梦" }), el("p", { textContent: "可能还在加载，或者筛选条件把它们都藏起来了。" }));
  const read = new Map(); // 编号 → 这一只。同一只出现两遍也只算一次
  if (g.mons.length) for (const m of g.mons) {
    const id = m.id && baseId(m.id); if (!id) continue;
    if (m.lock && read.has(m.uid) && !read.get(m.uid).lock) continue; // 同一只在队伍栏里能用，就按能用算
    read.set(m.uid || `${id}|${m.t}`, { id, lv: lvOf(m.t), lock: m.lock, shiny: m.shiny, xp: m.xp });
  } else (await readText())?.forEach((lv, id) => read.set(`t${id}`, { id, lv, lock: "", text: true }));
  if (!read.size) return g.mons.length && toast("没认出宝可梦");
  const had = Object.keys(pend.mons).length;
  read.forEach((m, u) => { // 之前手动去掉的、说好要加入的外派宝可梦，再读到也照旧
    const old = pend.mons[u];
    pend.mons[u] = { ...m, ...(old?.drop && { drop: true }), ...(old?.force && m.lock === "out" && { force: true, lock: "" }) };
  });
  pend.reads++; pend.now = read.size; pend.add = Object.keys(pend.mons).length - had; pend.locked += g.nowLocked;
  keepPend(); drawPend();
};
function drawPend() {
  if (!pend.reads) return;
  const all = pendList(), ok = all.filter(([, m]) => !m.lock), fresh = ok.filter(isNew), out = all.filter(([, m]) => m.lock === "out"), reg = all.filter(([, m]) => m.lock === "region");
  const chip = ([u, m], x) => el("span", { className: "chip" }, byId.get(m.id).name + (m.lv ? ` Lv.${m.lv}` : ""),
    x && el("button", { textContent: "×", ariaLabel: `不要${byId.get(m.id).name}`, onclick: () => { pend.mons[u].drop = true; keepPend(); drawPend(); } }));
  const stat = (n, t, sub) => el("div", {}, el("b", { textContent: n }), el("span", { textContent: t }), el("small", { textContent: sub }));
  $("#readBox").textContent = "滚一屏，再读取";
  $("#boxPreview").replaceChildren(...[
    el("div", { className: "stats" }, stat(pend.now, "这一屏", pend.add ? `多了 ${pend.add} 只` : "没有新的"), stat(all.length, "累计读到", `读了 ${pend.reads} 次`)),
    el("p", { textContent: pend.add ? "接着往下滚，再点上面读取。全部读完了再确认。" : "这一屏都读过了。到底了就可以确认，没到底就再往下滚。" }),
    el("div", { className: "row" }, el("button", { className: "primary", textContent: `读完了，确认 ${all.length} 只`, onclick: confirmRead }), el("button", { textContent: "不要这次的", onclick: clearPend })),
    state.legacy ? el("p", { className: "hint", textContent: "这次改成按每一只记录，确认后旧名单会清掉。请从列表最上面开始读。" }) : null,
    pend.locked ? el("p", { textContent: `有 ${pend.locked} 只记过的现在被地区锁定或外派了，先不算能上场。记录还在，解锁后再读一次就回来。` }) : null,
    fresh.length ? el("details", { className: "fold" }, el("summary", { textContent: `盒子里还没有的 ${fresh.length} 只` }), el("div", { className: "chips" }, fresh.map(x => chip(x, true)))) : null,
    reg.length + out.length ? el("details", { className: "fold" }, el("summary", { textContent: `不能上场的 ${reg.length + out.length} 只（${[reg.length && `地区锁定 ${reg.length}`, out.length && `外派中 ${out.length}`].filter(Boolean).join("，")}）` }),
      el("div", { className: "chips" }, [...reg, ...out].map(x => chip(x))),
      out.length ? el("button", { textContent: "外派中的也算能上场", onclick: () => { out.forEach(([, m]) => Object.assign(m, { lock: "", force: true })); keepPend(); drawPend(); } }) : "") : null
  ].filter(Boolean));
}
function confirmRead() {
  const all = pendList(), fresh = all.filter(x => !x[1].lock && isNew(x)).length;
  if (state.legacy) { state.manual = {}; state.legacy = false; }
  all.forEach(([u, m]) => { if (m.text) state.manual[m.id] = m.lv || state.manual[m.id] || null; else state.mons[u] = { id: m.id, lv: m.lv, lock: m.lock, shiny: !!m.shiny, xp: m.xp || 0, ...(m.force && { force: true }) }; });
  clearPend(); rebuildBox(); save(); renderBox();
  const total = Object.keys(state.mons).length, usable = Object.values(state.mons).filter(m => !m.lock).length;
  if (!state.done.rate) $("#boxPreview").replaceChildren(el("button", { className: "wide", textContent: "下一步：给队伍打分", onclick: () => goStep("team", "#rate") }));
  toast(`新增 ${fresh} 只` + (total ? `，盒子共记了 ${total} 只，能上场 ${usable} 只` : ""));
}
$("#addBox").onsubmit = e => {
  e.preventDefault();
  const f = e.target, p = lookup(f.n.value);
  if (!p) return toast("没找到这个名字，请从下拉列表里选");
  state.manual[p.id] = +f.l.value || state.manual[p.id] || null;
  rebuildBox(); save(); renderBox(); f.reset(); f.n.focus();
};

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
  $("#teamOut").replaceChildren(el("p", { className: "hint", textContent: "“给队伍打分”：游戏停在冒险画面或“队伍/电脑”页，评价你现在的六只并建议换谁。“从盒子推荐”：从你读取过的宝可梦里挑最合适的六只。" }));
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
      const now = leagueAt(); if (now && g.ahead !== null && g.ahead !== undefined) { const seen = leagueSeen(now), at = Math.min(now.list.length - 1, now.at + g.ahead); state.leagueTop = { region: state.region, at: seen >= 0 ? seen : at, sure: true }; } // 存档里写着最远到第几章
      keepTop();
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
// 右上角“读取当前页”：先更新章节，再按游戏停在哪一页跳到对应的功能并直接读
const HERE = { team: ["box", "#readBox"], trade: ["trade", "#readTrade"], shop: ["grow", "#readShop"] };
async function readHere(jump = true) {
  const g = await readPage("#readChapter", []); if (!g) return; // 章节在每一页都读得到
  const got = applyChapter(g);
  if (!jump) return toast(got ? "已更新到当前章节" : "没读到当前章节。请先回到游戏的冒险画面");
  const id = g.page.id, chap = got ? "章节已更新" : "";
  if (g.bag || g.shop) { switchTab("grow"); staleGrow(); return toast([gotText(g), chap].filter(Boolean).join("。")); }
  if (id === "adventure" || (!id && g.buffs.seen)) {
    switchTab("berry"); if (g.buffs.seen || g.saved) finish("berry");
    return toast([chap, g.buffs.on.length ? `读到 ${g.buffs.on.length} 种果子的时间` : "现在没有果子在生效"].filter(Boolean).join("，"));
  }
  if (HERE[id]) { switchTab(HERE[id][0]); return $(HERE[id][1]).click(); }
  if (!id) return toast(got ? "已更新到当前章节" : "没读到当前章节。请先回到游戏的冒险画面");
  if (g.saved) return toast(`${chap ? chap + "，" : ""}宝可梦、队伍、背包和果子也都更新了`);
  warn("#readChapter", el("b", { textContent: `“${g.where}”页的功能暂未开放` }), el("p", { textContent: `${chap ? chap + "。" : ""}现在能读的有：队伍/电脑、交换、冒险画面、打开的背包、商店。` }));
}
$("#readChapter").onclick = () => readHere();
// 这一章要走的路：每段打谁、通过率多少，标出最难的一段
function roadBox(team, foes) {
  if (!foes.segs) return null;
  const rs = segRates(team, foes), low = Math.min(...rs.map(s => s.rate));
  const text = (s, k) => [s.wild && `${s.wild} 场野生`, s.men && `${s.men} 个训练家`, s.gym && `${s.gym} 个道馆训练家`, s.boss && foeName()].filter(Boolean).join(" → ");
  return el("div", { className: "road" }, el("b", { textContent: "这一章要走的路" }), el("small", { textContent: rs.length > 1 ? "每段之间会回血，段内不回血" : "中间没有回血点，要一口气打完" }),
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
  $("#by").hidden = !grow && teamMode !== "go"; $("#sameWrap").hidden = grow;
  $("#goRegion").hidden = state.region === "自定义"; $("#goRegion span").textContent = `打通${state.region}`;
  $(`#goBy [value=${goByNow()}]`).checked = true;
  $("#goByHint").textContent = {
    now: "只看眼前这一章，挑通关率最高的六只，不管以后用不用得上。",
    region: `把${state.region}从这一章起剩下的 ${leadersLeft().length} 场都算上，挑全程最稳的六只。`,
    mix: "先保证这一章能过，再尽量换成以后也用得上的。通关率最多比最强阵容低 10%。",
    long: "不管这一章，按全部六个地区挑最值得一直养的六只。"
  }[goByNow()];
}
// 自定义对手没有地区可言，选了“打通地区”也先按过这一章算
const goByNow = () => state.goBy === "region" && state.region === "自定义" ? "now" : state.goBy;
$("#slowBy").onchange = e => { state.slow = e.target.value === "1"; setSim(state.slow); save(); if (!$("#grow").hidden) regrow(); else if (teamMode === "go") $("#go").click(); };
// 先把“模拟中”画出来，再开始算
function simulating(out, what, run) {
  out.replaceChildren(el("div", { className: "sim", role: "status" }, el("i"), el("span", {}, el("b", { textContent: "模拟中…" }), el("small", { textContent: what + (state.slow ? "。选了“更准”，会久一些，请等一下" : "") }))));
  const me = out.firstChild; requestAnimationFrame(() => setTimeout(() => { if (out.firstChild === me) { const t = Date.now(); run(); simulating.ms = Date.now() - t; const f = out.lastElementChild; if (f && simulating.ms > 1500) out.append(el("p", { className: "hint", textContent: `这次算了 ${(simulating.ms / 1000).toFixed(1)} 秒（${state.slow ? "慢一点，更准" : "快一点"}，可在“计算设置”里换）。` })); } }, 0));
}
$("#go").onclick = () => {
  if (!currentFoes().length) return toast("先选要打的对手");
  setTeamView("go");
  simulating($("#teamOut"), state.goBy === "region" ? "把剩下的每一场都打几百遍，大约几秒" : "每种搭配打几百遍", goNow);
};
const goNow = () => {
  const foes = currentFoes(), out = $("#teamOut");
  const cap = capFor(foes), ids = Object.keys(state.box).map(Number), useCap = $("#sameLv").checked;
  if (!ids.length) return out.replaceChildren(...[needBox("推荐要从你有的宝可梦里挑，先去读取一下。"), wishFold(foes, cap, true)].filter(Boolean));
  const unknown = ids.filter(id => !state.box[id]).length;
  const opt = { oneLegend: $("#oneLegend").checked, current: state.team.map(m => m.id) };
  const { own, current, mine: kept } = myMons(cap), poolAt = c => kept.map(m => c ? fullOf(m, cap) : nowOf(m, cap));
  const by = goByNow(), scoreOf = by === "region" ? localOf : longOf;
  let r, far = false;
  if (by === "region") r = { team: conquerTeam(poolAt(true), leadersLeft(), localOf, longOf, opt) };
  else if (by === "long") r = { team: longTeam(poolAt(true), longOf, opt) };
  else {
    const build = c => by === "mix" ? balancedTeam(poolAt(c), foes, longOf, opt) : recommend(poolAt(c), foes, opt);
    r = build(useCap || by === "mix"); // 兼顾是为了往后养，按练满来比
    if (!useCap && by === "now" && r.rate < 25) { far = true; r = build(true); } // 等级差太多时，改挑练满后最强的
  }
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
    if (w.drop >= 3) t.push(`少了它通关率掉 ${w.drop}%`);
    if (lt.length) t.push(`${by === "region" ? "往后" : "长远看，"}打${few(lt, 2)}靠它`);
    if (by !== "now" && t.length < 2 && longOf(p) >= 75) t.push(`长期 ${longOf(p)}，值得养`);
    if (!t.length) t.push(w.beats === foes.length ? "对谁都占优" : w.beats ? `对 ${w.beats} 只对手占优` : "补位用，不占优");
    return t.slice(0, 2).join("；") + "。";
  };
  out.replaceChildren(...[
    el("h2", { textContent: "从盒子里挑出的推荐阵容" }),
    by !== "now" || useCap || far ? el("p", { className: "hint", textContent: `这是目标：假设每只都练到 Lv.${cap}，不管要花多少糖果。手上的东西现在够换谁，看“变强”页。` }) : null, diff && !up.length ? el("p", { textContent: diff }) : null,
    summaryCard(rate, winRate(now, foes), cap, far ? "等级还差得多，照这套练级。" : "游戏会自动派最合适的上场，站位不用管。"),
    cur.length && up.length ? el("div", {}, el("h2", { textContent: `换人，共 ${up.length} 只` }), swapList(curTop, top, foes, secondFor(by))) : null,
    el("div", { className: "why" }, el("b", { textContent: "为什么这么挑" }), el("ul", {}, reasons.map(t => el("li", { textContent: t })))),
    unknown ? el("p", { className: "hint", textContent: `有 ${unknown} 只没读到等级，按 Lv.${cap} 算，会偏乐观。` }) : null,
    list(now.map((m, i) => item(m.p, m.p.name, [cur.length && !cur.includes(m.p.id) ? el("span", { className: "tag have-yes", textContent: "换上" }) : null, " ", `现在 Lv.${m.lv}` + (m.lv < cap ? `，还要练 ${cap - m.lv} 级` : "") + (top[i].p !== m.p ? `，会进化成${top[i].p.name}` : ""), el("span", { className: "because", textContent: whyText(why[i], srcs[i]) })], points(memberScore(top[i], foes).score, m.p), reason(top[i], foes), longNode(m.p)))),
    wishFold(foes, cap, false), aboutScore()
  ].filter(Boolean));
};

// ---------- 现在怎么变强：换人、进化、喂糖果、买东西 ----------
const nameOf = k => k === RARE ? "神奇糖果" : CANDY[k]?.name || EVO_ITEMS[k]?.[0] || k, yen = n => n.toLocaleString("en-US");
const badgesNow = () => state.region === "自定义" ? 3 : LEADERS.filter(l => l[0] === state.region).slice(0, state.leader).filter(l => /^\d/.test(l[1])).length;
const shopNow = () => state.shop && { open: state.shop.open, exact: state.shop.for === chapKey() };
// 糖果开卖看徽章；这一章读过商店，就以商店写的为准
const candyBadges = () => { const s = shopNow(), ks = Object.keys(CANDY).filter(k => s?.open[k]); return s?.exact && ks.length ? Math.max(...ks.map(k => CANDY[k].badges)) : badgesNow(); };
function renderRes() {
  const box = (k, label, val, on, ph = "0") => el("label", {}, el("span", { textContent: label }), el("input", { type: "number", min: 0, value: val ?? "", placeholder: ph, ariaLabel: label, onchange: e => { on(e.target.value === "" ? null : Math.max(0, Math.round(+e.target.value || 0))); save(); renderRes(); staleGrow(); } }));
  const evo = Object.keys(state.items).filter(k => EVO_ITEMS[k] && state.items[k] > 0);
  const candy = Object.keys(CANDY).reduce((a, k) => a + (state.items[k] || 0), 0), cash = state.budget ?? state.money;
  $("#resSum").replaceChildren(el("b", { textContent: "能用的资源" }), el("small", { textContent: `${cash === null ? "金币没读到" : `金币 ${yen(cash)}`}，经验糖果 ${candy} 颗，神奇糖果 ${state.items[RARE] || 0} 颗${state.saveRare ? "（留着）" : ""}` }));
  renderGot();
  $("#res").replaceChildren(
    el("div", { className: "resgrid" }, [...Object.keys(CANDY), RARE].map(k => box(k, nameOf(k) + (k === RARE ? "（商店没有）" : candyBadges() >= CANDY[k].badges ? `（${yen(CANDY[k].price)}）` : `（${CANDY[k].badges} 枚徽章后开卖）`), state.items[k] || null, n => { state.items[k] = n || 0; })),
      box("money", "金币预算", state.budget, n => { state.budget = n; }, state.money === null ? "没读到" : `全部 ${yen(state.money)}`)),
    el("fieldset", { className: "seg" }, el("legend", { textContent: "花法" }), [[false, "全部用上"], [true, "够过关就停"]].map(([v, t]) => el("label", {}, el("input", { type: "radio", name: "thrift", checked: !!state.thrift === v, onchange: () => { state.thrift = v; save(); regrow(); } }), el("span", { textContent: t })))),
    el("fieldset", { className: "seg" }, el("legend", { textContent: "神奇糖果" }), [[false, "不够时才用"], [true, "留着不用"]].map(([v, t]) => el("label", {}, el("input", { type: "radio", name: "rare", checked: !!state.saveRare === v, onchange: () => { state.saveRare = v; save(); regrow(); } }), el("span", { textContent: t })))),
    evo.length ? el("p", { className: "hint", textContent: `进化道具：${evo.map(k => `${nameOf(k)}×${state.items[k]}`).join("、")}` }) : "",
    el("p", { className: "hint", textContent: `数量也可以自己填。金币预算不填就是全部都能花。${shopNow()?.exact ? "商店能买什么，以刚才读到的商店为准。" : `商店能买什么按你现在的章节算（${state.region === "自定义" ? "按 3 枚" : `${state.region}已有 ${badgesNow()} 枚`}徽章）；停在游戏的商店页读一次更准。`}` }));
}
// 读到了什么：背包、商店各一行，没读的写怎么读
function renderGot() {
  const at = t => { const d = new Date(t); return d.toDateString() === new Date().toDateString() ? `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")} 读的` : "以前读的"; };
  const has = k => `${nameOf(k)}×${state.items[k]}`, bag = [...Object.keys(CANDY), RARE, ...Object.keys(EVO_ITEMS)].filter(k => state.items[k] > 0);
  const sh = state.shop, open = sh ? Object.keys(sh.open).filter(k => sh.open[k]) : [], shut = sh ? Object.keys(sh.open).length - open.length : 0, few = a => a.slice(0, 4).join("、") + (a.length > 4 ? ` 等 ${a.length} 样` : "");
  const row = (ok, name, when, text) => el("li", { className: ok ? "ok" : "" }, el("span", { className: "mark", textContent: ok ? "✓" : "–" }), el("div", {}, el("b", { textContent: name }), when ? el("small", { textContent: ` ${when}` }) : null, el("p", { textContent: text })));
  $("#got").replaceChildren(
    row(state.itemsAt, "背包", state.itemsAt && at(state.itemsAt), state.itemsAt ? bag.length ? few(bag.map(has)) : "没有糖果和进化道具" : "没读。在冒险画面点开“背包”窗口，再点上面的“读背包”"),
    row(sh && shopNow().exact, "商店", sh && at(sh.at), !sh ? "没读。游戏停在商店的“购买”页，再点上面的“读商店”。不读就按章节推算" : (open.length ? `能买 ${few(open.map(nameOf))}` : "现在什么都买不了") + (shut ? `；${shut} 样还没开放` : "") + (shopNow().exact ? "" : "。这是别的章节读的，建议再读一次")),
    row(state.money !== null, "金币", "", state.money === null ? "没读到。读背包或商店时会一起读" : yen(state.money)));
}
const gotText = g => (g.shop ? g.shop.selling ? "读到了你有几个道具。要看能买什么，切到“购买”再读" : "读到了商店" : "读到了背包") + (g.money === null ? "" : `和 ${yen(g.money)} 金币`);
// 资源变了：旧结果留着看，但说清楚已经过时，等你自己点重算
function staleGrow() {
  renderRes(); if (!$("#growOut h2") || $("#growOut .stale")) return;
  $("#growOut").prepend(el("div", { className: "note stale" }, el("p", { textContent: "资源或设置有变化，下面是之前算的。点“算怎么变强”重新算。" })));
}
// 换选项：已经有结果就直接重算，没有就等你点
const regrow = () => $("#growOut h2") ? $("#boost").click() : renderRes();
async function readRes(btn, shop) {
  const g = await readPage(btn, ["adventure", "shop"]); if (!g) return;
  if (g.bag || g.shop) { staleGrow(); return toast(gotText(g)); }
  staleGrow();
  if (!shop && g.saved) return toast(`读到了背包和 ${yen(g.money)} 金币`);
  if (shop) return warn(btn, el("b", { textContent: `游戏现在停在“${g.where}”页，读不到商店` }), el("p", { textContent: `${PAGE.shop.go}，停在“购买”那一栏，再点一次。` }));
  warn(btn, el("b", { textContent: g.money === null ? "没读到背包" : "只读到了金币，背包没打开" }), el("p", { textContent: "回到冒险画面，在“消耗品”那一栏点“背包”，窗口开着的时候再点一次。没有“背包”按钮，说明里面是空的。" }));
}
$("#readBag").onclick = () => readRes("#readBag", false);
$("#readShop").onclick = () => readRes("#readShop", true);
$("#boost").onclick = async () => {
  if (!currentFoes().length) return toast("先选要打的对手");
  if (!Object.keys(state.box).length) return $("#growOut").replaceChildren(needBox("要先知道你有哪些宝可梦，才能算怎么变强。"));
  // 顺手看一眼队伍六只现在的等级和经验（只读这六只，不翻盒子）；读不到就用上次的
  const at = state.teamAt; if ((await chrome.tabs.query({})).some(t => HOSTS.test(t.url || ""))) { await runInGame(collectGame); renderRes(); }
  boostNow.fresh = state.teamAt !== at;
  simulating($("#growOut"), "试各种换人、进化和喂糖果的组合，大约几秒", boostNow);
};
// 谁换谁。before：现在的通关率；second：看重的另一个数 {label, unit, of(队伍)}
function swapList(from, to, foes, second) {
  const rateOf = t => winRate(t.map(m => ({ p: m.p, lv: m.lv })), foes), before = rateOf(from);
  const rows = pairSwaps(from, to, t => rateOf(t) + (second ? second.of(t) : 0)).map(x => ({ ...x, rate: rateOf(x.team), more: second && Math.round(second.of(x.team)) }));
  rows.forEach((x, i) => { x.wait = i < rows.length - 1 && x.rate < Math.min(before, 95) - 3; }); // 只换到这里会变弱
  return [rows.length > 1 ? el("p", { className: "hint", textContent: "从上往下作用越来越小，不想全换就只换前几个。" }) : null,
    list(rows.map(x => el("div", { className: "item plain" }, x.out && pic(x.out.p), x.out && el("span", { className: "arrow", textContent: "→" }), pic(x.in.p),
      el("span", { className: "main" }, el("b", { textContent: x.out ? `${x.out.src.name} 换成 ${x.in.src.name}` : `空位加上 ${x.in.src.name}` }), x.in.p !== x.in.src && el("span", { className: "tag", textContent: `养成${x.in.p.name}` }),
        el("small", { textContent: x.wait ? "要和下一个一起换，只换到这里会变弱" : `换到这里：这一章 ${x.rate}%` + (second ? `，${second.label} ${x.more}${second.unit}` : "") })))))].filter(Boolean);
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
  const aimTeam = by === "region" ? conquerTeam(all99, leadersLeft(), localOf, longOf, opt) : by === "long" ? longTeam(all99, longOf, opt) : by === "mix" ? balancedTeam(all99, foes, longOf, opt).team : [];
  const teams = [...(aimTeam.length ? [aimTeam] : []),
    ...[0, 2, 5, 10, 99].map(k => recommend(pool(k), foes, opt)?.team || [])];
  // 目标阵容：和“队伍”页“从盒子推荐”是同一套（都假设练满）。等级不够时先只换几只，剩下的以后再换
  const target = back(aimTeam), prize = by === "region" ? localOf : longOf, some = cur.length ? [target, ...(by === "mix" ? [back(longTeam(all99, longOf, opt))] : [])].flatMap(t => partSwaps(cur, t.filter(m => !m.unk || cur.includes(m)), prize, opt.oneLegend)) : [];
  // 看重的目标，都折成 0–100
  const tourOf = ms => { const t = tour(ms.map(m => m.p || m.src), leadersLeft()).map(x => x.rate); return { avg: Math.round(t.reduce((a, b) => a + b, 0) / t.length), min: Math.min(...t) }; }, longAvg = ms => ms.reduce((a, m) => a + longOf(m.src), 0) / ms.length;
  const aim = { current: cur, ...(by === "region" ? { now: 0.5, goal: ps => { const t = tourOf(ps); return 0.7 * t.avg + 0.3 * t.min; } } : by === "long" ? { now: 0.3, goal: longAvg } : by === "mix" ? { now: 1, goal: ps => 0.5 * longAvg(ps) } : {}) };
  const money = state.budget ?? state.money ?? 0, res = { items: state.saveRare ? { ...state.items, [RARE]: 0 } : state.items, money, badges: candyBadges(), regions: REGIONS.slice(0, genNow()), shop: shopNow(), max: !state.thrift, ahead: state.region === "自定义" ? [] : leadersLeft().slice(1, 4).flatMap(foesOf) };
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
  if (evoNow.length) step("先进化，不花东西", list(evoNow.map(m => row(stageAt(m.src, m.lv), `${m.src.name} → ${stageAt(m.src, m.lv).name}`, `Lv.${m.lv} 已经够了`))));
  if (Object.keys(r.buy).length) step(`去商店买，共 ${yen(r.spent)} 金币`, el("p", { textContent: `${names(r.buy)}。` }));
  if (fed.length) step("这样喂", list(fed.map(m => { const s0 = old(m), p0 = stageAt(m.src, s0.lv);
    return row(m.p, `${p0.name} Lv.${s0.lv} → ${m.p !== p0 ? m.p.name + " " : ""}Lv.${m.lv}`, `${pct(s0)}${m.use[RARE] && m.mid > s0.lv ? `先喂 ${names({ ...m.use, [RARE]: 0 })} 到 Lv.${m.mid}，再用神奇糖果×${m.use[RARE]}` : names(m.use)}${m.p !== p0 && !m.evo.length ? "，途中会进化" : ""}`); })));
  const pin = state.berries.find(b => b.key === "pinap-berry");
  const maxed = left.length ? winRate(r.team.map(m => atFull(m.p, m.lv, cap)), foes) : r.rate;
  if (left.length) step(r.rate >= 95 ? "打怪练级（可以不练）" : "剩下的靠打怪练", el("p", { textContent: r.rate >= 95 ? `上面的 ${r.rate}% 没算这一步，不练也能过这一章。想练满的话：` : `上面的 ${r.rate}% 没算这一步。全部练到上限 Lv.${cap}，大约能到 ${Math.max(maxed, r.rate)}%。` }), el("p", { textContent: `${left.map(m => `${m.p.name}还差 ${cap - m.lv} 级`).join("，")}。练之前先吃经验果子（凰梨果）${pin?.qty != null ? `，你有 ${pin.qty} 个` : ""}：战斗经验 +25%，对糖果没用。` }));
  // 目标里还没换上的：写清楚替谁、差几级、要多少金币
  const later = target.filter(m => !r.team.some(x => x.src === m.src)); // 下面设伙伴也要用
  if (later.length && cur.length) {
    const all = winRate(target.map(m => ({ p: stageAt(m.src, m.lv), lv: m.lv })), foes), goalName = by === "region" ? `打通${state.region}` : "长期培养";
    const cost = m => { if (m.unk) return 0; let need = 0; for (let l = m.lv; l < cap; l++) need += xpNeed(l); return need ? fundXp(Math.ceil(need), {}, Infinity, candyBadges()).pay : 0; };
    step(`以后再换上，共 ${later.length} 只`,
      el("p", { textContent: `这几只更适合${goalName}，但现在换不划算：${all < r.rate - 3 ? `目标阵容按现在的等级马上去打，这一章只有 ${all}%。` : ""}${later.reduce((a, m) => a + cost(m), 0) > money ? "手上的金币也不够把它们都练起来。" : ""}先用上面的队伍过关，有空再练，练好了再换。` }),
      list(swapSome(r.team, target, later, prize).pairs.map(([o, m]) => row(m.src, m.src.name + (m.unk ? "" : ` Lv.${m.lv}`), `${o ? `以后替下${o.p.name}。` : ""}${m.unk ? "没读到等级，去盒子页再读一次" : m.lv < cap ? `到 Lv.${cap} 还差 ${cap - m.lv} 级，全靠买糖果约 ${yen(cost(m))} 金币` : "等级已经够了"}`))));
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
  const kept = Object.keys(CANDY).filter(k => r.items[k] > 0).map(k => `${nameOf(k)}×${r.items[k]}`);
  const full = r.team.every(m => m.lv >= cap);
  if (full && fed.length) tips.push(`六只都练到了这一章的上限 Lv.${cap}，再喂会浪费。`);
  else if (!fed.length && r.start.every(m => m.lv >= cap)) tips.push(`六只都已经到这一章的上限 Lv.${cap}，现在喂糖果会浪费，所以没让你买。打完这一章、上限提高后再来算一次。`);
  if (r.spent) tips.push(`花 ${yen(r.spent)} 金币，剩 ${yen(money - r.spent)}。` + (!state.thrift && enough && enough.spent < r.spent ? `只求过这一章的话，${enough.spent ? `花 ${yen(enough.spent)} 就够` : "不花金币也够"}。` : ""));
  else if (!money) tips.push(state.money === null ? "还没读到金币，所以没算购买。点上面的“读背包”或“读商店”，或者自己填预算。" : "金币预算是 0，所以没算购买。");
  else if (state.thrift) tips.push(r.rate >= 97 ? "不需要买糖果，不花金币就够过关了。" : "再买糖果也帮不上多少，金币先留着。");
  else if (full) { if (fed.length) tips.push("不需要买糖果，手上的就够把六只喂到上限。"); }
  else tips.push("金币不够再升一级，先留着。");
  const usedRare = r.team.reduce((a, m) => a + (m.use[RARE] || 0), 0), keptRare = state.saveRare ? state.items[RARE] || 0 : r.items[RARE] || 0, b = candyBadges();
  if (usedRare) tips.push(`神奇糖果用了 ${usedRare} 颗，都用在最费经验的几级，一颗约省 ${yen(rareWorth(cap - 1, b))} 金币。`);
  if (keptRare) tips.push(`神奇糖果×${keptRare} ${state.saveRare ? "按你的选择留着" : "这次不用，留着更值"}：现在一颗约顶 ${yen(rareWorth(cap - 1, b))} 金币，到 Lv.80 约顶 ${yen(rareWorth(80, 8))}。`);
  // 还能用道具进化、但这次没安排的，说清楚为什么
  const wait = r.team.flatMap(m => m.p.next.filter(q => q.item && EVO_ITEMS[q.item] && !(r.items[q.item] > 0)).map(q => {
    const [name, price] = EVO_ITEMS[q.item], who = `${m.p.name}→${q.name} 要${name}`, say = state.shop?.why[q.item];
    if (!price) return `${who}：商店不卖`;
    if (!evoOpen(q.item, res.regions, res.shop)) return evoOnce(q.item) || say ? `${who}：${shopNow()?.exact ? say ? `商店还没开放（${say.replace(/\s*›$/, "")}）` : "商店里还没有" : "要先在冒险里找到第一个，商店才卖。找到过的话，停在商店页读一次"}` : `${who}：到${EVO_ITEMS[q.item][2] || "后面"}才开卖`;
    return price > money - r.spent ? r.spent ? `${who}（${yen(price)}）：这次的钱花在别处更划算` : `${who}（${yen(price)}）：还差 ${yen(price - money)} 金币` : `${who}（${yen(price)}）：进化后对目标帮助不大，没安排`;
  }));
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
    el("h2", { textContent: changed ? "优化后预览" : "现在的队伍就很好，不用动" }),
    changed && cur.length ? el("div", { className: "lineup was" }, el("span", { className: "cap", textContent: "现在" }), cur.map(m => card(m.src, m.lv))) : null,
    el("div", { className: "lineup" }, changed ? el("span", { className: "cap", textContent: "优化后" }) : null, after),
    el("table", { className: "cmp" }, el("tr", {}, el("th"), el("th", { textContent: "现在" }), el("th", { textContent: "优化后" })),
      line(lg ? `打赢${leagueName(lg.list.find(l => foesOf(l) === foes))}` : "这一章通关率", before, r.rate, "%"), tb ? line(`${state.region}剩下的平均`, ta && ta.avg, tb.avg, "%") : null, tb ? line("其中最难的一场", ta && ta.min, tb.min, "%") : null, by === "mix" || by === "long" ? line("平均长期分", la, lb, "") : null),
    lg ? leagueBox(cur, r.team, lg) : roadBox(r.team, foes), lgTime,
    changed ? el("p", { className: "hint", textContent: `“优化后”是照下面步骤换人、进化、喂完糖果就去打${left.length ? "，不算之后打怪练的级" : ""}。${free === before ? "" : `只换人和进化是 ${free}%。`}` }) : null,
    tips.length ? el("ul", { className: "tips" }, tips.map(t => el("li", { textContent: t }))) : null, ...steps,
    wait.length ? el("details", {}, el("summary", { textContent: `还能用道具进化的（${wait.length}）` }), el("ul", { className: "tips" }, wait.map(t => el("li", { textContent: t })))) : null,
    el("p", { className: "hint", textContent: boostNow.fresh ? "队伍六只的等级和经验是刚刚读到的。" : "没读到现在的队伍，用的是上次的等级和经验。想要最准，就让游戏停在冒险画面或“队伍/电脑”页再点一次。" }),
    el("p", { className: "hint", textContent: "按游戏自己的战斗公式和每只的招式，把整章从头模拟到尾，并假设开着“自动切换”（默认就是开的）。路上遇到谁是随机的，也没算天气，所以还是估计。等级差一两级，通关率可能差很多。换人、购买和喂糖果都要你自己在游戏里点。" })
  ].filter(Boolean));
}
document.querySelectorAll("#goBy input").forEach(x => x.onchange = () => { state.goBy = x.value; save(); placeBy();
  if (!$("#grow").hidden) { if (teamMode === "go") { setTeamView(""); $("#teamOut").replaceChildren(); } regrow(); } else { $("#growOut").replaceChildren(); $("#go").click(); }
});

// 某只（按等级上限内能进化到的形态）打当前对手有多强
function versus(p) {
  const foes = currentFoes(); if (!foes.length) return null;
  const cap = capFor(foes), at = stageAt(p, cap), n = memberScore({ p: at, lv: cap }, foes).score;
  return { n, node: el("p", {}, `打${foeName()}：`, el("b", { className: toneOf(n), textContent: `${n} 分` }), at === p ? `（练到 Lv.${cap}）` : `（练到 Lv.${cap}，进化成${at.name}）`) };
}
$("#rate").onclick = async () => {
  const out = $("#teamOut"), g = await readPage("#rate", ["team", "adventure"]), foes = currentFoes();
  if (!foes.length) return toast("先填要打的对手");
  setTeamView("rate");
  if (!state.team.length) return g && (g.wrong ? wrongPage("#rate", g, ["team", "adventure"]) : warn("#rate", el("b", { textContent: "没读到队伍" }), el("p", { textContent: "请停在“队伍/电脑”页或冒险画面，再点一次。" })));
  const stale = !g?.team.length;
  const cap = capFor(foes), oneLegend = $("#oneLegend").checked;
  const { own, current } = myMons(cap), team = current.map(m => nowOf(m, cap));
  const pool = [...own.values()].map(m => ({ p: fullOf(m, cap).p, src: m.src, lv: m.unk ? null : m.lv }))
    .sort((a, b) => (b.lv || 0) - (a.lv || 0)).filter((m, i, a) => a.findIndex(x => x.p === m.p) === i);
  const mine = new Set([...known(), ...team.map(m => m.p.id)]);
  const extra = wishlist(mine, foes, cap, genNow()).map(x => x.p);
  const r = reviewTeam(team, pool, extra, foes, cap, { oneLegend });
  const train = (c, lv) => (c.src && c.src !== c.p ? "练上去会进化，" : "") + (lv ? (lv < cap ? `还要练 ${cap - lv} 级` : "等级够了") : "");
  const swapRow = c => el("div", { className: "swaprow" }, pic(c.p), el("span", { className: "main" }, el("b", { textContent: (c.evo ? "进化成" : "换成") + c.p.name }), " ", c.evo ? null : haveTag(c.p),
    el("small", { textContent: `通关率 ${r.rate}% → ${c.rate}%，长期 ${longOf(c.p)}` + (c.own && !c.evo && train(c, c.lv) ? `，${train(c, c.lv)}` : "") })));
  finish("rate");
  const verdict = r.rate >= 90 ? (r.now >= 75 ? "很稳，直接打。" : "阵容没问题，先练级。")
    : r.rate >= 75 ? "练满后比较稳。" : r.rate >= 45 ? "要看运气，建议换人。" : "练满也难过，优先换人。";
  const tips = [
    ...r.plan.map((x, k) => el("div", { className: "item plain" }, pic(x.out), el("span", { className: "arrow", textContent: "→" }), pic(x.in.p),
      el("span", { className: "main" }, el("b", { textContent: `${x.out.name} 换成 ${x.in.p.name}` }), haveTag(x.in.p), " ", el("small", { textContent: [train(x.in, x.in.now), `长期 ${longOf(x.out)} → ${longOf(x.in.p)}`].filter(Boolean).join("，") })),
      el("span", { className: `num ${toneOf(x.rate)}` }, `${x.rate}%`, el("small", { textContent: k ? "再换后" : "换后" })))),
    r.adds.length ? el("div", { className: "item plain" }, pic(r.adds[0].p), el("span", { className: "main" }, el("b", { textContent: `空位加上 ${r.adds[0].p.name}` }), el("small", { textContent: `还空 ${6 - team.length} 个位置` })),
      el("span", { className: `num ${toneOf(r.adds[0].rate)}` }, `${r.adds[0].rate}%`, el("small", { textContent: "加后" }))) : null
  ].filter(Boolean);
  out.replaceChildren(...[
    el("h2", { textContent: "你现在队伍的评分" }), summaryCard(r.rate, r.now, cap, verdict), roadBox(team, foes),
    stale ? el("p", { className: "hint", textContent: (g ? `游戏停在“${g.where}”页，读不到队伍，` : "没连上游戏，") + "下面用的是上次读到的。要最新的，就停在“队伍/电脑”页再点一次。" }) : null,
    pool.length ? null : needBox("还不知道你有哪些宝可梦，所以换人建议里都是你没有的。"),
    tips.length ? el("h2", { textContent: "先改这里" }) : null, tips.length ? list(tips) : null,
    el("h2", { textContent: "每一只" }),
    list(team.map((m, i) => {
      const mem = r.members[i], best = mem.swaps[0];
      return item(m.p, m.p.name, [`Lv.${m.lv}`, mem.at.p !== m.p ? `，练上去会进化成${mem.at.p.name}` : "", best ? `，可${best.evo ? "进化成" : "换"}${best.p.name}` : ""], points(mem.score, m.p),
        reason(mem.at, foes), el("p", { textContent: `对 ${mem.beats}/${foes.length} 只对手占优。` + (r.rate < 15 || mem.help <= 1 ? "" : `去掉它通关率掉 ${mem.help}%。`) }), longNode(m.p), mem.swaps.map(swapRow));
    })),
    wishFold(foes, cap, false), aboutScore()
  ].filter(Boolean));
};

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
$("#readTrade").onclick = async () => {
  const g = await readPage("#readTrade", ["trade"]); if (!g) return;
  if (g.wrong) return wrongPage("#readTrade", g, ["trade"]);
  if (g.drawer) return showPick(g.drawer);
  const mon = x => x?.id ? byId.get(baseId(x.id)) : null;
  const make = (o, i) => { const p = mon(o.get); return p && !p.legend && { p, q: mon(o.give), o, can: o.can, wait: o.wait, note: o.note, unknown: !!o.get.unknown, at: o.at ?? i }; };
  let rows = g.offers.map(make).filter(Boolean);
  if (!rows.length) rows = g.species.map(make).filter(Boolean);
  if (!rows.length && g.picking) return warn("#readTrade", el("b", { textContent: "游戏正开着选宝可梦的窗口" }), el("p", { textContent: "那里列的是你能要的种类，不是别人的挂单。先关掉它，回到公告板再点一次。" }));
  if (!rows.length && g.page.id) return warn("#readTrade", el("b", { textContent: "没看到挂单" }), el("p", { textContent: "如果停在“我的交换”，先切到公告板。也可能还在加载，或者筛选后一个都没有。等一下再点一次。" }));
  if (!rows.length) rows = [...(await readText() || new Map()).keys()].map(id => byId.get(id)).filter(p => !p.legend).map((p, i) => ({ p, o: { get: {} }, can: true, at: i }));
  if (!rows.length) return;
  const seen = new Set();
  tradeRows = rows.sort((a, b) => b.can - a.can).filter(r => { const k = `${r.p.id}|${r.q?.id}|${isShiny(r.o)}`; return !seen.has(k) && seen.add(k); });
  finish("trade"); setTradeView("all"); drawTrade();
};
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
    if (!rows.length) return [el("p", { className: "hint", textContent: "没有剪影，去掉勾选看看。" })];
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
    owned().size ? null : needBox("还不知道你有哪些宝可梦，推荐度会不准。"),
    ...group(r => el("details", { className: "item" + (r.can ? "" : " off") },
      el("summary", {}, twin(r.p, { src: r.o.get.src, sil: r.unknown, big: true }),
        el("span", { className: "main" }, el("b", { textContent: r.p.name }), " ", badges(r.p.types), isShiny(r.o) && el("span", { className: "tag", textContent: "异色" }), r.unknown && el("span", { className: "tag sil", textContent: "剪影" }), have(r.p).k !== "no" && haveTag(r.p),
          el("small", {}, r.q ? [`给 ${r.q.name}${r.wait ? "，还要等冷却" : ""} `, countTag(r.q, isShiny(r.o), r.can)] : r.note || "")), num(r)),
      el("div", { className: "more" },
        where(r),
        r.q && el("div", { className: "swaprow" }, pic(r.p, { src: r.o.get.src }), "⇄", pic(r.q, { src: r.o.give.src }), el("span", { textContent: `要给 ${r.q.name} ` }), countTag(r.q, isShiny(r.o), r.can)),
        r.vs && r.vs.node, longNode(r.p), el("p", { textContent: r.v.why.join("；") + "。" }), r.q && el("p", { textContent: `给出${r.q.name}：${giveCost(r.q, isShiny(r.o)).why.join("；")}。` }),
        el("button", { textContent: "这是谁", onclick: () => showDex(r.p) }))))
  ].filter(Boolean));
}
$("#tSort").onchange = e => { state.tSort = e.target.value; save(); drawTrade(); };
$("#tSil").onchange = e => { state.tSil = e.target.checked; save(); drawTrade(); };

// ---------- 速查 ----------
function showDex(p) { switchTab("dex"); $("#q").value = p.name; renderDex(); scrollTo(0, 0); }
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
    rest.length ? el("h2", { textContent: `盒子里的 ${rest.length} 种，等级高的在前` }) : needBox("盒子还没读过。"), rest.length && dexTiles(show.map(id => [byId.get(id), lv(id)])),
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
      kv("进化家族", chain.flatMap(([n, k], i) => [i ? (k ? " → " : " / ") : "", n === p ? el("b", { textContent: n.name }) : el("a", { href: "#", textContent: n.name, onclick: e => { e.preventDefault(); showDex(n); } }), n.trade ? "（交换进化）" : ""])),
      kv("我的盒子", haveTag(p))),
    versus(p)?.node, longNode(p),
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
function schedule(b) {
  chrome.alarms.clear("berry:" + b.id);
  if (berryOn() && !b.mute && b.end > Date.now()) chrome.alarms.create("berry:" + b.id, { when: Math.max(Date.now() + 1000, b.end - state.ahead * 60000) });
}
const MAIN_BERRIES = ["pinap-berry", "lansat-berry"];
const BERRY_NAMES = { "pinap-berry": "经验果子（凰梨果）", "lansat-berry": "金币果子（兰萨果）", "razz-berry": "蔓莓果", "cheri-berry": "樱子果", "bluk-berry": "墨莓果", "nanab-berry": "蕉香果", "enigma-berry": "谜芝果", "starf-berry": "星桃果", "rowap-berry": "雾莲果", "pomeg-berry": "榴石果" };
// 用游戏里的倒计时校准提醒
function syncBerries(b) {
  if (!b || !state.berries) return;
  let found = 0;
  for (const x of b.on) {
    const left = parseLeft(x.t); if (!left) continue;
    let it = state.berries.find(y => y.key === x.key);
    if (!it) state.berries.push(it = { id: x.key, key: x.key, name: x.name || BERRY_NAMES[x.key] || x.key });
    it.end = Date.now() + left; schedule(it); found++;
  }
  // 冒险画面看得到、但没有在生效的，清零
  if (b.seen || b.all) for (const it of state.berries) if (it.key && it.end && !b.on.some(x => x.key === it.key)) { it.end = 0; schedule(it); }
  for (const it of state.berries) { const c = b.bag.find(x => x.key === it.key); if (c) it.qty = c.qty; }
  if (found || b.seen || b.all) { save(); if (!$("#berry").hidden) renderBerries(); }
  return found;
}
$("#readBerry").onclick = async () => {
  const g = await readPage("#readBerry", ["adventure"]); if (!g) return;
  if (g.wrong && !g.saved) return wrongPage("#readBerry", g, ["adventure"]);
  const n = g.buffs.on.length;
  if (n || g.buffs.seen || g.saved) finish("berry");
  toast(n ? `读到 ${n} 种正在生效的果子` : g.buffs.seen || g.saved ? "现在没有果子在生效" : "没读到。请先回到游戏的冒险主界面");
};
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
      b.mute = !e.target.checked; schedule(b); save(); berrySig = ""; renderBerries(); toast(`${name}${b.mute ? "不再提醒" : "到期会提醒"}`);
    } }), " 提醒")); })));
}
let berrySig = "";
// 单个都关着时，开总开关就全部打开，不然开了也没反应
const wakeBerries = () => { if (berryOn() && state.berries.every(b => b.mute)) state.berries.forEach(b => { b.mute = false; }); };
const wakeAfk = () => { if (afkOn() && state.afkMute && state.buddyMute) state.afkMute = state.buddyMute = false; };
function applyBells(text) {
  state.berries.forEach(schedule); if (state.afk?.end > Date.now()) planAfk(); else scheduleAfk();
  drawBells(); berrySig = ""; save(); renderBerries(); renderAfk(); toast(text);
}
$("#notify").onchange = e => { state.notify = e.target.checked; wakeBerries(); wakeAfk(); applyBells(state.notify ? "已开启通知" : "已关闭全部通知"); };
$("#afkAll").onchange = e => { state.afkOff = !e.target.checked; wakeAfk(); applyBells(state.afkOff ? "挂机和换伙伴都不提醒了，时间照样能算" : "挂机提醒已开启"); };
$("#berryAll").onchange = e => { state.berryOff = !e.target.checked; wakeBerries(); applyBells(state.berryOff ? "果子到期不提醒了，倒计时照样能看" : "果子提醒已开启"); };
$("#ahead").onchange = e => { state.ahead = Math.min(60, Math.max(0, +e.target.value || 0)); e.target.value = state.ahead; state.berries.forEach(schedule); save(); };
setInterval(() => { if (!$("#berry").hidden) { renderBerries(); tickAfk(); } }, 1000);

// ---------- 挂机提醒 ----------
// 只在你点的时候读一次队伍，算好时间后交给浏览器闹钟；不碰游戏，也不在后台看游戏
const spanOf = ms => { const m = Math.max(1, Math.round(ms / 60000)), h = Math.floor(m / 60); return (h ? `${h} 小时` : "") + (h && m % 60 ? " " : "") + (m % 60 || !h ? `${m % 60} 分钟` : ""); };
const clockOf = t => { const d = new Date(t), n = new Date(), day = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(n).setHours(0, 0, 0, 0)) / 864e5); return (day === 1 ? "明天 " : day > 1 ? `${day} 天后 ` : "") + `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };
function scheduleAfk() {
  chrome.alarms.clear("afk"); chrome.alarms.clear("afk2"); /* 2.1.2、2.1.3 用过 */ for (let k = 0; k < 8; k++) chrome.alarms.clear("buddy:" + k);
  const a = state.afk; if (!a || !afkOn()) return;
  if (a.end > Date.now() && !state.afkMute) chrome.alarms.create("afk", { when: a.end });
  if (!state.buddyMute) (a.swaps || []).forEach((s, k) => { if (s.at > Date.now()) chrome.alarms.create("buddy:" + k, { when: s.at }); });
}
const roadBand = cap => { const i = state.leader - 1, prev = i >= 0 ? capOf(LEADERS.filter(l => l[0] === state.region)[i]) : 2; return [Math.min(prev, cap - 1), cap - 1]; };
const SET_BUDDY = "在游戏里点开它的详情，点爱心球图标就行";
// 之后几点换谁，两页写法一样
const swapText = (plan, end) => plan.swaps.filter(s => s.ms < end - 5 * 60000).map((s, k, all) => `${k ? "再过" : "约"} ${spanOf(s.ms - (k ? all[k - 1].ms : 0))}${k ? "，" : "后它练满，"}换成${byId.get(s.to).name}。`).join("");
const koText = (id, lv) => `全队每打倒 ${buddyGoal(id, lv)} 只，它就额外得一份经验`;
const expBerry = from => ms => { const b = state.berries.find(x => x.key === "pinap-berry"); return b && b.end > from + ms ? 1.25 : 1; };
$("#goAfk").onclick = async () => {
  const g = await readPage("#goAfk", ["team", "adventure"]); if (!g) return;
  if (g.wrong && !g.team.length) return wrongPage("#goAfk", g, ["adventure"]);
  if (!g.team.length) return warn("#goAfk", el("b", { textContent: "没读到队伍" }), el("p", { textContent: PAGE.adventure.go + "，再点一次。" }));
  if (state.region === "自定义" || !state.title) return warn("#goAfk", el("b", { textContent: "还不知道你在打哪一章" }), el("p", { textContent: "先点右上角“读取当前页”，读到章节后再来算。" }));
  if (!state.follow) applyChapter(g); // 挂机练的一定是游戏里正在打的那一章
  if (state.team.some(m => !m.lv && !state.box[m.id])) return warn("#goAfk", el("b", { textContent: "有几只没读到等级" }), el("p", { textContent: PAGE.adventure.go + "，再点一次。" }));
  planAfk();
};
// 该设谁当伙伴、之后换谁。“变强”和“挂机提醒”都从这里拿，条件一样答案就一样
function buddyFor(team, foes, cap, buddyId = state.buddy) {
  const now = Math.min(Date.now(), state.teamAt || Date.now()), args = [...roadBand(cap), cap, state.region], opt = { rate: state.xpRate, boost: expBerry(now) }, want = state.afkGoal === "full" ? 101 : +state.afkGoal;
  const at = (t, n) => winRate(t.map(m => ({ p: m.src, lv: m.lv })), foes, n), reach = t => at(t, SIM.mid) >= want; // 粗算，挑伙伴用
  // 现在的伙伴：在队里，或者在盒子里（只拿打倒奖励）
  const inTeam = team.some(m => m.src.id === buddyId), mine = !inTeam && buddyId && myMons(cap).own.get(buddyId), bench = mine && !mine.unk && mine.lv < cap ? { src: mine.src, lv: mine.lv, xp: mine.xp } : null, buddy = inTeam || bench ? buddyId : null;
  const was = { ...SIM }; setSim(true); // 选“快一点”时也用准的算，免得两页答案不一样
  const plan = buddyPlan(team, args, opt, reach, { buddy, bench, relay: buddyOn() }); Object.assign(SIM, was);
  return { want, args, opt, buddy, bench, plan, endOf: log => (log.find(x => at(x.team) >= want) || log[log.length - 1]).ms };
}
// 按现在记着的队伍算一遍。时间从读到队伍那一刻起算，计算花掉的时间自动扣掉
// 联盟要开着挂：关掉或切走只会在当前房间练级，不碰天王本人，也不会往下打
function leagueNow(team, buddyId = state.buddy) {
  const g = leagueAt(), now = Math.min(Date.now(), state.teamAt || Date.now()), was = { ...SIM }; setSim(true);
  const plan = leaguePlan(team, g.list, g.at, leagueTop(), { rate: state.xpRate, boost: expBerry(now) }, { buddy: buddyId, relay: buddyOn() }); Object.assign(SIM, was);
  return { ...plan, ...g, from: now };
}
// 切走挂的话，每个对手各要挂多久
function awayNow(team, buddyId = state.buddy) {
  const g = leagueAt(), now = Math.min(Date.now(), state.teamAt || Date.now()), was = { ...SIM }; setSim(true);
  const r = leagueAway(team, g.list, g.at, leagueTop(), state.afkGoal === "full" ? 101 : +state.afkGoal, { rate: state.xpRate, boost: expBerry(now), buddy: buddyId, relay: buddyOn() }); Object.assign(SIM, was); return r;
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
function planLeague() {
  keepTop();
  const seen = myMons(capFor(currentFoes())).current, team = seen.map(m => ({ src: m.src, lv: m.lv, xp: m.xp })), g = leagueNow(team), { now: n, swap, move, from } = g, ok = n.ms < Infinity;
  const slim = t => t.map(m => ({ id: m.src.id, lv: m.lv, xp: m.xp })), nameId = id => byId.get(id).name;
  const tip = move ? { id: move.m.src.id, lv: move.m.lv, why: ok ? move.saves ? `更快：约 ${spanOf(move.base)} → ${spanOf(move.ms)}。` : `最划算：约 ${spanOf(move.ms)}。` : `更好：约 ${spanOf(move.ms)}能打完。`, next: "" } : null;
  const away = awayNow(team, n.buddy), o = away.out, ms = o ? Math.min(o.ms, AWAY.maxMs) : 0, foe = o && leagueName(g.list[o.k]), use = o && o.swap && o.swap.ms < ms - 5 * 60000 ? o.swap : null; // 换伙伴的提醒按切走挂算；一直开着的另写一句
  state.afk = { from, end: ms ? from + ms : 0, need: o ? o.ms : 0, open: ok ? { at: from + n.ms, lo: n.lo < Infinity ? from + n.lo : 0, hi: n.hi < Infinity ? from + n.hi : 0, need: n.ms, swap: swap ? { at: from + swap.swapAt, name: nameId(swap.to), save: n.ms - swap.ms } : null } : null, away: { steps: away.steps, total: away.total }, goal: foe, long: !!o && o.ms > AWAY.maxMs, title: state.title, key: chapKey(), boss: foe || `${state.region}联盟`, last: leagueName(g.list.at(-1)),
    start: 0, rate: o && o.ms <= AWAY.maxMs ? o.rate : 0, top: 0, kind: "league", cap: g.cap, at: g.at, room: leagueName(g.list[g.at]), stuckAt: g.at === leagueTop() && !away.steps[0].ms && away.steps[0].ok && g.at < g.list.length - 1,
    team: slim(team), then: slim(team), snap: false, buddy: n.buddy, tip, early: use ? from + use.end : 0, swaps: use ? [{ at: from + use.ms, from: n.buddy, to: use.to, fromName: nameId(n.buddy), toName: nameId(use.to), save: Math.round((o.ms - use.end) / 60000) }] : [] };
  scheduleAfk(); save(); renderAfk();
}
function planAfk() {
  if (leagueAt()) { // 要算几秒：先显示“模拟中”，算完再画。期间别的地方要重画卡片就先不画，免得打断
    if (planAfk.busy) return; planAfk.busy = true;
    $("#afkOut").replaceChildren(el("div", { className: "sim", role: "status" }, el("i"), el("span", {}, el("b", { textContent: "模拟中…" }), el("small", { textContent: "把整个联盟从头打很多遍，大约几秒" }))));
    setTimeout(() => { planAfk.busy = false; if (leagueAt()) planLeague(); else planAfk(); }, 60); return;
  }
  const foes = currentFoes(), cap = capFor(foes), now = Math.min(Date.now(), state.teamAt || Date.now()), seen = myMons(cap).current;
  const team = seen.map(m => ({ src: m.src, lv: m.lv, xp: m.xp })), rateOf = t => winRate(t.map(m => ({ p: m.src, lv: m.lv })), foes);
  const start = rateOf(team), { want, plan: { now: { log, swaps }, move }, args, opt, buddy, bench, endOf } = buddyFor(team, foes, cap);
  // 两次提醒：该换伙伴的时间；按“没换”算、练够了的时间。换好点一下就从那时起重新算
  const swapped = endOf(log), alone = swaps.length ? awayPlan(team, ...args, { ...opt, buddy, bench }) : log, first = swaps[0], worth = !!first && first.ms < swapped - 5 * 60000 && endOf(alone) - swapped >= 5 * 60000;
  let hit = null; for (const x of alone) if ((x.rate = rateOf(x.team)) >= want) { hit = x; break; }
  const most = AWAY.maxMs, end = alone[alone.length - 1], best = hit || end, ms = Math.min(best.ms, most), then = alone.filter(x => x.ms <= ms).pop();
  const tip = best.ms && move ? { id: move.m.src.id, lv: move.m.lv, why: move.saves ? `更快：约 ${spanOf(swapped)} → ${spanOf(endOf(move.log))}。` : `最划算：约 ${spanOf(endOf(move.log))}。`, next: swapText(move, endOf(move.log)) } : null;
  const slim = t => t.map(m => ({ id: m.src.id, lv: m.lv, xp: m.xp }));
  state.afk = { from: now, end: ms ? now + ms : 0, need: best.ms, title: state.title, key: chapKey(), boss: foeName(), start, rate: rateOf(then.team), top: rateOf(end.team), kind: !best.ms ? (start >= want || state.afkGoal === "full" && start >= 70 ? "ready" : "stuck") : !hit && state.afkGoal !== "full" ? "stuck" : best.ms > most ? "long" : hit ? "hit" : state.afkGoal === "full" && end.team.every(m => m.lv >= cap) ? "full" : "stuck",
    cap, team: slim(team), then: slim(then.team), snap: true, buddy, tip,
    early: worth ? now + swapped : 0, swaps: worth ? [{ at: now + first.ms, from: first.from, to: first.to, fromName: byId.get(first.from).name, toName: byId.get(first.to).name, save: Math.round((endOf(alone) - swapped) / 60000) }] : [] };
  scheduleAfk(); save(); renderAfk();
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
  out.replaceChildren(el("div", { className: "afk" + (over || a.kind === "ready" ? " now" : "") }, a.end && !over ? afkTimes(a) : el("b", { textContent: say[0] }), lg && !a.end && a.open ? el("div", { className: "times" }, openLine(a)) : null, say[1].filter(Boolean).map(t => el("p", { textContent: t })),
    el("p", { className: "hint", textContent: `按 ${clockOf(a.from)} 读到的队伍算：${a.team.map(m => byId.get(m.id).name + m.lv).join("、")}。换了人要重新算。` }),
    lg && !over ? el("div", { className: "far" }, el("label", {}, "最远打到过 ", el("select", { id: "leagueFar", onchange: e => { state.leagueTop = { region: state.region, at: +e.target.value }; renderCtx(); planAfk(); toast("已按这个上限重新算"); } }, lg.list.map((l, i) => i < lg.at ? null : el("option", { value: i, selected: i === leagueTop(), textContent: leagueName(l) })))),
      el("p", { className: "hint", textContent: `等级上限按最远打到过的算，现在是 Lv.${a.cap}，被打回前面也不会降。${state.leagueTop?.sure ? "这是从存档里读到的。" : leagueSeen(lg) >= 0 ? "这是从游戏里认出来的：有宝可梦练到上限，经验条是满的。" : a.cap >= 100 ? "" : "现在没有谁练到上限，认不准的话自己改一下。"}` })) : null,
    lg && !over ? leagueBox(a.team.map(m => ({ src: byId.get(m.id), lv: m.lv })), null, lg, a.away) : null,
    a.tip && !over ? el("div", { className: "tip" }, el("p", {}, "把 ", el("b", { textContent: byId.get(a.tip.id).name }), ` 设成伙伴${a.tip.why}${a.tip.next || ""}队里的伙伴战斗经验 +30%，${koText(a.tip.id, a.tip.lv)}。${SET_BUDDY}。`),
      el("button", { textContent: "设好了，按这个算", onclick: () => { state.buddy = a.tip.id; staleGrow(); planAfk(); toast("已按新的伙伴重新算"); } })) : null,
    a.kind === "stuck" || lg && !a.open ? el("button", { textContent: "去变强页", onclick: () => switchTab("grow") }) : null,
    a.end && !over ? el("div", { className: "set" }, el("label", { className: "bell" }, el("input", { type: "checkbox", id: "afkBell", checked: afkOn() && !state.afkMute, disabled: !afkOn(), onchange: e => { state.afkMute = !e.target.checked; scheduleAfk(); save(); renderAfk(); toast(state.afkMute ? "到时不提醒" : "到时会提醒"); } }), afkOn() ? " 到时弹通知" : " 提醒关着，到时不会弹通知"),
      el("button", { textContent: "取消", onclick: () => { state.afk = null; scheduleAfk(); save(); renderAfk(); } })) : null,
    !!a.end && el("p", { className: "hint", textContent: state.xpRate === 1 ? "这是估算，可能差几成。挂机回来后读一次队伍，下次会更准。" : "这是估算，已经按你上次实际涨的经验校准过。" })));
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
$("#afkGoal").onchange = e => { state.afkGoal = e.target.value; staleGrow(); save(); if (state.afk) $("#goAfk").click(); };
// 挂机回来读到队伍：换了章节就取消；还是这一章就拿实际涨的经验校准速度
function backFromAfk() {
  const a = state.afk; if (!a) return;
  if (state.follow && a.key !== chapKey()) { state.afk = null; scheduleAfk(); renderAfk(); return; }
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
  if (id === "berry") { // 有旧结论时顺手看一眼队伍，换过人就重算
    renderBerries(); renderAfk();
    if (state.afk && state.tab !== "berry") checkGame().then(() => gameOpen && runInGame(collectGame)).then(() => renderAfk());
  }
  if (id === "guide") { renderGuide(); checkGame(); }
  if (pend.reads && state.tab === "box" && id !== "box") toast(`盒子页还有 ${pendList().length} 只没确认，确认后才会用来推荐`);
  if (state.tab !== id) { state.tab = id; save(); }
  scrollTo(0, 0);
}
setInterval(() => { if (!$("#guide").hidden) checkGame(); }, 2000);
document.querySelectorAll("nav button").forEach(b => b.onclick = () => switchTab(b.dataset.tab));
$("#names").append(...DEX.map(p => el("option", { value: p.name, label: p.en })));
(async () => {
  Object.assign(state, await chrome.storage.local.get(Object.keys(state)));
  if (state.legacy === null) { state.legacy = Object.keys(state.box).length > 0; state.manual = { ...state.box }; } // 1.6 以前按种类记的旧名单
  state.team = state.team.slice(0, 6);
  rebuildBox();
  pend = (await chrome.storage.session?.get("pend"))?.pend || pend; drawPend();
  thumbs = (await chrome.storage.local.get("thumbs")).thumbs || {};
  $("#ver").textContent = `小参谋 ${chrome.runtime.getManifest().version}，按游戏 v0.6.342 适配`;
  state.berries ??= [{ id: "exp", key: "pinap-berry", name: "经验果子（凰梨果）", end: 0 }, { id: "coin", key: "lansat-berry", name: "金币果子（兰萨果）", end: 0 }];
  for (const b of state.berries) b.key ??= { exp: "pinap-berry", coin: "lansat-berry" }[b.id]; // 旧版本存下的数据补上编号
  state.berries.filter(b => !b.key).forEach(b => chrome.alarms.clear("berry:" + b.id)); // 手动添加的果子已不再支持
  state.berries = state.berries.filter(b => b.key);
  for (const [id, key, name] of [["exp", "pinap-berry", "经验果子"], ["coin", "lansat-berry", "金币果子"]]) if (!state.berries.some(b => b.key === key)) state.berries.push({ id, key, name, end: 0 });
  $("#region").value = state.region; $("#ahead").value = state.ahead;
  if (state.afk?.stay) { const a = state.afk; a.early = a.end; a.end = a.stay.at; a.rate = a.stay.rate; a.swaps = a.swaps.slice(0, 1).map(s => ({ ...s, save: Math.round((a.end - a.early) / 60000) })); delete a.stay; scheduleAfk(); save(); } // 旧版记的两个通关时间，改成按没换的那个
  drawBells();
  if (state.tSort === "top") state.tSort = "long";
  setSim(state.slow); $(`#slowBy [value="${+state.slow}"]`).checked = true;
  $("#tSort").value = state.tSort; $(`#goBy [value=${state.goBy}]`).checked = true; setTradeView(state.tView); $("#tSil").checked = state.tSil;
  fillLeaders(); renderBox(); renderFoes();
  switchTab(state.tab && Object.keys(state.box).length ? state.tab : "guide"); // 没用过的人先看指引
})();
