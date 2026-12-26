const $ = s => document.querySelector(s);
const COLORS = ["#6f6f5c","#a8372f","#5f6fc0","#8a3f8a","#94712a","#7d6c2f","#66761a","#5e4c86","#5c6f7c","#bd4f14","#2c68bd","#3c7a30","#8d6b00","#c03a68","#2b7f86","#5a3fc4","#54453a","#b0457f"];
const HOSTS = /^https:\/\/pokecatch-online\.(app|pages\.dev|netlify\.app)\//;
const state = { box: {}, team: [], cap: null, follow: false, title: "", berries: null, dur: 60, ahead: 5, region: "关都", leader: 0 };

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
function keepThumbs(list) {
  let n = 0;
  for (const x of list) { const id = x?.src && !x.shiny && +x.id; if (byId.has(id) && thumbs[id] !== x.src) { thumbs[id] = x.src; n++; } }
  if (n) chrome.storage.local.set({ thumbs });
}
let toastTimer;
function toast(s) { const t = $("#toast"); t.textContent = s; t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 3200); }
const save = () => chrome.storage.local.set(state);
const owned = () => new Set(Object.keys(state.box).map(Number));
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
  const chap = document.querySelector("#chapter-btn");
  const mons = all(".pc-cell, .slot.filled").filter(e => !e.closest("#evt-lend") && !e.classList.contains("lent")).map(e => ({
    id: idOf(e), src: srcOf(e), shiny: !!e.querySelector(".shiny-ico"), t: (e.title || "") + " " + txt(e.querySelector(".lvl, .lv")),
    lock: e.classList.contains("ug-out") ? "out" : e.matches(".away, .evt-lock") ? "region" : ""
  }));
  const teamEls = all(".slot.filled[data-team-uid]").length ? all(".slot.filled[data-team-uid]") : all(".tr-row[data-team-uid]");
  const team = teamEls.map(e => ({ id: idOf(e), src: srcOf(e), shiny: !!e.querySelector(".shiny-ico"), t: txt(e.querySelector(".lv, .tr-lv")) }));
  const wild = [...document.querySelectorAll(".zone-cell[data-id]")].filter(e => vis(e) && !e.classList.contains("off"))
    .map(e => ({ id: e.dataset.id, src: srcOf(e), t: e.title || "", pct: parseFloat(txt(e.querySelector(".zone-pct")).replace(/[^\d.]/g, "")) || 0 }));
  const side = b => b && { id: idOf(b), src: srcOf(b), unknown: b.classList.contains("unknown"), any: b.classList.contains("any"), shiny: !!b.querySelector(".shiny-ico") };
  const offers = all(".ot-tile:not(.own):not(.done)").map((e, i) => ({
    at: i + 1, get: side(e.querySelector(".ot-box.get")), give: side(e.querySelector(".ot-box.give")), can: !e.classList.contains("off"), who: txt(e.querySelector(".ot-who"))
  })).filter(o => o.get);
  const species = all(".ot-cell").map((e, i) => ({ at: i + 1, get: side(e.querySelector(".ot-box.get")), note: txt(e.querySelector(".ot-cell-s")), can: e.classList.contains("can") })).filter(o => o.get);
  // 果子：右上角正在生效的倒计时，以及背包里的数量
  const arena = document.querySelector("#arena");
  const buffs = { seen: !!arena && vis(arena), on: [...document.querySelectorAll("#buff-stack .buff-pill")].map(e => ({ key: e.dataset.k, name: e.getAttribute("aria-label") || "", t: txt(e.querySelector("b")) })),
    bag: [...document.querySelectorAll("#bag-panel .bag-cell[data-k$='-berry']")].map(e => ({ key: e.dataset.k, qty: +txt(e.querySelector(".bag-qty")).replace(/\D/g, "") || 0 })) };
  return { buffs, title: chap ? txt(chap.querySelector("small")) + " " + txt(chap.querySelector("b")) : "", titleLv: txt(chap?.querySelector(".ac-lvl")), mons, team, wild, offers, species };
}
async function runInGame(func) {
  const tabs = (await chrome.tabs.query({})).filter(t => HOSTS.test(t.url || ""));
  const tab = tabs.find(t => t.active) || tabs[0];
  if (!tab) { toast("没找到游戏页面，请先打开 pokecatch-online.app"); return null; }
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func });
    const g = r.result;
    if (g?.mons) {
      keepThumbs([...g.mons, ...g.team, ...g.wild, ...g.offers.flatMap(o => [o.get, o.give]), ...g.species.map(o => o.get)]);
      if (g.team.length) { // 顺手记下当前队伍，评分要用
        state.team = g.team.map(m => ({ id: m.id && baseId(m.id), lv: lvOf(m.t) })).filter(m => m.id);
        save();
      }
      syncBerries(g.buffs);
      if (state.follow) applyChapter(g); // 手动选了别的对手时不改动
    }
    return g;
  } catch (e) { toast("读取失败：刷新游戏页后再试"); return null; }
}
async function readText() {
  const r = await runInGame(collectText);
  if (!r) return null;
  const m = parseBlocks(r);
  if (!m.size) toast("这一页没认出宝可梦。先在游戏里打开对应的页面");
  return m;
}
const lvOf = s => levelIn(s) ?? (+(s.match(/(\d{1,3})\D*$/) || [])[1] || null);

