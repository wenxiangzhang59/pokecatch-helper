// ---------- 宝可方块 ----------
// 上面是今天的首领怎么打，下面是手上的方块喂谁
const blocTaste = k => k === "all" ? "周末五种颜色都掉" : (f => f ? `掉${f.color}（${f.taste}）` : "")(flavorOf(k));
const near1 = n => n < 0.05 ? 0 : n < 10 && Math.abs(n - Math.round(n)) > 0.05 ? Math.round(n * 10) / 10 : Math.round(n);
const blocGot = r => [`${near1(r.g)} 个颜色方块`, near1(r.rb) ? `${near1(r.rb)} 个彩虹` : ""].filter(Boolean).join("、");
const dot = f => { const n = el("i", { className: "dot" + (f ? "" : " rain") }); if (f) n.style.setProperty("--c", f.hex); return n; };
function blocToday() {
  const b = state.bloc, h = huntInfo(); if (!b || !h) return null; const day = parisDay(), foe = b.foe?.day === day && BLOC_FOES[b.foe.id] && (b.foe.taste === "all" || flavorOf(b.foe.taste)) ? b.foe : null;
  return { b, day, foe, z: foe && blocFoe(foe.id, foe.taste), open: h.badges.includes(BADGE.合众), left: Math.max(0, 1 + h.badges.includes(BADGE.卡洛斯) - (b.played === day ? b.runs || 1 : 0)) };
}
// 首领只让“还没打通联盟的那个地区”以外的宝可梦上。打冒险时锁着的反而能用
const blocSide = m => !state.link || (state.link.side === "from") === (m.lock !== "region"), blocMon = m => ({ p: mineSrc(m), lv: m.lv, shiny: !!m.shiny });
function blocPool() {
  const best = new Map(); for (const m of Object.values(state.mons)) { if (!m.lv || m.id === 132 || m.lock === "out" || !blocSide(m)) continue; const k = `${m.id}|${m.mega || 0}|${m.shiny ? 1 : 0}`, v = ownPower(m), o = best.get(k); if (!o || v > o.v) best.set(k, { ...blocMon(m), v }); }
  return [...best.values()];
}
const blocKeep = new Map();
async function blocCalc(d, alive) {
  const pool = blocPool(), now = d.b.team.map(u => state.mons[u]).filter(m => m?.lv && m.lock !== "out" && blocSide(m)).map(blocMon), sign = [d.foe.id, d.foe.taste, poolSign(pool), poolSign(now)].join("/"), old = blocKeep.get(sign); if (old) return old; if (!pool.length) return null;
  const best = await huntSim(blocSteps(d.z, pool, now), alive); if (!best || !alive()) return null; const got = { best, now, r0: now.length ? blocRate(now, d.z, 1000) : null }; if (blocKeep.size > 20) blocKeep.clear(); blocKeep.set(sign, got); return got;
}
let blocRun = 0;
function drawBloc() {
  const out = $("#bloc"), run = ++blocRun, alive = () => run === blocRun && pageNow === "bloc", d = blocToday(); if (!d) return out.replaceChildren(el("h2", { textContent: "宝可方块" }), needBox("先读取一次游戏，才知道你有几个方块、该喂谁。"));
  const foeOut = el("div", { id: "blocFoe", ariaLive: "polite" });
  out.replaceChildren(el("p", { className: "lead", textContent: "宝可方块是喂给宝可梦的零食，能让它的一项能力最多多 20%，所有战斗都算。想要方块，每天打一次“宝可方块首领”。" }),
    el("h2", { textContent: "今天的首领" }), foeOut, el("h2", { textContent: "手上的方块喂谁" }), ...blocFeed(), blocHelp());
  drawBlocFoe(d, foeOut, alive);
}
async function drawBlocFoe(d, out, alive) {
  if (!d.open) return out.replaceChildren(el("p", { textContent: "打通合众联盟后开放。" }));
  if (!d.foe) return out.replaceChildren(needBox("还没读到今天是谁。在游戏里打开团体战页看一眼，再读取一次。"));
  const { z, foe } = d, f = flavorOf(foe.taste), last = d.b.last?.day === d.day ? d.b.last : null;
  const head = [el("div", { className: "todo" + (d.left ? "" : " ok") }, pic(z.p), el("div", {}, el("small", { textContent: d.left ? `今天还能打 ${d.left} 次，${clock(Date.now() + parisLeft())} 前有效` : "今天打过了" }), el("b", { textContent: z.p.name }), el("p", {}, badges(z.p.types)), el("p", {}, dot(f), f ? `今天是${f.taste}味：掉${f.color}方块，它的${f.stat}多 20%。` : "周末：五种颜色都掉，彩虹方块也更好拿。"), last ? el("p", { textContent: `最近一次打到${stepName(z.steps[Math.min(last.step, z.steps.length - 1)])}，拿到 ${blocGot(last)}。` }) : null))];
  const reg = state.link ? el("p", { className: "hint", textContent: `打通${state.link.to}联盟之前，${state.link.to}的宝可梦不能上，只能用其他地区的。这里只从能上的里面挑。` }) : null;
  if (!d.left) return out.replaceChildren(...head);
  if (!blocPool().length) return out.replaceChildren(...head, ...[reg, el("p", { textContent: "现在没有能上场的宝可梦。" })].filter(Boolean));
  out.replaceChildren(...head, simBox("从你的宝可梦里挑最合适的十只，要几秒")); const got = await blocCalc(d, alive); if (!got || !alive()) return;
  const { best, now, r0 } = got, r = best.r, same = (a, b) => a.p === b.p && a.lv === b.lv && a.shiny === b.shiny, ins = best.team.filter(m => !now.some(x => same(x, m))), outs = now.filter(m => !best.team.some(x => same(x, m)));
  const k = r.at.findIndex(x => x < 0.5), mid = (k < 0 ? z.steps.length : k) - 1, next = z.steps.findIndex((x, i) => i > mid && (x.g || x.rb)), nx = z.steps[next];
  const mem = m => el("div", { className: "mem" + (now.length && ins.includes(m) ? " new" : "") }, pic(m.p), el("b", { textContent: m.p.name }), el("small", { textContent: `Lv.${m.lv}${m.p.rank ? ` ${m.p.rank} 阶` : ""}${m.shiny ? " 异色" : ""}` }), now.length && ins.includes(m) ? el("span", { className: "tag best", textContent: "换上" }) : null);
  out.replaceChildren(...[...head,
    el("div", { className: "score" }, el("div", {}, el("b", { textContent: `大概能拿 ${blocGot(r)}` }), el("p", { textContent: `打倒它 ${near1(r.bars)} 次，到${stepName(z.steps[mid])}。每倒一次它会站起来，变得更强，掉的也更多。` }),
      nx ? el("small", { textContent: `再下一份奖励在${stepName(nx)}：${nx.rb ? `${nx.rb} 个彩虹` : `${nx.g} 个颜色方块`}，这次拿到的机会 ${r.at[next] < 0.005 ? "几乎没有" : `${Math.max(1, Math.round(r.at[next] * 100))}%`}。` }) : null)),
    r0 && ins.length ? el("p", { className: "hint", textContent: `你在游戏里选的 ${now.length} 只：大概 ${blocGot(r0)}。` }) : null,
    el("h3", { textContent: !now.length ? `选这 ${best.team.length} 只` : ins.length ? "换成这样" : "就用你现在选的" }), el("div", { className: "lineup" }, best.team.map(mem)),
    now.length && ins.length ? el("div", { className: "swaps" }, el("ol", {}, ins.map((m, i) => el("li", { textContent: outs[i] ? `${outs[i].p.name} → ${m.p.name}` : `加上${m.p.name}` })))) : null, reg].filter(Boolean));
}

