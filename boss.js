// ---------- 打神兽 ----------
// 六只一起上，打一只血很厚的首领；没有回血，也不换人。规则照游戏：
// 每打疼它一下，它就随机还手一下（三成威力），同时攒一格怒气；攒满 8 格就打全队一次。还站着的越少攒得越快（v0.6.354 起按还站着几只算，以前按带了几只）
// 进阶过、又不是异色的，会让首领的血和攻击一起变强（平均每只的“等级 ÷ 100 × 1.15 的阶数次方”，血乘一次，攻击乘两次）
const BOSS_RAGE = 8, LEGEND_P = 3 / 255, ROAM_P = 0.04, STEP_MS = 1120;
ZONES.forEach((z, i) => { z.u = 1900 + i; z.memo = new Map(); z.p = byId.get(z.base); z.name ||= z.p.name; z.bst = z.stats.reduce((a, b) => a + b, 0); });
const zoneOf = id => ZONES.find(z => z.id === id);
// z.k：异色首领能力多一成
const bossStat = (z, i) => Math.floor((Math.floor(2 * z.stats[i] * z.lv / 100) + (i ? 5 : z.lv + 10)) * (z.k || 1));
// 神兽区域里，自己的血没有平时冒险那 1.1 倍；到处跑的是在路上打，有
const allyHp = (p, lv, road) => { const b = Math.floor((Math.floor(2 * p.stats[0] * lv / 100) + lv + 10) * (p.mul ? p.mul[0] : 1)); return p.id === 292 ? 1 : Math.floor(b * Math.min(2.5, 1 + 1.5 * lv / 100) * (road ? 1.1 : 1)); };
// 威力会变的招式这一下是平时的几倍。me、foe 是双方剩几成血，sm、sf 是双方的异常（1 睡 2 冻 3 麻 4 灼伤 5 毒）
// h 自己血越多越疼，c 对手血越多越疼，l 自己血越少越疼，x 对手有异常翻倍，v 对手中毒翻倍，a 自己灼伤中毒麻痹翻倍（灼伤也不减攻击），b 对手半血以下翻倍
const LOW_HP = [[1, 200], [4, 150], [9, 100], [16, 80], [32, 40], [48, 20]];
const varyOf = (v, me, foe, sm, sf) => v === "h" ? Math.max(0.01, me) : v === "c" ? Math.max(0.01, foe) : v === "l" ? LOW_HP.find(x => Math.floor(48 * me) <= x[0])[1] / 40 : v === "x" ? (sf ? 2 : 1) : v === "v" ? (sf === 5 ? 2 : 1) : v === "a" ? (sm === 4 ? 2 / 0.75 : sm === 3 || sm === 5 ? 2 : 1) : v === "b" ? (foe <= 0.5 ? 2 : 1) : 1;
// 自己这一只对这个首领：打它多疼、它各招打我多疼
function versusBoss(z, m) {
  const p = m.p, lv = m.lv, w = t => z.w[t] || 1, hurt = (L, t, ph, pw, A, D, mine, foe, gap) => ({ base: L * pw * A / D / 50, k: (mine.includes(t) ? 1.5 : 1) * w(t) * eff(t, foe) * gap, ph });
  const L = 2 * lv / 5 + 2, LB = 2 * z.lv / 5 + 2, out = [], gap = 1.06 ** (lv - z.lv);
  for (const x of MOVES[p.n].hit) if (x.lv <= lv && eff(x.t, z.types)) { const h = hurt(L, x.t, x.ph, x.raw, stat(p, lv, x.ph ? 1 : 3), bossStat(z, x.ph ? 2 : 4), p.types, z.types, gap); out.push({ ...h, ac: x.ac, vary: x.vary, s: (h.base * varyOf(x.vary, 1, 1, 0, 0) + 2) * h.k * x.ac, fx: x.fx, t: x.t }); }
  if (!out.length) out.push({ base: L * 50 * stat(p, lv, 1) / bossStat(z, 2) / 50, k: gap, ph: true, ac: 0.98, s: 1, fx: null, t: -1 });
  const main = out.reduce((a, b) => b.s > a.s ? b : a);
  const inc = z.hit.map(([t, ph, pw, ac, fx, fp, vary], i) => { const h = hurt(LB, t, ph, pw, bossStat(z, ph ? 1 : 3), stat(p, lv, ph ? 2 : 4), z.types, p.types, 1 / gap); return { ...h, ac, i, t, pw, vary, s: h.k ? (h.base * varyOf(vary, 1, 1, 0, 0) + 2) * h.k * ac : 0, fx: fx && (fx === "t" || canSick(p, SICK[fx])) ? SICK[fx] : 0, fp: (fp || 0) / 100 }; });
  const can = inc.filter(x => x.k > 0), worst = can.reduce((a, b) => !a || b.s > a.s ? b : a, null) || { base: LB * bossStat(z, 1) / stat(p, lv, 2), k: 1 / gap, ph: true, ac: 0.98, s: 1, fx: 0, pw: 50, t: -1 }, stab = can.filter(x => z.types.includes(x.t)).sort((a, b) => a.pw - b.pw), rest = can.filter(x => x !== worst).sort((a, b) => z.types.includes(a.t) - z.types.includes(b.t) || a.pw - b.pw);
  return { hp: allyHp(p, lv, z.roam || z.raid), spe: stat(p, lv, 5), self: Math.floor((2 * lv / 5 + 2) * 40 * stat(p, lv, 1) / stat(p, lv, 2) / 50 + 2), main, out, inc, worst, moody: out.some(x => x.vary), back: (z.roam || z.raid ? rest[0] : stab[(stab.length - 1) >> 1] || rest[0]) || worst,
    casts: MOVES[p.n].cast.filter(x => x.lv <= lv && eff(x.t, z.types)).reverse().map(x => [SICK[x.fx[0]], x.fx[1]]).filter(x => !z.types.some(t => SICK_NO[x[0]].includes(t))), hexes: z.cast.filter(x => eff(x[2], p.types)).map(([f, c]) => [SICK[f], c / 100]).filter(x => canSick(p, x[0])).reverse() };
}
const auraOf = t => t.reduce((a, m) => a + (m.shiny || m.bot ? 1 : Math.max(1, m.lv / 100 * 1.15 ** (m.p.rank || 0))), 0) / t.length;
const WILD_HIT = 0.85;
// 首领前那几场野生的名单：同一格里等级往上浮动 0–6
function trailOf(z) {
  if (z.trail) return z.trail; const pool = [], at = z.path.map(([, lo, ids]) => Array.from({ length: 7 }, (_, k) => pool.push({ p: byId.get(Array.isArray(ids) ? ids[k] : ids), lv: lo + k, hp: 1 / 1.1, hit: WILD_HIT }) - 1));
  return z.trail = { pool, at, sum: z.path.reduce((a, x) => a + x[0], 0), units: pool.map(unitOf) };
}
// 打 n 局：win 赢几成，steps 平均走多少步（一步约 1.1 秒，按最快速度），left 输的时候首领还剩几成血
function bossRate(team, z, n = 1000) {
  const T = team.length; if (!T) return { win: 0, steps: 1, left: 1, alive: 0 };
  const key = n + "|" + team.map(m => `${keyOf(m.p)}.${m.lv}${m.shiny ? "s" : m.bot ? "b" : ""}`).sort().join(), old = z.memo.get(key); if (old) return old;
  const aura = z.roam ? 1 : auraOf(team), A = team.map(m => { const c = z.vs ||= new Map(), k = keyOf(m.p) + "." + m.lv; let v = c.get(k); if (!v) c.set(k, v = versusBoss(z, m)); return v; });
  const PW = z.pw * (z.raid ? 1 : aura ** 2), NORMAL = PW * (z.roam ? 0.85 : 1), MAX = Math.floor(bossStat(z, 0) * 2.5 * 4.5 * z.hp * aura * (z.roam || z.raid ? 1.1 : 1)), SPE = bossStat(z, 5), SELF = Math.floor((2 * z.lv / 5 + 2) * 40 * bossStat(z, 1) / bossStat(z, 2) / 50 + 2);
  const hp = new Float64Array(T), st = new Uint8Array(T), nn = new Uint8Array(T), age = new Uint8Array(T), cf = new Uint8Array(T), tr = new Uint8Array(T), miss = new Uint8Array(T), order = new Int8Array(T + 1), key2 = new Float64Array(T + 1);
  let wins = 0, stepSum = 0, steps = 0, left = 0, up = 0, r, B, bs, bn, ba, bc, bcf, btr, block, bmiss, rage, alive;
  const live = () => { let k = Math.floor(r() * alive); for (let i = 0; i < T; i++) if (hp[i] > 0 && k-- === 0) return i; return 0; };
  const roll = (h, m, f) => Math.max(1, Math.round(Math.max(1, Math.floor((h.base * m + 2) * h.k * (r() < 1 / 24 ? 1.5 : 1) * (0.85 + 0.15 * r()))) * f));
  // 首领中异常：同一种越来越难中，睡眠冰冻最多两回合，醒来后两回合内不再中
  const hex = (s, c) => {
    if (s === 7) { s = [4, 3, 2][Math.floor(r() * 3)]; if (z.types.some(t => SICK_NO[s].includes(t))) return; }
    if (s === 6) { if (!bcf && r() < c) bcf = 2 + Math.floor(r() * 4); return; }
    if (bs || block && s < 3 || r() >= c * (s < 4 ? Math.max(0.25, 0.6 ** btr) : 1)) return;
    bs = s; ba = 0; if (s < 4) { const fade = s === 3 ? [3, 2, 1] : [2, 1]; bc = fade[Math.min(btr, fade.length - 1)]; btr++; if (s === 1) bn = 1 + Math.floor(r() * bc); }
  };
  const harm = (i, s, c) => {
    if (s === 7) { s = [4, 3, 2][Math.floor(r() * 3)]; if (!canSick(team[i].p, s)) return; }
    if (s === 6) { if (!cf[i] && r() < c) cf[i] = 2 + Math.floor(r() * 4); return; }
    if (st[i] || r() >= c * (s < 4 ? Math.max(0.25, 0.6 ** tr[i]) : 1)) return; st[i] = s; age[i] = 0; nn[i] = s === 1 ? 1 + Math.floor(r() * 3) : 0; if (s < 4) tr[i]++;
  };
  const wake = () => { bs = 0; block = 3; }, modB = ph => (bs === (ph ? 4 : 5) ? 0.75 : 1), modA = (i, ph) => (st[i] === (ph ? 4 : 5) ? 0.75 : 1), softB = ph => bs === (ph ? 1 : 2) ? 1 / 0.75 : 1, softA = (i, ph) => st[i] === (ph ? 1 : 2) ? 1 / 0.75 : 1;
  const moodyB = z.hit.some(x => x[6]), va = (i, x) => x.vary ? varyOf(x.vary, hp[i] / A[i].hp, B / MAX, st[i], bs) : 1, vb = (i, x) => x.vary ? varyOf(x.vary, B / MAX, hp[i] / A[i].hp, bs, st[i]) : 1;
  const strike = (i, h, f) => { hp[i] -= roll(h, modB(h.ph) * softA(i, h.ph) * vb(i, h), f); if (hp[i] <= 0) { hp[i] = 0; alive--; } };
  const back = () => { // 还手
    if (bs === 1 || bs === 2 || bs === 3 && r() < 0.2) return; rage += 6 / Math.max(1, alive);
    if (rage < BOSS_RAGE - 1e-9) { const i = live(), h = A[i].back; if (!h) return; if (!bmiss && r() > h.ac) { bmiss = 1; return; } bmiss = 0; strike(i, h, PW * 0.3); return; }
    rage = 0; let no = z.burst;
    if (no < 0) { let top = -1; for (let k = 0; k < z.hit.length; k++) { let sum = 0; for (let i = 0; i < T; i++) if (hp[i] > 0) { const x = A[i].inc[k]; if (x.k) sum += moodyB || bs >= 4 || st[i] === 1 || st[i] === 2 ? (x.base * modB(x.ph) * softA(i, x.ph) * vb(i, x) + 2) * x.k * x.ac : x.s; } if (sum > top) { top = sum; no = k; } } }
    for (let i = 0; i < T; i++) if (hp[i] > 0) { let h = no < 0 ? A[i].worst : A[i].inc[no]; if (!h.k) { if (z.burst < 0) { bmiss = !bmiss && r() > h.ac ? 1 : 0; continue; } h = A[i].worst; if (!h) continue; } if (!bmiss && r() > h.ac) { bmiss = 1; continue; } bmiss = 0; strike(i, h, PW); }
  };
  // 首领前的 4 场野生：一次上一只，派最合适的；掉的血和中的异常都带进首领战
  const trail = z.path.length ? trailOf(z) : null, rows = trail && team.map(m => rowOf(trail, m));
  const duelWild = () => {
    let k = r() * trail.sum, g = 0; while (g < z.path.length - 1 && (k -= z.path[g][0]) > 0) g++;
    const j = trail.at[g][Math.floor(r() * 7)], J = trail.pool.length + j; let b = trail.units[j][0], fs = 0, fn = 0, fa = 0, fm = 0, on = -1, w = null, t = 0;
    while (b > 0 && alive && t++ < 200) {
      if (on < 0 || hp[on] <= 0) { on = -1; for (let i = 0; i < T; i++) if (hp[i] > 0 && (on < 0 || rows[i].VAL[j] > rows[on].VAL[j])) on = i; w = rows[on]; cf[on] = miss[on] = tr[on] = 0; }
      const first = w.me[1] * (st[on] === 3 ? 0.25 : 1) + r() * 0.5 >= trail.units[j][1] * (fs === 3 ? 0.25 : 1) + r() * 0.5;
      for (const mine of first ? [1, 0] : [0, 1]) if (b > 0 && hp[on] > 0) {
        const i = on; steps++;
        if (mine) {
          const s = st[i]; let skip = false;
          if (s === 1) { if (age[i] < nn[i]) { age[i]++; skip = true; } else st[i] = 0; } else if (s === 2) { if (r() >= 0.2) skip = true; else st[i] = 0; } else if (s === 3) { age[i]++; if (r() < 0.25) skip = true; }
          if (!skip) {
            const c = w.CAST[j] && !fs && w.CAST[j].find(x => x[0] !== 6), sure = w.LO[j] >= b;
            if (!sure && c && r() < 0.3) { if (r() < c[1]) { fs = c[0]; fa = 0; fn = fs === 1 ? 1 + Math.floor(r() * 3) : 0; } }
            else if (!miss[i] && r() > w.AC[j]) miss[i] = 1;
            else { miss[i] = 0; b -= Math.max(1, Math.floor(w.D[j] * (r() < 1 / 24 ? 1.5 : 1) * (0.85 + 0.15 * r()) * (st[i] === (w.PH[j] ? 4 : 5) ? 0.75 : 1))); }
          }
          if (st[i] >= 4) { hp[i] -= Math.max(1, Math.floor(A[i].hp / 8)); if (++age[i] >= 5) st[i] = 0; } else if (st[i] === 3 && age[i] >= 3) st[i] = 0;
          if (hp[i] <= 0) { hp[i] = 0; alive--; }
        } else {
          let skip = false;
          if (fs === 1) { if (fa++ < fn) skip = true; else fs = 0; } else if (fs === 2) { if (r() >= 0.2) skip = true; else fs = 0; } else if (fs === 3) { if (r() < 0.25) skip = true; if (++fa >= 3) fs = 0; }
          if (!skip) {
            const c = w.CAST[J] && !st[i] && w.CAST[J].find(x => x[0] !== 6);
            if (w.LO[J] < hp[i] && c && r() < 0.3) harm(i, c[0], c[1]);
            else if (!fm && r() > w.AC[J]) fm = 1;
            else { fm = 0; hp[i] -= Math.max(1, Math.round(Math.max(1, Math.floor(w.D[J] * (r() < 1 / 24 ? 1.5 : 1) * (0.85 + 0.15 * r()) * (fs === (w.PH[J] ? 4 : 5) ? 0.75 : 1))) * WILD_HIT)); if (hp[i] <= 0) { hp[i] = 0; alive--; } else if (w.FX[J]) harm(i, w.FX[J], w.FP[J]); }
          }
          if (fs >= 4) { b -= Math.max(1, Math.floor(trail.units[j][0] / 8)); if (++fa >= 5) fs = 0; }
        }
      }
    }
    for (let i = 0; i < T; i++) cf[i] = miss[i] = tr[i] = 0;
  };
  for (let q = 0; q < n; q++) {
    r = rng(q * 7919 + 17); B = MAX; bs = bn = ba = bc = bcf = btr = block = bmiss = rage = 0; alive = T; steps = 1; let turn = 0;
    for (let i = 0; i < T; i++) { hp[i] = A[i].hp; st[i] = nn[i] = age[i] = cf[i] = tr[i] = miss[i] = 0; }
    if (trail) for (let e = 0; e < 4 && alive; e++) duelWild();
    while (B > 0 && alive && turn++ < 201) {
      let c = 0; for (let e = 0; e <= T; e++) { if (e < T && hp[e] <= 0) continue; const v = (e < T ? A[e].spe * (st[e] === 3 ? 0.25 : 1) : SPE * (bs === 3 ? 0.25 : 1)) + r() * 0.5; let k = c++; while (k > 0 && key2[k - 1] < v) { key2[k] = key2[k - 1]; order[k] = order[k - 1]; k--; } key2[k] = v; order[k] = e; }
      for (let k = 0; k < c && B > 0 && alive; k++) {
        const u = order[k];
        if (u < T) {
          if (hp[u] <= 0) continue; steps++; let skip = false, dealt = false; const me = A[u], s = st[u];
          if (s === 1) { if (age[u] < nn[u]) { age[u]++; skip = true; } else st[u] = 0; } else if (s === 2) { if (r() >= 0.2) skip = true; else st[u] = 0; } else if (s === 3) { age[u]++; if (r() < 0.25) skip = true; }
          if (!skip && cf[u] && --cf[u] > 0 && r() < 0.33) { hp[u] -= me.self; skip = true; }
          if (!skip) {
            let h = me.main; if (st[u] || bs || me.moody) { let top = 0; for (const x of me.out) { const v = (x.base * modA(u, x.ph) * softB(x.ph) * va(u, x) + 2) * x.k * x.ac; if (v > top) { top = v; h = x; } } }
            const spell = me.casts.length ? me.casts.find(x => x[0] === 6 ? !bcf : !bs && !(block && x[0] < 3)) : null;
            if (spell && r() < 0.3) hex(spell[0], spell[1]);
            else if (!miss[u] && r() > h.ac) miss[u] = 1;
            else { miss[u] = 0; B -= roll(h, modA(u, h.ph) * softB(h.ph) * va(u, h), 1); dealt = true; if (B > 0) { if (bs === 2 && h.t === 9) wake(); if (h.fx) { const f = SICK[h.fx[0]]; if (f === 7 || !z.types.some(t => SICK_NO[f].includes(t))) hex(f, h.fx[1]); } } }
          }
          if (hp[u] > 0 && B > 0) { if (st[u] >= 4) { hp[u] -= Math.max(1, Math.floor(me.hp / 8)); if (++age[u] >= 5) st[u] = 0; } else if (st[u] === 3 && age[u] >= 3) st[u] = 0; }
          if (hp[u] <= 0) { hp[u] = 0; alive--; }
          if (dealt && B > 0 && alive) back();
        } else {
          steps++; let skip = false;
          if (bs === 1 || bs === 2) { if (ba < Math.min(2, bc) && (bs === 1 ? ba < bn : r() >= 0.2)) { ba++; skip = true; } else wake(); } else if (bs === 3) { ba++; if (r() < 0.25) skip = true; }
          if (!skip && bcf && --bcf > 0 && r() < 0.33) { B -= SELF; skip = true; }
          if (!skip) {
            const i = live(), me = A[i], spell = me.hexes.length ? me.hexes.find(x => x[0] === 6 ? !cf[i] : !st[i]) : null; let h = me.worst;
            if (h && (bs || st[i] || moodyB)) { let top = 0; for (const x of me.inc) if (x.k) { const v = (x.base * modB(x.ph) * softA(i, x.ph) * vb(i, x) + 2) * x.k * x.ac; if (v > top) { top = v; h = x; } } }
            let kill = null; for (const x of me.inc) if (x.k && Math.round(Math.max(1, Math.floor((x.base * modB(x.ph) * softA(i, x.ph) * vb(i, x) + 2) * x.k * 0.85)) * NORMAL) >= hp[i] && (!kill || x.ac > kill.ac || x.ac === kill.ac && x.pw > kill.pw)) kill = x; // 打得死就挑最稳的一招
            if (kill) h = kill; else if (spell && r() < 0.3) { harm(i, spell[0], spell[1]); h = null; }
            if (h) { if (!bmiss && r() > h.ac) bmiss = 1; else { bmiss = 0; strike(i, h, NORMAL); if (hp[i] > 0) { if (st[i] === 2 && h.t === 9) st[i] = 0; if (h.fx) harm(i, h.fx, h.fp); } } }
          }
          if (bs >= 4) { B -= Math.max(1, Math.floor(MAX / 60)); if (++ba >= 4) bs = 0; } else if (bs === 3 && ba >= bc) bs = 0;
        }
      }
      if (block) block--;
    }
    if (B <= 0) wins++; else left += B / MAX; up += alive; stepSum += steps;
  }
  const v = { win: wins / n, steps: stepSum / n, left: wins < n ? left / (n - wins) : 0, alive: up / n, aura, max: MAX }; if (z.memo.size > 3e4) z.memo.clear(); z.memo.set(key, v); return v;
}
// 平均打多久抓到（毫秒，按一直开着打）。每赢一次投一个球；同一只扔空 250 次以后，每次多 0.1%
const huntOdds = (z, tries = 0, buff = 1) => Math.min(0.6, ((z.roam ? ROAM_P : LEGEND_P) + (z.roam ? 0 : Math.max(0, tries - 249) * 0.001)) * buff);
function huntBalls(z, tries = 0, buff = 1) { let left = 1, sum = 0; for (let k = 0; k < 3000 && left > 1e-4; k++) { sum += left; left *= 1 - huntOdds(z, tries + k, buff); } return sum; }
const huntMs = (z, r, tries, buff) => r.win < 0.005 ? Infinity : huntBalls(z, tries, buff) * (r.steps + 1) / r.win * STEP_MS;
// 从能用的里面挑六只。先按“打它多疼 × 能站多久”排，再一只一只换着模拟；赢面越大、一轮越短越好
const huntOk = (t, m) => !t.some(x => x.p.family === m.p.family) && !(m.p.mg && t.some(x => x.p.mg));
function* huntSteps(z, pool, wide = true) {
  const worth = m => { const v = versusBoss(z, m), w = v.worst ? v.worst.s * z.pw : 1; return v.main.s * Math.sqrt(v.hp / w) / (m.shiny ? 1 : Math.max(1, m.p.rank ? 1.15 ** (m.p.rank * 0.25) : 1)); };
  const list = pool.map(m => ({ m, v: worth(m) })).sort((a, b) => b.v - a.v).map(x => x.m), n = wide ? 80 : 40;
  const score = t => { const r = bossRate(t, z, n); return r.win > 0.04 ? 1 + r.win / (r.steps + 1) * 100 : r.win + 0.5 * (1 - r.left); };
  let team = []; for (const m of list) if (team.length < 6 && huntOk(team, m)) team.push(m);
  if (!team.length) return null;
  let top = score(team); const near = list.slice(0, wide ? 26 : 12);
  for (let pass = 0; pass < (wide ? 3 : 1); pass++) {
    let moved = false;
    for (let i = team.length - 1; i >= 0; i--) {
      let best = null; const rest = team.filter((_, k) => k !== i);
      for (const m of near) if (!team.includes(m) && huntOk(rest, m)) { const t = rest.concat(m), s = score(t); if (s > top * 1.01 + 0.002) { top = s; best = t; } yield; }
      if (best) { team = best; moved = true; }
    }
    if (!moved) break;
  }
  return { team, r: bossRate(team, z, wide ? 1000 : 300) };
}