// ---------- 盒子 ----------
function renderBox() {
  const ids = Object.keys(state.box).map(Number).sort((a, b) => a - b);
  $("#boxCount").textContent = `（${ids.length} 只）`;
  $("#boxList").replaceChildren(
    ids.length ? el("div", { className: "chips" }, ids.map(id => el("span", { className: "chip" },
      byId.get(id).name + (state.box[id] ? ` Lv.${state.box[id]}` : ""),
      el("button", { textContent: "×", ariaLabel: `移除${byId.get(id).name}`, onclick: () => { delete state.box[id]; save(); renderBox(); } }))))
      : el("p", { className: "hint", textContent: "还是空的。" }),
    ids.length ? el("button", { textContent: "清空盒子", onclick: () => { if (confirm("清空小参谋里记录的盒子？不影响游戏。")) { state.box = {}; save(); renderBox(); } } }) : "");
}
$("#readBox").onclick = async () => {
  const g = await runInGame(collectGame); if (!g) return;
  const pick = new Map(), skip = new Map();
  if (g.mons.length) {
    for (const m of g.mons) {
      const id = m.id && baseId(m.id); if (!id) continue;
      const to = m.lock ? skip : pick, lv = lvOf(m.t);
      const old = to.get(id);
      to.set(id, { lv: Math.max(old?.lv || 0, lv || 0) || null, lock: m.lock });
    }
    // 同一种如果有一只能上场，就不算被锁
    pick.forEach((_, id) => skip.delete(id));
  } else (await readText())?.forEach((lv, id) => pick.set(id, { lv, lock: "" }));
  if (!pick.size && !skip.size) return g.mons.length && toast("没认出宝可梦");
  const box = $("#boxPreview");
  const chip = ([id, v], map) => el("span", { className: "chip" }, byId.get(id).name + (v.lv ? ` Lv.${v.lv}` : ""),
    map && el("button", { textContent: "×", ariaLabel: `去掉${byId.get(id).name}`, onclick: () => { map.delete(id); draw(); } }));
  const count = k => [...skip.values()].filter(v => v.lock === k).length;
  const stale = [...skip].filter(([id, v]) => v.lock === "region" && id in state.box).map(([id]) => id);
  const draw = () => box.replaceChildren(
    el("p", { textContent: pick.size ? `能上场的有 ${pick.size} 种：` : "这一屏没有能上场的。" }),
    el("div", { className: "chips" }, [...pick].map(x => chip(x, pick))),
    skip.size ? el("details", {}, el("summary", { textContent: `已跳过 ${skip.size} 种（${[count("region") && `地区锁定 ${count("region")}`, count("out") && `外派中 ${count("out")}`].filter(Boolean).join("，")}）` }),
      el("div", { className: "chips" }, [...skip].map(x => chip(x))),
      count("out") ? el("button", { textContent: "外派中的也加入", onclick: () => { skip.forEach((v, id) => { if (v.lock === "out") { pick.set(id, v); skip.delete(id); } }); draw(); } }) : "") : "",
    stale.length ? el("p", { className: "hint", textContent: `盒子里原有的 ${stale.map(id => byId.get(id).name).join("、")} 现在被地区锁定，确认时会移出。` }) : "",
    el("div", { className: "row" },
      el("button", { className: "primary", textContent: "确认", onclick: () => {
        stale.forEach(id => delete state.box[id]);
        pick.forEach((v, id) => state.box[id] = v.lv || state.box[id] || null);
        save(); renderBox(); box.replaceChildren(); toast(`已加入 ${pick.size} 种` + (stale.length ? `，移出 ${stale.length} 种` : ""));
      } }),
      el("button", { textContent: "取消", onclick: () => box.replaceChildren() })));
  draw();
};
$("#addBox").onsubmit = e => {
  e.preventDefault();
  const f = e.target, p = lookup(f.n.value);
  if (!p) return toast("没找到这个名字，请从下拉列表里选");
  state.box[p.id] = +f.l.value || state.box[p.id] || null;
  save(); renderBox(); f.reset(); f.n.focus();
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
    return l[2].map(([id, lv]) => ({ p: byId.get(id), lv }));
  }
  return $("#custom").value.split(/[，,、;；\n]+/).map(s => {
    const m = s.trim().match(/^(.*?)\s*(\d+)?$/);
    const p = lookup(m[1]);
    return p && { p, lv: Math.min(100, Math.max(1, +m[2] || 50)) };
  }).filter(Boolean);
}
function renderFoes() {
  renderCtx(); renderVerdict(); renderDex(); $("#tradeOut").replaceChildren();
  $("#teamOut").replaceChildren();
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
  out.replaceChildren(...[note && el("p", { textContent: note }),
    wild.length && state.region !== "自定义" ? el("button", { textContent: "改为按这里的野生宝可梦算", onclick: () => { state.follow = false; setCustom(wild); state.title = "本地野生宝可梦"; save(); renderCtx(); out.replaceChildren(); } }) : null].filter(Boolean));
  return true;
}
$("#readChapter").onclick = async () => {
  const g = await runInGame(collectGame); if (!g) return;
  toast(applyChapter(g) ? "已更新到当前章节" : "没读到当前章节。请先回到游戏的冒险主界面");
};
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
const capFor = foes => state.cap?.region === state.region && state.cap.leader === state.leader ? Math.max(state.cap.lv, ...foes.map(f => f.lv)) : Math.max(...foes.map(f => f.lv));
const genNow = () => Math.max(1, REGIONS.indexOf(state.region) + 1 || 6);
const scoreBox = (n, label) => el("div", { className: "score" }, el("span", { className: `grade ${toneOf(n)}`, textContent: grade(n) }),
  el("span", {}, el("b", { className: toneOf(n), textContent: `约 ${n}%` }), el("small", { textContent: label })));
