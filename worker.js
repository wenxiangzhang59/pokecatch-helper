// 后台帮手：把互不相干的几份模拟分给几个 CPU 核心同时算。算法和主页面是同一份，答案一样
importScripts("data.js", "game.js", "long.js", "where.js", "logic.js");
onmessage = ({ data: { id, job } }) => { let out = null; try { out = runJob(job); } catch (e) { console.warn(e); } postMessage({ id, out }); };
