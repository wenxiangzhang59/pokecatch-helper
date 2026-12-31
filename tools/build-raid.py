# 生成 raid.js：异色团体战首领的招式表和强度修正。用法：python3 tools/build-raid.py 攻略站的 docs 目录
import json,sys
D=sys.argv[1]+'/.vitepress/data/';r=json.load(open(D+'win-rules.json'));m=json.load(open(D+'win-targets.json'))['raid']
TY=['normal','fighting','flying','poison','ground','rock','bug','ghost','steel','fire','water','grass','electric','psychic','ice','dragon','dark','fairy'];T=TY.index
FX={'sleep':'s','freeze':'f','paralysis':'z','burn':'b','poison':'p','confusion':'c','tri':'t'};C='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
mv=[];ix={};txt=[]
for b in sorted(m['bosses'],key=lambda b:b['id']):
    out=''
    for l,k in r['stats'][str(b['id'])]['learn']:
        v=r['moves'].get(k)
        if not v or v.get('blacklisted') or l>100:continue
        fx=[FX[v['effect']],round(v['chance']*100)] if v.get('effect') in FX else []
        if not v['power'] and not fx:continue
        if k not in ix:
            ix[k]=len(mv);mv.append([T(v['type']),1 if v['cat']=='phys' else 0,round(v['power'],2),round(v['accuracy'],3)]+(fx or ([None,0] if v.get('vary') else []))+([v['vary']] if v.get('vary') else []))
        out+=C[ix[k]//62]+C[ix[k]%62]
    txt.append(f"{b['id']}:{out}")
# 第一种有场地的属性决定天气；天气对各系的倍数。首领自己的属性再乘 1.2
sky={};
for b in m['bosses']:
    for t in r['stats'][str(b['id'])]['types']:
        if len(r['stats'][str(b['id'])]['types'])==1:sky[T(t)]=b.get('weather')
sky={k:v for k,v in sky.items() if v}
W={k:{T(t):x for t,x in v.items()} for k,v in r['weather'].items() if k in set(sky.values())}
for b in m['bosses']: # 核对规律和游戏给的一致
    ts=[T(t) for t in r['stats'][str(b['id'])]['types']];w=next((sky[t] for t in ts if t in sky),None);d=dict(W[w]) if w else {}
    if w:
        for t in ts:d[t]=d.get(t,1)*1.2
    assert {t:round(x,3) for t,x in d.items()}=={T(t):round(x,3) for t,x in (b.get('damage') or {}).items()},(b['id'],d,b.get('damage'))
J=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
open('raid.js','w',encoding='utf8').write('// 由 tools/build-raid.py 生成：异色团体战的首领。RAID_HIT：[属性, 物理, 威力, 命中, 附带状态, 几率]；RAID_TXT：编号:会哪几招（每两个字一招）；RAID_ADJ 个别首领的强度修正；RAID_SKY 哪系的场地带什么天气，SKY_W 天气对各系的倍数\nconst RAID_HIT='+J(mv)+';\nconst RAID_TXT="'+' '.join(txt)+'";\nconst RAID_ADJ='+J(m['boss']['ADJ'])+';\nconst RAID_SKY='+J(sky)+',SKY_W='+J(W)+';\n')
print(len(txt),len(mv))
