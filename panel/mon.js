// ---------- 养成档案 ----------
// 一只一页：作用大不大、现在养到哪、值不值得养、接下来怎么养
function openMon(uid) { state.monId = uid; save(); if (pageNow !== "mon") return openPage("mon"); drawMon(); scrollTo(0, 0); } // 档案里点到另一只：返回还是回到最初那一页
const monLink = (uid, name) => el("button", { className: "mon", title: "看养成档案", textContent: name, onclick: () => openMon(uid) });

// 练满以后，每一场该带谁。算一次十来秒，盒子和神兽没变就一直用
let using = null;
const useNow = () => state.use && huntInfo() && state.use.sign === feedSign(feedPool(), feedZones()) ? state.use : null;
function countUse(tell) {
  if (using) { using.tell = tell; return using.job; }
  const me = using = { tell }, pool = feedPool(), zones = feedZones(), foes = Object.keys(BLOC_FOES).map(i => blocFoe(+i, "all"));
  me.job = huntSim(usageSteps(pool, zones, foes, (n, all) => me.tell?.(n / all)), () => using === me).then(use => {
    if (using !== me) return null; using = null; if (!use) return null; const who = {}; for (const [m, list] of use) who[m.uid] = [list.filter(x => !x.foe).map(x => x.z.id), list.filter(x => x.foe).map(x => x.z.id)];
    state.use = { sign: feedSign(pool, zones), nz: zones.length, nf: foes.length, who }; save(); return state.use;
  }); return me.job;
}
// 作用分四档：看神兽里有几成该带它；神兽用不上的，看方块首领
const ROLES = { top: ["主力", "good"], often: ["常用", "good"], some: ["偶尔用", "mid"], none: ["用不上", "bad"], twin: ["有更好的一只", "mid"] };
// 养到最后是同一种的，已经有更强的一只
const endOf = m => finalOf(mineSrc(m)).id, twinOf = (uid, u) => { const id = endOf(state.mons[uid]); return Object.keys(u.who).find(x => x !== uid && state.mons[x] && endOf(state.mons[x]) === id); };
function roleOf(uid, u) {
  const w = u.who[uid], k = w ? Math.max(w[0].length / (u.nz || 1), w[1].length / u.nf / 2) : 0; if (w) return k >= 0.2 ? "top" : k >= 0.08 ? "often" : "some";
  return twinOf(uid, u) ? "twin" : "none";
}
const roleTag = k => el("span", { className: `num word ${ROLES[k][1]}`, textContent: ROLES[k][0] });
const useSim = text => { const bar = el("i", { style: "width:0%" }), n = el("div", { className: "sim", role: "status" }, el("i"), el("span", {}, el("b", { textContent: "模拟中…" }), el("small", { textContent: text }), el("span", { className: "bar" }, bar))); return [n, x => { bar.style.width = `${Math.round(x * 100)}%`; }]; };

// 现在养到哪：等级、进化、口味、进阶、超级石
const GEM_KIND = ["普通", "少见", "稀有", "传说", "至尊"], TYPE_KEYS = ["normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel", "fire", "water", "grass", "electric", "psychic", "ice", "dragon", "dark", "fairy"];
const candyXp = () => Object.keys(CANDY).reduce((a, k) => a + (state.items[k] || 0) * CANDY[k].xp, 0);
function levelPlan(m) {
  const k = 1.5 ** (m.rank || 0); let need = 0; for (let l = m.lv; l < 100; l++) need += xpNeed(l) * k * (l === m.lv ? 1 - (m.xp || 0) / 100 : 1);
  let left = candyXp(), lv = m.lv, part = (m.xp || 0) / 100; while (lv < 100) { const n = xpNeed(lv) * k * (1 - part); if (left < n) break; left -= n; lv++; part = 0; } for (let i = state.items[RARE] || 0; i > 0 && lv < 100; i--) lv++;
  return { need, reach: lv };
}
function rankPlan(m, src) {
  const next = (m.rank || 0) + 1, kind = src.legend ? (src.mg ? 4 : 3) : src.mg ? Math.max(src.bst >= 600 ? 2 : 1, tierOf(byId.get(m.id))) : tierOf(byId.get(m.id)), have = src.types.map(t => state.gemBag[`${TYPE_KEYS[t]}:${kind}`] || 0).reduce((a, b) => a + b, 0);
  return { next, need: next, have, gem: src.types.map(t => `${GEM_KIND[kind]}${TYPES[t]}属性宝石`).join("或"), all: [1, 2, 3, 4, 5].filter(n => n >= next).reduce((a, b) => a + b, 0) };
}
const finalOf = p => p.mg ? p : byId.get(LONG[p.id]?.[7]) || p;
function monState(uid) {
  const m = state.mons[uid], src = mineSrc(m), last = finalOf(src), t = state.bloc?.tastes[uid] || null, fit = tasteFit(uid), gems = gemsFor({ src, shiny: !!m.shiny });
  return { uid, m, src, last, t, fit, gems, lvl: m.lv >= 100, evo: last.id === src.id, food: !!fit && fit.k !== "bad" && !fit.left, rank: m.rank || 0 };
}
const shortState = s => [`Lv.${s.m.lv}`, s.evo ? "" : `还能进化成${s.last.name}`, s.fit ? `口味${TASTE_SAY[s.fit.k][0]}` : "没喂过方块", s.rank ? `${s.rank} 阶` : ""].filter(Boolean).join("，");

