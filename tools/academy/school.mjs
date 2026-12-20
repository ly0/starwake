// The public landing page can list the curriculum without a running game.
// Start the verified process only for an explicit launch.
import { receivers } from './receivers.mjs'
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const base = dirname(fileURLToPath(import.meta.url))
const courses = [
  [
    'cast',
    '随舰投放',
    '锚定',
    '2–4 分钟',
    '航路署给你装好了一座引导塔。亲自驾驶运载舰，找一处安全的锚位，把塔送到霜降峰第十颗行星。',
    [
      '打开「精确选址」，选择潮汐引桥作参照，检查净距。',
      '点击「前往投放位」，等运载舰停在 50–75 km 内。',
      '采用锚点，预览并确认部署。锚定开始即达标。',
    ],
  ],
  [
    'contract',
    '港内委托',
    '锚定',
    '1–2 分钟',
    '在港内向工程驳船签发部署委托。你来决定引导塔的位置和朝向，货物与服务费按最终的部署单结算。',
    [
      '打开「精确选址」，以潮汐引桥为参照。',
      '调整坐标或朝向，确认净距至少 200 km，再采用锚点。',
      '核对费用与锚点，签发部署单。无需等待建成。',
    ],
  ],
  [
    'relay',
    '越过星海',
    '通航',
    '1–2 分钟',
    '潮汐引桥已与邻域的回声引桥配对。出发前比较两端的通行规则和能量成本，穿越星海。',
    [
      '在「跃桥航线」核对目的地、通行权和返航费用。',
      '选择「通过跃桥」，确认本次消耗。',
      '在对岸解除接收保护，或等待保护自然结束。',
    ],
  ],
  [
    'approach',
    '远港进场',
    '通航',
    '1–2 分钟',
    '你和长风引导塔在同一处轨道，相隔一千多公里。观察舰船转向、滑跃与制动，在引导塔外停船。',
    [
      '在「航路管制」选中长风引导塔。',
      '点击「滑跃至设施」，收起面板观察进场。',
      '等待到达，停在距外壳 5 km 内。',
    ],
  ],
  [
    'silence',
    '封锁航道',
    '管制',
    '5–7 分钟',
    '三座静默防线共用一个工作名额。启动一座，守候五分钟，观察引导塔何时真正离线。',
    [
      '选择海雾一号，查看燃料和开机条件。',
      '点击「开启干扰」并确认。预热期间信标仍在工作。',
      '等满五分钟，检查干扰已生效、长风引导塔已熄灭。',
    ],
  ],
  [
    'break',
    '重燃灯塔',
    '管制',
    '1–2 分钟',
    '海雾一号已经完成预热。解除星系干扰后，航路署还需要你恢复长风引导塔的引导服务。',
    [
      '查看海雾一号，检查当前干扰状态。',
      '点击「停止服务」，确认星系干扰已解除。',
      '改选长风引导塔，点击「点亮信标」并确认。',
    ],
  ],
  [
    'balance',
    '供能优先级',
    '调度',
    '1–2 分钟',
    '如果未来出现供能缺口，哪些服务最先得到保障？在主权中枢重新排列三项升级，让干扰系统取得第一顺位。',
    [
      '在主权中枢的「装配与供能」核对三项升级。',
      '选中排名第三的干扰升级，点击「置顶」。',
      '核对预览并确认，让干扰升级排在首位。',
    ],
  ],
  [
    'sweep',
    '近距勘察',
    '侦察',
    '2–5 分钟',
    '勘探舰停在主权中枢外两公里。用机载分析仪解读中枢，核实升级次序并将情报保存在舰内档案。',
    [
      '在「建筑侦察」锁定主权中枢，等待锁定完成。',
      '启动分析仪，从相邻节点探索，留意防御节点。',
      '找到并击破核心，获取中枢报告。中断后可以重连。',
    ],
  ],
  [
    'watch',
    '归潮护航',
    '驻港火控',
    '3–5 分钟',
    '白鹭号正载着温室的口粮穿过外环。接管归潮堡的防线，掩护运输舰通过检疫光束，平安驶进侧港。',
    [
      '在站内服务点「驻港火控」，再点「接应入港」接下白鹭号。',
      '点横切、远修、突击目标锁定。读秒结束按 Shift + F1 连射，第二波同时锁两艘。',
      '末波检查近防范围，按 F2 确认齐射。留在火控席直到入港结算。',
    ],
  ],
  [
    'arc',
    '弧光验收',
    '城塞末日投射',
    '1–2 分钟',
    '六艘退役旗舰已拖到归潮堡外。投射器只能放电一次，沿舰列寻找能串起全部舰体的首击位置。',
    [
      '进入「驻港火控」，在右侧选择「退役 01 · 恒火」，点击锁定。',
      '核对预计命中 6 艘，试试「弧链全景」。按 F1 查看顺序，确认蓄能。',
      '观察 13.75 秒倒计时和各次跳弧，等全部退役舰解体。漏舰可重开本场。',
    ],
  ],
  [
    'signal',
    '来波辨频',
    '定向电子战',
    '1–2 分钟',
    '满江驾驶恒火号驶入测试航道。从归潮堡辨认旗舰的感应频段，装上匹配的脚本，读取驾驶舱回传的干扰和速度变化。',
    [
      '接管驻港火控，选满江，按 L 锁定。等四根频段柱出现。',
      '在 F1 机架选雷达定频，点「装入脚本」。核对强度 72。',
      '对满江先后按 F1 和 F2，接收阻塞和停滞两次回传。',
    ],
  ],
  [
    'ripple',
    '两船之间',
    '空域投射',
    '约 1 分钟',
    '满江和层帆的船高差 14 km。找出能同时覆盖两艘船的坐标，用一台涟波投射器放电，等两艘船各自回报。',
    [
      '接管驻港火控，选满江，按 F1 打开标定台。无需锁定。',
      '保留 X、Y 坐标，把 Z 调到 0。核对满江和层帆都在名单内，再确认投射。',
      '等 20 秒，看两艘船同时回报。漏舰可用 F2 重新标定。',
    ],
  ],
  [
    'undertow',
    '逆浪出航',
    '封锁场脱离',
    '约 1 分钟',
    '这次由舟远操作归潮堡。你在飞砾号的驾驶舱里，监视位置固定的预警球面，在封锁场生效后驾驶轻舰离开。',
    [
      '保持停船，点上方「请求投射」。让舟远确认你当前的位置。',
      '等 20 秒。预警结束后，确认场界仪显示「牵滞中」。',
      '点「驶出场界」，等舰船加速并越过边界。限时为场的 60 秒寿命。',
    ],
  ],
  [
    'sortie',
    '雨蝶列阵',
    '中队放飞',
    '1–3 分钟',
    '归潮堡外侧的引航灯亮了。让重型雨蝶和轻型斑斓从两个泊位同时出发，留下纸鸥待命。练习在队形里改航，再指挥两队回港。',
    [
      '接管「驻港火控」后按 G。在 01 管旁点 03，多选两队并放飞。',
      '保持两队联动，点「设航点」，选 5 km 和仰角，点「前往航点」。',
      '可随队观察。按 R 召回两队，在火控席等 18 架全部入管。',
    ],
  ],
  [
    'aircover',
    '白鹭的护翼',
    '航道警戒',
    '5–7 分钟',
    '运输舰将在归潮堡外减速。调遣五支轻型中队，提前赶到进港航道，拦下三波劫掠者。用机群保护白鹭号，入港后核对每一管的战果。',
    [
      '接管「驻港火控」按 G。「选待命」放飞五队，点航道集结下的「白鹭号」。',
      '点「编队推进」。约两分钟后显示「已就位」，再点「接应入港」选白鹭号。',
      '点红色舰名逐一锁定，优先打远修。每换一艘都点「接战 ×5」，在席等结算。',
    ],
  ],
]
const catalog = courses.map(([course, name, topic, time, story, steps], i) => ({
  course,
  plan: { id: i + 1, name, topic, time, story, steps },
}))
async function blueprint(binary, item) {
  if (!catalog.includes(item)) throw Error('未知演习')
  const { stdout } = await exec(binary, ['-rehearsal', item.course], {
    cwd: dirname(binary),
    timeout: 12000,
    maxBuffer: 1024 * 1024,
    windowsHide: true,
  })
  const p = JSON.parse(stdout)
  if (
    p.course !== item.course ||
    ['stops', 'states', 'pilotIds', 'pilotNames'].some((k) => p[k]?.length !== 3) ||
    !p.universe
  )
    throw Error('演习世界准备失败')
  return p
}
export async function school(game, assets) {
  for (const [name, type] of [
    ['academy.html', 'text/html'],
    ['academy.css', 'text/css'],
    ['academy.js', 'text/javascript'],
  ]) {
    assets.set('/' + name, [join(base, name), type + '; charset=utf-8'])
  }
  for (const [key] of courses) {
    assets.set('/yard/' + key, [join(base, 'art', key + '.webp'), 'image/webp'])
  }
  return {
    ...game,
    roster: catalog,
    catalog,
    blueprint,
    receivers,
    attach: await readFile(join(base, 'coach.js'), 'utf8'),
    routes: new Set(catalog.map((x) => '/?yard=' + x.course)),
  }
}