// 一边背包：手上几个，喂给谁。自己队里的排前面，再按长期分
function blocWants(home) {
  const b = state.bloc, by = new Map();
  for (const [uid, m] of Object.entries(state.mons)) {
    if (!m.lv || m.id === 132 || m.lock === "out" || (m.lock !== "region") !== home) continue; const src = mineSrc(m), on = home && state.team.some(t => t.id === m.id && t.lv === m.lv && !t.shiny === !m.shiny), v = (on ? 1e6 : 0) + longOf(src) * 100 + ownPower(m) / 10, o = by.get(src.family); if (!o || v > o.v) by.set(src.family, { m, src, on, v, t: b.tastes[uid] || null });
  }
  return [...by.values()].filter(x => x.on || longOf(x.src) >= 50).map(x => {
    const last = x.src.mg ? x.src : byId.get(LONG[x.src.id]?.[7]) || x.src, { use, idle } = mainAttack(last, x.t?.h), t = x.t; return { ...x, last, use, idle, bad: t?.h === use, left: t && t.h !== use ? tasteLeft(t, use) : 0 };
  }).filter(x => !x.t || x.bad || x.left > 0).sort((a, b) => b.v - a.v);
}
function blocRow(x, bag) {
  const f = flavorOf(x.use), hate = x.t && flavorOf(x.t.h), n = bag[f.item] || 0, idle = flavorOf(x.idle), plus = x.t ? Math.round((tasteUp(x.t.up?.[x.use]) - (x.bad ? 0.2 : 0)) * 100) : 0;
  const say = !x.t ? [dot(), `先喂 1 个彩虹，看它讨厌什么。最好讨厌${idle.taste}（${idle.stat}），反正它用不上。`]
    : x.bad ? [dot(), `它讨厌${f.taste}，${f.stat}少了 20%，可它就靠${f.stat}。用彩虹重抽。`]
    : [dot(f), `喂 ${x.left} 个${f.color}，${f.stat}从${plus > 0 ? ` +${plus}%` : "没有加成"} 到 +20%。${n >= x.left ? "手上够。" : n ? `手上 ${n} 个，还差 ${x.left - n} 个。` : "手上还没有。"}`];
  return el("div", { className: "lrow plain" }, pic(x.src), el("span", { className: "main" }, el("b", { textContent: x.src.name }), x.on ? el("span", { className: "tag", textContent: "在队里" }) : null, x.last !== x.src && x.last.id !== x.src.id ? el("small", { textContent: `养成${x.last.name}，靠${f.stat}` }) : el("small", { textContent: `靠${f.stat}` }), el("p", {}, say),
    x.t && !x.bad ? el("small", { textContent: x.t.h === x.idle ? `讨厌${hate.taste}（${hate.stat}），用不上，正好。` : `讨厌${hate.taste}（${hate.stat} −20%），能用。彩虹有多的话可以重抽，但喂过的会作废。` }) : null));
}
function blocFeed() {
  const b = state.bloc, side = (bag, home, title, note) => {
    const list = blocWants(home), any = BLOC_ITEMS.some(k => bag[k] > 0), need = list.filter(x => !x.t || x.bad), grow = list.filter(x => x.t && !x.bad), show = [...need.slice(0, any ? 6 : 3), ...grow.slice(0, 6)].sort((x, y) => y.v - x.v);
    return [title ? el("h3", { textContent: title }) : null, note ? el("p", { className: "hint", textContent: note }) : null,
      el("div", { className: "blocs" }, el("span", {}, dot(), `彩虹 ×${bag[RAINBOW] || 0}`), FLAVORS.map(f => el("span", {}, dot(f), `${f.color} ×${bag[f.item] || 0}`))),
      show.length ? el("div", { className: "list" }, show.map(x => blocRow(x, bag))) : el("p", { textContent: "这边值得养的都喂满了。" })].filter(Boolean);
  };
  if (!state.link) return side(b.bag, true);
  // 有地区锁的时候背包分两份，各喂各的
  const to = state.link.to, inTo = state.link.side === "to", rest = "打首领拿到的方块放在这里。", go = t => `要喂它们，先去打一下${t}的章节，背包才会换过来。`;
  const A = side(b.bag, true, inTo ? `${to}的背包` : "其他地区的背包", inTo ? `现在用的就是这个，只能喂${to}的宝可梦。` : `现在用的就是这个，只能喂${to}以外的宝可梦。${rest}`), B = side(b.other || {}, false, inTo ? "其他地区的背包" : `${to}的背包`, inTo ? `${rest}${go("其他地区")}` : go(to));
  return [...A, ...B];
}
const blocHelp = () => el("details", { className: "fold" }, el("summary", { textContent: "口味是怎么回事" }),
  el("table", {}, el("tr", {}, ["口味", "方块", "加哪项"].map(t => el("th", { textContent: t }))), FLAVORS.map(f => el("tr", {}, el("td", { textContent: f.taste }), el("td", {}, dot(f), f.color), el("td", { textContent: f.stat })))),
  el("ul", {}, ["每只宝可梦有一种讨厌的口味和一种喜欢的口味，喂过彩虹方块才知道。", "讨厌的那项少 20%，喂颜色方块改不回来。喜欢的那项先多 10%。", `之后喂颜色方块，最多到 +20%，越往后加得越慢。从 +10% 喂满要 ${FRESH_LEFT} 个。`, "喜欢的不是想要的也没关系，一直喂想要的颜色就会变过来，只是要多喂几个。", "所以彩虹只看一件事：讨厌的是不是它用不上的。抽到什么是随机的，五种机会一样。", "再喂一个彩虹会重新抽，以前喂的都作废。换给别人的宝可梦，口味也会清空。", "进化后口味还在，不用等进化完再喂。"].map(t => el("li", { textContent: t }))),
  el("p", { className: "hint", textContent: `方块从哪来：每天的首领；对战塔柜台，颜色的 ${BLOC_WORTH[0]} 点一个，彩虹 ${BLOC_WORTH[1]} 点一个（打通合众联盟后才卖）；合众路上能捡到 3 个彩虹。打通卡洛斯联盟后首领每天能打两次。` }));
$("#openBloc").onclick = $("#teamBloc").onclick = () => openPage("bloc");
