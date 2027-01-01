# 游戏 v0.6.40 改过的数值：把攻略站的规则（v0.6.401 起的都行，升级招式也取自它）改成插件要的样子，再重做 game.js 里的招式表、data.js 里的能力值。
# 用法：python3 tools/rules-0640.py 攻略站的 docs 目录 输出目录 ；之后 build-hunt.py、build-raid.py 用输出目录
import json,re,sys,os,shutil
D,O=sys.argv[1:3];V='/.vitepress/data/';os.makedirs(O+V,exist_ok=True);os.makedirs(O+'/reference',exist_ok=True)
r=json.load(open(D+V+'win-rules.json'));m=json.load(open(D+V+'win-targets.json'))
old=json.loads(json.dumps(r))
# 威力跟着血量、异常状态变的招式。vary：h 自己的血越多越疼 c 对手的血越多越疼 l 自己的血越少越疼 x 对手有异常翻倍 v 对手中毒翻倍 a 自己灼伤中毒麻痹翻倍 b 对手半血以下翻倍
VARY={'eruption':'h','water-spout':'h','crush-grip':'c','flail':'l','reversal':'l','hex':'x','venoshock':'v','facade':'a','brine':'b'}
acc=lambda p:next(x['accuracy'] for x in old['moves'].values() if x['power']==p and x.get('cat')!='status' and x['accuracy']<1)
for k,v in VARY.items():r['moves'][k]['vary']=v
r['moves']['crush-grip'].update(power=120,accuracy=acc(120));r['moves']['heat-crash'].update(power=80,accuracy=acc(80));r['moves']['geomancy'].update(power=130,accuracy=acc(130),cat='spec')
BASE={184:dict(atk=90),660:dict(atk=95),308:dict(atk=100),289:dict(atk=100,spa=60,spe=60)}
for i,b in BASE.items():r['stats'][str(i)]['base'].update(b)
Z='''145 6.156 .352|144 11.336 .272|146 10.343 .293|150 4.607 .349|151 4.593 .509|250 13.467 .305|249 4.569 .463|251 6.576 .533|377 6.637 .6|378 8.008 .517|379 4.915 .771|383 6.703 .4|382 5.289 .397|385 5.999 .54|386 14.206 .556|38601 38.958 .37|38602 4.731 1.091|38603 8.961 .748|480 4.325 1.04|482 9.154 .512|483 4.989 .244|484 4.439 .218|487 4.08 .374|48701 4.633 .319|485 8.452 .405|486 6.579 .271|643 6.188 .229|644 4.543 .369|646 5.181 .432|64601 4.915 .357|64602 6.979 .19|638 10.071 .366|639 8.814 .409|640 14.803 .698|649 17.382 .436|64901 17.388 .247|64902 20.978 .369|64903 20.95 .361|64904 21.541 .374|494 5.981 .53|648 6.22 .4|64801 6.625 .705|647 7.125 .643|645 16.905 .205|64101 8.255 .543|64201 9.704 .339|64501 16.535 .175|716 4.867 .577|717 5.542 .443|718 10.159 .531|719 9.138 .853|720 17.439 .619|72001 12.911 .264|721 5.476 .509|488 3.261 .908|491 7.865 .848|492 5.921 1.583|49201 10.261 .738|384 8.828 .277'''
Z={int(a):(float(b),float(c)) for a,b,c in (x.split() for x in Z.split('|'))};seen=set()
for z in m['zones']:
    a=(z['hp'],z['power']);z['hp'],z['power']=Z[z['id']];seen.add(z['id'])
    if z['id']==716:z['burst']='geomancy'
