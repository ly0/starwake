// node docs/first-order-141-src/captions.mjs <capture folder>
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const load = (n) => JSON.parse(readFileSync(join(process.argv[2], n + '.json'), 'utf8'))
const send = (name, source) => writeFileSync(new URL(name, import.meta.url), source)
const { start, marks, length } = load('timing')
const scenes = Object.fromEntries(load('steps').map(([id, t]) => [id, Math.max(0, t - start)]))
const info = [
  ['先查岚港现货', '起手 28,500 CR。在市场里查看导流 I，点「制造蓝图」看用料。'],
  ['注入与训练', '花 1,118 CR 直接注入喷注调校。训练期间可以开工。'],
  ['备料与确认', '购买一张原件。两件一起制造，补料 4,460 CR，工位费 260 CR。'],
  ['装配台与生产队列', '装配台按作业进度运转。离开窗口后也能在工业队列中跟踪。'],
  ['留一件，卖一件', '买家在本港成交。卖家提取 2,490 CR，手里仍有一件可用。'],
  ['重量与技能门槛', '先切换低槽的附甲板，再比较中槽推进器。注意静态质量、对齐时间和要求等级。'],
  ['中槽一启用成品', '喷注调校 I 已完成。将自制成品替换到中槽一，余额仍为 21,652 CR。'],
  ['离港与加力环绕', '以 5 km 为目标环绕空间站。按 Alt + F1，观察速度上升和回落。'],
]
assert.equal(info.length, marks.length)
send(
  'chapters.json',
  JSON.stringify(
    marks.map(([, t], i) => [i ? Number(t.toFixed(3)) : 0, ...info[i]]),
    null,
    2,
  ) + '\n',
)
const lines = [
  ['port', '从岚港出发，初始余额 28,500 CR。'],
  ['store', '导流 I 供应价 2,650 CR。打开制造蓝图。'],
  ['untrained', '缺少喷注调校 I，先把它加入训练队列。'],
  ['queue', '装舰和制造有各自的技能要求。'],
  ['tuition', '直接注入技能书，支付 1,118 CR。'],
  ['original', '训练已经开始，用这段时间制造两件。'],
  ['lease', '3,500 CR 购买原件，可反复使用。'],
  ['batch', '20 份星砂矿、4 份钛辉石和 2 份蓝冰。'],
  ['payment', '补购 4,460 CR，另加工位费 260 CR。'],
  ['working', '两件共需 26 秒。材料和工位费已扣除。'],
  ['casting', '拖动旋转整机，切换到拆解视图。'],
  ['turn', '选择一个部件，单独查看。'],
  ['heads', '退出检视，跟踪本批用料和工位剩余时间。'],
  ['jobs', '打开生产队列，点作业可回到装配台。'],
  ['back', '等待服务器确认完工。'],
  ['arrived', '现在可以交付。'],
  ['collect', '两件都已入库，拿一件去市场。'],
  ['sale', '把数量从两件改为一件，卖价 2,490 CR。'],
  ['offer', '挂单后这一件将由市场保管。'],
  ['listed', '同港的另一名飞行员正在购买。'],
  ['sold', '成交了，提取待清算款。'],
  ['cleared', '余额 21,652 CR，机库里还剩一件。'],
  ['plate', '蜂巢附甲板 I 增重 360 吨。'],
  ['tech', '科技 II 型增重 395 吨。'],
  ['faction', '砧星势力型增重 315 吨，要求损管 II。'],
  ['rank4', '导流 II 要求喷注调校 IV。'],
  ['rank2', '鹞风要求喷注调校 II。'],
  ['compare', '在同一中槽比较两种推进器。'],
  ['pair', '两个型号可同步旋转和拆解。'],
  ['details', '查看构造后，回到同一张对照表。'],
  ['source', '势力成品也可以从其他玩家手中购买。'],
  ['train', '查看各型号的技能要求和实际训练进度。'],
  ['qualified', '训练完成。导流 I 已满足装舰要求。'],
  ['trial', '把刚才留下的那件装到中槽一。'],
  ['invoice', '使用机库实物，本次无需再采购。'],
  ['fitted', '装舰完成。余额依然是 21,652 CR。'],
  ['depart', '离港，开始试飞。'],
  ['orbit', '选中空间站，设定 5 km 环绕。'],
  ['flight', '按 Alt + F1，开启中槽一的加力燃烧器。'],
  ['coast', '加力周期结束，观察速度回落。'],
].filter(([id]) => Object.hasOwn(scenes, id))
const stamp = (t) => new Date(Math.round(t * 1000)).toISOString().slice(11, 23)
const cues = ['WEBVTT', '']
lines.forEach(([id, message], i) => {
  const t = scenes[id],
    next = i + 1 < lines.length ? scenes[lines[i + 1][0]] : length
  assert.ok(next > t + 0.2, id)
  cues.push(stamp(t) + ' --> ' + stamp(Math.min(t + 5, next - 0.02)), message, '')
})
send('../first-order-141.vtt', cues.join('\n'))
console.log(lines.length, 'cues', marks.length, 'chapters', length.toFixed(3), 's')
