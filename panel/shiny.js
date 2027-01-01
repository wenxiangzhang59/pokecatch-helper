// ---------- 收集模式：今天的异色团体战、异色缺口、培育屋 ----------
const parisDay = (t = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
const parisLeft = (t = Date.now()) => { let k = t; const d = parisDay(t); for (const s of [36e5, 6e4]) while (parisDay(k + s) === d) k += s; return k + 6e4 - t; }; // 离巴黎的零点还有多久
const shinyBase = ids => [...new Set((ids || []).map(baseId).filter(Boolean))];
const clock = t => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };
// 四个帮手：好友借的先占位，空位由训练家补。训练家是按首领配的，名单不是给今天这只配的就不算数
function raidMates(r, reg, boss, going) {
  const known = m => foeOf(m.id) || byId.has(baseId(m.id)), lent = (r.lent?.[reg] || []).filter(known), on = going ? r.allies.filter(known) : [], same = m => lent.some(x => x.id === m.id && x.shiny === m.shiny);
  const fill = on.length ? [...on.filter(m => m.lent && !same(m)), ...on.filter(m => !m.lent)] : r.botsFor?.[reg] !== undefined && +r.botsFor[reg] !== +boss?.[reg] ? [] : (r.bots[reg] || []).filter(known);
  return [...lent, ...fill].slice(0, 4);
}
// 今天打哪只：地区由游戏每天抽，首领写在游戏每天取回来的名单里
function raidToday() {
  const h = huntInfo(), r = h?.raid, today = parisDay(); if (!r) return null;
  const boss = r.file?.day === today ? r.file.boss : null, draw = r.draw?.day === today ? r.draw : null, reg = draw?.reg || (r.now?.date === today ? r.now.reg : null), key = reg && `${reg}|${today}`, got = new Set(shinyBase(h.shiny));
  return { boss, reg, draw, got, today, id: reg && boss ? baseId(boss[reg]) : null, tried: reg ? Math.max(r.pity[reg]?.date === today ? r.pity[reg].n : 0, 0) : 0, done: !!key && r.done.includes(key), going: r.now?.date === today && r.now.reg === reg,
    own: r.own?.[reg] || [], mates: raidMates(r, reg, boss, r.now?.date === today && r.now.reg === reg) };
}
const mateSrc = m => ({ p: mineOf(byId.get(baseId(m.id)), m.rank, m.taste, megaFoe.has(m.id) ? m.id : 0, m.more), lv: m.lv || 98, shiny: m.shiny, bot: true, lent: m.lent });
const catchToday = (r, tried) => { const n = Math.floor(parisLeft() / ((r.steps + 1) / Math.max(r.win, 1e-6) * STEP_MS)); return n >= RAID_PITY - tried ? 1 : 1 - (1 - RAID_CATCH) ** n; };

