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
  const picking = all(".ot-pickdlg").length > 0, species = all(".ot-cell.ot-sp").map((e, i) => ({ at: i + 1, pos: cellAt.get(e), get: ((b, k) => b && { ...b, shiny: b.shiny || /:1$/.test(k) })(side(e.querySelector(".ot-box.get")), e.dataset.k || ""), note: txt(e.querySelector(".ot-cell-s")), can: e.classList.contains("can") || !!e.querySelector(".ot-box.have") })).filter(o => o.get);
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
function collectSave(evoItems, keyItems = []) {
  try {
    const text = localStorage.getItem("gachamon-save-v1"); if (!text) return null;
    const s = JSON.parse(text), z = s?.fmt === 2 && s.mz, num = v => Number.isFinite(v) ? v : 0;
    if (!z && !Array.isArray(s?.mons)) return null;
    // 省空间的写法：每一只是 [编号, 图鉴号, 等级, 经验, 地区第几个, 地点, 时间, 其余]
    const mons = z ? (z.m || []).map(a => Array.isArray(a) ? { uid: a[0], id: a[1], level: a[2], xp: a[3], reg: a[4] == null ? undefined : z.r?.[a[4]], ...(a[7] || {}) } : a) : s.mons;
    // 口味给攻、防、特攻、特防、速度各加减百分之几，和游戏同一个式子
    const TK = ["atk", "def", "spa", "spd", "spe"], tasteOf = t => { if (!t || !TK.includes(t.h)) return null; const v = TK.map(k => { const b = Math.min(25, Math.max(0, num(+t.up?.[k]))) / 25; return Math.round(20 * (0.6 * (1 - (1 - b) ** 2) + 0.4 * b)) - (k === t.h ? 20 : 0); }); return v.some(x => x) ? v : null; };
    const slim = (m, out) => m && m.id && m.uid && !m.lent ? { uid: String(m.uid), id: m.id, lv: num(m.level), raw: num(m.xp), rank: num(+m.rank), taste: tasteOf(m.taste), shiny: !!m.shiny, reg: m.reg === "kanto2" ? "johto" : m.reg || "kanto", out } : null;
    // 帮手：more 是异色加成和好友加成合起来多百分之几。只要宝可梦本身，不记是谁的
    const mate = (m, lent) => ({ id: +m?.id, lv: num(m?.level), rank: num(+m?.rank), shiny: !!m?.shiny, taste: tasteOf(m?.taste), more: Math.round(((1 + (m?.shiny ? num(+m.sb) : 0) / 100) * (num(+m?.statMult) || 1) - 1) * 1e4) / 100, lent: lent === true }), day = () => { try { const f = JSON.parse(localStorage.getItem("pokecatch.dayfile")); return f?.day ? { day: f.day, boss: f.raids?.days?.[f.day] || {} } : null; } catch { return null; } };
    const list = [...mons.map(m => slim(m, false)), ...(s.pension?.mons || []).map(x => slim(x?.mon, true)), ...(s.under?.slots || []).flatMap(x => x?.mons || []).map(m => slim(m, true)),
      ...[s.tradeOut, ...(s.worldOuts || []), ...(s.mktOut || [])].map(x => slim(x?.mon, true))].filter(Boolean);
    if (!list.length) return null;
    return { tick: num(s.lastTick), awayMs: num(s.stats?.awayMs), speed: num(+s.adv?.speed) || 1, mons: list, team: (s.team || []).map(String), buddy: s.buddy?.uid ? String(s.buddy.uid) : "", money: Number.isFinite(s.money) ? s.money : null,
      items: Object.fromEntries(Object.entries(s.items || {}).filter(x => Number.isFinite(x[1]))), buffs: Object.values(s.buffs || {}).filter(b => b?.key && Number.isFinite(b.until) && (!b.side || !s.link || b.side === s.link.side)).map(b => ({ key: b.key, until: b.until })),
      link: s.link ? { to: s.link.to, side: s.link.side } : null, chapter: s.adv?.chapter ?? null, unlocked: s.adv?.unlocked ?? null, autoSwitch: s.autoSwitch !== false, gems: { n: Object.entries(s.mega?.g || {}), s: Object.entries(s.mega?.s || {}) }, dex: Object.keys(s.dex || {}).map(Number).filter(Boolean), found: evoItems.filter(k => s.adv?.gifts?.[k]),
      // 宝可方块：每只的口味、两边背包各有几个、今天的首领（写在游戏每天取回来的名单里）、打过没有、现在选的十只
      bloc: { tastes: Object.fromEntries(mons.concat((s.pension?.mons || []).map(x => x?.mon)).filter(m => m?.uid && m.taste?.h).map(m => [String(m.uid), { h: m.taste.h, up: { ...m.taste.up }, sw: { ...m.taste.sw } }])),
        ...(() => { const f = b => Object.fromEntries(["taste-spicy", "taste-sour", "taste-dry", "taste-bitter", "taste-sweet", "mystery-candy"].map(k => [k, num(b?.[k])])); return { bag: f(s.items), other: s.link ? f(s.link.stash?.items) : null }; })(),
        foe: (() => { try { const b = JSON.parse(localStorage.getItem("pokecatch.dayfile"))?.bloc; return b?.day ? { day: b.day, id: +b.boss, taste: String(b.taste) } : null; } catch { return null; } })(),
        played: s.bloc?.played || "", runs: num(s.bloc?.runs ?? (s.bloc?.played ? 1 : 0)), last: s.bloc?.last ? { day: s.bloc.last.day, step: num(s.bloc.last.step), g: num(s.bloc.last.got), rb: num(s.bloc.last.rb) } : null, team: (s.eventTeams?.bloc || []).map(String).slice(0, 10) },
      gemBag: Object.fromEntries(Object.entries(s.under?.gems || {}).filter(x => Number.isFinite(x[1]) && x[1] > 0)), // 进阶用的宝石：属性:稀有度 → 几颗
      hunt: { fav: mons.filter(m => m?.shiny && m.fav).map(m => String(m.uid)), own: [...new Set(list.map(m => +m.id))], tries: { ...s.legTries }, doors: Object.keys(s.zoneDoors || {}).filter(k => s.zoneDoors[k]), badges: s.adv?.badges || [], ko: num(s.stats?.ko), tally: Object.fromEntries(Object.entries(s.stats?.byReg || {}).map(([k, v]) => [k, num(v?.trainers)])), eggs: Number.isFinite(s.adv?.questFrom?.["legend:716"]) ? Math.max(0, num(s.stats?.hatched) - s.adv.questFrom["legend:716"]) : 0,
        elite: Object.fromEntries(Object.entries(s.elite || {}).map(([k, v]) => [k, num(v?.r ? v.r.t : v?.t)])), keys: Object.fromEntries(keyItems.map(k => [k, num(s.items?.[k]) + num(s.link?.stash?.items?.[k])])),
        // 异色图鉴、今天的团体战、培育屋。蛋只带回来是谁、几点能开，不看也不猜里面是不是异色
        shiny: Object.keys(s.dex || {}).filter(k => s.dex[k]?.shiny).map(Number), held: [...new Set(list.filter(m => m.shiny).map(m => +m.id))],
        raid: { file: day(), draw: s.dayDraw?.reg ? { day: s.dayDraw.day, reg: s.dayDraw.reg, again: !!s.dayDraw.rerolled, regs: s.dayDraw.regs || [] } : null, tried: { ...s.raids?.tried }, pity: Object.fromEntries(Object.entries(s.raids?.pity || {}).map(([k, v]) => [k, { n: num(v?.n), date: v?.date || "" }])), done: Object.keys(s.raids?.done || {}), now: s.adv?.event?.raid ? { reg: s.adv.event.reg, date: s.adv.event.date } : null,
          bots: Object.fromEntries(Object.entries(s.raids?.bots || {}).filter(x => Array.isArray(x[1])).map(([k, v]) => [k, v.slice(0, 2).flatMap(b => (b?.mons || []).map(m => mate(m)))])), botsFor: { ...s.raids?.botsBoss },
          // 好友借的和自己选的都在这支队伍的名单里。今天用过的、同一个好友借满三只的，开打时不算
          ...(() => { const own = {}, lent = {}, fl = s.fl || {}, now = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(Date.now()), used = fl.day === now ? fl.used || {} : {};
            const gone = u => { const from = u.slice(0, u.lastIndexOf(":") + 1); return used[u] || Object.keys(used).filter(k => k.startsWith(from)).length >= 3; };
            for (const [k, v] of Object.entries(s.eventTeams || {})) if (k.startsWith("raid:") && Array.isArray(v)) { const r = k.slice(5), ids = v.map(String); own[r] = ids.filter(u => !u.startsWith("f:")).slice(0, 2); lent[r] = ids.filter(u => u.startsWith("f:") && fl.copies?.[u] && !gone(u)).slice(0, 4).map(u => mate(fl.copies[u], true)); } return { own, lent }; })(),
          allies: (() => { const pals = new Set((s.raids?.allyFrom || []).filter(a => String(a?.key).startsWith("f-")).flatMap(a => a.mons || [])); return (s.raids?.allies || []).map(m => mate(m, pals.has(m?.uid))).slice(0, 4); })() },
        // v0.6.40 起寄放的和辅助的分开放，v0.6.41 起百变怪另有专属的下蛋位；开几个位看培育屋等级（点数），老存档没有点数就按孵过几个蛋算。还没搬过的老存档按游戏搬的办法算：普通百变怪去下蛋位，异色的当辅助
        pension: (() => { const P = s.pension || {}, all = (P.mons || []).filter(x => x?.mon), dit = all.filter(x => +x.mon.id === 132 && (x.sup || !P.supIn)), lay = all.find(x => x.lay) || dit.find(x => !x.mon.shiny), old = !P.supIn && !all.some(x => x.sup && !x.lay) && dit.find(x => x.mon.shiny), pts = Number.isFinite(P.pts) ? P.pts : num(s.stats?.hatched) * 500, helps = x => x !== lay && (!!x.sup || x === old);
          const spots = (k, at, used) => Math.min(k === "support" ? 2 : 4, Math.max(num(P.open?.[k]) || 1, 1 + at.filter(v => pts >= v).length, used));
          return { in: all.map(x => ({ id: +x.mon.id, shiny: !!x.mon.shiny, rank: num(+x.mon.rank), help: helps(x), lay: x === lay })), eggs: (P.eggs || []).map(e => ({ id: +e?.id, at: num(e?.hatchAt) })).filter(e => e.id), pts, berry: num(+P.bx),
            slots: spots("eggs", [800, 13000, 44000], (P.eggs || []).length), room: spots("slots", [60, 6000, 25000], all.filter(x => !helps(x) && x !== lay).length), helpers: spots("support", [2500], all.filter(helps).length) }; })() } }; // found：哪些进化道具已经在冒险里找到过，找到过商店才卖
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
  const out = { wants: [], wantsAt: [0, 0], open: [], openAt: 0, board: [], plain: [], boardAt: 0, deals: [] }, now = Date.now(), read = head => Object.keys(localStorage).filter(k => k.startsWith(head)).map(k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } });
  for (const box of read("pokecatch-trades-w-")) for (const [k, v] of Object.entries(box)) {
    const shiny = k.endsWith(":1") ? 1 : 0; if (!Array.isArray(v?.rows) || !(now - v.at < 15 * 60000)) continue;
    for (const x of v.rows) if (x?.[2] > 0) out.wants.push([+x[0], +x[1], +x[2], shiny]); out.wantsAt[shiny] = Math.max(out.wantsAt[shiny], v.at);
  }
  for (const box of read("pokecatch-trades-sh-")) for (const [k, v] of Object.entries(box)) {
    if (!Array.isArray(v?.offers) || !(now - v.at < 5 * 60000)) continue; const n = {};
    for (const o of v.offers) if (o && !(new Date(o.expires_at) <= now)) n[o.want_id] = (n[o.want_id] || 0) + 1;
    // 异色单里有的不指定要谁，写的是“任意一只他缺的”，这时带上他已经有的那些编号
    if (k.endsWith(":1")) for (const o of v.offers) if (o && !(new Date(o.expires_at) <= now)) out.deals.push({ get: parseInt(k), want: +o.want_id || 0, have: +o.want_id ? [] : (o.have || []).map(Number) });
    for (const id in n) if (+id) out.open.push([parseInt(k), +id, n[id], k.endsWith(":1") ? 1 : 0]); out.openAt = Math.max(out.openAt, v.at);
  }
  // 整块公告板，异色放 board、普通放 plain：[谁, 几单, 其中你现在换得了几单]
  for (const v of read("pokecatch-trades-sp-")) if (Array.isArray(v.species) && now - v.at < 60 * 60000) { for (const x of v.species) if (+x?.[2] > 0) out[x[1] ? "board" : "plain"].push([+x[0], +x[2], +x[3] || 0]); out.boardAt = Math.max(out.boardAt, v.at); }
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
const REG_ZH = { kanto: "关都", johto: "城都", hoenn: "丰缘", sinnoh: "神奥", unova: "合众", kalos: "卡洛斯" };
// 把存档里的内容记下来。每次都是全部，直接换掉旧的
function takeSave(g, s) {
  const onSide = m => !s.link || (s.link.side === "from" ? m.reg !== s.link.to : m.reg === s.link.to), at = parseChapter(g.title), reg = at?.region || state.region;
  const pct = m => m.lv >= 100 ? 0 : Math.min(99, Math.max(0, m.raw / (xpNeed(m.lv) * (REGION_XP[reg] || 1) * 1.5 ** m.rank) * 100)), mons = {};
  const up = shinyDex((s.hunt?.shiny || []).map(baseId)); // 异色的能力加成看它是哪个地区的
  for (const m of s.mons) { const id = baseId(m.id), mega = megaFoe.has(+m.id) ? +m.id : 0; if (id && m.lv) mons[m.uid] = { id, lv: m.lv, lock: !onSide(m) ? "region" : m.out ? "out" : "", shiny: m.shiny, xp: pct(m), ...(m.shiny && up[regionOfId(id)]?.up ? { sh: up[regionOfId(id)].up } : {}), ...(mega ? { mega } : {}), ...(m.rank ? { rank: m.rank } : {}), ...(m.taste ? { taste: m.taste } : {}) }; }
  if (!Object.keys(mons).length) return;
  state.seen = { tick: s.tick || 0, away: s.awayMs || 0, chap: s.chapter ?? null, fast: s.speed >= 4 ? 1 : (s.speed || 4) / 2.5 };
  g.saved = { all: Object.keys(mons).length, ok: Object.values(mons).filter(m => !m.lock).length };
  state.mons = mons; state.team = s.team.map(u => mons[u]).filter(Boolean).slice(0, 6).map(({ id, lv, xp, rank, taste, mega, shiny, sh }) => ({ id, lv, xp, ...(sh ? { sh } : {}), ...(mega ? { mega } : {}), ...(shiny ? { shiny } : {}), ...(rank ? { rank } : {}), ...(taste ? { taste } : {}) })); state.teamAt = Date.now();
  state.buddy = mons[s.buddy]?.id ?? null;
  // 还没打通卡洛斯联盟时，石头只能给卡洛斯这边的用
  const gemOk = !s.link || (s.link.side === "from") !== (s.link.to === "kalos"), left = a => gemOk ? (a || []).filter(([k, v]) => MEGA_GEMS[k] && +v?.[0] > 0).map(([k]) => k) : [];
  state.gems = { n: left(s.gems?.n), s: left(s.gems?.s) };
  state.bloc = s.bloc || null; state.gemBag = s.gemBag || {};
  if (s.money !== null) state.money = s.money;
  state.items = Object.fromEntries([...Object.keys(CANDY), RARE, ...Object.keys(EVO_ITEMS)].map(k => [k, s.items[k] || 0])); state.itemsAt = Date.now(); state.found = s.found; state.autoOff = s.autoSwitch === false; state.dex = s.dex || []; state.link = s.link ? { to: REG_ZH[s.link.to] || "", side: s.link.side } : null;
  if (s.hunt) { const first = !state.hunt?.badges?.includes(BADGE.卡洛斯) && s.hunt.badges.includes(BADGE.卡洛斯); state.hunt = { ...s.hunt, dex: state.dex }; if (first && state.mode !== "hunt") state.modeAsk = true; drawMode(); }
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
  const [x] = await chrome.scripting.executeScript({ target: { tabId }, func: collectSave, args: [Object.keys(EVO_ITEMS), [...Object.keys(HUNT_ITEMS), "belue-berry"]] }); return x?.result || null;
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
    if (g.mood >= 0) { state.mood = { lv: g.mood, at: Date.now() }; drawMood(); }
    if (state.follow) applyChapter(g); // 手动选了别的对手时不改动
    save(); // 先记下来，后面附带的步骤出错也不影响
    if (g.saved) for (const after of [backFromAfk, learnPace, planHunt, freshAfk, renderDex, redrawHunt]) try { after(); } catch (e) { console.warn("读到了，但后续更新出错", after.name, e); }
    save(); return g;
  } catch (e) { console.warn(e); if (btn) warn(btn, el("b", { textContent: "读取失败" }), el("p", { textContent: "刷新一下游戏页面，再点一次。" })); else toast("读取失败：刷新游戏页后再试"); return null; }
}
// 小参谋开着时，每分钟看一眼存档：游戏正露在外面玩着，就跟着更新进度、换章节、修正提醒时间。只读这个浏览器里的存档，不联网、不碰游戏
async function followGame() {
  if (document.hidden || followGame.busy || planAfk.busy || !state.title || !Object.keys(state.mons).length) return; followGame.busy = true;
  try {
    const tabs = (await chrome.tabs.query({})).filter(t => HOSTS.test(t.url || "") && !t.discarded), tab = tabs.find(t => t.active) || tabs[0]; if (!tab) return;
    const s = await loadSave(tab.id); if (!s?.tick || s.tick === state.seen?.tick || Date.now() - s.tick > 3 * 60000) return; // 存档没在动：切走了或者停着，等回来再说
    const [x] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => { const c = document.querySelector("#chapter-btn"), t = q => (c?.querySelector(q)?.textContent || "").replace(/\s+/g, " ").trim(); return document.body.classList.contains("titled") || !c ? null : { title: t("small") + " " + t("b"), titleLv: t(".ac-lvl") }; } });
    if (!x?.result) return; const g = { ...x.result, page: {}, wild: [] }; takeSave(g, s); if (!g.saved) return;
    if (state.follow && g.title !== state.title) { if (parseChapter(g.title)?.leader >= 0) applyChapter(g); else { await runInGame(); return; } }
    backFromAfk(); learnPace(); planHunt(); freshAfk(); const a = state.afk;
    if (a?.end > Date.now() && !planAfk.busy && a.key === chapKey() && Date.now() - (a.doneAt || 0) > 4 * 60000 && (a.follow || a.team).map(m => m.lv).join() !== state.team.map(m => m.lv).join()) planAfk(false, true);
    if (!$("#berry").hidden) { renderBerries(); renderAfk(); } save();
  } catch (e) { console.warn(e); } finally { followGame.busy = false; }
}
setInterval(followGame, 60000);
const lvOf = s => levelIn(s) ?? (+(s.match(/(\d{1,3})\D*$/) || [])[1] || null);