// ---- 名册：我的宝可梦，按作用从大到小 ----
let rosterAll = false;
async function drawRoster(out) {
  const all = Object.values(state.mons), head = el("p", { className: "hint", id: "boxCount", textContent: `共 ${all.length} 只，能上场 ${all.filter(m => !m.lock).length} 只。按作用从大到小排，点开看它的养成档案。` });
  let u = useNow(); if (!u) { const [box, tell] = useSim("看每一只练满以后用不用得上，要十来秒"); out.replaceChildren(head, box); u = await countUse(tell); if (!u || !out.isConnected || pageNow !== "dex" || state.dexView !== "mine" || $("#q").value.trim()) return; }
  const cnt = id => u.who[id] ? u.who[id][0].length * 2 + u.who[id][1].length : 0, rows = Object.keys(state.mons).filter(id => state.mons[id].lv).map(id => ({ s: monState(id), k: roleOf(id, u), n: cnt(id) })).sort((a, b) => b.n - a.n || (a.k === "none") - (b.k === "none") || longOf(b.s.src) - longOf(a.s.src) || b.s.m.lv - a.s.m.lv);
  const show = rosterAll ? rows : rows.slice(0, 40);
  out.replaceChildren(...[head, el("p", { className: "hint", textContent: "作用按还没抓到的神兽和 16 种方块首领算，都当作练到了 100 级。" }),
    el("div", { className: "list", id: "roster" }, show.map(({ s, k }) => el("button", { className: "lrow", onclick: () => openMon(s.uid) }, pic(s.src), el("span", { className: "main" }, el("b", { textContent: (s.m.shiny ? "异色" : "") + s.src.name }), s.m.lock ? el("span", { className: "tag", textContent: s.m.lock === "region" ? "地区锁定" : "不在身边" }) : null, el("small", { textContent: shortState(s) })), roleTag(k)))),
    rows.length > show.length ? el("button", { className: "wide", textContent: `显示剩下的 ${rows.length - show.length} 只`, onclick: () => { rosterAll = true; drawRoster(out); } }) : null].filter(Boolean));
}
// 速查里看某一种：你有的每一只，点进去是档案
function minesNode(p) {
  const mine = Object.entries(state.mons).filter(([, m]) => m.id === p.id && m.lv).sort((a, b) => ownPower(b[1]) - ownPower(a[1])); if (!mine.length) return null; const u = modeNow() === "hunt" ? useNow() : null;
  return el("div", { id: "mines" }, el("h2", { textContent: mine.length > 1 ? `你有 ${mine.length} 只，点开看怎么养` : "你有一只，点开看怎么养" }), el("div", { className: "list" }, mine.map(([uid]) => { const s = monState(uid); return el("button", { className: "lrow", onclick: () => openMon(uid) }, pic(s.src), el("span", { className: "main" }, el("b", { textContent: (s.m.shiny ? "异色" : "") + s.src.name }), el("small", { textContent: shortState(s) }), s.t ? el("small", {}, tasteLine(s.t)) : null), u ? roleTag(roleOf(uid, u)) : el("span", { className: "num word", textContent: "›" })); })));
}