print('没用到的',sorted(set(Z)-seen))
r['version']=m['version']='0.6.40'
json.dump(r,open(O+V+'win-rules.json','w'),ensure_ascii=False);json.dump(m,open(O+V+'win-targets.json','w'),ensure_ascii=False)
shutil.copy(D+V+'elite-wild.json',O+V);shutil.copy(D+'/reference/legendary-obtaining.md',O+'/reference/')
# ---- game.js 的招式表 ----
TY=['normal','fighting','flying','poison','ground','rock','bug','ghost','steel','fire','water','grass','electric','psychic','ice','dragon','dark','fairy'];FX={'sleep':'s','freeze':'f','paralysis':'z','burn':'b','poison':'p','confusion':'c','tri':'t'}
C="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";enc=lambda n:C[n//3844]+C[n//62%62]+C[n%62]
def build(r,ids):
    mv=[]
    def idx(k):
        x=r['moves'][k];fx=f"{FX[x['effect']]}{round(x['chance']*100)}" if x.get('effect') in FX else '';e=f"{C[TY.index(x['type'])]}{1 if x['cat']=='phys' else 0},{round(x['power'],1):g},{round(x['accuracy']*1000)}"+(f",{fx}" if fx or x.get('vary') else '')+(f",{x['vary']}" if x.get('vary') else '')
        if e not in mv:mv.append(e)
        return mv.index(e)
    def one(i):
        L=[(l,k,r['moves'][k]) for l,k in r['stats'][str(i)]['learn'] if k in r['moves'] and not r['moves'][k].get('blacklisted') and l<=100]
        P=[x for x in L if x[2]['power']>0];S=[x for x in L if not x[2]['power'] and x[2].get('effect') in FX];keep=[]
        for n,x in enumerate(P):
            a=x[2]
            if a.get('vary') or not any(j!=n and not y[2].get('vary') and y[2]['type']==a['type'] and y[2]['cat']==a['cat'] and y[0]<=x[0] and y[2]['power']>=a['power'] and y[2]['accuracy']>=a['accuracy']-1e-9 and (y[0]<x[0] or y[2]['power']>a['power'] or y[2]['accuracy']>a['accuracy'] or j<n) for j,y in enumerate(P)):keep.append(x)
        return ''.join(enc(idx(k)*101+l) for l,k,_ in keep+S)
    return [one(i) for i in ids],mv
s=open('game.js',encoding='utf8').read();foes=json.loads(re.search(r'^const MEGA_FOES=(\[.*?\]);',s,re.M)[1]);ids=list(range(1,722))+[x[0] for x in foes]
grab=lambda k:re.search(rf'^const {k}="(.*?)";',s,re.M)[1].split(' ')
dec=lambda t,mv:sorted((mv[n//101],n%101) for n in (C.index(t[k])*3844+C.index(t[k+1])*62+C.index(t[k+2]) for k in range(0,len(t),3)))
if ',h' not in ' '.join(grab('MOVE_LIST')): # 先用旧规则重做一遍，要和现在的完全一样，才换新的
    a,b=build(old,ids);bad=[i for i,x,y in zip(ids,a,grab('MOVE_TXT')) if dec(x,b)!=dec(y,grab('MOVE_LIST'))];print('旧规则重做，不一样的',len(bad),bad[:10])
txt,mv=build(r,ids);print(len(txt),len(mv))
s=re.sub(r'^const MOVE_LIST=".*?";',lambda _:'const MOVE_LIST="'+' '.join(mv)+'";',s,flags=re.M);s=re.sub(r'^const MOVE_TXT=".*?";',lambda _:'const MOVE_TXT="'+' '.join(txt)+'";',s,flags=re.M);open('game.js','w',encoding='utf8').write(s)
d=open('data.js',encoding='utf8').read();K=['hp','atk','def','spa','spd','spe']
for i,b in BASE.items():
    new=[r['stats'][str(i)]['base'][k] for k in K];d,n=re.subn(rf'(\[{i},"[^"]+","[^"]+","[^"]+",\[[\d,]+\],)\[[\d,]+\]',lambda a:a[1]+json.dumps(new,separators=(',',':')),d);assert n==1,i
open('data.js','w',encoding='utf8').write(d)