const memberCard = (m, i, foes, ...more) => {
  const s = memberScore(m, foes);
  return el("div", { className: "mon" }, el("header", {}, pic(m.p), el("b", { textContent: `${i + 1}. ${m.p.name}` }), el("span", { textContent: `Lv.${m.lv}` }), badges(m.p.types),
    el("span", { className: `push pts ${toneOf(s.score)}`, title: "对这组对手的实力分", textContent: `${s.score} 分` })),
    el("div", { className: "bar" }, Object.assign(el("i", { className: toneOf(s.score) }), { style: `width:${s.score}%` })), reason(m, foes), more);
};
$("#go").onclick = () => {
  const foes = currentFoes(), out = $("#teamOut");
  if (!foes.length) return toast("先填要打的对手");
  const cap = capFor(foes), ids = Object.keys(state.box).map(Number), useCap = $("#sameLv").checked;
  const nodes = [];
  if (ids.length) {
    const unknown = ids.filter(id => !state.box[id]).length;
    const opt = { oneLegend: $("#oneLegend").checked, current: state.team.map(m => m.id) };
    const build = c => recommend(ids.map(id => ({ p: byId.get(id), lv: c ? cap : state.box[id] || cap })), foes, opt);
    let r = build(useCap), far = false;
    if (!useCap && r.rate < 25) { // 等级差太多时，按现在的等级挑没有意义，改挑练满后最强的
      far = true;
      r = { team: build(true).team.map(m => ({ p: m.p, lv: state.box[m.p.id] || cap })) };
    }
    nodes.push(el("h2", { textContent: "推荐阵容" }), scoreBox(winRate(r.team, foes), useCap ? `都练到 Lv.${cap} 时的通关率` : "按现在等级的通关率"));
    if (!useCap) nodes.push(scoreBox(winRate(r.team.map(m => ({ p: m.p, lv: Math.max(cap, 1) })), foes), `都练到 Lv.${cap} 时的通关率`));
    if (far) nodes.push(el("p", { textContent: `现在等级还差得多，这套是按练到 Lv.${cap} 挑的，照着它练级就行。` }));
    if (unknown && !useCap) nodes.push(el("p", { className: "hint", textContent: `有 ${unknown} 只没读到等级，按 Lv.${cap} 算了，结果会偏乐观。` }));
    nodes.push(el("p", { className: "hint", textContent: "从上到下就是建议的出场顺序。右边是它对这组对手的实力分，满分 100。" }));
    r.team.forEach((m, i) => nodes.push(memberCard(m, i, foes)));
  } else nodes.push(el("p", { textContent: "盒子还是空的，先看看打这个对手适合用谁：" }));
  const wish = wishlist(owned(), foes, cap, genNow());
  if (wish.length) nodes.push(el("h2", { textContent: ids.length ? "你还没有、值得抓或换的" : "推荐去抓或换" }),
    el("p", { className: "hint", textContent: "按属性和数值选的，不一定在你当前的章节就能抓到。" }),
    ...wish.map(({ p }) => el("div", { className: "mon" }, el("header", {}, pic(p), el("b", { textContent: p.name }), badges(p.types),
      el("button", { className: "push", textContent: "详情", onclick: () => showDex(p) })), reason({ p }, foes))));
  out.replaceChildren(...nodes);
};

