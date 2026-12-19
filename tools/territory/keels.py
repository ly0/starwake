"""Rebuild numeric hull and component recipes from a local CCP static data export.

Only published measurements, quantities and numeric lookup keys are read.
The Starwake workshop has its own materials, training links, prices,
installation tariffs and identities. The compact output is sufficient
to regenerate the game offline with design.py. No network or 3D assets.
"""
import argparse
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SOURCE = HERE / 'keels.json'

# Corresponding local planetary commodities and recovered minerals.
LINKS = {
    **{34 + i: 7138 + i for i in range(7)}, 11399: 7145,
    2312: 6966, 2319: 6965, 2346: 7008, 2463: 6972,
    2867: 7010, 2868: 7013, 2869: 7009, 2870: 7012, 2871: 7014, 2872: 7011, 2875: 7015, 2876: 7016,
    2401: 6959, 3645: 6960, 3775: 6967, 3828: 6964, 9842: 6969,
}
NAMES = {
    11478: '船台装配臂组',
    21009: '纵列推力轮机', 21011: '旋轨重炮基座', 21013: '远域感应主桁', 21017: '承压外壳列板',
    21019: '聚流电容塔', 21021: '潮池发电堆', 21023: '帘幕护盾投射环', 21025: '远门跳跃芯',
    21027: '折叠货仓段', 21029: '蜂群回收段', 21035: '矢量指令主机', 21037: '承力梁组',
    21039: '锚定攻城环', 21041: '弹巢承压座', 24545: '联队引桥阵面', 24547: '再生医疗段',
    24556: '星矛聚束基座', 24558: '船坞检修段', 24560: '联队共用仓段',
    29039: '反荷反应芯', 29041: '晶化护壳', 29043: '偏折屏障环', 29045: '液态电容芯',
    29049: '叠锻碳化护壳', 29051: '聚变热芯', 29053: '束流推进簇', 29055: '重力测阵',
    29059: '引力井热芯', 29061: '离子舵机簇', 29065: '激光干涉测阵', 29067: '线场护盾环',
    29069: '磁矩测阵', 29071: '磁脉推进簇', 29073: '薄膜电算片', 29075: '微动电算片',
    29079: '分裂热芯', 29081: '振荡电容芯', 29085: '光栅电算片', 29089: '辉光推进簇',
    29091: '脉冲护盾环', 29093: '纠缠电算片', 29095: '回波干涉测阵', 29097: '标量电容芯',
    29101: '稳态护盾环', 29103: '超晶电容芯', 29107: '银钛蜂窝护壳', 29109: '钨丝护壳',
    42226: '外环异构指令芯', 53035: '潮蚀炮安装架', 53036: '辐流回收盘', 53037: '沉降推进格',
    57470: '烛塔神经干线', 57471: '游弋神经干线', 57472: '翡港神经干线', 57473: '衡枢神经干线',
    57474: '回波超距耦合台', 57475: '重力超距耦合台', 57476: '磁矩超距耦合台', 57477: '激光超距耦合台',
    57478: '自愈气密封', 57486: '后备维生栈', 57487: '主堆控温壳', 57488: '意识隔离栅', 57489: '双级意识隔离栅',
    16670: '澄晶碳陶', 16671: '钛系碳陶', 16672: '钨系碳陶', 16673: '灰钢碳陶',
    16678: '岩晶丝束', 16679: '碳笼化合盐', 16680: '胶木复层', 16681: '单壁晶体管',
    16682: '突触光纤', 16683: '磁凝胶', 17317: '超冷反对称相',
    30303: '铁环碳笼', 30304: '链式碳笼丝', 30305: '夹层碳墨', 30306: '甲基碳笼',
    30307: '镧芯碳笼', 30308: '钪芯碳笼', 30309: '单层墨带', 30310: '重碳环氧脂',
    30311: '复合酸液', 33359: '光子折射膜', 33360: '太赫兹弯波膜', 33361: '等离激元膜',
    33362: '非线性空腔膜', 47975: '裂隙介晶', 48112: '零态凝液',
    53288: '深井辐压转换器', 53289: '虚场操纵阀', 53290: '三相运算片',
    57442: '反侵入探头组', 57444: '层孔滤板', 57449: '微机械调节栅',
    57450: '神经脉冲信标', 57451: '双级神经脉冲信标', 57456: '增压氧化剂', 57457: '复层碳束',
    57458: '意动增幅液', 57459: '浅眠增幅液', 57460: '轴突增幅液', 57461: '情绪增幅液',
    57462: '直觉增幅液', 57466: '短周期神经稳态剂', 57467: '反射稳态剂', 57468: '应激稳态剂',
    57469: '定向稳态剂', 57479: '热阱调节器', 57482: '基因校验滤片', 57483: '意识缓冲罐',
}
# Shared courses keep the old archive positions. Extra courses append.
BRIDGES = {3380: 77, 3388: 82, 3402: 41, 3413: 73, 3426: 72, 3392: 76}
COURSES = {
    3395: '高级轻型船体建造', 3397: '高级中型船体建造',
    3398: '高级重型船体建造', 11433: '高能场物理', 11441: '等离子体工程',
    11442: '微型机械工程', 11443: '磁流体工程', 11444: '烛塔舰体工程', 11445: '游弋舰体工程',
    11446: '引力工程', 11448: '电磁场工程', 11450: '翡港舰体工程', 11451: '原子核物理',
    11452: '机械系统工程', 11453: '电子系统工程', 11454: '衡枢舰体工程', 11455: '量子态工程',
    11529: '分子装配工程', 22242: '旗舰建造', 77725: '高级旗舰建造',
}

