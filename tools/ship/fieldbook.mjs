// A public manifest for the exact items used by the market and deployed
// models. Never reads a pilot, save, ledger or live session.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { unpackCasting } from '../../web/partsweep.js'
import { commandCenter, inFieldbook } from '../../web/fieldtypes.js'
// The copy describes these game rules, not the base attributes of a different
// category in the market. In particular "radius" is the target signature.
const hold = '本军团控制的零安星系'
const structures = {
  claim: [
    '主权与辖区',
    hold,
    3600,
    '标志塔用一座高塔标出辖区。已有主权是部署前提，放置标志塔本身不会取得主权。一个星系仅能部署一座。',
  ],
  hub: [
    '主权与辖区',
    '无主或本军团控制的零安星系',
    3600,
    '每星系一座。无主区须加入联盟，建成后先由中立方托管。成功接管才能装配主权枢件。南泉的弧面挡墙分隔议院和并联供能区，两面的信标同步指示接管与战役状态。',
  ],
  barrier: [
    '导航与采收',
    '已有主权的零安星系',
    2700,
    '星系内可以锚定三座，仅一座可开机。外墙扫频波导预热时呈琥珀色，生效时转为紫色。反跃迁网支持内置禁航帷幕，预热五分钟后熄灭固定信标并阻止新的普通信标。塔身半径 11 km。部署在其他联盟领地时，战略等级会延长锚定。',
  ],
  beacon: [
    '导航与采收',
    '已有主权的零安星系',
    2700,
    '每星系一座。本联盟的辖区中枢需开启导航网。竖向透镜转鼓包围引导灯核，内弧为光轨。塔身半径 7 km，获准驾驶员可从其他星系跳到塔身外缘。部署在其他联盟领地时，战略等级会延长锚定。',
  ],
  derrick: [
    '导航与采收',
    '低安、零安或渊海卫星',
    2700,
    '占用卫星采集锚位，和精炼环厂共用名额。启动需燃料和气体。在本军团与联盟未控制的主权零安星系，锚定用时增至 4 小时 30 分钟。强化结束后可用后勤舰修满护盾或装甲，再启动服务。',
  ],
  passage: [
    '导航与采收',
    hold,
    2700,
    '两端须在 5 光年内互相指向，上线后自动配对。每个星系限一座，距星门至少 100,000 km。两地的辖区中枢需保持物流网在线。离出发端 2,500 m 内跳转，检查本端权限，按舰种和分区消耗电容。回程单独核验。',
  ],
  anchor: [
    '行星轨道',
    hold,
    3600,
    '三片翼之间悬挂运货车。每颗行星只容纳一座轨道海关或吊港。配有试剂的行星可以从已运行的吊港提货。',
  ],
  customs: [
    '行星轨道',
    '非零安主权区的行星',
    5,
    '桁架锚定后交付四种高级行星产品各 8 件。扩建报关厅、保税库和查验舷廊，启动完成后按访问政策与税率运营。',
  ],
}
const ground = [
  '弧形温室围绕行政楼，气象雷达安在外侧。',
  '拦砂坝挡在上风侧，地沟旁是储沙仓和层叠管廊。',
  '两列消波浮筒围出内湾，升船机沿水线平台上下移动。',
  '冰脊桩架托起双壳保温舱，从下沉装卸廊进入。',
  '双浮囊悬挂测压舱，四个涡扇在风道架内成对反转。',
  '三支岩桩架空炉壳，塔顶的风门位于换热片之间。',
  '泄流栅覆盖半球形外壳，三座接地桩分散在外围。',
  '偏转栅夹护密封室，屏蔽取样箱沿气闸前的导轨移动。',
]
const towers = {
  极轴: '双列计算舱立在束腰桁架两侧，两端以细长的测距柱收束。',
  铜砧: '主轴由开放式输电桁架支承。两侧的橙色贮罐独立成组。',
  雨庭: '带弧度的压力缆围住中央调度舱，反射天线位于最高一层。',
  御阶: '阶梯排列的变电设施藏在白瓷整流壳里。底端的配重舱向下收窄。',
  夜幕: '低温主干外侧围合数面散热板，塔底窄井汇集冷却剂。',
  赤砧: '环形竖炉与上部散热片分开检修，值班舱设在炉身下方。',
  风廊: '弧形温室从观测层延伸至下部露台，外壳隔开不同的照明区。',
  日昼: '宽大的分段遮阳层与细长配重梁之间，能看到斜拉索和遮光机构。',
  定弦: '双侧测角弧面分担不同的接收频段，工作舱集中在上下两端。',
  潮尺: '封闭天线沿通信塔错层安装。近看可见玻璃面板和回接支撑。',
  绛浦: '两条升降轨道在底端会合，中央滑车悬挂在长缆之间。',
  碧穹: '螺旋形整流罩沿交换井旋转排布，露出内部逐层排列的管线。',
  象牙台: '测量平台围绕弧形接收池逐级上升。冷阱下方伸出细窄的信号杆。',
  长墨: '沿通信井纵向布置多层机房，狭长的窗带区分运维走廊和设备层。',
}
function radio(id) {
  if (id !== 5346 && id !== 5347) return
  const jammer = id === 5346
  const unit = source.articles[(jammer ? 5401 : 5402) - 5000]
  const hub = source.articles[(jammer ? 5126 : 5125) - 5000]
  const { startup, fuel } = unit.stats
  assert(startup > 0 && fuel > 0)
  return { service: unit.name, hub: hub.name, startup, fuel, rim: jammer ? 11000 : 7000 }
}