// 某只（按等级上限内能进化到的形态）打当前对手有多强
function versus(p) {
  const foes = currentFoes(); if (!foes.length) return null;
  const cap = capFor(foes), at = stageAt(p, cap), n = memberScore({ p: at, lv: cap }, foes).score;
  return { n, node: el("p", {}, `打${foeName()}：`, el("b", { className: toneOf(n), textContent: `${n} 分` }), at === p ? `（练到 Lv.${cap}）` : `（练到 Lv.${cap}，进化成${at.name}）`) };
}
$("#rate").onclick = async () => {
  const out = $("#teamOut"), g = await runInGame(collectGame), foes = currentFoes();
  if (!foes.length) return toast("先填要打的对手");
  if (!state.team.length) return g && toast("没读到队伍。请在游戏的冒险主界面或“队伍/电脑”页再点一次");
  const stale = !g?.team.length;
  const cap = capFor(foes), oneLegend = $("#oneLegend").checked;
  const team = state.team.map(m => ({ p: byId.get(m.id), lv: m.lv || state.box[m.id] || cap }));
  const pool = Object.keys(state.box).map(id => ({ p: byId.get(+id), lv: state.box[id] }));
  const have = new Set([...owned(), ...team.map(m => m.p.id)]);
  const extra = wishlist(have, foes, cap, genNow()).map(x => x.p);
  const r = reviewTeam(team, pool, extra, foes, cap, { oneLegend });
  const low = team.filter(m => m.lv < cap);
  const swapRow = c => el("div", { className: "swaprow" }, pic(c.p), el("span", {}, el("b", { textContent: c.evo ? `进化成${c.p.name}` : `换成${c.p.name}` }), " ", badges(c.p.types),
    el("small", { textContent: `${c.score} 分，通关率 ${r.rate}% → ${c.rate}%` + (c.evo ? "" : c.own ? (c.lv ? `，你有 Lv.${c.lv}` + (c.lv < cap ? `，还要练 ${cap - c.lv} 级` : "") : "，你盒子里有") : "，你还没有，可以留意抓或换") })));
  const worst = r.members.map((m, i) => ({ m, i })).filter(x => x.m.swaps.length).sort((a, b) => b.m.swaps[0].rate - a.m.swaps[0].rate)[0];
  const verdict = r.rate >= 90 ? (r.now >= 75 ? "阵容很稳，直接打。" : "阵容没问题，先把等级练上去。")
    : r.rate >= 75 ? "练满等级后比较稳。" : r.rate >= 45 ? "练满也要看运气，建议换人。" : "练满也难过，优先换人。";
  out.replaceChildren(...[
    el("h2", { textContent: "当前队伍评分" }),
    scoreBox(r.rate, `都练到 Lv.${cap} 时的通关率`), scoreBox(r.now, "按现在等级的通关率"),
    el("p", { textContent: verdict + (low.length ? `还有 ${low.length} 只没到 Lv.${cap}。` : "等级都够了。") }),
    stale ? el("p", { className: "hint", textContent: "这一页没有队伍，用的是上次读到的队伍。" }) : null,
    r.plan.length ? el("div", { className: "mon" }, el("b", { textContent: "建议按这个顺序换人" }),
      r.plan.map((x, k) => el("div", { className: "swaprow" }, pic(x.out), "→", pic(x.in.p), el("span", {}, el("b", { textContent: `${k + 1}. 第 ${x.i + 1} 位 ${x.out.name} 换成 ${x.in.p.name}` }),
        el("small", { textContent: `通关率 ${x.from}% → ${x.rate}%` + (x.in.now ? `，你有 Lv.${x.in.now}` + (x.in.now < cap ? `，还要练 ${cap - x.in.now} 级` : "") : "") }))))) : worst ? el("p", {}, el("b", { textContent: "最值得改的一处：" }), `第 ${worst.i + 1} 只${team[worst.i].p.name}${worst.m.swaps[0].evo ? "进化成" : "换成"}${worst.m.swaps[0].p.name}，${r.rate}% → ${worst.m.swaps[0].rate}%`) : null,
    r.order ? el("p", {}, el("b", { textContent: "只改出场顺序：" }), `${r.order.team.map(m => m.p.name).join(" → ")}，${r.rate}% → ${r.order.rate}%`) : null,
    r.adds.length ? el("p", {}, el("b", { textContent: `还空着 ${6 - team.length} 个位置，可以加：` }), r.adds.map(c => `${c.p.name}（${c.rate}%）`).join("、")) : null,
    pool.length ? null : el("p", { className: "hint", textContent: "盒子是空的，只能推荐你没有的。先在上面录入盒子会更准。" }),
    ...team.map((m, i) => {
      const mem = r.members[i];
      return memberCard({ p: m.p, lv: cap }, i, foes,
        el("p", { className: "hint", textContent: `现在 Lv.${m.lv}，单挑能赢 ${mem.beats}/${foes.length} 只。` + (r.rate < 15 ? "" : mem.help >= 8 ? `主力，去掉它通关率掉 ${mem.help}%。` : mem.help <= 1 ? "对这场帮助很小。" : `去掉它通关率掉 ${mem.help}%。`) }),
        mem.swaps.map(swapRow));
    }),
    el("p", { className: "hint", textContent: "分数按练到等级上限计算，只算守关对手这一场，不含路上的消耗。招式、异色加成和 Mega 没算进去，没有用真实战绩校准过，适合比较高低，别当成准确概率。" })
  ].filter(Boolean));
};