// 帮手没读到的用一般水平的补满
const matesOf = d => { const a = d.mates.map(mateSrc); while (a.length < 4) a.push({ p: mineOf(byId.get([6, 130, 248, 445][a.length]), 2), lv: 98, bot: true }); return a; };
// 好友借了的那种，自己就不能再出同一只
const raidPool = (d, mates) => huntPool({ reg: REG_ZH[d.reg] }).filter(m => !mates.some(x => x.lent && x.p.id === m.p.id && !x.shiny === !m.shiny));
async function raidCalc(d, alive) {
  const z = raidZone(d.id), mates = matesOf(d), pool = raidPool(d, mates); if (!z || !pool.length) return null; const sign = `raid${d.id}|${poolSign(pool)}|${poolSign(mates)}`, old = huntMemo.get(sign); if (old) return old;
  const best = await huntSim(raidSteps(z, pool, mates), alive); if (best) huntMemo.set(sign, best); return best;
}
async function drawRaid(out) {
  const run = ++huntRun, h = huntInfo(); if (!h) return out.replaceChildren(needBox("先读取一次游戏，才知道今天打哪只。"));
  if (!h.badges.includes(BADGE.关都)) return out.replaceChildren(el("p", { textContent: "打通关都联盟以后，游戏才开放异色团体战。" }));
  const d = raidToday();
  if (!d?.boss || !d.reg) return out.replaceChildren(el("div", { className: "note" }, el("b", { textContent: d?.boss ? "还没读到今天抽到哪个地区" : "还没读到今天的名单" }), el("p", { textContent: "在游戏里打开团体战页看一眼，再点右上角“读取游戏”。名单每天巴黎时间零点换。" })));
  const reg = REG_ZH[d.reg], p = byId.get(d.id), z = p && raidZone(d.id), have = d.got.has(d.id), kin = p && DEX.filter(q => q.family === p.family && d.got.has(q.id)).length > 0;
  const others = (d.draw?.regs || []).filter(k => k !== d.reg && d.boss[k]), lack = others.filter(k => !d.got.has(baseId(d.boss[k]))).length, canAgain = d.draw && !d.draw.again && others.length && !d.done && !d.tried && !d.going;
  if (!p) return out.replaceChildren(el("p", { textContent: "今天的首领没认出来，可能是游戏更新了。" }));
  const head = [el("div", { className: "score" }, pic(p), el("div", {}, el("b", { textContent: `异色${p.name}` }), " ", d.done ? el("span", { className: "tag have-yes", textContent: "✓ 今天抓到了" }) : have ? el("span", { className: "tag have-yes", textContent: "这只异色你有了" }) : el("span", { className: "tag best", textContent: "你缺这只异色" }),
    el("p", { textContent: `今天抽到${reg}，每天只打一个地区` }), el("small", { textContent: `${clock(Date.now() + parisLeft())} 换下一只` })))];
  if (d.done) return out.replaceChildren(...head, el("p", { textContent: "今天的已经抓到了，明天再来。" }));
  if (canAgain) head.push(el("div", { className: "note" }, have ? el("b", { textContent: lack ? "可以考虑重抽" : "不用重抽" }) : el("b", { textContent: "不建议重抽" }), el("p", { textContent: have ? `每天能重抽一次，换成别的地区随机一个。另外 ${others.length} 个地区里，有 ${lack} 个是你缺的。${lack ? "开打以后就不能重抽了。" : ""}` : `你正好缺它。重抽是随机换别的地区，另外 ${others.length} 个里有 ${lack} 个是你缺的。` })));
  if (!z) return out.replaceChildren(...head, el("p", { textContent: "它会变成对手的样子，这一只算不了胜率。" }));
  const mates = matesOf(d), guess = d.mates.length < 4; if (!raidPool(d, mates).length) return out.replaceChildren(...head, el("p", { textContent: "这个地区现在没有你能用的宝可梦。" }));
  out.replaceChildren(...head, simBox("从你的宝可梦里挑最合适的两只，要几秒"));
  const best = await raidCalc(d, () => run === huntRun && pageNow === "shiny"); if (!best || run !== huntRun) return;
  const r = best.r, ms = raidMs(r, d.tried), left = RAID_PITY - d.tried, odds = catchToday(r, d.tried), weak = r.win < 0.005;
  // 游戏里现在选的两只也算一遍，好对照
  const names = a => a.map(m => m.p.name).join("、"), real = mates.slice(0, d.mates.length), pals = real.filter(m => m.lent), npcs = real.filter(m => !m.lent), mine = d.own.map(u => state.mons[u]).filter(m => m?.lv && m.lock !== "out").map(m => ({ p: mineSrc(m), lv: m.lv, shiny: !!m.shiny }));
  const now = mine.length ? { t: mine, same: mine.length === best.team.length && mine.every(m => best.team.some(x => x.p.id === m.p.id && !x.shiny === !m.shiny)), r: bossRate([...mine, ...mates], z, 1000) } : null;
  out.replaceChildren(...[...head,
    el("div", { className: "score" }, el("div", {}, el("b", { className: r.win >= 0.7 ? "good" : r.win >= 0.3 ? "mid" : "bad", textContent: weak ? "这几只还打不过它" : r.win >= 0.995 ? "几乎必赢" : `打赢的机会 ${winText(r.win)}` }),
      weak ? el("p", { textContent: `它平均还剩 ${Math.max(1, Math.round(r.left * 100))}% 的血。` }) : el("p", { textContent: `一直用最快速度打，${avg(ms)}抓到。今天剩下的时间都打，约 ${Math.min(99, Math.max(1, Math.round(odds * 100)))}% 能抓到。` }),
      weak ? null : el("small", { textContent: `打赢一次投一个球，1% 抓到。${d.tried ? `今天扔了 ${d.tried} 个，` : ""}${left > 1 ? `再扔 ${left - 1} 个没中，下一个必中` : "下一个必中"}；换天就从头数。` }))),
    el("h2", { textContent: "你出这两只" }), el("div", { className: "lineup" }, best.team.map(m => el("div", { className: "mem" }, pic(m.p), el("b", { textContent: m.p.name }), el("small", { textContent: `Lv.${m.lv}${m.p.rank ? ` ${m.p.rank} 阶` : ""}${m.shiny ? " 异色" : ""}` })))),
    now && el("p", { className: "hint", textContent: now.same ? "和你在游戏里选的一样。" : `你在游戏里选的是${now.t.map(m => m.p.name).join("、")}：${now.r.win < 0.005 ? "还打不过它" : `打赢的机会 ${winText(now.r.win)}，${avg(raidMs(now.r, d.tried))}抓到`}。` }),
    el("h2", { textContent: "另外四只帮手" }), pals.length ? el("p", {}, el("b", { textContent: "好友借的：" }), names(pals)) : null,
    npcs.length ? el("p", {}, el("b", { textContent: d.going ? "训练家：" : "训练家补的：" }), names(npcs)) : null,
    el("p", { className: "hint", textContent: guess ? `还有 ${4 - d.mates.length} 只没读到，先按一般水平的训练家算。在游戏里打开今天的团体战看一眼，再读取一次会更准。` : "换了帮手就再读取一次。" }),
    r.aura > 1.02 ? el("p", { className: "hint", textContent: `你出的有进阶过的普通宝可梦，首领的血会多 ${Math.round((r.aura - 1) * 100)}%，已经算进去了。` }) : null,
    kin && !have ? el("p", { className: "hint", textContent: `你有同一家的异色，不打也能补：在“还缺谁”里看怎么补。` }) : null].filter(Boolean));
}

