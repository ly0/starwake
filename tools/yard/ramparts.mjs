// Authoring angles match the paired Chrome renders. The measurements and
// port count come from the same assets used by the flight scene.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { yardAxes } from '../../web/yardaxes.js'
import { harborLabel } from '../../web/berthspec.js'
import { unpackCasting } from '../../web/partsweep.js'
const designs = [
  '防波堤向两侧后掠，升降机从中间垂下。转到下方可以看见电梯井两侧的灯列。',
  '两座装甲坝围出避风港。内侧的引航灯通往船台，外侧更厚的斜面护住工作层。',
  '白鹿天垒采用这个型号。两翼展开六座接驳廊，主城在上，下方是深入船坞的电梯井。',
  '沿弧形内湾排开的住区错开了高度。西侧瞭望塔向上，东侧挑台伸向下层港口。',
  '三个街区各有港口。转到上方，能看清围出三角形空域的双轨运输桥。',
  '供热板向后倾斜，错层庭院间留有运输通道。雷达架设在前缘的独立支座上。',
  '指挥区集中在短边。另一侧悬出四条长度不同的引航甲板，下方接着连续机库。',
  '内侧居住带沿倾斜轴旋转。外侧防波堤留出缺口，四个作业口都固定在锚固台上。',
  '两座纵向城区隔空相望。主航道贯穿中央，后方两道桥梁负责跨区运输。',
  '龙门沿着纵桁移动。透过船台上方的开口，能看见固定船骨的夹床。',
  '货场横跨生产线，两台吊车各有一段行程。腹面一长一短的转运柱直通装卸层。',
  '分段重装甲保护贯通式总装厅。转到端面可以沿顶轨观察吊挂移车和下层船床。',
  '炉壳一侧排布五组热交换板。沿外缘的回料廊绕到底部，可以看到转动的粗磨轮。',
  '两座主炉之间夹着冷凝塔。顺着分流管线往下看，裂解井成组悬挂在装甲下面。',
]
const angles = [
  [0.39, 0.43],
  [0.559, 0.567],
  [0.363, 0.24],
  [0.16, 0.39],
  [0.563, 0.648],
  [0.38, 0.27],
  [0.429, 0.48],
  [0.46, 0.24],
  [0.327, 0.233],
  [0.74, 0.523],
  [0.49, 0.498],
  [0.98, 0.267],
  [0.498, 0.439],
  [0.552, 0.407],
]
const records = Object.values(yardAxes).map((yard, i) => {
  const { variant: id, span, name } = yard
  const file = readFileSync(`web/art/mill/${id}.bin`)
  const { parts } = unpackCasting(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    10000 + id,
  )
  const ports = parts[0].ports.length
  const [size, type] = harborLabel(yard).split(' ')
  const [yaw, pitch] = angles[i]
  const text = designs[i]
  assert(text && id === 5332 + i)
  return { id, name, type, size, radius: yard.rimM, span: Math.round(span), ports, yaw, pitch, text }
})
assert.equal(
  records.reduce((n, row) => n + row.ports, 0),
  64,
)
const output = 'docs/ramparts-197/'
const body =
  'window.portDesigns = [\n' + records.map((r) => '  ' + JSON.stringify(r) + ',').join('\n') + '\n]\n'
if (process.argv.includes('--check')) {
  assert.equal(readFileSync(output + 'models.js', 'utf8'), body)
  for (const row of records)
    for (const era of ['new', 'old']) {
      const file = readFileSync(output + era + row.id + '.webp')
      assert.equal(file.toString('ascii', 8, 12), 'WEBP')
      assert(file.length > 10000)
    }
} else writeFileSync(output + 'models.js', body)
console.log('Verified', records.length, 'designs and 64 port markers')