// ---------- 交易 ----------
function renderVerdict() {
  const a = lookup($("#give").value), b = lookup($("#get").value), out = $("#verdict");
  if (!a || !b) return out.replaceChildren();
  const r = compareTrade(a, b, owned());
  if (r.text) return out.replaceChildren(el("p", { className: "big bad", textContent: r.verdict }), el("p", { textContent: r.text }));
  const side = (label, p, v) => el("div", { className: "mon" }, el("header", {}, el("span", { textContent: label }), el("b", { textContent: p.name }), badges(p.types)),
    el("p", { textContent: v.why.join("；") + "。" }));
  out.replaceChildren(el("p", { className: `big ${r.tone}`, textContent: r.verdict }), side("得到", b, r.get), side("给出", a, r.give),
    el("p", { className: "hint", textContent: "按潜力、难抓程度和你缺什么估算，没有算异色、等级和手续费。" }));
}
$("#give").oninput = $("#get").oninput = renderVerdict;
$("#readTrade").onclick = async () => {
  const g = await runInGame(collectGame); if (!g) return;
  const box = owned(), out = $("#tradeOut");
  const mon = x => x?.id ? byId.get(baseId(x.id)) : null;
  const tag = x => [x.shiny ? el("span", { className: "tag", textContent: "异色" }) : null, x.unknown ? el("span", { className: "tag sil", textContent: "剪影" }) : null];
  let rows = [];
  for (const o of g.offers) {
    const p = mon(o.get), q = mon(o.give); if (!p) continue;
    const c = q ? compareTrade(q, p, box, o.get.unknown) : null;
    const v = c?.get || tradeValue(p, box, false, o.get.unknown);
    rows.push({ p, q, o, v, c, can: o.can, key: `${p.id}|${q?.id}|${o.get.shiny}`, s: (c?.d ?? v.s - 40) + (o.can ? 100 : 0) });
  }
  if (!rows.length) for (const o of g.species) {
    const p = mon(o.get); if (!p) continue;
    const v = tradeValue(p, box, false, o.get.unknown);
    rows.push({ p, o, v, can: o.can, note: o.note, key: `${p.id}|${o.get.shiny}`, s: v.s + (o.can ? 100 : 0) });
  }
  if (!rows.length) (await readText())?.forEach((_, id) => { const p = byId.get(id); if (!p.legend) { const v = tradeValue(p, box); rows.push({ p, o: { get: {} }, v, key: id, s: v.s }); } });
  if (!rows.length) return;
  for (const r of rows) { r.vs = versus(r.p); if (r.vs) r.s += Math.max(-8, Math.min(10, (r.vs.n - 55) / 4)); }
  const seen = new Set();
  rows = rows.sort((a, b) => b.s - a.s).filter(r => !seen.has(r.key) && seen.add(r.key));
  const sil = rows.filter(r => r.o.get.unknown).length;
  let only = false;
  const draw = () => out.replaceChildren(
    box.size ? "" : el("p", { className: "hint", textContent: "先在“配队”里录入盒子，才能判断你缺什么。" }),
    sil ? el("label", { className: "check" }, el("input", { type: "checkbox", checked: only, onchange: e => { only = e.target.checked; draw(); } }), ` 只看剪影（${sil} 个）`) : "",
    ...rows.filter(r => !only || r.o.get.unknown).slice(0, 40).map(({ p, q, o, v, c, can, note, vs }) => el("div", { className: "mon" },
      el("div", { className: "pair" }, pic(p, { src: o.get.src, sil: o.get.unknown, big: true }), q ? [el("span", { textContent: "⇄" }), pic(q, { src: o.give.src, sil: o.give.unknown, big: true })] : null,
        o.at ? el("small", { textContent: `页面第 ${o.at} 个` + (o.who ? `\n${o.who}` : "") }) : null),
      el("header", {}, el("b", { textContent: p.name }), badges(p.types), tag(o.get), c && !c.text ? el("span", { className: `push ${c.tone}`, textContent: c.verdict }) : ""),
      q ? el("p", {}, "要给：", el("b", { textContent: q.name }), can ? "（你有）" : "（你现在给不了）") : "",
      note ? el("p", { className: "hint", textContent: note + (can ? "，有你能接受的" : "") }) : "",
      vs && vs.node, el("p", { textContent: v.why.join("；") + "。" }),
      el("button", { textContent: "这是谁", onclick: () => showDex(p) }))));
  draw();
};

