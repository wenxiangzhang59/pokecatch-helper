// 对手、我的队伍、画列表、后台计算：几页共用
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
  renderCtx(); renderVerdict(); renderDex(); if (tradeRows.length) drawTrade(); drawPick();
  clearTeam();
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
  const got = applyChapter(g); staleTeam(); berrySig = ""; if (!$("#berry").hidden) { renderBerries(); renderAfk(); } if (!$("#dex").hidden) renderDex();
  if (jump && g.page.id === "trade") { switchTab("trade"); return $("#readTrade").click(); }
  toast(`${got ? "" : "没认出现在是哪一章，其他"}读好了：${g.saved.all} 只宝可梦，能上场 ${g.saved.ok} 只`);
}
$("#readChapter").onclick = () => readHere();
// 这一章要走的路：每段打谁、通过率多少，标出最难的一段
function roadBox(team, foes, note = "") {
  if (!foes.segs) return null;
  const rs = segRates(team, foes), low = Math.min(...rs.map(s => s.rate));
  const gate = [...new Set(rs.flatMap(s => s.slots.filter(x => x.gate).map(x => s.pool[x.team[0]].p.name)))];
  const text = (s, k) => [s.wild && `${s.wild} 场野生`, s.men && `${s.men} 个训练家`, s.gym && `${s.gym} 个道馆训练家`, s.boss && foeName()].filter(Boolean).join(" → ");
  return el("div", { className: "road" }, el("b", { textContent: "这一章要走的路" }), el("small", { textContent: note + (rs.length > 1 ? "每段之间会回血，段内不回血" : "中间没有回血点，要一口气打完") }),
    el("ol", {}, rs.map((s, k) => el("li", { className: s.rate === low && low < 95 ? "hard" : "" }, el("span", {}, text(s, k), s.count ? el("small", { textContent: `，路上约 ${s.count} 只` }) : null), el("b", { className: toneOf(s.rate), textContent: `${s.rate}%` })))),
    gate.length ? el("p", { className: "hint", textContent: `路中间会有${gate.join("、")}拦路，六只一起上。输给它不算失败：全队回满血，接着往前走。` }) : null,
    low < 95 ? el("p", { className: "hint", textContent: (rs.length > 1 ? "标出来的是最难的一段。" : "") + "倒光了会从这一章开头重来，页面开着就会自动再试。" }) : null);
}
// 为什么过不了，写成几句话。提醒页和队伍页共用；team 是练满以后的样子
function whyLines(team, foes, cap) {
  const w = whyHard(team, foes), n = team.length, names = a => a.map(p => p.name).join("、"), out = [], f = w.foe;
  out.push(w.boss ? `${w.rows.length > 1 && w.road >= 85 ? "前面的路不难，" : ""}卡在最后一段${w.count > foes.length ? `：连着打 ${w.count} 只，中间不回血，最后才是${foeName()}` : `，也就是${foeName()}`}。` : `难在路上第 ${w.at + 1} 段：连着打约 ${w.count} 只，中间不回血，这一段只有 ${w.rows[w.at].rate}%。`);
  if (w.hp >= 1.3 || w.hurt >= 1.15) out.push(`${foeName()}的宝可梦比平常强：血约 ${+w.hp.toFixed(1)} 倍${w.hurt >= 1.15 ? `，打人疼约 ${+w.hurt.toFixed(1)} 倍` : ""}${foes.length < 6 && w.hp >= 1.8 ? "（只带几只的，每只会更厚）" : ""}。`);
  if (f.v < 0) out.push(`最难对付的是${f.f.p.name}：队里最拿手的${f.best.name}要打约 ${f.hit} 下，它约 ${f.die} 下就能打倒${f.best.name}。`);
  if (w.scared.length >= Math.min(2, n)) out.push(`队里怕对手招式的有 ${w.scared.length} 只：${names(w.scared)}。`);
  for (const m of team) for (const q of m.p.next) if (!q.item && q.minLv <= m.lv) { const x = winRate(team.map(t => t === m ? { p: q, lv: t.lv } : t), foes); out.push(`${m.p.name}还没进化成${q.name}：${evoNeed(q) || "等级已经够了，现在就能进化"}${x >= winRate(team, foes) + 3 ? `。进化后练满约 ${x}%` : ""}。`); }
  return out;
}
const foeName = () => state.region === "自定义" ? (state.title || "自定义对手") : LEADERS.filter(l => l[0] === state.region)[state.leader][1].replace(/^\d+ /, "");
function renderCtx() {
  if (modeNow() === "hunt") {
    const h = huntInfo(); return $("#ctxText").replaceChildren(el("b", { textContent: "收集模式" }), el("small", { textContent: h ? `神兽 ${ZONES.filter(z => zoneMine(z, h)).length} / ${ZONES.length}　异色 ${Object.values(shinyDex(shinyBase(h.shiny))).reduce((a, x) => a + x.n, 0)} 种` : "还没读取" }));
  }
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
const mineSrc = m => mineOf(byId.get(m.id), m.rank, m.taste, m.mega, m.sh || 0), ownPower = m => (m.lv || 1) * 1.15 ** (m.rank || 0) * (1 + (m.sh || 0) / 100) * (m.mega ? 1.25 : 1); // 同一种有好几只时，比等级和进阶
function myMons(cap) {
  const own = new Map(); for (const [id, lv] of Object.entries(state.box)) own.set(+id, { src: byId.get(+id), lv: lv || 1, xp: 0, unk: !lv });
  for (const m of Object.values(state.mons)) { const o = own.get(m.id), v = ownPower(m); if (o && !m.lock && m.lv && v > (o.v || 0)) Object.assign(o, { src: mineSrc(m), lv: m.lv, xp: m.xp || 0, unk: false, shiny: !!m.shiny, v }); }
  const current = state.team.map(m => { const lv = m.lv || state.box[m.id]; return { src: mineSrc(m), lv: lv || cap, xp: m.xp || 0, unk: !lv, shiny: !!m.shiny }; });
  for (const id of new Set(state.team.map(m => m.id))) own.set(id, current.filter(m => m.src.id === id).reduce((a, b) => b.lv > a.lv ? b : a));
  for (const m of [...own.values(), ...current]) if (m.lv >= cap) m.xp = 0;
  return { own, current, mine: oneEach([...own.values()], cap, new Set(state.team.map(m => m.id))) };
}
// 手上没用掉的超级石里，这一只能用哪几颗：Mega 编号。普通石头只给普通的用，异色石头只给异色的用
const gemsFor = m => m.unk || m.src.mg ? [] : (m.shiny ? state.gems.s : state.gems.n).map(k => MEGA_GEMS[k]).filter(g => g && isFrom(byId.get(foeOf(g).base), m.src.id));
const gemName = g => `${byId.get(foeOf(g).base).name}的超级石${foeOf(g).name.match(/[ＸＹ]$/)?.[0] || ""}`;
// 队里有谁现在就能用上手里的超级石（已经有一只 Mega 就不用提）
const gemReady = t => t.some(m => m.src.mg) ? [] : t.flatMap(m => gemsFor(m).filter(g => foeOf(g).base === m.src.id));
const gemNote = () => { const g = gemReady(myMons(currentFoes().length ? capFor(currentFoes()) : 100).current); return g.length ? el("div", { className: "note gemNote" }, el("p", { textContent: `你有${g.map(gemName).join("、")}还没用。上面是没用石头的数字：先在游戏“收藏 → 超级石”里用上${g.length > 1 ? "一颗（一队最多一只 Mega）" : ""}，再来算一次。` })) : null; };
const fullOf = (m, cap) => atFull(m.src, m.unk ? cap : m.lv, cap);
const genNow = () => Math.max(1, REGIONS.indexOf(state.region) + 1 || 6);
// 一行一只，点开看细节
const item = (p, title, sub, num, ...more) => el("details", { className: "item" },
  el("summary", {}, pic(p), el("span", { className: "main" }, el("b", { textContent: title }), " ", badges(p.types), sub && el("small", {}, sub)), num),
  el("div", { className: "more" }, more));
const numBox = (n, label) => el("span", { className: `num ${toneOf(n)}` }, String(n), el("small", { textContent: label }));
const points = (n, p) => [n === null ? null : numBox(n, "本章"), localOf(p) === null ? null : numBox(localOf(p), state.region), numBox(longOf(p), "长期")];
const list = kids => el("div", { className: "list" }, kids);
// 模拟都假设开着“自动切换”；存档里写着关了的话提醒一句
const autoNote = () => state.autoOff ? el("div", { className: "note" }, el("p", { textContent: "你在游戏里关了“自动切换”，实际会比这里算的难。打开它，会自动派克制对手的上场。" })) : null;
const wishFold = (foes, cap, open) => {
  const wish = wishlist(new Set([...known(), ...state.team.map(m => m.id)]), foes, cap, genNow()).filter(({ p }) => !state.skip.some(id => tied(p, id)));
  return wish.length ? el("details", { className: "fold", open }, el("summary", { textContent: "你还没有、值得抓或换的" }),
    list(wish.map(({ p }) => item(p, p.name, haveTag(p), points(memberScore({ p, lv: cap }, foes).score, p), reason({ p }, foes), longNode(p), el("button", { textContent: "这是谁", onclick: () => showDex(p) })))),
    el("p", { className: "hint", textContent: "不一定在当前章节就能抓到。" })) : null;
};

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
    simulating.ms = Date.now() - t; const f = out.lastElementChild; if (f && !f.classList.contains("sim") && simulating.ms > 1500) out.append(el("p", { className: "hint", textContent: `这次算了 ${(simulating.ms / 1000).toFixed(1)} 秒（${state.slow ? "慢一点，更准" : "快一点"}，可在“计算设置”里换）。` }));
  };
  requestAnimationFrame(() => setTimeout(go, 0));
}