function site(item, parts) {
  if (item.role === 'tower') {
    const plan = parts[0].role.split(' · ')[0]
    const shape = towers[plan]
    assert(shape && item.stats.rim > 0 && item.stats.fuel > 0)
    return {
      family: plan + '级',
      zone: '有卫星的行星',
      placement: {
        wait: Math.max(5, Math.floor(item.stats.anchor / 1000)),
        text: shape + ' 军团在卫星塔位部署，每颗卫星限一座。补足燃料后启动，装配独立附属设施。',
      },
    }
  }
  if (item.branch === 'mobile') return {}
  if (commandCenter(item.id)) {
    const terrain = item.name.replace('指挥中心', '')
    const text = ground[item.stats.world - 1]
    assert(text && item.id === 6824 + item.stats.world)
    return {
      family: '指挥中心',
      zone: terrain + '行星',
      placement: {
        text: text + '只能部署在对应环境。可在当地空间站委托驳船送达，或随船前往行星主轨道。',
      },
    }
  }
  const [family, zone, wait, text] = structures[item.role]
  return { family, zone, placement: { wait, text } }
}

const source = JSON.parse(readFileSync('internal/sim/territory.json'))
const models = []
for (const item of source.articles) {
  if (!inFieldbook(item.id)) continue
  const { id, art, name, maker, role, volume, stats, placement } = item
  assert.equal(art, id)
  const raw = new Uint8Array(readFileSync('web/art/mill/' + art + '.bin'))
  const { parts } = unpackCasting(raw.buffer, 10000 + art)
  const [factory, label, serial] = name.split(' ')
  assert((factory === maker && label && serial) || (!label && item.group === 'planet'))
  assert(item.branch !== 'mobile' || placement.text)
  models.push({
    id,
    role,
    label: label || name,
    maker,
    serial: serial || '',
    volume,
    stats,
    placement,
    ...site(item, parts),
    radio: radio(id),
    parts: parts.map((p) => p.role),
  })
}
const path = 'web/fieldbook.json'
const json = JSON.stringify(models, null, 2) + '\n'
if (process.argv.includes('--check'))
  assert(readFileSync(path, 'utf8') === json, 'refresh ' + path + ' with node tools/ship/fieldbook.mjs')
else writeFileSync(path, json)
console.log(
  models.length,
  'types',
  new Set(models.map((x) => x.family || x.role)).size,
  'families',
  models.reduce((n, x) => n + x.parts.length, 0),
  'components',
)