// ---------- 速查 ----------
function showDex(p) { switchTab("dex"); $("#q").value = p.name; renderDex(); }
function renderDex() {
  const p = lookup($("#q").value), out = $("#dexOut");
  if (!p) return out.replaceChildren();
  const d = defenses(p), chain = [];
  let root = p; while (root.from) root = byId.get(root.from);
  (function walk(n, depth) { chain.push([n, depth]); n.next.forEach(x => walk(x, depth + 1)); })(root, 0);
  const lvl = p.bst >= 580 ? "顶级" : p.bst >= 500 ? "强" : p.bst >= 420 ? "中等" : "偏弱";
  const role = p.stats[1] > p.stats[3] * 1.15 ? "物理输出" : p.stats[3] > p.stats[1] * 1.15 ? "特殊输出" : "攻击均衡";
  const kv = (k, v) => [el("span", { textContent: k }), el("span", {}, v)];
  out.replaceChildren(el("div", { className: "mon" },
    el("header", {}, pic(p, { big: true }), el("b", { textContent: p.name }), el("span", { className: "en", textContent: `#${p.id} ${p.en}` }), badges(p.types)),
    el("p", { textContent: `${p.legend ? "传说/幻之宝可梦，不能交易。" : ""}种族值 ${p.bst}，${lvl}；${role}，${p.stats[5] >= 95 ? "速度快" : p.stats[5] <= 50 ? "速度慢" : "速度一般"}。` }),
    el("div", { className: "kv" },
      kv("打谁疼", badges(strongVs(p))), kv("特别怕（4 倍）", badges(d.x4)), kv("怕（2 倍）", badges(d.x2)), kv("抗打", badges(d.half)), kv("完全免疫", badges(d.zero)),
      kv("进化家族", chain.flatMap(([n, k], i) => [i ? (k ? " → " : " / ") : "", n === p ? el("b", { textContent: n.name }) : el("a", { href: "#", textContent: n.name, onclick: e => { e.preventDefault(); showDex(n); } }), n.trade ? "（交易进化）" : ""])),
      kv("我的盒子", owned().has(p.id) ? "已有" : "没有")),
    versus(p)?.node,
    el("a", { href: `https://wiki.52poke.com/wiki/${encodeURIComponent(p.name)}`, target: "_blank", rel: "noreferrer", textContent: "看图片和详细资料（神奇宝贝百科）" })));
}
$("#q").oninput = renderDex;