const nameOf = k => k === RARE ? "神奇糖果" : CANDY[k]?.name || EVO_ITEMS[k]?.[0] || k, yen = n => n.toLocaleString("en-US");
const badgesNow = () => state.region === "自定义" ? 3 : LEADERS.filter(l => l[0] === state.region).slice(0, Math.max(state.leader, farLeader())).filter(l => /^\d/.test(l[1])).length;
// 商店能买什么不用去看：糖果按徽章数开卖，50 万的进化道具要先在冒险里找到过第一个，这两样存档里都有
const shopNow = () => state.itemsAt ? { open: Object.fromEntries(Object.keys(EVO_ITEMS).filter(evoOnce).map(k => [k, state.found.includes(k)])) } : null;
// 每次计算前先读最新的；游戏没开就用上次的。返回这次有没有读到
async function freshen() {
  if (!(await chrome.tabs.query({})).some(t => HOSTS.test(t.url || ""))) return false;
  const g = await runInGame(); return !!g?.saved;
}
const STALE = "没连上游戏，用的是上次读到的。想要最准，先打开游戏再点一次。";
// 谁换谁。before：现在的通关率；second：看重的另一个数 {label, unit, of(队伍)}
function swapList(from, to, foes, second, max = 9, asked = () => false) {
  const rateOf = t => winRate(t.map(m => ({ p: m.p, lv: m.lv })), foes), before = rateOf(from);
  const rows = pairSwaps(from, to, t => rateOf(t) + (second ? second.of(t) : 0), asked).map(x => ({ ...x, ask: asked(x.out, x.in), rate: rateOf(x.team), more: second && Math.round(second.of(x.team)) }));
  rows.forEach((x, i) => { x.wait = !x.ask && i < rows.length - 1 && x.rate < Math.min(before, 95) - 3; }); // 只换到这里会变弱
  let n = Math.min(max, rows.length); while (n < rows.length && rows[n - 1].wait) n++; // 要成对换的不拆开
  return [rows.length > 1 ? el("p", { className: "hint", textContent: (rows.some(x => x.ask) ? "标了“你的要求”的排在前面。" : "") + "从上往下作用越来越小，不想全换就只换前几个。" }) : null,
    list(rows.slice(0, n).map(x => el("div", { className: "item plain" }, x.out && pic(x.out.p), x.out && el("span", { className: "arrow", textContent: "→" }), pic(x.in.p),
      el("span", { className: "main" }, el("b", { textContent: x.out ? `${x.out.src.name} 换成 ${x.in.src.name}` : `空位加上 ${x.in.src.name}` }), x.ask && el("span", { className: "tag", textContent: "你的要求" }), x.in.p !== x.in.src && el("span", { className: "tag", textContent: `养成${x.in.p.name}` }), longOf(x.in.src) < 50 && el("span", { className: "tag have-lock", textContent: "只当过渡，别花糖果养" }),
        el("small", { textContent: x.wait ? "要和下一个一起换，只换到这里会变弱" : `换到这里：这一章 ${x.rate}%` + (second ? `，${second.label} ${x.more}${second.unit}` : "") }), needTag(x.in.src, x.in.p) && el("small", { textContent: needTag(x.in.src, x.in.p) })))))].filter(Boolean);
}
const secondFor = by => by === "region" ? { label: `${state.region}剩下的平均`, unit: "%", of: t => { const r = tour(t.map(m => m.p), leadersLeft()).map(x => x.rate); return r.reduce((a, b) => a + b, 0) / r.length; } }
  : by === "long" || by === "mix" ? { label: "平均长期", unit: " 分", of: t => t.reduce((a, m) => a + longOf(m.src), 0) / t.length } : null;
