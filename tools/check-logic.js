// 算法自检：随机队伍看胜率、分数、花钱方案合不合常理。运行 node tools/check-logic.js
const fs=require("fs");process.chdir(require("path").join(__dirname,".."));new Function("LONGSRC",["data.js","game.js","long.js","where.js","logic.js"].map(f=>fs.readFileSync(f,"utf8")).join("\n").replace(/if \(typeof module[^\n]*/,"")+`
let s=12345;const R=()=>(s=(s*1103515245+12345)%2147483648)/2147483648,pick=a=>a[Math.floor(R()*a.length)];const out={};const ck=(n,ok,gap,info)=>{const o=out[n]??={n:0,bad:0,max:0,ex:""};o.n++;if(!ok)o.bad++;if(gap>o.max){o.max=gap;o.ex=info}};
const REG=["关都","城都","丰缘","神奥","合众","卡洛斯"];
const mk=(l,lo=.8)=>{const max=capOf(l),t=[];while(t.length<6){const p=pick(DEX);if(p.legend||p.minLv>max||t.some(m=>m.p.family===p.family))continue;t.push({p,src:p,lv:Math.max(p.minLv||1,Math.round(max*(lo+R()*(1-lo))))})}return t};
for(let k=0;k<700;k++){const l=pick(LEADERS),f=foesOf(l),cap=capOf(l),t=mk(l),a=winRate(t,f),nm=l[0]+l[1]+" "+t.map(m=>m.p.name+m.lv).join(" ");
 const mix=[...t].sort(()=>R()-.5);ck("换站位胜率不变",winRate(mix,f)===a,Math.abs(winRate(mix,f)-a),nm);
 const up=winRate(t.map(m=>({...m,lv:Math.min(100,m.lv+1)})),f);ck("全队升 1 级胜率不降（允许 2%）",up>=a-2,a-up,nm);
 const i=Math.floor(R()*6),one=winRate(t.map((m,j)=>j===i?{...m,lv:Math.min(100,m.lv+3)}:m),f);ck("一只升 3 级胜率不降（允许 5%）",one>=a-5,a-one,nm+" 第"+(i+1));
 const five=winRate(t.slice(0,5),f);ck("多带一只胜率不降（允许 5%）",a>=five-5,five-a,nm);
 const fu=winRate(t.map(m=>atFull(m.p,m.lv,cap)),f);ck("练满胜率不低于现在（允许 3%）",fu>=a-3,a-fu,nm);
 ck("模拟 400 场和 6000 场差（允许 5%）",Math.abs(winRate(t,f,6000)-a)<=5,Math.abs(winRate(t,f,6000)-a),nm);
 const p=t[0].p,s0=memberScore({p,lv:t[0].lv},f).score,s1=memberScore({p,lv:Math.min(100,t[0].lv+5)},f).score;ck("本章分升级不降",s1>=s0,s0-s1,nm);
 ck("本章分在 0–100",s0>=0&&s0<=100,0,"")}
for(const p of DEX){const v=LONG[p.id][0];ck("长期分在 0–100",v>=0&&v<=100,0,"");for(const q of p.next)ck("进化前的长期分不低于进化后（能走的路更多）",v>=LONG[q.id][0]-1,LONG[q.id][0]-v,p.name+LONG[p.id][0]+"→"+q.name+LONG[q.id][0])}
for(let k=0;k<45;k++){const l=pick(LEADERS.filter(l=>capOf(l)>25)),f=foesOf(l),cap=capOf(l),t=mk(l,.75).map(m=>({src:m.p,lv:m.lv,xp:Math.floor(R()*100)}));let last=null,ls=0;const b=Math.floor(R()*9),nm=l[0]+l[1]+" "+t.map(m=>m.src.name+m.lv).join(" ");
 const base=winRate(t.map(m=>({p:m.src,lv:m.lv})),f);
 for(const money of [0,40000,150000,600000,3000000]){const r=boostPlan([],f,cap,{items:{"exp-candy-s":10,[RARE]:2},money,badges:b,regions:REG,max:true,ahead:[]},{current:t});if(last!==null)ck("钱更多方案不变差（允许 3%）",r.rate>=last-3,last-r.rate,nm+" 金币"+money);if(!last&&last!==0)ck("喂完不比现在差（允许 3%）",r.rate>=base-3,base-r.rate,nm);last=r.rate}
 const a=boostPlan([],f,cap,{items:{},money:200000,badges:b,regions:REG,max:true,ahead:[]},{current:t}),c=boostPlan([],f,cap,{items:{[RARE]:3},money:200000,badges:b,regions:REG,max:true,ahead:[]},{current:t});ck("多给神奇糖果不变差（允许 3%）",c.rate>=a.rate-3,a.rate-c.rate,nm)}
for(const n in out)console.log(out[n].bad>out[n].n*.005?"✗":"✓",n,(out[n].n-out[n].bad)+"/"+out[n].n,out[n].max>0?"最大差 "+out[n].max+(out[n].bad?"  例："+out[n].ex:""):"");
`)();