// ---------- 果子 ----------
function schedule(b) {
  chrome.alarms.clear("berry:" + b.id);
  if (b.end > Date.now()) chrome.alarms.create("berry:" + b.id, { when: Math.max(Date.now() + 1000, b.end - state.ahead * 60000) });
}
const MAX_STACK = 8; // 同种果子最多累加 8 个的时长（v0.6.332）
// 用游戏里的倒计时校准提醒
function syncBerries(b) {
  if (!b || !state.berries) return;
  let found = 0;
  for (const x of b.on) {
    const left = parseLeft(x.t); if (!left) continue;
    let it = state.berries.find(y => y.key === x.key);
    if (!it) state.berries.push(it = { id: x.key, key: x.key, name: x.name || x.key });
    it.end = Date.now() + left; schedule(it); found++;
  }
  // 冒险画面看得到、但没有在生效的，清零
  if (b.seen) for (const it of state.berries) if (it.key && it.end && !b.on.some(x => x.key === it.key)) { it.end = 0; schedule(it); }
  for (const it of state.berries) { const c = b.bag.find(x => x.key === it.key); if (c) it.qty = c.qty; }
  if (found || b.seen) { save(); if (!$("#berry").hidden) renderBerries(); }
  return found;
}
$("#readBerry").onclick = async () => {
  const g = await runInGame(collectGame); if (!g) return;
  const n = g.buffs.on.length;
  toast(n ? `读到 ${n} 种正在生效的果子` : g.buffs.seen ? "现在没有果子在生效" : "没读到。请先回到游戏的冒险主界面");
};
function renderBerries() {
  $("#berries").replaceChildren(...state.berries.map(b => {
    const left = Math.max(0, (b.end || 0) - Date.now()), s = Math.ceil(left / 1000);
    const pad = n => String(n).padStart(2, "0");
    return el("div", { className: "mon" },
      el("header", {}, el("b", { textContent: b.name }), b.qty != null && el("span", { className: "qty", textContent: `背包剩 ${b.qty} 个` }),
        el("span", { className: "time push" + (left ? "" : " mid"), textContent: left ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : "没有在生效" })),
      el("div", { className: "row" }, "刚吃了",
        [1, 2, 3, 4].map(n => el("button", { textContent: `${n} 个`, onclick: () => {
          // 游戏里同种果子会累加，有上限
          b.end = Math.min(Math.max(Date.now(), b.end || 0) + n * state.dur * 60000, Date.now() + MAX_STACK * state.dur * 60000);
          schedule(b); save(); renderBerries();
        } }))),
      el("div", { className: "row" },
        left ? el("button", { textContent: "停止计时", onclick: () => { b.end = 0; schedule(b); save(); renderBerries(); } }) : "",
        el("button", { textContent: "删除", onclick: () => { b.end = 0; schedule(b); state.berries = state.berries.filter(x => x !== b); save(); renderBerries(); } })));
  }));
}
$("#addBerry").onsubmit = e => {
  e.preventDefault(); const n = e.target.n.value.trim(); if (!n) return;
  state.berries.push({ id: crypto.randomUUID(), name: n, end: 0 }); save(); renderBerries(); e.target.reset();
};
$("#dur").onchange = e => { state.dur = Math.min(600, Math.max(5, +e.target.value || 60)); e.target.value = state.dur; save(); };
$("#ahead").onchange = e => { state.ahead = Math.min(60, Math.max(0, +e.target.value || 0)); e.target.value = state.ahead; state.berries.forEach(schedule); save(); };
setInterval(() => { if (!$("#berry").hidden && !$("#berries").contains(document.activeElement)) renderBerries(); }, 1000);

