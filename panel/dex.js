// ---------- 速查 ----------
hasMate = id => id in state.box || state.team.some(m => m.id === id);
// 在哪里抓：现在去得了的排前面，按出现率从高到低
const farChapter = () => { const l = LEADERS.filter(x => x[0] === state.region); return l.length ? (l[Math.max(state.leader, farLeader())] || [, , , CHAPTERS[state.region]])[3] : 0; };
const roadTeam = () => state.team.filter(m => m.lv).map(m => ({ p: mineSrc(m), lv: m.lv }));
const longText = ms => ms === Infinity ? "说不准" : ms < 5 * 60000 ? "几分钟" : ms < 3600000 ? `约 ${Math.round(ms / 300000) * 5} 分钟` : ms < 48 * 3600000 ? `约 ${ms < 6 * 3600000 ? Math.round(ms / 1800000) / 2 : Math.round(ms / 3600000)} 小时` : `约 ${Math.round(ms / 86400000)} 天`;
const rareWhen = t => /晚上|白天/.test(t) ? 2 : /天$/.test(t) ? 4 : 8, onlyWhen = t => /^只有|没有$/.test(t) ? t : `只有${t}`;
// 在这一章抓一只要多久：ms 平均多久；sort 排序用，只有某种时候才出现的往后放
const catchRow = x => { const [t, v] = x.when[0] || ["", 0], ms = catchMs(x, x.any || v); return { ...x, ms, sort: x.any ? ms : ms * rareWhen(t) }; };
function whereNode(p) {
  const src = whereRoot(p), wild = whereWild(src), self = src === p ? [] : whereOther(p), other = whereOther(src).filter(t => !self.includes(t)), far = farChapter();
  const rank = x => x.region !== state.region ? 2 : x.chapter <= far ? 0 : 1;
  // 一章一行，抓到得快的在前。只有某种时候才出现的，写的是碰上那种时候要多久；排序时按难碰上的程度往后放
  const rows = whereChapters(src, roadTeam(), state.region).map(x => { return { ...catchRow(x), rank: rank(x), title: LEADERS.find(l => l[0] === x.region && l[3] === x.chapter)?.[1].replace(/^\d+ /, "") || "" }; }).sort((a, b) => a.sort - b.sort || a.no - b.no);
  const line = x => { const more = x.any ? x.when.slice(0, 2).filter(([, v]) => longText(catchMs(x, x.any + v)) !== longText(x.ms)).map(([t, v]) => `${/没有$/.test(t) ? "平时" : t.replace(/^只有/, "")}${longText(catchMs(x, x.any + v))}`).join("，") : x.when.map(w => w[0]).slice(0, 2).map((t, k) => k ? t : onlyWhen(t)).join("，或");
    return el("li", { title: x.any || x.when[0]?.[1] ? `遇到的野生里约 ${Math.max(1, Math.round(x.any || x.when[0][1]))}% 是它，每次打倒约 ${Math.max(1, Math.round(x.odds * 100))}% 抓到` : "" }, el("span", { className: "ch", textContent: `第${x.chapter}章` }), el("span", { className: "way" }, x.title && `守关 ${x.title}`, more ? el("small", { textContent: more }) : null), el("span", { className: "pct", textContent: longText(x.ms) })); };
  // 一个地区一栏；正在打的地区再分成现在能去的和后面的
  const own = REGIONS.includes(state.region) ? [[`${state.region}，现在就能去`, rows.filter(x => x.rank === 0)], [`${state.region}，后面的章节`, rows.filter(x => x.rank === 1)]] : [];
  const groups = [...own, ...REGIONS.filter(r => r !== state.region).map(r => [r, rows.filter(x => x.region === r)])].filter(g => g[1].length);
  const block = ([name, xs]) => { const li = a => el("ul", { className: "spots" }, a.map(line)), cut = xs.length > 6 ? 5 : xs.length;
    return el("div", { className: "zone" }, el("h3", { textContent: name }), li(xs.slice(0, cut)), cut < xs.length ? el("details", {}, el("summary", { textContent: `还有 ${xs.length - cut} 章，要更久` }), li(xs.slice(cut))) : null); };
  const mine = groups.filter(g => g[0].startsWith(state.region)), here = mine[0]?.[1][0].rank === 0, main = here ? mine.slice(0, 1) : mine.length ? mine : groups, rest = groups.slice(main.length), need = evoNeeds(src, p), path = pathTo(src, p).slice(1);
  // 自己也能抓，但先抓前身再练要快得多的，提一句
  const quick = q => { const c = whereChapters(q, roadTeam(), state.region).map(catchRow).filter(x => x.any).sort((a, b) => a.ms - b.ms); return (c.find(x => rank(x) === 0) || c[0]); };
  let early = null; if (wild.length) { const own = quick(src); for (let q = byId.get(src.from); q; q = byId.get(q.from)) { const x = quick(q); if (x && rank(x) <= (own ? rank(own) : 2) && x.ms < (own ? own.ms : Infinity) / 2 && (!early || x.ms < early.x.ms)) early = { q, x }; } }
  return el("div", { id: "where" }, ...[el("h2", { textContent: "在哪里抓" }),
    early && el("p", { id: "early" }, "先抓", el("a", { href: "#", textContent: early.q.name, onclick: e => { e.preventDefault(); showDex(early.q); } }), `再养成它更好抓：${early.x.region}第${early.x.chapter}章，${longText(early.x.ms)}。`),
    src !== p && el("p", {}, `${p.name}在野外直接遇不到。先弄到`, el("a", { href: "#", textContent: src.name, onclick: e => { e.preventDefault(); showDex(src); } }), `，再${path.map(q => q.item ? `用${EVO_ITEMS[q.item][0]}进化成${q.name}` : q.party ? `进化成${q.name}` : `练到 Lv.${q.minLv} 进化成${q.name}`).join("，再")}。${need ? need + "。" : ""}`),
    src !== p && el("p", { className: "hint", textContent: `${src.name}在这些章节：` }),
    ...main.map(block), self.length && el("p", { className: "hint", textContent: `${p.name}本身：${self.join("；")}` }), other.length && el("ul", { className: "spots" }, other.map(t => el("li", {}, el("span", { textContent: t })))),
    rest.length && el("details", { className: "elsewhere" }, el("summary", { textContent: `${rest.map(g => g[0]).join("、")}（${rest.reduce((a, g) => a + g[1].length, 0)} 章）` }), ...rest.map(block)),
    wild.length ? el("p", { className: "hint", textContent: `时间是一直在那一章里挂着，平均多久能抓到一只${src.next.length ? "（抓到它的进化型也算）" : ""}。打赢会自动投球，打倒一次约 ${Math.max(1, Math.round(catchOdds(src) * 100))}% 抓到。运气有好有坏，等两三倍时间也正常。照游戏 v0.6.40 的规则估算，别的地区要先开放才能去。` }) : null].filter(Boolean));
}
const needTag = (p, q) => { const t = evoNeeds(p, q); return t ? `${q.name}${t}。` : ""; };
function showDex(p) { if (p.mega) p = byId.get(p.base); if (pageNow !== "dex") { openPage("dex"); dexDirect = true; } $("#q").value = p.name; renderDex(); scrollTo(0, 0); }
// 神兽和它待的地方：开没开、还差什么。推图、收集两种模式都能看，也能按地名搜
const zonesOf = p => zoneRows().filter(r => r.z.base === p.id || r.z.id === p.id);
function zoneNote(r) {
  const z = r.z; return el("div", { className: "note zoneNote" }, el("p", {}, el("b", { textContent: z.roam ? z.name : `${z.at}：${z.name}` }), el("small", { textContent: `　${z.roam ? placeOf(z) : z.reg}` })),
    r.own ? el("p", { className: "good", textContent: "已经有了。" }) : r.open ? el("p", { className: "good", textContent: `现在就能去。${whenNote(z)}` }) : [el("p", { className: "mid", textContent: "还没开放，还差：" }), needList(r.needs)], el("button", { textContent: r.own || r.open ? "看怎么抓" : "看它的详情和配队", onclick: () => huntFor(z.id) }));
}
function regionZones(region) {
  const rows = zoneRows().filter(r => r.z.reg === region); if (!rows.length) return null;
  const rank = r => r.own ? 2 : r.open ? 0 : 1, brief = r => r.own ? "已经有了" : r.open ? "现在就能去" : `差：${r.left.map(n => n.t + (n.need > 1 ? ` ${n.have.toLocaleString()}/${n.need.toLocaleString()}` : "") + (n.miss?.length && n.miss.length <= 4 ? `，缺${n.miss.map(i => byId.get(i)?.name || zoneOf(i)?.name || i).join("、")}` : "")).join("；")}`;
  return el("details", { className: "fold", id: "regionZones" }, el("summary", { textContent: `${region}的神兽和特殊地点（已有 ${rows.filter(r => r.own).length} / ${rows.length}）` }), el("div", { className: "list" }, rows.sort((a, b) => rank(a) - rank(b) || b.near - a.near).map(r => el("button", { className: "lrow", onclick: () => huntFor(r.z.id) }, pic(r.z.p), el("span", { className: "main" }, el("b", { textContent: r.z.name }), el("small", { textContent: r.z.roam ? placeOf(r.z) : r.z.at }), el("small", { className: r.own || r.open ? "good" : "mid", textContent: brief(r) })), el("span", { className: "arrow", textContent: "›" })))));
}
// 收集时想知道的：图鉴登记了没、异色怎么来、神兽在哪抓
function collectNode(p) {
  const h = huntInfo(); if (!h) return null; const row = (k, v, btn) => el("p", {}, el("b", { textContent: k + "：" }), v, btn || null), link = (t, f) => el("button", { className: "inline", textContent: t, onclick: f });
  if (p.legend) { const zs = zonesOf(p); if (zs.length) return el("div", { id: "collect" }, zs.map(zoneNote)); const z = zoneRows().find(x => x.z.id === p.id); return el("div", { className: "note", id: "collect" }, row("神兽", state.dex.includes(p.id) ? "抓到过了。" : z ? z.open ? "现在就能去抓。" : `还不能去，${z.needs?.find(n => n.have < n.need)?.t || "条件没齐"}。` : "没有固定的地方。", z ? link("看怎么抓", () => huntFor(p.id)) : null)); }
  const got = shinyBase(h.shiny), held = shinyBase(h.held), boss = raidToday(), lines = [row("普通", state.dex.includes(p.id) ? "图鉴登记过了。" : "图鉴里还没有。")];
  if (got.includes(p.id)) lines.push(row("异色", "已经集到了。")); else if (SHINY_SKIP.has(p.id)) lines.push(row("异色", "这一只不算在异色图鉴里。"));
  else { const w = shinyWays([p], held), g = w.grow[0], e = w.egg[0]; lines.push(row("异色", boss?.id === p.id && !boss.done ? "还缺，今天的团体战就是它。" : g ? `还缺。把手上的异色${g.from.name}养上去就有。` : e ? `还缺。家里有异色${e.kin[0].name}，，百变怪做辅助就能孵。` : "还缺，这一家一只异色都没有。先靠团体战、交换或野外碰。", boss?.id === p.id && !boss.done ? link("看怎么打", () => shinyFor("raid")) : null)); }
  if (swapOk(p)) { const b = state.sBook?.board.find(x => x[0] === p.id); lines.push(row("交换", `稀有度是${TIERS[tierOf(p)]}，异色只能换同一档的。${b && Date.now() - state.sBook.at < 36e5 ? `上次看公告板有 ${b[1]} 单异色。` : ""}`)); }
  return el("div", { className: "note", id: "collect" }, lines);
}
let dexTop = 0, dexAll = false, dexDirect = false; // 从列表点进去之前滚到哪了；我的宝可梦是否全部展开；从别的页直接点过来的（用最上面的返回，不用再回列表）
function dexTile(p, note, kind) {
  return el("button", { className: kind || "", onclick: () => { dexTop = scrollY; showDex(p); } }, pic(p), el("span", { textContent: p.name }), badges(p.types), note ? el("small", { textContent: note }) : null);
}
const dexTiles = rows => el("div", { className: "dexgrid" }, rows.map(r => dexTile(...r)));
// ---- 按地区翻：上面一排章节数字，下面只画选中的那一章 ----
let dexRegion = null, dexChap = 0; // 看哪个地区、哪一章；空着就是正在打的
const chapterNow = () => (LEADERS.filter(l => l[0] === state.region)[state.leader] || [])[3] || 0;
// 某个地区每一章有哪些野生：{章: [{p, ms, sort, any, when}]}，抓得快的在前
let wildMemo = { key: "", by: null };
function wildByChapter(region) {
  const team = roadTeam(), key = region + team.map(m => `${keyOf(m.p)}:${m.lv}`).join(); if (wildMemo.key === key) return wildMemo.by;
  const by = {}; for (const p of DEX) for (const x of whereChapters(p, team, state.region)) if (x.region === region) (by[x.chapter] ??= []).push({ ...catchRow(x), p });
  for (const a of Object.values(by)) a.sort((x, y) => x.sort - y.sort || x.p.id - y.p.id); wildMemo = { key, by }; return by;
}
const haveIds = () => new Set([...Object.keys(state.box), ...Object.keys(state.locked), ...state.team.map(m => m.id), ...Object.values(state.mons).map(m => m.id)].map(Number));
function drawRegion(out) {
  const region = dexRegion || (REGIONS.includes(state.region) ? state.region : REGIONS[0]), now = region === state.region ? chapterNow() : 0, wild = wildByChapter(region), have = haveIds(), kin = new Set([...have].map(id => byId.get(id)?.family)), reg = modeNow() === "hunt" && huntInfo() ? new Set(state.dex) : null, had = p => reg ? reg.has(p.id) : kin.has(p.family); // 推图时同一家族里有任何一只就算有；收集时看图鉴登记没登记
  const bosses = no => LEADERS.filter(l => l[0] === region && l[3] === no), nameOfBoss = l => l[1].replace(/^\d+ /, "");
  const body = no => {
    const ls = bosses(no), ws = wild[no] || [], got = x => had(x.p), pick = state.dexOwn || "all", seen = ws.filter(x => pick === "all" || (pick === "yes") === got(x)), n = ws.filter(got).length;
    // 筛选也当图例：颜色和卡片底色一样
    const own = el("fieldset", { className: "seg", id: "dexOwn", onchange: e => { state.dexOwn = e.target.value; save(); drawDexPick(); $(`#dexOwn [value=${state.dexOwn}]`).focus(); } }, [["all", "全部", ws.length], ["no", reg ? "没登记" : "还没有", ws.length - n], ["yes", reg ? "登记过" : "已有", n]].map(([v, t, k]) => el("label", {}, el("input", { type: "radio", name: "dexown", value: v, checked: v === pick }), el("span", {}, v === "all" ? null : el("i", { className: `key ${v}` }), `${t} ${k}`))));
    return [...ls.flatMap(l => [el("h3", { textContent: ls.length > 1 ? `${nameOfBoss(l)}的队伍` : "守关的队伍" }), dexTiles(foesOf(l).filter((f, i, a) => a.findIndex(x => x.p === f.p) === i).map(f => [f.p, `Lv.${f.lv}`, "boss"]))]),
      ws.length ? el("h3", { textContent: "野生的，写着平均多久能抓到" }) : el("p", { className: "hint", textContent: "这一章没有野生宝可梦。" }),
      ws.length ? own : null, ws.length && !seen.length ? el("p", { className: "hint", textContent: pick === "no" ? reg ? "这一章的图鉴都登记过了。" : "这一章的你都有了。" : "这一章的你一只都还没有。" }) : null,
      seen.length ? dexTiles(seen.map(x => [x.p, [longText(x.ms), x.any ? "" : x.when[0] ? onlyWhen(x.when[0][0]) : "", reg ? had(x.p) ? "✓ 登记过" : "图鉴没登记" : have.has(x.p.id) ? "✓ 你有" : kin.has(x.p.family) ? "✓ 有同家族的" : "还没有"].filter(Boolean).join("\n"), had(x.p) ? "own" : ""])) : null].filter(Boolean);
  };
  const total = CHAPTERS[region], no = dexChap || now || 1, ls = bosses(no);
  const chip = n => { const miss = (wild[n] || []).filter(x => !had(x.p)).length;
    return el("button", { className: (n === no ? "on" : "") + (n === now ? " now" : "") + (miss ? " miss" : ""), title: [n === now && "正在打", miss && `还有 ${miss} 种${reg ? "没登记" : "你没有"}`].filter(Boolean).join("，"), ariaPressed: String(n === no), textContent: n, onclick: () => { dexChap = n; drawDexPick(); $("#dexChaps .on").focus(); } }); };
  const pick = el("select", { id: "dexRegion", onchange: e => { dexRegion = e.target.value === state.region ? null : e.target.value; dexChap = 0; drawDexPick(); } }, REGIONS.map(r => el("option", { value: r, textContent: r + (r === state.region ? "（正在打）" : ""), selected: r === region })));
  out.replaceChildren(el("div", { className: "pickRegion" }, pick, el("small", {}, now ? [el("i", { className: "keyNow" }), "正在打　"] : "", el("i", { className: "keyMiss" }), reg ? "还有没登记的" : "还有你没有的")),
    el("div", { id: "dexChaps" }, Array.from({ length: total }, (_, i) => chip(i + 1))), regionZones(region) || "",
    el("h2", { id: "chapName" }, `第${no}章${ls.length ? ` ${ls.map(nameOfBoss).join("、")}` : ""}`, no === now ? el("span", { className: "tag have-yes", textContent: "正在打" }) : null), ...body(no));
}
// 不知道名字时：按“这一地区每一章”和“我有的”列出来点
function drawDexPick() {
  $(`#dexView [value="${state.dexView}"]`).checked = true;
  const out = $("#dexGrid"), typed = $("#q").value.trim();
  $("#dexView").hidden = !!typed;
  if (typed) { // 只记得一两个字
    const s = norm(typed), hits = DEX.filter(p => p.name.includes(typed) || p.tw.includes(typed) || (s.length > 1 && norm(p.en).includes(s))).sort((a, b) => !!state.box[b.id] - !!state.box[a.id] || a.id - b.id);
    const spots = zoneRows().filter(r => r.z.at?.includes(typed)); if (spots.length && !hits.length) return out.replaceChildren(...spots.slice(0, 8).map(zoneNote));
    return out.replaceChildren(...spots.slice(0, 4).map(zoneNote), hits.length ? el("p", { className: "hint", textContent: `名字里有“${typed}”的 ${hits.length} 只${hits.length > 60 ? "，先列 60 只" : ""}：` }) : el("p", { textContent: `没有名字里带“${typed}”的，换个字试试。` }), dexTiles(hits.slice(0, 60).map(p => [p, state.box[p.id] ? "你有" : ""])));
  }
  if (state.dexView === "here") return drawRegion(out);
  if (modeNow() === "hunt" && huntInfo() && Object.keys(state.mons).length) return drawRoster(out);
  const team = [...new Set(state.team.map(m => m.id))], rest = Object.keys(state.box).map(Number).filter(id => !team.includes(id)).sort((a, b) => (state.box[b] || 0) - (state.box[a] || 0) || a - b), show = dexAll ? rest : rest.slice(0, 30);
  const lv = id => { const l = state.team.find(m => m.id === id)?.lv || state.box[id]; return l ? `Lv.${l}` : ""; };
  if (!team.length && !rest.length) return out.replaceChildren(needBox("还不知道你有哪些宝可梦。"));
  // 最值得长期养的：同一家族只列一只
  const best = [...new Set([...team, ...rest])].map(id => byId.get(id)).sort((a, b) => longOf(b) - longOf(a)).filter((p, i, a) => a.findIndex(q => q.family === p.family) === i).slice(0, 8);
  const off = (k, t) => { const a = Object.values(state.mons).filter(m => m.lock === k).sort((x, y) => y.lv - x.lv); return a.length ? el("details", { className: "fold" }, el("summary", { textContent: `${t} ${a.length} 只` }), dexTiles(a.map(m => [byId.get(m.id), `Lv.${m.lv}`]))) : null; };
  const all = Object.values(state.mons), ok = all.filter(m => !m.lock).length;
  out.replaceChildren(...[all.length ? el("p", { className: "hint", id: "boxCount", textContent: `共 ${all.length} 只，能上场 ${ok} 只（${rest.length + team.filter(id => id in state.box).length} 种）` }) : null,
    el("details", { className: "fold", id: "longBox" }, el("summary", { textContent: "最值得长期养的 8 只" }), list(best.map(p => item(p, p.name, lv(p.id) || null, points(null, p), longNode(p), el("button", { textContent: "这是谁", onclick: () => showDex(p) }))))),
    team.length && el("h2", { textContent: "队伍里的" }), team.length && dexTiles(team.map(id => [byId.get(id), lv(id)])),
    rest.length ? el("h2", { textContent: `盒子里的 ${rest.length} 种，等级高的在前` }) : null, rest.length && dexTiles(show.map(id => [byId.get(id), lv(id)])),
    rest.length > show.length && el("button", { id: "dexMore", className: "wide", textContent: `显示剩下的 ${rest.length - show.length} 种`, onclick: () => { dexAll = true; drawDexPick(); } }), off("region", "被地区锁定，现在不能上场的"), off("out", "在培育屋、地下通道或交换里的")].filter(Boolean));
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
  out.replaceChildren(el("button", { id: "dexBack", hidden: dexDirect, textContent: "← 返回列表", onclick: () => { $("#q").value = ""; renderDex(); scrollTo(0, dexTop); dexTop = 0; } }), el("div", {},
    el("div", { className: "dexhead" }, pic(p, { big: true }), el("span", {}, el("b", { textContent: p.name }), el("small", { textContent: `#${p.id} ${p.en}` }), el("br"), badges(p.types))),
    el("p", { textContent: `${p.legend ? "传说/幻之宝可梦，不能交换。" : ""}种族值 ${p.bst}，${lvl}；${role}，${p.stats[5] >= 95 ? "速度快" : p.stats[5] <= 50 ? "速度慢" : "速度一般"}。` }),
    el("div", { className: "kv" },
      kv("打谁疼", badges(strongVs(p))), kv("特别怕（4 倍）", badges(d.x4)), kv("怕（2 倍）", badges(d.x2)), kv("抗打", badges(d.half)), kv("完全免疫", badges(d.zero)),
      kv("进化家族", chain.flatMap(([n, k], i) => [i ? (k ? " → " : " / ") : "", n === p ? el("b", { textContent: n.name }) : el("a", { href: "#", textContent: n.name, onclick: e => { e.preventDefault(); showDex(n); } }), n.trade ? "（交换进化）" : "", k && evoNeed(n) ? `（${n.party ? "" : n.item ? "" : `Lv.${n.minLv}，`}${evoNeed(n).replace(/（.*）/, "")}）` : ""])),
      kv("我的盒子", haveTag(p))),
    modeNow() === "hunt" ? collectNode(p) : versus(p)?.node, p.legend && modeNow() !== "hunt" ? zonesOf(p).map(zoneNote) : null, minesNode(p), longNode(p), whereNode(p),
    el("a", { href: `https://wiki.52poke.com/wiki/${encodeURIComponent(p.name)}`, target: "_blank", rel: "noreferrer", textContent: "看图片和详细资料（神奇宝贝百科）" })));
}
$("#q").oninput = () => { dexDirect = false; renderDex(); };