// ---- 档案 ----
const fasterText = d => { const x = Math.exp(d); return x >= 2 ? `快到${x >= 10 ? " 10 倍以上" : `约 ${Math.round(x * 10) / 10} 倍`}` : x >= 1.005 ? `快 ${Math.max(1, Math.round((x - 1) * 100))}%` : "几乎没差"; };
const gainMemo = new Map(); let monRun = 0;
async function drawMon() {
  const out = $("#mon"), run = ++monRun, alive = () => run === monRun && pageNow === "mon", uid = state.monId; if (!state.mons[uid]?.lv) return out.replaceChildren(needBox("这一只不在你的盒子里了。重新读取一次游戏。"));
  const s = monState(uid), { m, src, last } = s, hunt = !!huntInfo() && modeNow() === "hunt", side = m.lock === "region";
  const useBox = el("div", { id: "monUse", ariaLive: "polite" }), sayBox = el("div", { id: "monSay" }), stepBox = el("ol", { id: "monSteps" });
  const mark = (ok, name, text) => el("li", { className: ok ? "ok" : "" }, el("span", { className: "mark", textContent: ok ? "✓" : "·" }), el("b", { textContent: name }), el("span", {}, text));
  const lp = levelPlan(m), rp = rankPlan(m, src), fit = s.fit;
  out.replaceChildren(...[
    el("div", { className: "dexhead" }, pic(src, { big: true }), el("span", {}, el("b", { textContent: (m.shiny ? "异色" : "") + src.name }), el("br"), badges(src.types), el("small", { textContent: [`Lv.${m.lv}`, m.lock === "region" ? "地区锁定" : m.lock === "out" ? "不在身边" : "", state.team.some(q => q.id === m.id && q.lv === m.lv && !q.shiny === !m.shiny) ? "在队里" : ""].filter(Boolean).join("，") }))),
    sayBox, el("h2", { textContent: "作用大不大" }), useBox,
    el("h2", { textContent: "现在养到哪了" }), el("ul", { id: "monNow" },
      mark(s.lvl, "等级", s.lvl ? "100 级，满了" : `${m.lv} 级，还没满`),
      mark(s.evo, "进化", s.evo ? (last.from ? "已经是最终的样子" : "不用进化") : `最后能养成${last.name}`),
      mark(s.food, "口味", s.t ? [tasteLine(s.t), el("small", { className: TASTE_SAY[fit.k][1], textContent: ` ${TASTE_SAY[fit.k][0]}` })] : "还没喂过方块"),
      mark(s.rank >= 5, "进阶", s.rank ? `${s.rank} 阶，能力多 ${Math.round((1.15 ** s.rank - 1) * 100)}%${s.rank < 5 ? "，最高 5 阶" : ""}` : "0 阶，最高 5 阶"),
      src.mg ? mark(true, "Mega", "已经是 Mega") : s.gems.length ? mark(false, "Mega", `手上有${gemName(s.gems[0])}，还没用`) : null),
    el("h2", { textContent: "接下来怎么养" }), stepBox, side ? el("p", { className: "hint", textContent: "它那边的背包现在用不了。要喂它，先去打一下它那个地区的章节。" }) : null,
    el("button", { textContent: `${byId.get(m.id).name}是谁、在哪抓`, onclick: () => showDex(byId.get(m.id)) })].filter(Boolean));

  // 每一步：做什么、要什么、值多少
  const best = flavorOf(fit?.best || state.feed?.rows.find(r => r.to === last.id)?.best || mainAttack(last).use), home = (side ? state.bloc?.other : state.bloc?.bag) || {}, bagN = home[best.item] || 0, bagR = home[RAINBOW] || 0;
  const steps = []; const needs = s.evo ? [] : [...pathTo(src, last).slice(1).filter(q => q.item).map(q => `要用${EVO_ITEMS[q.item][0]}`), evoNeeds(src, last)].filter(Boolean), evoText = s.evo ? "" : `${needs.join("，") || `到等级会进化成${last.name}`}。`;
  if (!s.lvl || !s.evo) steps.push({ k: "lv", name: s.lvl ? `进化成${last.name}` : `练到 100 级${s.evo ? "" : `，养成${last.name}`}`, how: [evoText, s.lvl ? "" : lp.reach >= 100 ? "手上的经验糖果够直接升满。" : lp.reach > m.lv ? `手上的糖果能升到 ${lp.reach} 级，剩下的靠挂机。把它设成伙伴或放进队里练。` : "放进队里挂机练，设成伙伴更快。"].join("") });
  if (!s.food) steps.push({ k: "food", name: !s.t ? `喂方块，加${best.stat}（${best.taste}）` : fit.k === "bad" ? "用彩虹重抽口味" : `${!offTaste(s.t, best.k) ? "接着" : "改"}喂${best.color}方块${offTaste(s.t, best.k) ? `，别再喂${flavorOf(topTaste(s.t)).color}` : ""}`, how: !s.t ? `先喂 1 个彩虹（手上 ${bagR} 个），讨厌的合适再喂约 ${FRESH_LEFT} 个${best.color}（手上 ${bagN} 个）。` : fit.why + fit.more + (fit.k !== "bad" && bagN < tasteLeft(s.t, best.k) ? `手上 ${bagN} 个。` : "") });
  if (s.gems.length && !src.mg) steps.push({ k: "mega", name: `用上${gemName(s.gems[0])}`, how: foeOf(s.gems[0]).base === src.id ? "在游戏“收藏 → 超级石”里用。一队最多一只 Mega，用了就一直是 Mega。" : `要先养成${byId.get(foeOf(s.gems[0]).base).name}才能用。` });
  if (s.rank < 5) steps.push({ k: "rank", name: `升到 ${rp.next} 阶`, how: `要 100 级和 ${rp.need} 颗${rp.gem}，手上有 ${rp.have} 颗。能力多 15%，但升完掉回 5 级，重练要的经验也更多，所以放在最后。${m.shiny ? "" : "普通颜色的进阶以后，神兽也会跟着变强一点，抓神兽没看上去那么赚；异色的不会。"}升满 5 阶一共还要 ${rp.all} 颗。` });
  const drawSteps = g => stepBox.replaceChildren(...steps.length ? steps.map(x => el("li", {}, el("div", {}, el("b", { textContent: x.name }), g?.[x.k] ? el("span", { className: "tag best", textContent: g[x.k] }) : null, el("p", { textContent: x.how })))) : [el("li", {}, el("div", {}, el("b", { textContent: "都养满了，不用再花材料。" })))]);
  drawSteps();

  // 异色除了能打，还能靠它补图鉴
  const dexUse = () => { const h = huntInfo(); if (!m.shiny || !h?.shiny) return null; const miss = Object.values(shinyDex(shinyBase(h.shiny))).flatMap(x => x.miss), bag = Object.values(state.mons).filter(x => x.shiny).map(x => byId.get(x.id)), l = swapLoss(byId.get(m.id), bag, miss); return l.lost.length ? `异色图鉴还要靠它补：${nameList(l.lost, 4)}。先别换出去。` : "异色图鉴用不上它了，可以拿去换别的异色。"; };
  const long = longOf(src), road = el("p", {}, "推图：长期 ", el("b", { className: toneOf(long), textContent: `${long} 分` }), `，${longWord(long)}。`), extra = dexUse();
  if (!hunt) {
    const n = localOf(src); useBox.replaceChildren(...[n === null ? null : el("p", {}, `${state.region}剩下的守关战：`, el("b", { className: toneOf(n), textContent: `${n} 分` }), "。"), road, el("p", { className: "hint", textContent: "想看它抓神兽用不用得上，切到“收集”再打开这一页。" })].filter(Boolean));
    return sayBox.replaceChildren(el("div", { className: "score" }, el("div", {}, el("b", { className: toneOf(long), textContent: long >= 80 ? "值得认真养" : long >= 50 ? "够用，先养更好的" : "过渡用，别花太多" }), steps.length ? el("p", { textContent: `下一步：${steps[0].name}。` }) : null)));
  }
  let u = useNow(); if (!u) { const [box, tell] = useSim("看它练满以后用不用得上，要十来秒"); useBox.replaceChildren(box); u = await countUse(tell); if (!u || !alive()) return; }
  const w = u.who[uid] || [[], []], k = roleOf(uid, u), rank = Object.values(u.who).filter(x => x[0].length * 2 + x[1].length > w[0].length * 2 + w[1].length).length + 1, zs = w[0].map(id => ZONES.find(z => z.id === id)).filter(Boolean);
  // 用不上的：说清楚是谁更合适
  const rivals = Object.entries(u.who).filter(([id]) => id !== uid && state.mons[id]).map(([id, x]) => ({ id, p: mineSrc(state.mons[id]), n: x[0].length * 2 + x[1].length })).sort((a, b) => b.n - a.n), twin = k === "twin" && twinOf(uid, u), kin = rivals.filter(x => x.p.types.some(t => last.types.includes(t))).slice(0, 3);
  useBox.replaceChildren(...[
    zs.length || w[1].length ? el("p", {}, zs.length ? [`${u.nz} 只神兽里有 `, el("b", { textContent: `${zs.length} 只` }), "该带它"] : "神兽都用不上它", w[1].length ? ["；16 种方块首领里有 ", el("b", { textContent: `${w[1].length} 种` }), "该带它"] : "", `。在你的宝可梦里排第 ${rank}。`)
      : twin ? el("p", {}, `养到最后也是${last.name}，你已经有一只更强的，出场的是它：`, monLink(twin, `${mineSrc(state.mons[twin]).name} Lv.${state.mons[twin].lv}`)) : el("p", { textContent: "就算练到 100 级，每一场也都有更合适的。" }),
    zs.length ? el("div", { className: "chips" }, zs.slice(0, 14).map(z => el("button", { className: "chip", textContent: z.name, onclick: () => huntFor(z.id) })), zs.length > 14 ? el("span", { className: "chip", textContent: `还有 ${zs.length - 14} 只` }) : null) : null,
    w[1].length ? el("p", { className: "hint", textContent: `方块首领：${w[1].map(id => byId.get(+id).name).join("、")}。` }) : null,
    (k === "none" || k === "some") && kin.length ? el("p", {}, "同属性里更常用的：", kin.map((x, i) => [i ? "、" : "", monLink(x.id, x.p.name)])) : null,
    extra ? el("p", { textContent: extra }) : null, road].flat(2).filter(Boolean));
  const first = steps.find(x => x.k !== "rank"), say = k === "none" ? [extra && /靠它/.test(extra) ? "打不上用场，留着补图鉴" : "不用花材料养", "bad", "材料留给更常用的。"] : k === "twin" ? ["养另一只就好", "mid", extra && /靠它/.test(extra) ? "这一只先留着补图鉴。" : "这一只可以拿去换，或者放着。"] : k === "some" ? ["用到再养", "mid", zs.length ? `只有抓${zs.slice(0, 3).map(z => z.name).join("、")}这类时用得上，轮到它们之前养就行。` : "只有打方块首领凑十只时用得上，不用特地养。"] : first ? [k === "top" ? "主力，最值得养" : "常用，值得养", "good", `下一步：${first.name}。`] : [k === "top" ? "主力，已经养好了" : "常用，已经养好了", "good", s.rank < 5 ? "还想更强，就攒宝石升阶。" : "都养满了。"];
  sayBox.replaceChildren(el("div", { className: "score" }, el("div", {}, el("b", { className: say[1], textContent: say[0] }), el("p", { textContent: say[2] }))));

  // 每一步值多少：拿用得上它的几只神兽，一步步换上去比
  if (!zs.length || !steps.length) return; const key = `${uid}|${keyOf(src)}|${m.lv}|${u.sign}|${s.gems[0] || 0}`; let gain = gainMemo.get(key);
  if (!gain) {
    const note = el("p", { className: "hint", textContent: "正在算每一步能快多少……" }); stepBox.after(note);
    const pool = feedPool(), me = pool.find(x => x.uid === uid); if (!me) return note.remove(); const pickN = zs.length <= 6 ? zs : Array.from({ length: 6 }, (_, i) => zs[Math.floor((i + 0.5) * zs.length / 6)]);
    const now = { p: src, lv: m.lv, shiny: !!m.shiny }, full = maxed(now), with_ = (p, o) => ({ p: mineOf(byId.get(p.id), o.rank ?? p.rank, o.taste === undefined ? p.taste : o.taste, o.mg ?? (p.mg || 0), p.sh || 0), lv: 100, shiny: !!m.shiny });
    const stages = [now], ks = []; let cur = now; const push = (k, x) => { cur = x; stages.push(x); ks.push(k); };
    if (steps.some(x => x.k === "lv")) push("lv", { p: full.p, lv: 100, shiny: !!m.shiny });
    if (steps.some(x => x.k === "food")) { const hate = s.t && fit.k !== "bad" ? s.t.h : mainAttack(cur.p).use === "atk" ? "spa" : "atk"; push("food", with_(cur.p, { taste: KEYS.map(k => (k === best.k ? 20 : 0) - (k === hate && k !== best.k ? 20 : 0)) })); }
    if (steps.some(x => x.k === "mega") && foeOf(s.gems[0]).base === cur.p.id && !cur.p.mg) push("mega", with_(cur.p, { mg: s.gems[0] }));
    if (steps.some(x => x.k === "rank")) push("rank", with_(cur.p, { rank: s.rank + 1 }));
    const r = await huntSim(growSteps(me, stages, pickN, pool), alive); note.remove(); if (!r || !alive()) return;
    gain = Object.fromEntries(ks.map((k, i) => [k, `抓神兽${fasterText(r[i + 1].v - r[i].v)}`])); if (gainMemo.size > 60) gainMemo.clear(); gainMemo.set(key, gain);
  }
  drawSteps(gain); stepBox.after(el("p", { className: "hint", id: "gainNote", textContent: "“快多少”是在该带它的神兽里抽几只，前面的步骤都做完、队友都练满时，再做这一步平均能早多少抓到。" }));
}
