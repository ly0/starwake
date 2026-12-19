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
    hold,
    3600,
    '辖区中枢每个星系限一座。主权枢件在这里装配，打开外墙可以看见分层议事厅和内侧并联堆区。',
  ],
  barrier: [
    '导航与采收',
    hold,
    3600,
    '接入禁航帷幕，保持服务上线，可阻止本星系普通引光信标启动。静默防线每个星系限一座。',
  ],
  beacon: [
    '导航与采收',
    hold,
    3600,
    '接入航标广播并授权来访者。飞行员可在信标列表中检查可用线路。两组聚焦翼中间是引导灯核。',
  ],
  derrick: [
    '导航与采收',
    '低安、零安或渊海卫星',
    2700,
    '占用卫星采集锚位，和精炼环厂共用名额。启动需燃料和气体。在本军团未控制的零安主权星系，锚定用时增加至 4 小时 30 分钟。',
  ],
  passage: [
    '导航与采收',
    hold,
    3600,
    '两端要位于不同星系，开通桥接服务后由管理者配对。取得双端权限，接近至 2,500 m 内使用。出发端按起飞质量扣除燃料。',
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
function site(item) {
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
    ...site(item),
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
