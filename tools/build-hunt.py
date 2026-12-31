# 生成 hunt.js：神兽区域的强度、场地、解锁条件和首领招式。用法：python3 tools/build-hunt.py 攻略站的 docs 目录
import json,re,sys
D=sys.argv[1];r=json.load(open(D+'/.vitepress/data/win-rules.json'));m=json.load(open(D+'/.vitepress/data/win-targets.json'));wild=json.load(open(D+'/.vitepress/data/elite-wild.json'))
TY=['normal','fighting','flying','poison','ground','rock','bug','ghost','steel','fire','water','grass','electric','psychic','ice','dragon','dark','fairy'];T=TY.index
FX={'sleep':'s','freeze':'f','paralysis':'z','burn':'b','poison':'p','confusion':'c','tri':'t'};REG=dict(kanto='关都',johto='城都',hoenn='丰缘',sinnoh='神奥',unova='合众',kalos='卡洛斯')
md=open(D+'/reference/legendary-obtaining.md',encoding='utf8').read();place={}
for a in re.finditer(r'^\| \d+ \| [^|]+ \| ([^|]+) \| ([^|(]+(?:（[^）]*）)?) \(#(\d+)\)',md,re.M):place[int(a[3])]=(a[1].strip(),a[2].strip())
ty=lambda *a:[T(x) for x in a]
# 解锁条件，照游戏：type/types 集齐某系，dex 集齐地区图鉴，league 打通联盟，owns 拥有谁，item 道具，count 地区图鉴几种，tally 本地区打赢几个训练家，stat 累计打倒几只，eggs 孵蛋，door 谜题，elite 打赢精英
C={145:[['type',ty('electric'),1,151]],144:[['type',ty('ice'),1,151]],146:[['type',ty('fire'),1,151]],150:[['league','关都']],151:[['dex',1,151]],250:[['owns',[243,244,245]]],249:[['owns',[144,145,146]]],251:[['dex',152,251]],
377:[['door','regirock']],378:[['door','regice']],379:[['door','registeel']],383:[['type',ty('ground','fire'),1,386]],382:[['type',ty('water','ice'),1,386]],385:[['dex',252,386]],386:[['item','auroraticket']],
480:[['count',387,493,75]],482:[['tally','sinnoh',1000]],483:[['owns',[480,481,482]],['item','adamant-orb']],484:[['owns',[480,481,482]],['item','lustrous-orb']],487:[['owns',[483,484]]],48701:[['owns',[487]],['item','griseous-orb']],485:[['type',ty('fire','steel'),1,493]],486:[['door','regigigas']],
643:[['league','合众'],['item','light-stone']],644:[['league','合众'],['item','dark-stone']],646:[['owns',[643,644]]],64601:[['owns',[646]],['elite',644]],64602:[['owns',[646]],['elite',643]],638:[['type',ty('steel'),1,649]],639:[['type',ty('rock'),1,649]],640:[['type',ty('grass'),1,649]],649:[['type',ty('bug'),1,649]],
64901:[['owns',[649]],['item','douse-drive']],64902:[['owns',[649]],['item','shock-drive']],64903:[['owns',[649]],['item','burn-drive']],64904:[['owns',[649]],['item','chill-drive']],494:[['dex',494,649]],648:[['owns',[494,647]]],64801:[['owns',[648]]],647:[['door','keldeo']],645:[['door','landorus']],
64101:[['owns',[641]],['item','reveal-glass']],64201:[['owns',[642]],['item','reveal-glass']],64501:[['owns',[645]],['item','reveal-glass']],716:[['league','卡洛斯'],['eggs',50]],717:[['league','卡洛斯'],['ko',30000]],718:[['owns',[716,717]],['item','zygarde-cell',100]],719:[['owns',[703]]],720:[['dex',650,721]],72001:[['owns',[720]],['item','prison-bottle']],721:[['type',ty('fire','water'),650,721]],
488:[['league','神奥']],491:[['owns',[488]]],492:[['dex',387,493]],49201:[['owns',[492]],['item','gracidea']],384:[['owns',[383,382]]]}
WHEN={483:'D',484:'N',643:'D',644:'N',648:'D',64801:'N',716:'D',717:'N',488:'F',491:'W',492:'N',49201:'D'}
def moves(i,burst):
    out=[];at=-1;st=[]
    for l,k in r['stats'][str(i)]['learn']:
        v=r['moves'].get(k)
        if not v or v.get('blacklisted') or l>100:continue
        fx=[FX[v['effect']],round(v['chance']*100)] if v.get('effect') in FX else []
        if v['power']>0:
            if k==burst:at=len(out)
            out.append([T(v['type']),1 if v['cat']=='phys' else 0,round(v['power'],2),round(v['accuracy'],3)]+(fx or ([None,0] if v.get('vary') else []))+([v['vary']] if v.get('vary') else []))
        elif fx:st.append(fx+[T(v['type'])])
    return out,at,st
Z=[]
for z in m['zones']+[x for x in m['extraZones'] if x.get('roam')]:
    i=z['id'];s=r['stats'][str(i)];mv,at,st=moves(i,z.get('burst'));roam=1 if z.get('roam') else 0;base=i if i<=721 else i//100
    where,name=place.get(i,('',''));name=re.sub(r'^(.*)（(.*)）$',lambda a:a[2] if a[2].endswith(('姆','帕')) else a[1]+'（'+a[2]+'）',name)
    assert roam or (where and i in C),i
    w={T(k):v for k,v in r['weather'].get(z.get('weather') or '',{}).items()}
    if z.get('night'):w.update({T('ghost'):w.get(T('ghost'),1)*1.1,T('dark'):w.get(T('dark'),1)*1.1})
    Z.append(dict(id=i,base=base,name=name,at=where,reg=REG[z['region']],hp=z['hp'],pw=z['power'],lv=z.get('level',100),w=w,when=WHEN.get(i,''),path=[[round(w,2),lo,ids[0] if len(set(ids))==1 else ids] for w,lo,ids in wild['zones'].get(str(i),{}).get('pick',[])],roam=roam,need=C.get(i,[]),types=[T(x) for x in s['types']],stats=[s['base'][k] for k in('hp','atk','def','spa','spd','spe')],burst=at,hit=mv,cast=st))
assert len(Z)==64,len(Z)
J=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
open('hunt.js','w',encoding='utf8').write('// 由 tools/build-hunt.py 生成：56 处神兽区域和 8 只到处跑的。hp、pw 是血量和攻击倍数；w 场地对各系招式的倍数；when：D 白天 N 晚上 F 满月夜 W 新月夜；path 打首领前那 4 场野生会遇到谁：[几率, 最低等级, 编号]，等级往上浮动 0–6\n// hit：[属性, 物理, 威力, 命中, 附带状态, 几率]，最后的字母是威力会变的招式，见 boss.js；burst 是怒气满时用第几招（-1 就挑对全队最疼的）\nconst ZONES=[\n'+',\n'.join(map(J,Z))+'\n];\n')
print(len(Z));print([ (z['name'],z['at']) for z in Z if z['id']>721 or z['roam']])
