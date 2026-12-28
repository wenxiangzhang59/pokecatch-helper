// ---------- 速查 ----------
hasMate = id => id in state.box || state.team.some(m => m.id === id);
// 在哪里抓：现在去得了的排前面，按出现率从高到低
const farChapter = () => { const l = LEADERS.filter(x => x[0] === state.region); return l.length ? (l[Math.max(state.leader, farLeader())] || [, , , CHAPTERS[state.region]])[3] : 0; };
function whereNode(p) {
  const src = whereRoot(p), wild = whereWild(src), other = whereOther(src), far = farChapter();
  const rank = x => x.region !== state.region ? 2 : x.chapter <= far ? 0 : 1;
  // 一章一行，抓到得快的在前。只有某种时候才出现的，写的是碰上那种时候要多久；排序时按难碰上的程度往后放
  const team = state.team.filter(m => m.lv).map(m => ({ p: byId.get(m.id), lv: m.lv })), rare = t => /晚上|白天/.test(t) ? 2 : /天$/.test(t) ? 4 : 8;
  const long = ms => ms === Infinity ? "说不准" : ms < 5 * 60000 ? "几分钟" : ms < 3600000 ? `约 ${Math.round(ms / 300000) * 5} 分钟` : ms < 48 * 3600000 ? `约 ${ms < 6 * 3600000 ? Math.round(ms / 1800000) / 2 : Math.round(ms / 3600000)} 小时` : `约 ${Math.round(ms / 86400000)} 天`;
  const rows = whereChapters(src, team, state.region).map(x => { const [t, v] = x.when[0] || ["", 0], ms = catchMs(x, x.any || v);
    return { ...x, rank: rank(x), ms, sort: x.any ? ms : ms * rare(t), title: LEADERS.find(l => l[0] === x.region && l[3] === x.chapter)?.[1].replace(/^\d+ /, "") || "" }; }).sort((a, b) => a.sort - b.sort || a.no - b.no);
  const line = x => { const more = x.any ? x.when.slice(0, 2).filter(([, v]) => long(catchMs(x, x.any + v)) !== long(x.ms)).map(([t, v]) => `${/没有$/.test(t) ? "平时" : t.replace(/^只有/, "")}${long(catchMs(x, x.any + v))}`).join("，") : x.when.map(w => w[0]).slice(0, 2).map((t, k) => k || /^只有|没有$/.test(t) ? t : `只有${t}`).join("，或");
    return el("li", { title: x.any || x.when[0]?.[1] ? `遇到的野生里约 ${Math.max(1, Math.round(x.any || x.when[0][1]))}% 是它，每次打倒约 ${Math.max(1, Math.round(x.odds * 100))}% 抓到` : "" }, el("span", { className: "ch", textContent: `第${x.chapter}章` }), el("span", { className: "way" }, x.title && `守关 ${x.title}`, more ? el("small", { textContent: more }) : null), el("span", { className: "pct", textContent: long(x.ms) })); };
  // 一个地区一栏；正在打的地区再分成现在能去的和后面的
  const own = REGIONS.includes(state.region) ? [[`${state.region}，现在就能去`, rows.filter(x => x.rank === 0)], [`${state.region}，后面的章节`, rows.filter(x => x.rank === 1)]] : [];
  const groups = [...own, ...REGIONS.filter(r => r !== state.region).map(r => [r, rows.filter(x => x.region === r)])].filter(g => g[1].length);
  const block = ([name, xs]) => { const li = a => el("ul", { className: "spots" }, a.map(line)), cut = xs.length > 6 ? 5 : xs.length;
    return el("div", { className: "zone" }, el("h3", { textContent: name }), li(xs.slice(0, cut)), cut < xs.length ? el("details", {}, el("summary", { textContent: `还有 ${xs.length - cut} 章，要更久` }), li(xs.slice(cut))) : null); };
  const mine = groups.filter(g => g[0].startsWith(state.region)), here = mine[0]?.[1][0].rank === 0, main = here ? mine.slice(0, 1) : mine.length ? mine : groups, rest = groups.slice(main.length), need = evoNeeds(src, p), path = pathTo(src, p).slice(1);
  return el("div", { id: "where" }, ...[el("h2", { textContent: "在哪里抓" }),
    src !== p && el("p", {}, `${p.name}没有固定能抓到的地方。先弄到`, el("a", { href: "#", textContent: src.name, onclick: e => { e.preventDefault(); showDex(src); } }), `，再${path.map(q => q.item ? `用${EVO_ITEMS[q.item][0]}进化成${q.name}` : q.party ? `进化成${q.name}` : `练到 Lv.${q.minLv} 进化成${q.name}`).join("，再")}。${need ? need + "。" : ""}`),
    src !== p && el("p", { className: "hint", textContent: `${src.name}在这些章节：` }),
    ...main.map(block), other.length && el("ul", { className: "spots" }, other.map(t => el("li", {}, el("span", { textContent: t })))),
    rest.length && el("details", { className: "elsewhere" }, el("summary", { textContent: `${rest.map(g => g[0]).join("、")}（${rest.reduce((a, g) => a + g[1].length, 0)} 章）` }), ...rest.map(block)),
    wild.length ? el("p", { className: "hint", textContent: `时间是一直在那一章里挂着，平均多久能抓到一只${src.next.length ? "（抓到它的进化型也算）" : ""}。打赢会自动投球，打倒一次约 ${Math.max(1, Math.round(catchOdds(src) * 100))}% 抓到。运气有好有坏，等两三倍时间也正常。照游戏 v0.6.35 的规则估算，别的地区要先开放才能去。` }) : null].filter(Boolean));
}
const needTag = (p, q) => { const t = evoNeeds(p, q); return t ? `${q.name}${t}。` : ""; };
function showDex(p) { if (p.mega) p = byId.get(p.base); switchTab("dex"); $("#q").value = p.name; renderDex(); scrollTo(0, 0); }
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
      kv("进化家族", chain.flatMap(([n, k], i) => [i ? (k ? " → " : " / ") : "", n === p ? el("b", { textContent: n.name }) : el("a", { href: "#", textContent: n.name, onclick: e => { e.preventDefault(); showDex(n); } }), n.trade ? "（交换进化）" : "", k && evoNeed(n) ? `（${n.party ? "" : n.item ? "" : `Lv.${n.minLv}，`}${evoNeed(n).replace(/（.*）/, "")}）` : ""])),
      kv("我的盒子", haveTag(p))),
    versus(p)?.node, longNode(p), whereNode(p),
    el("a", { href: `https://wiki.52poke.com/wiki/${encodeURIComponent(p.name)}`, target: "_blank", rel: "noreferrer", textContent: "看图片和详细资料（神奇宝贝百科）" })));
}
$("#q").oninput = renderDex;