def extract(directory):
    def rows(name):
        with (directory / (name + '.jsonl')).open() as f:
            yield from map(json.loads, f)
    lines = (HERE.parent / 'ship/pioneer/lines.txt').read_text().splitlines()
    ids = [int(k) for line in lines if line and not line.startswith('#') for k in line.split()[5].split(',')]
    ships = json.loads((ROOT / 'internal/sim/catalog.json').read_text())['hulls']
    assert len(ids) == len(ships) - 8
    hulls = {n: t for n, t in enumerate(ids, 8) if ships[n].get('capital') or ships[n].get('freighter')}
    # This large industrial command ship also consumes capital parts even in high security.
    assert ids[150 - 8] == 28606
    hulls[150] = 28606
    reverse = {t: n for n, t in hulls.items()}
    products = {}
    wanted = set(ids) | set(NAMES)
    metrics = {}
    published = set()
    for row in rows('types'):
        if row.get('published'):
            k = row['typeID']
            published.add(k)
            if k in wanted:
                metrics[k] = [row['groupID'], round(row['volume'] * 1000)]
    for row in rows('blueprints'):
        a = row['activities'].get('manufacturing')
        if a and row['blueprintTypeID'] in published:
            for output in a.get('products', []):
                k = output['typeID']
                if k in wanted:
                    assert k not in products, k
                    products[k] = (row['blueprintTypeID'], a, output['quantity'])
    inputs = {v['typeID'] for k in hulls.values() for v in products[k][1]['materials']}
    components = inputs - set(reverse) - set(LINKS)
    bases = {v['typeID'] for k in components if k in products for v in products[k][1]['materials']} - set(LINKS)
    assert len(hulls) == 59 and bases & components == {57479}
    assert set(NAMES) == bases | components, set(NAMES) ^ (bases | components)
    attrs = {a['attributeID']: a['name'] for a in rows('dogmaAttributes') if a.get('name')}
    train = BRIDGES | {k: n for n, k in enumerate(COURSES, 128)}
    school = {}
    for row in rows('typeDogma'):
        k = row['typeID']
        if k not in COURSES:
            continue
        a = {attrs.get(d['attributeID']): int(d['value']) for d in row['dogmaAttributes']}
        reqs = []
        for i in range(1, 7):
            key = 'requiredSkill' + str(i)
            if not a.get(key):
                continue
            reqs.append([train[a[key]], a[key + 'Level']])
        school[k] = [a['skillTimeConstant'], reqs]
    assert len(school) == len(COURSES)
    order = sorted(bases) + sorted(components - bases)
    local = LINKS | {k: i for i, k in enumerate(order, 7370 + len(COURSES))}
    def plan(k):
        ticket, op, units = products[k]
        data = {'source': ticket, 'seconds': op['time'], 'units': units}
        need = [[train[t['typeID']], t['level']] for t in op.get('skills', [])]
        data['skills'] = sorted(need)
        materials = {}
        for item in op['materials']:
            key = item['typeID']
            if key in reverse:
                assert item['quantity'] == 1 and 'parent' not in data
                data['parent'] = reverse[key]
            else:
                materials[local[key]] = item['quantity']
        data['inputs'] = materials
        return data
    stock = [[k, metrics[k][1], plan(k) if k in components and k in products else None] for k in order]
    return dict(skills=[school[k] for k in COURSES], pieces=stock, hulls=[[n, plan(k)] for n, k in hulls.items()])

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    data = extract(args.directory)
    payload = json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n'
    if args.check:
        assert SOURCE.read_text() == payload
    else:
        SOURCE.write_text(payload)
    print('Verified', len(data['hulls']), 'ship plans,', len(data['pieces']), 'materials,',
          sum(1 for _, _, p in data['pieces'] if p), 'component plans,',len(data['skills']),'disciplines')


