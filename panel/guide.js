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
  const hunt = modeNow() === "hunt"; $("#guideLead").textContent = hunt ? "通关以后用的。先点右上角“读取游戏”，再看这四页：“今天”是今天该做的事，“神兽”挑一只去抓，“方块”看每天的方块首领和先喂谁，“异色”看团体战、还缺谁和培育屋。想用多出来的异色去换缺的，看“交换”；想查某一只，看“速查”；速查里的“我的宝可梦”按作用大小排，点开一只能看它的养成档案。只看不改，也不会替你点游戏。" : "小参谋会读你的游戏存档，帮你挑队伍、挑交换。只看不改，也不会替你点游戏。跟着下面做一遍就会用了。";
  if (hunt) return $("#steps").replaceChildren();
  const boxN = Object.keys(state.box).length;
  const steps = [
    { ok: gameOpen, name: "打开游戏", did: "游戏已经打开", how: "在 Edge 里打开游戏并进入你的存档。小参谋可以一直开在旁边。", btn: "打开游戏", run: () => chrome.tabs.create({ url: "https://pokecatch-online.app/" }) },
    { ok: boxN > 0 && !!state.title && state.follow, name: "读取游戏", did: `正在打：${state.title}，有 ${boxN} 种宝可梦能用`, how: "游戏停在哪一页都行，点一下就好。你的宝可梦、队伍、背包、果子和打到哪了，一次全部读完。", btn: "读取游戏", run: async () => { await readHere(false); renderGuide(); } },
    { ok: state.done.grow, name: "看看我的队伍", did: "看过了", how: "先告诉你现在的阵容能不能过这一章，再一步步写换谁、喂谁、买什么最划算。", btn: "看看我的队伍", run: () => goStep("team", "#boost") },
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
  Object.assign(state, { mons: {}, bloc: null, feed: null, sBook: null, gemBag: {}, use: null, route: null, leagueTop: null, mood: null, team: [], cap: null, follow: false, title: "", done: {}, region: "关都", leader: 0, items: {}, itemsAt: 0, found: [], far: null, money: null, budget: null, thrift: false, candy: "all", keepSix: false, afk: null, xpRate: 1, track: null, seen: null, buddy: null, hunt: null, link: null, huntId: 0, huntGoal: 0, huntPlans: [], diary: null, modeAsk: false }); scheduleAfk();
  rebuildBox(); tradeRows = []; pairs.clear(); asked.clear(); wantMe = null; pickRows = pickOf = null; setTradeView("all"); drawPick(); thumbs = {};
  await chrome.storage.local.remove("thumbs"); await save();
  $("#region").value = state.region; $("#custom").value = ""; $("#q").value = $("#give").value = $("#get").value = "";
  for (const id of ["#chapterOut", "#tradeOut"]) $(id).replaceChildren();
  $("#tradeBar").hidden = true;
  fillLeaders(); renderFoes(); renderGuide(); scrollTo(0, 0); toast("已清空，从第一步重新开始");
};
