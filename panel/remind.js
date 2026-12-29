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
$("#notify").onchange = e => { state.notify = e.target.checked; wakeBerries(); wakeAfk(); applyBells(state.notify ? "已开启通知" : "已关闭全部通知"); drawHuntBells(); };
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
// 点的时候读一次队伍，算好时间后交给浏览器闹钟。小参谋开着时每分钟看一眼存档跟进度（panel/read.js 的 followGame）；只读，不碰游戏
const spanOf = ms => { const m = Math.max(1, Math.round(ms / 60000)), h = Math.floor(m / 60); return (h ? `${h} 小时` : "") + (h && m % 60 ? " " : "") + (m % 60 || !h ? `${m % 60} 分钟` : ""); };
const clockOf = t => { const d = new Date(t), n = new Date(), day = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(n).setHours(0, 0, 0, 0)) / 864e5); return (day === 1 ? "明天 " : day > 1 ? `${day} 天后 ` : "") + `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };
const scheduleAfk = () => save(); // 闹钟由 background.js 照存下来的数据排，这里只管存
const roadBand = cap => { const i = state.leader - 1, prev = i >= 0 ? capOf(LEADERS.filter(l => l[0] === state.region)[i]) : 2; return [Math.min(prev, cap - 1), cap - 1]; };
// 经验按这一章真实的路线算；没有路线的（自定义对手）按平均
const landNow = () => { const l = LEADERS.filter(x => x[0] === state.region)[state.leader]; return l && hasRoad(l) ? l : state.region; }, fastNow = () => state.seen?.fast || 1;
const SET_BUDDY = "在游戏里点开它的详情，点爱心球图标就行";
// 之后几点换谁，两页写法一样
const swapText = (plan, end) => plan.swaps.filter(s => s.ms < end - 5 * 60000).map((s, k, all) => `${k ? "再过" : "约"} ${spanOf(s.ms - (k ? all[k - 1].ms : 0))}${k ? "，" : "后它练满，"}换成${byId.get(s.to).name}。`).join("");
const koText = (id, lv) => `全队每打倒 ${buddyGoal(id, lv)} 只，它就额外得一份经验`;
const berryAt = from => { const b = state.berries.find(x => x.key === "pinap-berry"); return b && b.end > from ? { end: b.end, from } : null; }, expBerry = from => berryBoost(berryAt(from));
$("#goAfk").onclick = async () => {
  planAfk.id = (planAfk.id || 0) + 1; planAfk.t0 = Date.now(); planAfk.busy = true; planAfk.quiet = false; afkBusy("读取你的存档"); // 正在算的那次作废
  const id = planAfk.id, stop = () => { if (id === planAfk.id) { afkIdle(); renderAfk(); } }, g = await readPage("#goAfk"); if (!g) return stop();
  if (state.region === "自定义" || !state.title || !state.follow) applyChapter(g); // 挂机练的一定是游戏里正在打的那一章
  if (state.region === "自定义" || !state.title) return stop(), warn("#goAfk", el("b", { textContent: "没认出你在打哪一章" }), el("p", { textContent: PAGE.adventure.go + "，再点一次。" }));
  if (!state.team.length) return stop(), warn("#goAfk", el("b", { textContent: "你的队伍是空的" }), el("p", { textContent: "先在游戏里放几只宝可梦进队伍，再点一次。" }));
  finish("berry");
  planAfk(true);
};
// 该设谁当伙伴、之后换谁。“队伍”和“挂机提醒”都从这里拿，条件一样答案就一样
const buddyFor = (...a) => precise(() => drain(buddyForSteps(...a)));
// 选“快一点”时，伙伴和联盟也用准的算，免得两页答案不一样
const precise = f => { const was = { ...SIM }; setSim(true); try { return f(); } finally { Object.assign(SIM, was); } };
function* buddyForSteps(team, foes, cap, buddyId = state.buddy) {
  const now = Math.min(Date.now(), state.teamAt || Date.now()), args = [...roadBand(cap), cap, landNow()], opt = { rate: state.xpRate, boost: expBerry(now) }, want = goalNum();
  const at = (t, n = SIM.full) => reaches(asFit(t), foes, n, want), reach = t => at(t, SIM.mid); // 粗算，挑伙伴用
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
// 每个对手各要几成把握，一次计算里不变
const aimMemo = () => { const m = {}; return k => m[k] ??= goalNum(k); };
// 切走挂的话，每个对手各要挂多久
const awayNow = (...a) => precise(() => drain(awayNowSteps(...a)));
function* awayNowSteps(team, buddyId = state.buddy) {
  const g = leagueAt(), now = Math.min(Date.now(), state.teamAt || Date.now());
  return yield* awaySteps(team, g.list, g.at, leagueTop(), aimMemo(), { rate: state.xpRate, boost: expBerry(now), buddy: buddyId, relay: buddyOn() });
}
// 一段接一段地挂：前面挂过了，后面写“再挂”；前面练的等级已经够打它，就是“不用再挂”
const awayText = (steps, k) => { const s = steps.find(s => s.k === k), first = !steps.some(x => x.k < k && x.ms); return !s ? ["已经打过"] : [!s.ms ? s.ok ? first ? "现在就能打" : "不用再挂" : "练满也难" : `${first ? "先挂" : "再挂"} ${spanOf(s.ms)}${s.ok ? "" : "，也难"}`, s.rate >= 0 ? `到时约 ${s.rate}%` : ""]; };
const leagueName = l => l[1].replace(/^(\S+) (.+)$/, "$2");
// 每个对手的把握。a、b：[{src|p, lv}]，b 是优化后
function leagueBox(a, b, { list: ls, at }, away = null) {
  const rates = t => t && t.length ? ls.map(l => winRate(t.map(m => ({ p: m.p || m.src, lv: m.lv })), foesOf(l))) : null, x = rates(a), y = b && rates(b), all = r => r && Math.round(r.reduce((v, n) => v * n / 100, 100));
  const cell = v => el("td", { className: v === null ? "" : toneOf(v), textContent: v === null ? "—" : `${v}%` }), row = (n, i, u, w) => el("tr", {}, el("th", { textContent: n }), cell(u), b ? cell(w) : null, away ? el("td", { className: "wait", }, i < 0 ? `共挂约 ${spanOf(away.total)}` : (([t, sub]) => [t, sub && el("small", { textContent: sub })])(awayText(away.steps, i))) : null);
  return el("div", { className: "road league" }, el("b", { textContent: "整个联盟，每一个的通关率" }), el("small", { textContent: (away ? "左边是现在这队马上去打。右边是一段接一段地挂，等级接着涨，轮到它时还要再挂多久。" : "按现在的等级马上去打。") + "含门口四个训练家，每个对手之间会回血" }),
    el("table", { className: "cmp" }, b ? el("tr", {}, el("th"), el("th", { textContent: "现在" }), el("th", { textContent: "优化后" })) : away ? el("tr", {}, el("th"), el("th", { textContent: "现在去打" }), el("th", { textContent: "切走挂，从上往下" })) : null, ls.map((l, i) => row(leagueName(l) + (i === at ? "（正在打）" : ""), i, x && x[i], y && y[i])), row("从头一口气打完", -1, all(x), all(y))));
}
// 到了这个数就写“可以去打”：平时四成半（选 50% 时算出来可能是 48、49），自己定得更低就跟着放低
const TRY = 45, worthIt = a => a.rate >= Math.min(TRY, (a.want || 50) - 5), retryText = (n, min = TRY) => n >= min && n < 90 ? `没过会自动重来，连打三次约 ${Math.min(99, Math.round(100 - 100 * (1 - n / 100) ** 3))}% 能过一次。` : "";
// 从头打一趟要多久（按快到等级上限时算）。联盟输了退回第一个，所以打第 k 个的一趟，是从第一个一路打到他；自定义对手没有路线，是 0
function tripNow(k = null) {
  const t = myMons(capFor(currentFoes())).current, lg = leagueAt(), ls = LEADERS.filter(x => x[0] === state.region); if (!t.length || state.region === "自定义" || !ls[state.leader]) return 0;
  const one = l => tripMs(asFit(t.map(m => ({ src: m.src, from: m.lv, lv: Math.max(m.lv, Math.min(capOf(l), l[2].reduce((a, x) => Math.max(a, x[1]), 0) - 2)) }))), l);
  return lg ? lg.list.slice(0, (k ?? lg.at) + 1).reduce((a, l) => a + one(l), 0) : one(ls[state.leader]);
}
// 建议的把握：让平均在屏幕前守的时间不超过约 5 分钟，最低 40%、最高 90%。k：联盟里第几个，不写就是正在打的
const GOAL_WATCH = 5 * 60000, goalAuto = k => { const one = tripNow(k); return one ? Math.max(40, Math.min(90, Math.ceil(one / GOAL_WATCH * 20) * 5)) : 50; };
const goalNum = k => state.afkGoal === "full" ? 101 : state.afkGoal === "auto" ? goalAuto(k) : +state.afkGoal, goalText = k => state.afkGoal === "full" ? "全部练满" : `练到有 ${goalNum(k)}% 把握`;
function goalHint() {
  const n = goalNum(), one = tripNow(), short = ms => ms < 90000 ? "1 分钟" : `${Math.round(ms / 60000)} 分钟`, lg = leagueAt(); if (n > 100) return "六只都到等级上限再叫你。";
  const who = lg && leagueName(lg.list[lg.at]);
  return one ? `${lg ? lg.at ? `打${who}输了要退回${leagueName(lg.list[0])}，重新打到他约 ${short(one)}` : `打${who}一趟约 ${short(one)}` : `这一章从头打一趟约 ${short(one)}`}，练到 ${n}% 再打，平均要打 ${+(100 / n).toFixed(1)} 趟，在屏幕前守约 ${short(one / (n / 100))}。${lg ? state.afkGoal === "auto" ? "越往后的退回来越久，建议也会跟着变高。" : "" : "没过会自动重来。"}` : "没过会自动重来。";
}
// 三种定法：建议（自动）、固定、练满。固定的里面再分 90%、70%、自定义
const goalKind = () => ["auto", "full"].includes(state.afkGoal) ? state.afkGoal : "own", isCustom = () => state.goalCustom || !["90", "70"].includes(state.afkGoal);
function drawGoal() {
  const kind = goalKind(), custom = isCustom(); $(`#afkGoal [value="${kind}"]`).checked = true; $("#goalAuto").textContent = `建议 ${goalAuto()}%`;
  $("#goalPick").hidden = kind !== "own"; $("#goalOwn").hidden = kind !== "own" || !custom;
  if (kind === "own") { $(`#goalPick [value="${custom ? "custom" : state.afkGoal}"]`).checked = true; if (custom && document.activeElement !== $("#goalPct")) $("#goalPct").value = state.afkGoal; }
  $("#goalHint").textContent = goalHint();
}
const OPEN_WHY = "一直开着更快：不用等练够，边练边试，输了也有经验，多打几次就过了。";
const LEAGUE_HOW = first => `要开着游戏挂：停在冒险画面、一直看得见、开最快速度，并把设置里的“黑屏时间”关掉。赢一个会自动打下一个，输了退回${first}自动重来，等级不会掉。`;
// 记进提醒里的队伍：以后要靠它认出换没换人，所以会影响能力的都要带上。只有这一处写法
const slim = t => t.map(m => ({ id: m.src.id, lv: m.lv, xp: m.xp, rank: m.src.rank, taste: m.src.taste, mega: m.src.mg || 0, ...(m.src.sh ? { sh: m.src.sh } : {}) }));
function* planLeague() {
  const seen = myMons(capFor(currentFoes())).current, team = seen.map(m => ({ src: m.src, lv: m.lv, xp: m.xp })), g = yield* leagueNowSteps(team), { now: n, swap, move, from } = g, ok = n.ms < Infinity;
  const nameId = id => byId.get(id).name;
  const tip = move ? { id: move.m.src.id, lv: move.m.lv, why: ok ? move.saves ? `更快：约 ${spanOf(move.base)} → ${spanOf(move.ms)}。` : `最划算：约 ${spanOf(move.ms)}。` : `更好：约 ${spanOf(move.ms)}能打完。`, next: "" } : null;
  yield* warmLeague(team, g.list);
  const away = yield* awayNowSteps(team, n.buddy), o = away.out, ms = o ? Math.min(o.ms, AWAY.maxMs) : 0, foe = o && leagueName(g.list[o.k]), use = o && o.swap && o.swap.ms < ms - 5 * 60000 ? o.swap : null; // 换伙伴的提醒按切走挂算；一直开着的另写一句
  state.afk = { asked: state.buddy || null, want: goalNum(o ? o.k : g.at), ready: !away.steps[0].ms && away.steps[0].ok ? away.steps[0].rate : 0, from, end: ms ? from + ms : 0, need: o ? o.ms : 0, open: ok ? { at: from + n.ms, lo: n.lo < Infinity ? from + n.lo : 0, hi: n.hi < Infinity ? from + n.hi : 0, need: n.ms, swap: swap ? { at: from + swap.swapAt, name: nameId(swap.to), save: n.ms - swap.ms } : null } : null, away: { steps: away.steps, total: away.total }, goal: foe, long: !!o && o.ms > AWAY.maxMs, title: state.title, key: chapKey(), boss: foe || `${state.region}联盟`, last: leagueName(g.list.at(-1)),
    start: 0, rate: o && o.ms <= AWAY.maxMs ? o.rate : 0, top: 0, kind: "league", cap: g.cap, at: g.at, room: leagueName(g.list[g.at]), stuckAt: g.at === leagueTop() && !away.steps[0].ms && away.steps[0].ok && g.at < g.list.length - 1,
    team: slim(team), then: slim(team), snap: false, buddy: n.buddy, tip, early: use ? from + use.end : 0, swaps: use ? [{ at: from + use.ms, from: n.buddy, to: use.to, fromName: nameId(n.buddy), toName: nameId(use.to), save: Math.round((o.ms - use.end) / 60000) }] : [] };
}
// 每个对手的通关率先算好，画卡片时就不用再等
function* warmLeague(team, list) { for (const l of list) { yield `看看打${leagueName(l)}的把握`; winRate(team.map(m => ({ p: m.src, lv: m.lv })), foesOf(l)); } }
// 一小步一小步地算，每步之间把进度写出来，侧边栏不会卡住。中途又点了一次，就丢掉旧的重新算
// 停下来的时候别的页面可能也在算，所以两个全局设置（SIM、capFix）每一步都换进换出
const pause = () => new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); }); // 不用 setTimeout：切走以后浏览器会把它拖得很慢
const afkBusy = text => {
  if (planAfk.quiet) return; // 自动更新的不打扰
  const out = $("#afkOut"); let box = out.querySelector(".sim");
  if (!box) out.replaceChildren(box = el("div", { className: "sim", role: "status" }, el("i"), el("span", {}, el("b"), el("small"))));
  const s = Math.floor((Date.now() - planAfk.t0) / 1000); box.querySelector("b").textContent = `正在算${s ? `，已经 ${s} 秒` : "…"}`; if (text) box.querySelector("small").textContent = text;
  $("#goAfk").textContent = "正在算，请等一下…"; $("#goAfk").setAttribute("aria-busy", "true");
};
const afkIdle = () => { planAfk.busy = planAfk.quiet = false; $("#goAfk").textContent = "我要离开了，算算多久"; $("#goAfk").removeAttribute("aria-busy"); };
async function planAfk(asked = false, quiet = false) {
  planAfk.quiet = quiet;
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
  if (state.afk) Object.assign(state.afk, { doneAt: Date.now(), sec, ...(quiet ? { auto: true } : {}) }); scheduleAfk(); save(); renderAfk();
  if (tell) { toast(`算好了，用了 ${sec} 秒`); const c = $("#afkOut .afk"); if (c) { c.classList.add("fresh"); if (!$("#berry").hidden) c.scrollIntoView({ block: "nearest", behavior: "smooth" }); } }
}
function* planRoad() {
  const foes = currentFoes(), cap = capFor(foes), now = Math.min(Date.now(), state.teamAt || Date.now()), seen = myMons(cap).current;
  const team = seen.map(m => ({ src: m.src, lv: m.lv, xp: m.xp })), rateOf = t => winRate(asFit(t), foes);
  yield "看看现在打不打得过";
  const start = rateOf(team), { want, plan: { now: { log, swaps }, move }, args, opt, buddy, bench, endOf } = yield* buddyForSteps(team, foes, cap);
  // 两次提醒：该换伙伴的时间；按“没换”算、练够了的时间。换好点一下就从那时起重新算
  const swapped = endOf(log), alone = swaps.length ? awayPlan(team, ...args, { ...opt, buddy, bench }) : log, first = swaps[0], worth = !!first && first.ms < swapped - 5 * 60000 && endOf(alone) - swapped >= 5 * 60000;
  yield "看看练到几级能过"; const hit = alone[firstReach(alone, t => reaches(asFit(t), foes, SIM.full, want))] || null;
  const most = AWAY.maxMs, end = alone[alone.length - 1], best = hit || end, ms = Math.min(best.ms, most), then = alone.filter(x => x.ms <= ms).pop();
  const tip = best.ms && move ? { id: move.m.src.id, lv: move.m.lv, why: move.saves ? `更快：约 ${spanOf(swapped)} → ${spanOf(endOf(move.log))}。` : `最划算：约 ${spanOf(endOf(move.log))}。`, next: swapText(move, endOf(move.log)) } : null;
  // 一直开着看的话，大概什么时候自己打过：边练边试，中间那次；lo–hi 是十次里六次落在的范围
  let open = null; const land = landNow(); if (Array.isArray(land)) { yield "看看一直开着要多久"; const o = yield* runSteps(team, [land], 0, 0, { rate: state.xpRate, boost: opt.boost, buddy: bench ? null : buddy, runs: 40, fast: fastNow() }); if (o.ms < Infinity) open = { at: now + o.ms, lo: now + o.lo, hi: o.hi < Infinity ? now + o.hi : 0, need: o.ms }; }
  // 过不了的话，写清楚为什么
  let why = null; if (!hit && rateOf(end.team) < 60) { yield "看看难在哪里"; why = whyLines(asFit(end.team), foes, cap); }
  // 不提换伙伴，但它中途会练满：写明几点满，免得以为漏了
  const full = !worth && !tip && buddy && team.some(m => m.src.id === buddy && m.lv < cap) ? alone.find(x => x.ms > 0 && x.ms < ms && x.team.find(m => m.src.id === buddy)?.lv >= cap) : null;
  state.afk = { asked: state.buddy || null, open, chap: state.seen?.chap ?? null, why, evo: then.team.filter(m => formOf(m) !== m.src).map(m => [m.src.id, formOf(m).id]), fullAt: full ? now + full.ms : 0, want, from: now, end: ms ? now + ms : 0, need: best.ms, title: state.title, key: chapKey(), boss: foeName(), start, rate: rateOf(then.team), top: rateOf(end.team), kind: !best.ms ? (start >= want || state.afkGoal === "full" && start >= Math.min(TRY, want - 5) ? "ready" : "stuck") : !hit && state.afkGoal !== "full" ? "stuck" : best.ms > most ? "long" : hit ? "hit" : state.afkGoal === "full" && end.team.every(m => m.lv >= cap) ? "full" : "stuck",
    cap, team: slim(team), then: slim(then.team), snap: true, buddy, tip,
    early: worth ? now + swapped : 0, swaps: worth ? [{ at: now + first.ms, from: first.from, to: first.to, fromName: byId.get(first.from).name, toName: byId.get(first.to).name, save: Math.round((endOf(alone) - swapped) / 60000) }] : [] };
}
// 队伍换了人，或者“现在就能打/打不过”的结论所用的等级变了：旧结论作废，按新队伍重算
// 算的时候伙伴还没满，现在满了，而结果里没提要换谁：也要重算
const buddyFull = a => { const cap = a.cap ?? capFor(currentFoes()), was = a.team.find(m => m.id === a.buddy), now = state.team.find(m => m.id === a.buddy); return !!was && !!now && was.lv < cap && now.lv >= cap && !a.tip && !a.swaps?.length && state.team.some(m => m.lv < cap); };
function freshAfk() {
  const a = state.afk; if (!a || !state.team.length || a.key !== chapKey()) return;
  const ids = t => t.map(m => m.id * 10 + (m.mega ? 1 + m.mega % 10 : 0)).sort((x, y) => x - y).join(), lvs = t => t.map(m => `${keyOf(mineSrc(m))}:${m.lv}`).sort().join();
  if (a.end > Date.now() && (a.asked ?? a.buddy ?? null) !== (state.buddy || null) || ids(a.team) !== ids(state.team) || (!a.end && lvs(a.team) !== lvs(state.team)) || buddyFull(a)) planAfk();
}
// 联盟一直开着挂的话，什么时候打完。只写出来，不弹通知
const openLine = a => el("div", { className: "time none" }, el("span", { className: "what", textContent: "打完联盟" }), el("div", {}, el("b", { textContent: `约 ${clockOf(a.open.at)}` }), el("p", { textContent: `一直开着、游戏没被盖住时看这个。大约还要 ${spanOf(a.open.need)}${a.open.lo && a.open.hi ? `（${clockOf(a.open.lo)} 到 ${clockOf(a.open.hi)}）` : ""}。不弹通知。${a.open.need < a.need ? OPEN_WHY : ""}${a.open.swap ? `约 ${clockOf(a.open.swap.at)}把伙伴换成${a.open.swap.name}，能省约 ${spanOf(a.open.swap.save)}。` : ""}` })));
// 两个时间分两行写：该换伙伴、回来通关，各自倒计时。不用换也写出来，免得分不清
function afkTimes(a) {
  const s = a.swaps?.[0], due = s && s.at <= Date.now(), lg = a.kind === "league", goal = lg ? a.long || !worthIt(a) ? "回来收经验" : `回来打${a.goal}` : a.kind === "long" ? "回来收经验" : worthIt(a) ? `回来打${a.boss}` : "回来看看";
  const line = (name, at, note, cls = "", ...more) => el("div", { className: "time " + cls }, el("span", { className: "what", textContent: name }), el("div", {}, el("b", { textContent: at ? clockOf(at) : !buddyOn() ? "—" : !a.tip ? a.fullAt ? "不换也行" : "不用换" : a.buddy ? "建议现在换" : "—" }), at && at > Date.now() ? Object.assign(el("small", { className: "left" }), { at }) : null, el("p", { textContent: note }), ...more));
  const gain = s ? `按时换能省约 ${spanOf(s.save * 60000)}，${a.kind === "long" || a.long ? "能更快练到" : `提前到约 ${clockOf(a.early)}`}。` : "";
  const none = !buddyOn() ? "换伙伴的提醒关着。" : !a.buddy ? a.tip ? "还不知道你现在的伙伴是谁，先看下面的建议。" : "没有伙伴，也不用设。" : a.tip ? `现在是${byId.get(a.buddy).name}${(a.team.find(m => m.id === a.buddy)?.lv ?? 0) >= a.cap ? "，已经练满了" : ""}。换成${byId.get(a.tip.id).name}更划算，看下面。` : a.fullAt ? `${byId.get(a.buddy).name}约 ${clockOf(a.fullAt)} 练满。之后换别的只能省几分钟，所以不专门叫你。` : lg ? `回来之前一直用${byId.get(a.buddy).name}就行。` : `一直用${byId.get(a.buddy).name}就行。`;
  return el("div", { className: "times" },
    s ? line("换伙伴", s.at, (due ? `${s.fromName}练满了，现在去换成${s.toName}。` : `${s.fromName}到时练满，换成${s.toName}。`) + gain, due ? "due" : "", due ? el("button", { textContent: "换好了，重新算", onclick: () => { state.buddy = s.to; staleTeam(); save(); $("#goAfk").click(); } }) : null) : line("换伙伴", 0, none, "none"),
    line(goal, a.end, lg ? `切走、打别的游戏时看这个。${a.long ? "一次最多补算 8 小时，先回来收一次。" : `到时约 ${a.rate}%。`}${afkOn() && !state.afkMute ? "到点会叫你。" : "提醒关着，到时不会叫你。"}${s ? "这是按没换伙伴算的。" : ""}` : s ? "切走、打别的游戏时看这个。按一直不换伙伴算的，换好后会自动改。" : afkOn() && !state.afkMute ? `${lg ? "" : "切走、打别的游戏时看这个。"}到时弹通知叫你。` : "提醒关着，到时不会叫你。"),
    !lg && a.open ? el("div", { className: "time none", id: "openAt" }, el("span", { className: "what", textContent: `开着看${a.boss}` }), el("div", {}, el("b", { textContent: `约 ${clockOf(a.open.at)}` }), el("p", { textContent: `游戏一直露在外面时看这个：会自己一遍遍打，经验也涨得更快，多半在 ${clockOf(a.open.lo)} 到 ${a.open.hi ? clockOf(a.open.hi) : "很久以后"} 之间打过。不弹通知。` }))) : null);
}
function renderAfk() {
  if (planAfk.busy) return drawBuddy();
  const a = state.afk, out = $("#afkOut"); drawGoal();
  drawBuddy(); if (!a) return out.replaceChildren();
  const lead = `${a.boss}：现在 ${a.start}%`, ups = a.team.map((m, i) => a.then[i].lv > m.lv ? `${byId.get(m.id).name} ${m.lv}→${a.then[i].lv}` : null).filter(Boolean), over = a.end && a.end <= Date.now();
  const stay = "让游戏停在冒险画面，并且一直看得见（可以缩小放旁边，别切标签、别最小化、别被别的窗口整个挡住），走到馆主面前会自己打。";
  const lg = a.kind === "league" && leagueAt();
  const say = lg ? over ? [worthIt(a) ? `可以回来打${a.goal}了` : "到时间了，回来收经验", [worthIt(a) ? `让游戏露出来，它会自己打。赢了会自动进下一个房间：想接着挂就这时切走，再点上面的按钮算下一个要挂多久。` : "先等它补算完，再点上面的按钮重新算。"]]
    : [a.end ? "" : a.open ? "现在就能一路打完，不用挂" : "照现在这支队伍，很难打完", [a.stuckAt && a.end ? `走之前最好先开着打赢${a.room}，等级上限会放开，经验也更多。赢了再切走。` : a.ready && a.end ? `${a.room}现在就打得过（约 ${a.ready}%），先开着打赢再切走更好。` : "", a.open ? a.end ? "" : LEAGUE_HOW(leagueName(lg.list[0])).replace("要开着游戏挂：", "一直开着挂：") : `一直开着挂 48 小时，多半也打不到${a.last}。先去“队伍”页看看换谁、进化谁。`, a.end ? `切走挂：只在${a.room}那里打门口的训练家练级，不打本人，所以要回来推。` : ""]]
    : a.kind === "ready" ? ["现在就能打，不用挂机", [`${lead}。${retryText(a.start, 20)}${stay}`]]
    : !a.end ? [a.start >= 5 ? "光练级把握不大" : "光练级很难过", [`${lead}，六只都已经到上限 Lv.${a.cap} 了。去“队伍”页看看换谁、进化谁。`]]
    : over ? ["到时间了，回去看看", [`${a.boss}：估计已经练到 ${a.rate}%。${worthIt(a) ? stay : ""}`, "先在游戏里等它补算完经验，再点上面的按钮重新算，就知道练得够不够。"]]
    : [`大约 ${spanOf(a.end - a.from)}后回来（${clockOf(a.end)}）`, [`${lead}，到时约 ${a.rate}%。${retryText(a.rate, 20)}`,
      a.kind === "long" ? `要练到你选的程度约需 ${spanOf(a.need)}，但游戏一次最多补算 8 小时，所以到 8 小时先叫你回来收一次。` : a.kind === "stuck" && a.top >= TRY ? `练满也只到 ${a.top}%，没有你选的那么稳，但可以试。想更稳就去“队伍”页看看换谁。` : a.kind === "stuck" ? `光练级不够：全部练到上限 Lv.${a.cap} 也只有 ${a.top}%。先去“队伍”页看看换谁、进化谁，会快得多。${a.need > AWAY.maxMs ? "真要挂的话，游戏一次最多补算 8 小时，到时叫你。" : ""}` : a.kind === "full" ? `六只那时都到上限 Lv.${a.cap}。` : "",
      ups.length ? `升级：${ups.join("，")}。${a.evo?.length ? `其中${a.evo.map(([x, y]) => `${byId.get(x).name}会进化成${byId.get(y).name}`).join("、")}，已经算上了；回来时记得让它进化。` : ""}` : ""]];
  out.replaceChildren(el("div", { className: "afk" + (over || a.kind === "ready" ? " now" : "") }, a.doneAt ? el("p", { className: "done", textContent: a.auto ? `✓ ${clockOf(a.doneAt)} 按游戏里的进度自动更新过` : `✓ ${clockOf(a.doneAt)} 算好的，用了 ${a.sec} 秒` }) : null, autoNote(), a.end && !over ? afkTimes(a) : el("b", { textContent: say[0] }), lg && !a.end && a.open ? el("div", { className: "times" }, openLine(a)) : null, say[1].filter(Boolean).map(t => el("p", { textContent: t })),
    el("p", { className: "hint", textContent: `按 ${clockOf(a.from)} 读到的队伍算：${a.team.map(m => byId.get(m.id).name + m.lv).join("、")}。换了人要重新算。` }), a.why?.length && !over ? el("div", { className: "note", id: "whyLow" }, el("b", { textContent: `为什么练满也只有 ${a.top}%` }), el("ul", { className: "tips" }, a.why.map(t => el("li", { textContent: t })))) : null, gemNote(),
    lg && !over ? el("details", { className: "fold", id: "wholeLeague" }, el("summary", { textContent: "整个联盟（一直开着挂的话看这里）" }), a.end && a.open ? el("div", { className: "times" }, openLine(a)) : null, a.end && a.open ? el("p", { textContent: LEAGUE_HOW(leagueName(lg.list[0])).replace("要开着游戏挂：", "一直开着挂：") }) : null,
      el("div", { className: "far" }, el("label", {}, "最远打到过 ", el("select", { id: "leagueFar", onchange: e => { state.leagueTop = { region: state.region, at: +e.target.value }; state.far = null; renderCtx(); planAfk(); toast("已按这个上限重新算"); } }, lg.list.map((l, i) => i < lg.at ? null : el("option", { value: i, selected: i === leagueTop(), textContent: leagueName(l) })))),
      el("p", { className: "hint", textContent: `等级上限按最远打到过的算，现在是 Lv.${a.cap}，被打回前面也不会降。${farLeader() >= state.leader ? "这是从存档里读到的。" : "不对就自己改一下。"}` })),
      leagueBox(a.team.map(m => ({ src: mineSrc(m), lv: m.lv })), null, lg, a.away)) : null,
    a.tip && !over ? el("div", { className: "tip" }, el("p", {}, "把 ", el("b", { textContent: byId.get(a.tip.id).name }), ` 设成伙伴${a.tip.why}${a.tip.next || ""}队里的伙伴战斗经验 +30%，${koText(a.tip.id, a.tip.lv)}。${SET_BUDDY}。`),
      el("button", { textContent: "设好了，按这个算", onclick: () => { state.buddy = a.tip.id; staleTeam(); planAfk(); toast("已按新的伙伴重新算"); } })) : null,
    a.kind === "stuck" || lg && !a.open ? el("button", { textContent: "去队伍页", onclick: () => switchTab("team") }) : null,
    a.end && !over ? el("div", { className: "set" }, el("label", { className: "bell" }, el("input", { type: "checkbox", id: "afkBell", checked: afkOn() && !state.afkMute, disabled: !afkOn(), onchange: e => { state.afkMute = !e.target.checked; scheduleAfk(); save(); renderAfk(); toast(state.afkMute ? "到时不提醒" : "到时会提醒"); } }), afkOn() ? " 到时弹通知" : " 提醒关着，到时不会弹通知"),
      el("button", { textContent: "取消", onclick: () => { state.afk = null; scheduleAfk(); save(); renderAfk(); } })) : null,
    !!a.end && el("p", { className: "hint", textContent: `这是估算，一般差一成上下，运气也会让它早一点晚一点。${state.xpRate === 1 ? "用得越久越准。" : "已经按你实际涨的经验校准过。"}小参谋开着时，会跟着游戏里的进度自动更新。` })));
  tickAfk();
}
// 现在的伙伴：读到就自动选上，也可以自己选
function drawBuddy() {
  const ids = [...new Set(state.team.map(m => m.id))], b = state.buddy, box = b && !ids.includes(b) ? [b] : [];
  $("#buddyPick").replaceChildren(el("option", { value: "", textContent: "没有 / 不知道" }), ...[...ids, ...box].map(id => el("option", { value: id, textContent: byId.get(id).name + (box.includes(id) ? "（在盒子里）" : "") })));
  $("#buddyPick").value = b || ""; $("#buddyBell").checked = buddyOn(); $("#buddyBell").disabled = !afkOn();
}
$("#buddyPick").onchange = e => { state.buddy = +e.target.value || null; staleTeam(); save(); if (state.afk?.end > Date.now()) planAfk(); };
$("#buddyBell").onchange = e => { state.buddyMute = !e.target.checked; save(); if (state.afk?.end > Date.now()) planAfk(); toast(state.buddyMute ? "不提醒换伙伴，时间按一直用同一只算" : "伙伴练满会提醒你换"); };
// 每秒只改倒计时；到点了、到了该换伙伴的时候才重画
function tickAfk() {
  const a = state.afk, left = [...document.querySelectorAll("#afkOut .left")]; if (!a || !left.length) return;
  if (a.end <= Date.now() || a.swaps?.[0]?.at <= Date.now() && !document.querySelector("#afkOut .time.due")) return renderAfk();
  left.forEach(n => { n.textContent = `还有 ${spanOf(n.at - Date.now())}`; });
}
const newGoal = v => { state.afkGoal = v; if (goalKind() === "own") state.goalFix = v; drawGoal(); staleTeam(); save(); if (state.afk || planAfk.busy) $("#goAfk").click(); };
$("#afkGoal").onchange = e => newGoal(e.target.value === "own" ? state.goalFix : e.target.value);
$("#goalPick").onchange = e => { state.goalCustom = e.target.value === "custom"; newGoal(state.goalCustom ? String(state.goalLast || goalAuto()) : e.target.value); if (state.goalCustom) $("#goalPct").select(); };
$("#goalPct").oninput = e => { const n = Math.round(+e.target.value); if (n >= 20 && n <= 99) { state.afkGoal = String(n); $("#goalHint").textContent = goalHint(); } };
$("#goalPct").onchange = e => { const n = Math.max(20, Math.min(99, Math.round(+e.target.value) || 65)); e.target.value = n; state.goalLast = n; newGoal(String(n)); };
// 挂机回来读到队伍：换了章节就取消；还是这一章就拿实际涨的经验校准速度
function backFromAfk() {
  const a = state.afk; if (!a) return;
  if (state.follow && a.key !== chapKey()) { const on = a.end > Date.now(); state.afk = null; scheduleAfk(); renderAfk(); if (on && !planAfk.busy && LEADERS.filter(x => x[0] === state.region)[state.leader]) { toast("换了章节，挂机提醒按新的一章重新算"); planAfk(false, true); } return; }
}
// 每次读到存档，拿实际涨的经验和算的比，慢慢把速度校准到你的情况。存档里记着游戏走到几点、其中多久是切走补算的，所以时间是准的
const candyLeft = () => [...Object.keys(CANDY), RARE].reduce((a, k) => a + (state.items[k] || 0), 0);
function learnPace() {
  const s = state.seen; if (!s?.tick || !state.follow || state.region === "自定义" || leagueAt() || !Array.isArray(landNow())) { state.track = null; return; }
  const cap = capFor(currentFoes()), now = { key: chapKey(), tick: s.tick, away: s.away, buddy: state.buddy, candy: candyLeft(), team: slim(myMons(cap).current) }, t = state.track, sum = a => a.team.map(m => m.id).sort((x, y) => x - y).join(); state.track = now;
  if (!t || t.key !== now.key || t.buddy !== now.buddy || t.candy > now.candy || sum(t) !== sum(now)) return; // 换了章节、换了人、喂过糖果的，不拿来比
  const all = now.tick - t.tick; if (all < 12 * 60000) { state.track = t; return; } if (all > 9 * 3600000) return;
  const open = Math.max(0, Math.min(1, 1 - (now.away - t.away) / all)), pairs = t.team.map(m => [m, now.team.find(x => x.id === m.id)]).filter(([m, x]) => x.lv < cap && x.lv >= m.lv && m.id !== t.buddy); if (pairs.length < 2) return; // 伙伴另有加成，不拿来比
  const src = m => ({ src: mineSrc(m), lv: m.lv, xp: m.xp }), real = pairs.reduce((a, [m, x]) => a + xpGained(src(m), src(x)), 0), band = roadBand(cap), land = landNow(), boost = expBerry(t.tick), log = awayPlan(t.team.map(src), ...band, cap, land, { rate: state.xpRate, boost, limit: all, buddy: t.buddy, open, fast: s.fast }); let got = 0;
  log.forEach((x, k) => { const to = k + 1 < log.length ? log[k + 1].ms : all, v = roadPace(asFit(x.team), ...band, land, open, s.fast).xp / 3600000; for (let q = x.ms; q < to; q += 60000) got += v * Math.min(60000, to - q) * boost(q); });
  const r = real / (got * pairs.length); if (!(r > 0.35 && r < 2.2)) return; // 差太多，多半是别的来路
  const w = Math.min(0.6, all / 3600000 * 0.6); state.xpRate = Math.max(0.5, Math.min(1.8, state.xpRate ** (1 - w) * r ** w));
}