// ---------- 启动 ----------
function switchTab(id) {
  document.querySelectorAll("section").forEach(s => s.hidden = s.id !== id);
  document.querySelectorAll("nav button").forEach(b => b.ariaSelected = b.dataset.tab === id);
  if (id === "berry") renderBerries();
  scrollTo(0, 0);
}
document.querySelectorAll("nav button").forEach(b => b.onclick = () => switchTab(b.dataset.tab));
$("#names").append(...DEX.map(p => el("option", { value: p.name, label: p.en })));
(async () => {
  Object.assign(state, await chrome.storage.local.get(Object.keys(state)));
  thumbs = (await chrome.storage.local.get("thumbs")).thumbs || {};
  $("#ver").textContent = `小参谋 ${chrome.runtime.getManifest().version}，按游戏 v0.6.332 适配`;
  state.berries ??= [{ id: "exp", key: "pinap-berry", name: "经验果子（凰梨果）", end: 0 }, { id: "coin", key: "lansat-berry", name: "金币果子（兰萨果）", end: 0 }];
  for (const b of state.berries) b.key ??= { exp: "pinap-berry", coin: "lansat-berry" }[b.id]; // 旧版本存下的数据补上编号
  $("#region").value = state.region; $("#dur").value = state.dur; $("#ahead").value = state.ahead;
  fillLeaders(); renderBox(); renderFoes(); switchTab("team");
})();