def install(offer, courses, folio, ships):
    data = json.loads(SOURCE.read_text())
    assert len(folio) == 2370 and len(courses) == 128
    plans = {}
    casts = {}
    def stamp(key):
        last = folio[-1]
        last['art'] = casts.setdefault(key, last['id'])
        return last['id']
    for pos, (name, (rank, requires)) in enumerate(zip(COURSES.values(), data['skills'], strict=True)):
        index = len(courses)
        book = offer('教材 · ' + name, 'fab', 'manual', 4500 * rank**2, 10, need=requires,
                     stats={'course': index})
        courses.append(dict(name=name, factor=rank, primary=1, secondary=2, need=requires, item=book))
        stamp(('book', min(3, pos // 5)))
    for pos, (key, litre, op) in enumerate(data['pieces']):
        # The three raw inputs to hulls come from salvage, mines and industry.
        # The 65 component work orders keep the base ingredient quantities.
        if not op:
            style = 'lattice' if key in (42226, 57442, 57444, 57449, 57450, 57451) else 'matrixStock'
            article = offer(NAMES[key], 'keelMaterials', style, 450 if key == 42226 else 13 + pos % 19, litre)
            stamp((style, pos % 4))
            continue
        if 21009 <= key <= 24560 or 53035 <= key <= 53037 or key >= 57487:
            style = 'framework'
        elif 29039 <= key <= 29109:
            style = 'coupler'
        else:
            style = 'regulator'
        # Base prices are denominated in Starwake CR. No automatic
        # conversion between player currencies or NPC buyback is used.
        price = {'framework': 4450, 'coupler': 156, 'regulator': 190}[style]
        article = offer(NAMES[key], 'keelPieces', style, price + (pos % 17) * 3, litre,
                        tier=2 if style == 'coupler' else 1, need=op['skills'])
        stamp((style, 'regulator' if key == 57479 else pos % 3))
        plans[article] = op
    for hull, op in data['hulls']:
        ship = ships[hull]
        assert ship.get('capital') or ship.get('freighter') or hull == 150
        assert op['units'] == 1
        key = offer('船台图匣 · ' + ship['name'], 'keelPatterns', 'keel', max(2500, ship['price'] // 55),
                    10, tier=2 if op.get('parent') else 1, need=op['skills'], stats={'body': hull})
        stamp(('plan', ship.get('capital', 0), bool(op.get('parent'))))
        plans[key] = dict(op, hull=hull)
    assert len(plans) == 124 and len(folio) == 2562 and len(courses) == 148
    return plans