// 异色页：今天的团体战、还缺谁、培育屋
function shinyFor(show) { state.shinyShow = show; save(); switchTab("shiny"); }
function drawShiny() {
  huntRun++; const out = $("#shiny"), h = huntInfo(); if (!h?.shiny) return out.replaceChildren(needBox("先读取一次游戏，才知道你有哪些异色。"));
  const got = shinyBase(h.shiny), held = shinyBase(h.held), dex = shinyDex(got), show = state.shinyShow, seg = el("fieldset", { className: "seg", id: "shinySeg" }, el("legend", { hidden: true, textContent: "看哪些" }), [["raid", "今天的团体战"], ["gap", "还缺谁"], ["egg", "培育屋"]].map(([k, t]) => el("label", {}, el("input", { type: "radio", name: "shs", value: k, checked: k === show, onchange: () => { state.shinyShow = k; save(); drawShiny(); } }), el("span", { textContent: t }))));
  if (show === "raid") { const box = el("div", { id: "raidOut", ariaLive: "polite" }); out.replaceChildren(seg, box); return drawRaid(box); }
  if (show === "egg") return out.replaceChildren(seg, ...eggBox(h, dex, held));
  const reg = REG_DEX[state.shinyReg] ? state.shinyReg : REG_DEX[state.region] ? state.region : "关都", x = dex[reg], w = shinyWays(x.miss, held), today = raidToday();
  const pick = el("select", { id: "shinyReg", ariaLabel: "地区", onchange: e => { state.shinyReg = e.target.value; save(); drawShiny(); } }, Object.keys(REG_DEX).map(r => el("option", { value: r, textContent: `${r}　${dex[r].n} / ${dex[r].all}`, selected: r === reg })));
  // 野外直接碰异色要多久：抓一只普通的时间 × 2048（这个地区图鉴集齐后减半）
  const [lo, hi] = REG_DEX[reg], seen = new Set(h.dex), full = DEX.every(p => p.id < lo || p.id > hi || MYTH.has(p.id) || seen.has(p.id)), wild = p => Math.min(Infinity, ...whereChapters(p, roadTeam(), state.region).map(c => catchRow(c)).filter(c => c.any).map(c => c.ms)) * WILD_SHINY / (full ? 2 : 1);
  const evo = ({ p, from }) => { const path = pathTo(from, p).slice(1); return path.map(q => q.item ? `用${EVO_ITEMS[q.item][0]}` : q.party ? "" : q.minLv > 1 ? `练到 Lv.${q.minLv}` : "").filter(Boolean).join("，再") + (evoNeeds(from, p) ? `（${evoNeeds(from, p)}）` : ""); };
  const line = (p, name, a, b, onclick) => el("button", { className: "lrow", onclick: onclick || (() => showDex(p)) }, pic(p), el("span", { className: "main" }, el("b", { textContent: name }), a ? el("small", { textContent: a }) : null, b ? el("small", { textContent: b }) : null), el("span", { className: "arrow", textContent: "›" }));
  const boss = today?.id && !today.done && x.miss.some(p => p.id === today.id) ? byId.get(today.id) : null;
  const rare = w.none.map(g => ({ ...g, ms: Math.min(...[g.root, ...g.miss].map(wild)) })).sort((a, b) => a.ms - b.ms || a.root.id - b.root.id);
  const names = a => a.map(p => p.name).join("、");
  out.replaceChildren(...[seg, el("div", { className: "pickHunt" }, pick),
    el("p", { textContent: x.miss.length ? `${reg}的异色集了 ${x.n} 种，还缺 ${x.miss.length} 种。` : `${reg}的异色集齐了！` }),
    el("p", { className: "hint", textContent: `现在${reg}的异色宝可梦能力都多 ${x.up}%${x.need ? `，再集 ${x.need} 种变成 ${x.up + 2}%` : "，已经到顶"}。` }),
    boss && el("div", { className: "note" }, el("b", { textContent: `今天的团体战就是异色${boss.name}` }), el("p", {}, el("button", { textContent: "看怎么打", onclick: () => shinyFor("raid") }))),
    w.grow.length && el("h2", { textContent: `把手上的异色养上去就有，${w.grow.length} 种` }), w.grow.length && el("div", { className: "list" }, w.grow.map(g => line(g.p, g.p.name, `从异色${g.from.name}${evo(g) ? "：" + evo(g) : "进化"}`))),
    w.grow.some(a => w.grow.some(b => a !== b && a.from === b.from && !isFrom(a.p, b.p.id) && !isFrom(b.p, a.p.id))) ? el("p", { className: "hint", textContent: "同一只只能进化成一种，分叉的要多孵几只。" }) : null,
    w.egg.length && el("h2", { textContent: `家里有异色，孵一只再养，${w.egg.reduce((a, g) => a + g.miss.length, 0)} 种` }), w.egg.length && el("p", { className: "hint", textContent: "把那只异色寄放到培育屋，百变怪放它的专属位置，每个蛋 1/16 是异色，平均不到三天一只。能补得多的排前面。" }),
    w.egg.length && el("div", { className: "list" }, w.egg.map(g => line(g.root, `孵${g.root.name}`, `放异色${names(g.kin)}`, `能补：${names(g.miss)}`))),
    rare.length && el("h2", { textContent: `这一家还没有异色，${rare.reduce((a, g) => a + g.miss.length, 0)} 种` }), rare.length && el("p", { className: "hint", textContent: "先弄到一家里的任意一只，别的就能孵。最快是等它当上每日团体战的首领，或者拿多出来的异色去换。下面写的是在野外一直打，平均多久碰上并抓到，快的在前。" }),
    rare.length && el("div", { className: "list" }, rare.slice(0, shinyAll ? 999 : 12).map(g => line(g.root, g.root.name, g.miss.length > 1 || g.miss[0] !== g.root ? `缺：${names(g.miss)}` : "", g.ms < Infinity ? `野外约 ${huntLong(g.ms)}` : "野外碰不到或说不准"))),
    rare.length > 12 && !shinyAll ? el("button", { className: "wide", textContent: `显示剩下的 ${rare.length - 12} 家`, onclick: () => { shinyAll = true; drawShiny(); } }) : null].filter(Boolean));
}
let shinyAll = false;

