// 生成 long.js：每只宝可梦的长期培养分。改了 data.js 或评分公式后运行 node tools/build-long.js
const fs = require("fs"), path = require("path"), dir = path.join(__dirname, "..");
const src = ["data.js", "game.js", "where.js", "logic.js"].map(f => fs.readFileSync(path.join(dir, f), "utf8")).join("\n").replace(/if \(typeof module[\s\S]*$/, "");
const out = new Function(src + `
  const regions = [...new Set(LEADERS.map(l => l[0]))], groups = [LEADERS, ...regions.map(r => LEADERS.filter(l => l[0] === r))];
  const base = DEX.filter(p => !p.next.length && !p.legend);           // 和所有非传说的最终形态比
  // 长期看的是养成以后：没进化的按最好的最终形态算，所以同一只进化前后分数一样
  const raw = DEX.map((p, i) => groups.map(g => finals(p).map(f => ({ avg: lineAvg(f, g).avg, final: f })).reduce((a, b) => b.avg > a.avg ? b : a))
    .map((x, k) => k ? x : { ...x, trade: pathTo(p, x.final).slice(1).some(q => q.trade) }));
  const ranks = groups.map((_, k) => base.map(p => raw[p.id - 1][k].avg).sort((a, b) => a - b));
  const pct = (k, v) => Math.round(ranks[k].filter(x => x <= v + 1e-9).length / ranks[k].length * 100);
  const LONG = {};
  DEX.forEach((p, i) => LONG[p.id] = [...raw[i].map((x, k) => pct(k, x.avg)), raw[i][0].final.id, +raw[i][0].trade]);
  // 自己的 Mega：同一个标准，照样和普通的最终形态比
  const MEGA_LONG = {}; for (const g of Object.values(MEGA_GEMS)) MEGA_LONG[g] = groups.map((l, k) => pct(k, lineAvg(armed(byId.get(foeOf(g).base), g), l).avg));
  return { LONG, MEGA_LONG, names: DEX.map(p => p.name) };`)();
fs.writeFileSync(path.join(dir, "long.js"), "// 由 tools/build-long.js 生成：[全部地区, 关都, 城都, 丰缘, 神奥, 合众, 卡洛斯（均为超过多少 % 的最终形态）, 最佳最终形态, 是否需要交易进化]\nconst LONG=" + JSON.stringify(out.LONG) + ";\n// 用了超级石以后：前七个数同上\nconst MEGA_LONG=" + JSON.stringify(out.MEGA_LONG) + ";\n");
if (process.argv[2]) for (const n of process.argv.slice(2)) { const i = out.names.indexOf(n) + 1, r = out.LONG[i]; console.log(n, r.slice(0, 7).join(" "), "→", out.names[r[7] - 1], r[8] ? "交易" : ""); }