// ---------- 每日异色团体战 ----------
// 自己出 2 只，另外 4 只是帮手。每赢一次投一个球，1% 抓到；同一天扔到第 150 个必中，隔天从头数
const RAID_CATCH = 0.01, RAID_PITY = 150, raidMemo = new Map(), raidTxt = new Map(RAID_TXT.split(" ").map(x => x.split(":")).map(([a, b]) => [+a, b]));
function raidZone(id) {
  let z = raidMemo.get(id); if (z) return z; const p = byId.get(id), txt = raidTxt.get(id); if (!p || txt === undefined || id === 132) return null; // 百变怪会变成对手的样子，算不了
  const C = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz", all = (txt.match(/../g) || []).map(m => RAID_HIT[C.indexOf(m[0]) * 62 + C.indexOf(m[1])]), t = p.types.find(t => RAID_SKY[t]), w = t === undefined ? {} : { ...SKY_W[RAID_SKY[t]] };
  if (t !== undefined) for (const x of p.types) w[x] = (w[x] || 1) * 1.2; const q = 500 / p.bst, adj = RAID_ADJ[id] ?? 1;
  z = { id, base: id, p, name: p.name, raid: true, k: 1.1, types: p.types, stats: p.stats, lv: 100, w, hp: 3.3 * q ** 1.8 * adj, pw: 0.7 * q * adj, burst: -1, path: [], hit: all.filter(m => m[2]), cast: all.filter(m => !m[2]).map(m => [m[4], m[5], m[0]]), memo: new Map() };
  raidMemo.set(id, z); return z;
}
const raidBalls = tried => { const n = Math.max(1, RAID_PITY - tried); return (1 - (1 - RAID_CATCH) ** n) / RAID_CATCH; };
const raidMs = (r, tried) => r.win < 0.005 ? Infinity : raidBalls(tried) * (r.steps + 1) / r.win * STEP_MS;
// 从能用的里面挑两只：先按单只的本事排，前 14 只两两试，再把最好的几对打仔细
function* raidSteps(z, pool, helpers) {
  const worth = m => { const v = versusBoss(z, m); return v.main.s * Math.sqrt(v.hp / (v.worst ? v.worst.s * z.pw : 1)) / (m.shiny ? 1 : 1.15 ** ((m.p.rank || 0) / 6)); };
  const list = pool.map(m => ({ m, v: worth(m) })).sort((a, b) => b.v - a.v).map(x => x.m).slice(0, 14), out = [], score = r => r.win > 0.04 ? 1 + r.win / (r.steps + 1) * 100 : r.win + 0.5 * (1 - r.left);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (huntOk([list[i]], list[j]) && !(list[i].p.legend && list[j].p.legend)) { const t = [list[i], list[j]]; out.push({ t, s: score(bossRate([...t, ...helpers], z, 60)) }); yield; }
  if (!out.length) { if (!list.length) return null; out.push({ t: [list[0]], s: 0 }); }
  out.sort((a, b) => b.s - a.s); let best = null; for (const x of out.slice(0, 8)) { const s = score(bossRate([...x.t, ...helpers], z, 400)); if (!best || s > best.s) best = { t: x.t, s }; yield; }
  return { team: best.t, r: bossRate([...best.t, ...helpers], z, 1000) };
}

