# 生成自己能用的 Mega：能力值、属性、招式和超级石对照表。用法：python3 tools/build-mega.py win-rules.json
# 接在 game.js 的 MEGA_FOES 和 MOVE_TXT 后面，已有的不动
import json,re,sys
r=json.load(open(sys.argv[1]));P='game.js';s=open(P,encoding='utf8').read()
GEMS=dict(x.split(':') for x in "venusaurite:70031 charizardite-x:70061 charizardite-y:70062 blastoisinite:70091 beedrillite:70151 pidgeotite:70181 alakazite:70651 slowbronite:70801 gengarite:70941 kangaskhanite:71151 pinsirite:71271 gyaradosite:71301 aerodactylite:71421 ampharosite:71811 steelixite:72081 scizorite:72121 heracronite:72141 houndoominite:72291 tyranitarite:72481 sceptilite:72541 blazikenite:72571 swampertite:72601 gardevoirite:72821 sablenite:73021 mawilite:73031 aggronite:73061 medichamite:73081 manectite:73101 sharpedonite:73191 cameruptite:73231 altarianite:73341 banettite:73541 absolite:73591 glalitite:73621 salamencite:73731 metagrossite:73761 lopunnite:74281 garchompite:74451 lucarionite:74481 abomasite:74601 galladite:74751 audinite:75311".split())
TY=['normal','fighting','flying','poison','ground','rock','bug','ghost','steel','fire','water','grass','electric','psychic','ice','dragon','dark','fairy']
FX={'sleep':'s','freeze':'f','paralysis':'z','burn':'b','poison':'p','confusion':'c','tri':'t'}
C="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
names={int(a):b for a,b in re.findall(r'\[(\d+),"([^"]+)",',open('data.js',encoding='utf8').read().split('DEX_RAW=')[1].split(']];')[0])}
foes=json.loads(re.search(r'^const MEGA_FOES=(\[.*?\]);',s,re.M)[1]);have={x[0] for x in foes}
mv=re.search(r'^const MOVE_LIST="(.*?)";',s,re.M)[1].split(' ');txt=re.search(r'^const MOVE_TXT="(.*?)";',s,re.M)[1].split(' ')
assert len(txt)==721+len(foes)
def idx(k):
    m=r['moves'][k];e=f"{C[TY.index(m['type'])]}{1 if m['cat']=='phys' else 0},{round(m['power'],1):g},{round(m['accuracy']*1000)}"+(f",{FX[m['effect']]}{round(m['chance']*100)}" if m.get('effect') in FX else '')
    if e not in mv:mv.append(e)
    return mv.index(e)
enc=lambda n:C[n//3844]+C[n//62%62]+C[n%62]
def moves(i):
    L=[(l,k,r['moves'][k]) for l,k in r['stats'][str(i)]['learn'] if k in r['moves'] and not r['moves'][k].get('blacklisted') and l<=100]
    D=[x for x in L if x[2]['power']>0];S=[x for x in L if not x[2]['power'] and x[2].get('effect') in FX];keep=[]
    for x in D:
        if not any(y is not x and y[2]['type']==x[2]['type'] and y[2]['cat']==x[2]['cat'] and y[0]<=x[0] and y[2]['power']>=x[2]['power'] and y[2]['accuracy']>=x[2]['accuracy']-1e-9 and (y[0]<x[0] or y[2]['power']>x[2]['power'] or y[2]['accuracy']>x[2]['accuracy'] or D.index(y)<D.index(x)) for y in D):keep.append(x)
    return ''.join(enc(idx(k)*101+l) for l,k,m in keep+S)
dec=lambda t:sorted((mv[n//101],n%101) for n in (C.index(t[k])*3844+C.index(t[k+1])*62+C.index(t[k+2]) for k in range(0,len(t),3)))
for k,x in enumerate(foes[:8]):assert dec(moves(x[0]))==dec(txt[721+k]),x  # 和原来生成的一致
for g,i in GEMS.items():
    i=int(i)
    if i in have:continue
    t=r['stats'][str(i)];b=(i-70000)//10
    foes.append([i,b,'超级'+names[b]+({'x':'Ｘ','y':'Ｙ'}.get(g[-1],'') if g[-2]=='-' else ''),[TY.index(x) for x in t['types']],[t['base'][k] for k in('hp','atk','def','spa','spd','spe')]]);txt.append(moves(i))
J=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
s=re.sub(r'^const MEGA_FOES=\[.*?\];',lambda m:'const MEGA_FOES='+J(foes)+';',s,flags=re.M);s=re.sub(r'^const MOVE_LIST=".*?";',lambda m:'const MOVE_LIST="'+' '.join(mv)+'";',s,flags=re.M);s=re.sub(r'^const MOVE_TXT=".*?";',lambda m:'const MOVE_TXT="'+' '.join(txt)+'";',s,flags=re.M)
g='const MEGA_GEMS='+J({k:int(v) for k,v in GEMS.items()})+';'
s=re.sub(r'^const MEGA_GEMS=.*$',lambda m:g,s,flags=re.M) if 'const MEGA_GEMS=' in s else re.sub(r'^(const MEGA_FOES=.*)$',lambda m:m[1]+'\n// 超级石 → Mega 编号。一队最多一只 Mega；用在最终形态上就一直是 Mega，随时能取下\n'+g,s,flags=re.M)
open(P,'w',encoding='utf8').write(s);print(len(foes),len(txt),len(mv))