function eggState(h) {
  const n = h.pension, now = Date.now(), at = id => byId.get(baseId(id)), all = n.in.map(m => ({ ...m, p: at(m.id) })).filter(m => m.p), inside = all.filter(m => !m.help && !m.lay), helps = all.filter(m => m.help), dit = helps.find(m => m.p.id === DITTO && m.shiny), layer = all.find(m => m.lay), ditto = !!(layer || helps.find(m => m.p.id === DITTO)), lay = inside.filter(m => canEgg(m.p)), good = lay.filter(m => m.shiny), up = dit ? DITTO_UP[Math.min(6, dit.rank || 0)] : 1, rate = lay.length ? (good.length / lay.length / EGG_SHINY + (lay.length - good.length) / lay.length / EGG_PLAIN) * up : 0;
  // 只有一个窝时，要等这个孵完开掉才下得了下一个
  const every = n.slots > 1 ? EGG_MS : HATCH_MS, ready = n.eggs.filter(e => e.at <= now).length, next = n.eggs.filter(e => e.at > now).sort((a, b) => a.at - b.at)[0], full = n.eggs.length >= n.slots, fast = n.berry || h.keys["belue-berry"], got = new Set(shinyBase(h.shiny)), days = every / rate / 864e5;
  const warn = !all.length ? "培育屋是空的。寄放一只异色，再把百变怪放到它的专属位置，就会一直下蛋。" : !ditto ? inside.some(m => m.p.id === DITTO) ? "百变怪要放到它的专属位置才会下蛋，现在它在寄放的位置。" : "百变怪的专属位置空着，不会下蛋。放一只进去，普通的就行。" : !lay.length ? "没有寄放会下蛋的，再寄放一只异色。" : good.length && good.length < lay.length ? `每个蛋随机是其中一只下的。想要异色，就把不是异色的${lay.filter(m => !m.shiny).map(m => m.p.name).join("、")}拿出来。` : !good.length ? "寄放的没有异色，每个蛋只有 1/512。换成异色的话是 1/16，快 32 倍。" : "";
  return { n, all, inside, helps, dit, layer, ditto, lay, good, up, rate, every, ready, next, full, fast, got, days, warn };
}
// 培育屋等级：下一级开什么，还差多少点
const PEN_LEVELS = [[60, "寄放位"], [800, "窝"], [2500, "辅助位"], [6000, "寄放位"], [13000, "窝"], [25000, "寄放位"], [44000, "窝"]];
// 手上有谁能做辅助：帮孵蛋的在前，每种用处留等阶最高的一只
function helperRows(h, e) {
  const mine = Object.values(state.mons).filter(m => m.lv && !m.mega).map(m => ({ m, id: baseId(m.id), rank: m.rank || 0 })), used = new Set(e.helps.map(x => helperOf(x.p.id)).filter(x => x && ["shiny", "egg", "level", "juice"].includes(x.k)));
  return HELPERS.filter(x => !used.has(x)).map(x => { const c = mine.filter(y => x.ids.includes(y.id) && (y.id !== DITTO || y.m.shiny) && !e.helps.some(z => z.p.id === y.id)).sort((a, b) => b.rank - a.rank)[0]; return c && { p: byId.get(c.id), rank: c.rank, say: x.say(c.rank, c.id), k: x.k }; }).filter(Boolean);
}
function eggBox(h, dex, held) {
  const e = eggState(h), { n, all, inside, helps, layer, ditto, lay, good, up, rate, every, ready, next, full, fast, got, days, warn } = e, label = m => (m.shiny ? "异色" : "") + m.p.name;
  // 推荐孵谁：一个蛋能补的种类多的在前，差一点就能升加成的地区加分
  const best = Object.entries(dex).flatMap(([r, x]) => shinyWays(x.miss, held).egg.map(g => ({ ...g, r, near: x.need && x.need <= g.gain ? 1 : 0 }))).sort((a, b) => b.gain + b.near - a.gain - a.near || longOf(finals(b.root)[0]) - longOf(finals(a.root)[0])).slice(0, 6);
  const plan = good.filter(m => !best.some(g => g.root.family === m.p.family)).map(m => m.p).filter(p => DEX.filter(q => q.family === p.family && !q.legend).every(q => got.has(q.id)));
  const rows = helperRows(h, e), lv = 1 + PEN_LEVELS.filter(x => n.pts >= x[0]).length, up1 = PEN_LEVELS[lv - 1], spare = n.helpers - helps.length;
  return [el("div", { className: "score" }, el("div", {}, el("b", { textContent: all.length ? `寄放：${inside.map(label).join("、") || "没有"}；下蛋位：${layer ? label(layer) : "空"}；辅助：${helps.map(label).join("、") || "没有"}` : "现在是空的" }),
    ditto && lay.length ? el("p", { textContent: `每 ${every / 36e5} 小时一个蛋，每个蛋约 1/${Math.round(1 / rate)} 是异色${up > 1 ? "（异色百变怪的加成算进去了）" : ""}，平均${days < 3 ? "不到三天" : ` ${Math.round(days)} 天`}孵出一只。` }) : null,
    n.eggs.length ? el("small", { textContent: `窝 ${n.eggs.length} / ${n.slots}${ready ? `，${ready} 个能开了` : ""}${next ? `，下一个 ${clock(next.at)} 能开` : ""}` }) : null,
    el("small", { textContent: `培育屋 ${lv} 级，寄放位 ${n.room}、窝 ${n.slots}、辅助位 ${n.helpers}。${up1 ? `再要 ${(up1[0] - n.pts).toLocaleString()} 点，多开一个${up1[1]}。` : "全开了。"}` }))),
    warn && el("div", { className: "note" }, el("p", { textContent: warn })),
    full && ready ? el("p", { className: "hint", textContent: "窝满了就不会再下蛋，先去把能开的开掉。" }) : null,
    plan.length && ditto ? el("p", { className: "hint", textContent: `${plan.map(p => p.name).join("、")}这一家的异色你已经齐了，可以换成下面的。` }) : null,
    el("h2", { textContent: "接下来孵谁" }), best.length ? el("p", { className: "hint", textContent: "寄放这只异色，百变怪放它的专属位置。一个蛋能补的种类多的排前面。" }) : el("p", { textContent: held.length ? "手上有异色的那几家都齐了。先靠团体战或交换弄到新的一家。" : "你还没有异色。先靠团体战或野外弄到第一只，再拿它来孵。" }),
    best.length && el("div", { className: "list" }, best.map(g => el("button", { className: "lrow", onclick: () => { state.shinyShow = "gap"; state.shinyReg = g.r; save(); drawShiny(); } }, pic(g.root), el("span", { className: "main" }, el("b", { textContent: `放异色${g.kin[0].name}${state.team.some(m => m.id === g.kin[0].id && m.shiny) ? "（先从队伍里拿出来）" : ""}` }), el("small", { textContent: `孵出异色${g.root.name}，一路养上去能补 ${g.gain} 种` }), el("small", { textContent: g.near ? `${g.r}，补上能力加成就升一档` : g.r }))))),
    el("h2", { textContent: "谁来做辅助" }), el("p", { className: "hint", textContent: `辅助的不拿经验，但一直帮忙，等阶越高越有用。百变怪有自己的位置，不占这里。${n.helpers > 1 ? `你有 2 个辅助位${spare > 0 ? `，还空着 ${spare} 个` : ""}。` : `你有 1 个辅助位${spare > 0 ? "，还空着" : ""}，第二个要培育屋 4 级（2,500 点）。`}帮孵蛋的放上去至少待 4 小时，别的随时能换，但找东西的进度会从头来。` }),
    rows.length ? el("div", { className: "list" }, rows.slice(0, 5).map(x => el("div", { className: "lrow plain" }, pic(x.p), el("span", { className: "main" }, el("b", { textContent: (x.k === "shiny" ? "异色" : "") + x.p.name }), x.rank ? el("span", { className: "tag", textContent: `${x.rank} 阶` }) : null, x.k === "egg" || x.k === "shiny" ? el("span", { className: "tag best", textContent: "帮孵异色" }) : null, el("small", { textContent: x.say }))))) : el("p", { textContent: "手上还没有别的能做辅助的。想孵蛋快一点，找吉利蛋。" }),
    rows.length > 5 ? el("details", { className: "fold" }, el("summary", { textContent: `另外 ${rows.length - 5} 种` }), el("div", { className: "list" }, rows.slice(5).map(x => el("div", { className: "lrow plain" }, pic(x.p), el("span", { className: "main" }, el("b", { textContent: x.p.name }), el("small", { textContent: x.say })))))) : null,
    el("details", { className: "fold" }, el("summary", { textContent: "孵蛋怎么更快" }), el("ul", {},
      el("li", { textContent: "喂树果让下一个蛋早点下：橙橙果早 5 分钟，桃桃果 15 分钟，文柚果 30 分钟。" }),
      el("li", { textContent: `靛莓果喂给百变怪，下一个蛋翻倍变 1/8。${fast ? `你${n.berry ? `已经喂了 ${n.berry} 个` : `背包里有 ${h.keys["belue-berry"]} 个`}。` : "对战塔 75 层以上的商店能换。"}` }),
      el("li", { textContent: `4 小时下一个蛋，再 4 个半小时孵化。你有 ${n.slots} 个窝，${n.slots > 1 ? `离开超过 ${n.slots * 4} 小时就会停下来等你` : "要开掉这个才下得了下一个，第二个窝要 800 点"}。` }),
      el("li", { textContent: "培育屋升级靠点数：孵一个蛋 250，喂树果一颗 20 到 120，寄放的每 5 分钟 1。" }),
      el("li", { textContent: "寄放的只要一只异色就够，混进普通的反而拉低几率。进化过的也行，下的蛋都是这一家最小的那只。" }))) ].filter(Boolean);
}