// ---------- 能不能去 ----------
const MYTH = new Set([151, 251, 385, 386, 489, 490, 491, 492, 493, 494, 647, 648, 649, 719, 720, 721]), REG_DEX = { 关都: [1, 151], 城都: [152, 251], 丰缘: [252, 386], 神奥: [387, 493], 合众: [494, 649], 卡洛斯: [650, 721] };
const BADGE = { 关都: "Maître", 城都: "Maître Johto", 丰缘: "Maître Hoenn", 神奥: "Maître Sinnoh", 合众: "Maître Unys", 卡洛斯: "Maître Kalos" };
const HUNT_ITEMS = { "adamant-orb": ["金刚宝珠", "集齐由克希、艾姆利多、亚克诺姆后，在神奥天冠山刷，5% 掉"], "lustrous-orb": ["白玉宝珠", "集齐由克希、艾姆利多、亚克诺姆后，在神奥天冠山刷，5% 掉"], "griseous-orb": ["白金宝珠", "打赢精英 I 的骑拉帝纳必得"], "light-stone": ["光明石", "打通合众联盟后，在合众古代城刷，5% 掉"], "dark-stone": ["黑暗石", "打通合众联盟后，在合众古代城刷，5% 掉"], "reveal-glass": ["现形镜", "有了土地云以后，在合众 14 号道路刷，10% 掉"], auroraticket: ["诞生之岛船票", "对战塔商店换，要先爬到 40 层，1,000 点"], "prison-bottle": ["惩戒之壶", "打赢精英 I 的胡帕必得"], gracidea: ["葛拉西蒂亚花", "有了谢米以后，白天去神奥花苑花田拿"], "zygarde-cell": ["基格尔德细胞", "有了哲尔尼亚斯和伊裴尔塔尔以后，在卡洛斯到处刷，5% 掉一个"], "burn-drive": ["火焰卡带", "打赢精英 I 的盖诺赛克特必得"], "douse-drive": ["水流卡带", "打赢精英 II 的盖诺赛克特必得"], "shock-drive": ["闪电卡带", "打赢精英 III 的盖诺赛克特必得"], "chill-drive": ["冰冻卡带", "打赢精英 IV 的盖诺赛克特必得"] };
const DOORS = { regirock: "队里带一只格斗系，去沙漠遗迹", regice: "在小岛横穴的谜题前等一会儿", registeel: "队里带一只飞行系，去古代墓穴", regigigas: "队里带雷吉洛克、雷吉艾斯、雷吉斯奇鲁，去雪峰神殿", keldeo: "队里带勾帕路翁、代拉基翁、毕力吉翁，去雪花湿地", landorus: "队里带龙卷云、雷电云，去丰饶之祠" };
// 每个条件做到多少：t 写给人看的话，have/need 进度，miss 还缺谁，how 怎么弄
function huntNeeds(z, h) {
  const seen = new Set(h.dex), own = new Set(h.own), [lo, hi] = REG_DEX[z.reg], names = ids => ids.map(i => byId.get(i)?.name || zoneOf(i)?.name || i), set = (t, ids, ok, how) => { const miss = ids.filter(i => !ok.has(i)); return { t, have: ids.length - miss.length, need: ids.length, miss, how }; };
  const league = r => ({ t: `打通${r}联盟`, have: +h.badges.includes(BADGE[r]), need: 1 });
  if (z.roam) return [league(z.reg)];
  return z.need.map(([k, a, b, c]) => {
    if (k === "league") return league(a);
    if (k === "owns") return set(`有${names(a).join("、")}`, a, own);
    if (k === "type") { const plain = a.length === 1 && b === lo && c === hi, ids = DEX.filter(p => p.id >= b && p.id <= c && p.id !== z.base && p.types.some(t => a.includes(t)) && (plain ? !p.legend : !MYTH.has(p.id) && !(p.legend && p.id >= lo))).map(p => p.id); return set(`图鉴里登记齐 ${b}–${c} 号的${a.map(t => TYPES[t]).join("系和")}系`, ids, seen); }
    if (k === "dex") return set(`${z.reg}图鉴集齐（不算幻之宝可梦）`, DEX.filter(p => p.id >= a && p.id <= b && !MYTH.has(p.id)).map(p => p.id), seen);
    if (k === "count") { const n = DEX.filter(p => p.id >= a && p.id <= b && !p.legend && seen.has(p.id)).length; return { t: `${z.reg}图鉴登记 ${c} 种`, have: Math.min(n, c), need: c }; }
    if (k === "tally") return { t: `在${z.reg}打赢 ${b} 个训练家`, have: Math.min(h.tally[a] || 0, b), need: b };
    if (k === "ko") return { t: `一共打倒 ${a} 只宝可梦`, have: Math.min(h.ko, a), need: a };
    if (k === "eggs") return { t: `打通卡洛斯联盟后孵 ${a} 个蛋`, have: Math.min(h.eggs, a), need: a };
    if (k === "elite") return { t: `打赢精英 I 的${byId.get(a).name}`, have: +(h.elite[a] >= 1), need: 1 };
    if (k === "door") return { key: a, t: "解开谜题", have: +h.doors.includes(a), need: 1, how: DOORS[a] };
    const n = b || 1, [name, how] = HUNT_ITEMS[a]; return { key: a, t: n > 1 ? `${name} ${n} 个` : name, have: Math.min(h.keys[a] || 0, n), need: n, how };
  });
}
// 什么时候开门。晚上是电脑时间 20:00–8:00；月相 8 天一轮（按巴黎日期，早上 8 点前算前一天）
const WHEN_TXT = { D: "白天开（8:00–20:00）", N: "晚上开（20:00–8:00）", F: "满月的晚上开", W: "新月的晚上开" };
const moonAt = t => { const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(t - 8 * 36e5).split("-").map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 864e5) % 8; };
function zoneOpen(z, t = Date.now()) { const h = new Date(t).getHours(), night = h >= 20 || h < 8, m = moonAt(t); return !z.when || (z.when === "D" ? !night : night && (z.when === "N" || (z.when === "F" ? m < 2 : m === 4 || m === 5))); }
function zoneNext(z, t = Date.now()) { const d = new Date(t); d.setMinutes(0, 0, 0); for (let k = 0; k < 24 * 9; k++) { d.setTime(d.getTime() + 36e5); if (zoneOpen(z, d.getTime())) return d.getTime(); } return 0; }
