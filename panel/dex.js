// ---------- 速查 ----------
hasMate = id => id in state.box || state.team.some(m => m.id === id);
// 在哪里抓：现在去得了的排前面，按出现率从高到低
const farChapter = () => { const l = LEADERS.filter(x => x[0] === state.region); return l.length ? (l[Math.max(state.leader, farLeader())] || [, , , CHAPTERS[state.region]])[3] : 0; };
function whereNode(p) {
  const src = whereRoot(p), wild = whereWild(src), other = whereOther(src), far = farChapter(), far0 = Object.keys(CHAPTERS).slice(0, REGIONS.indexOf(state.region)).reduce((a, r) => a + CHAPTERS[r], 0);
  const ahead = x => Math.max(0, x.no - far0 - far), rank = x => x.region !== state.region ? 2 : x.chapter <= far ? 0 : 1; // ahead：还要往后走几章才到
  // 同一条路好几章都会经过，合成一行，写上是哪几章
  const roads = new Map();
  for (const x of wild) {
    const k = [x.region, x.name.replace(/（.*/, ""), x.when].join(), o = roads.get(k) || { ...x, at: new Set(), lo: x.pct, hi: x.pct, rank: 2, far: Infinity };
    o.at.add(x.chapter); o.lo = Math.min(o.lo, x.pct); o.hi = Math.max(o.hi, x.pct); o.rank = Math.min(o.rank, rank(x)); o.far = Math.min(o.far, ahead(x)); roads.set(k, o);
  }
  const rows = [...roads.values()].sort((a, b) => b.hi - a.hi || a.chapter - b.chapter);
  const line = x => el("li", {}, el("span", {}, el("b", { textContent: x.name }), x.when ? `，${x.when}` : "", el("small", { textContent: `第 ${[...x.at].sort((a, b) => a - b).join("、")} 章` })), el("span", { className: "pct", textContent: x.hi ? `约 ${x.lo === x.hi ? x.hi : `${x.lo}–${x.hi}`}%` : "" }));
  // 一个地区一栏；正在打的地区再分成现在能去的和后面的
  const own = REGIONS.includes(state.region) ? [[`${state.region}，现在就能去`, rows.filter(x => x.rank === 0)], [`${state.region}，后面的章节`, rows.filter(x => x.rank === 1).sort((a, b) => a.far - b.far)]] : [];
  const groups = [...own, ...REGIONS.filter(r => r !== state.region).map(r => [r, rows.filter(x => x.region === r)])].filter(g => g[1].length);
  const block = ([name, xs]) => { const top = xs.slice(0, 5), more = xs.slice(5); return el("div", { className: "zone" }, el("h3", { textContent: name }), el("ul", { className: "spots" }, top.map(line)), more.length ? el("details", {}, el("summary", { textContent: `${name.split("，")[0]}还有 ${more.length} 处` }), el("ul", { className: "spots" }, more.map(line))) : null); };
  const mine = groups.filter(g => g[0].startsWith(state.region)), here = mine[0]?.[1][0].rank === 0, main = here ? mine.slice(0, 1) : mine.length ? mine : groups, rest = groups.slice(main.length), need = evoNeeds(src, p), path = pathTo(src, p).slice(1);
  return el("div", { id: "where" }, ...[el("h2", { textContent: "在哪里抓" }),
    src !== p && el("p", {}, `${p.name}没有固定能抓到的地方。先弄到`, el("a", { href: "#", textContent: src.name, onclick: e => { e.preventDefault(); showDex(src); } }), `，再${path.map(q => q.item ? `用${EVO_ITEMS[q.item][0]}进化成${q.name}` : q.party ? `进化成${q.name}` : `练到 Lv.${q.minLv} 进化成${q.name}`).join("，再")}。${need ? need + "。" : ""}`),
    src !== p && el("p", { className: "hint", textContent: `${src.name}在这些地方：` }),
    ...main.map(block), other.length && el("ul", { className: "spots" }, other.map(t => el("li", {}, el("span", { textContent: t })))),
    rest.length && el("details", { className: "elsewhere" }, el("summary", { textContent: `${rest.map(g => g[0]).join("、")}（${rest.reduce((a, g) => a + g[1].length, 0)} 处）` }), ...rest.map(block)),
    wild.length ? el("p", { className: "hint", textContent: "百分比是那条路上碰到它的大概机会，同一栏里高的在前，照游戏 v0.6.35 的数据。别的地区要先开放才能去。" }) : null].filter(Boolean));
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
