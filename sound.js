// 到点响两声“叮咚”，自己合成的，不用音频文件
chrome.runtime.onMessage.addListener(m => { if (m?.to === "sound") ding(); }); // 别写成 async：会抢着替后台回话
async function ding() {
  const a = new AudioContext(); if (a.state === "suspended") await a.resume();
  [[880, 0], [660, 0.22], [880, 0.7], [660, 0.92]].forEach(([f, t]) => {
    const o = a.createOscillator(), g = a.createGain(), s = a.currentTime + 0.05 + t; o.frequency.value = f; o.connect(g).connect(a.destination);
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.35, s + 0.02); g.gain.exponentialRampToValueAtTime(0.001, s + 0.5); o.start(s); o.stop(s + 0.55);
  });
  setTimeout(() => a.close(), 2500);
}