// 联盟里拿哪一个当目标：从正在打的往后，第一个还没有九成把握的
function leagueAim({ list: ls, at }) {
  const t = myMons(capFor(currentFoes())).current.map(m => ({ p: m.src, lv: m.lv })), k = ls.findIndex((l, i) => i >= at && winRate(t, foesOf(l), SIM.mid) < Math.min(90, goalNum(i)));
  return foesOf(ls[k < 0 ? ls.length - 1 : k]);
}
// 某只（按等级上限内能进化到的形态）打当前对手有多强
function versus(p) {
  const foes = currentFoes(); if (!foes.length) return null;
  const cap = capFor(foes), at = stageAt(p, cap), n = memberScore({ p: at, lv: cap }, foes).score;
  return { n, node: el("p", {}, `打${foeName()}：`, el("b", { className: toneOf(n), textContent: `${n} 分` }), at === p ? `（练到 Lv.${cap}）` : `（练到 Lv.${cap}，进化成${at.name}）`, needTag(p, at)) };
}
// 守关对手里至少一半是同一个属性，就写出来，方便知道为什么难
const mostly = l => { const n = {}; l[2].forEach(([id]) => foeOf(id).types.forEach(t => { n[t] = (n[t] || 0) + 1; })); const t = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; return n[t] * 2 >= l[2].length && l[2].length > 1 ? TYPES[t] : ""; };
