// Destinations are a closed list of panels or instruments. There are no
// purchase, navigation, fitting, messaging or helm commands in this module.
import { num } from './icons.js'
import { slots, idOf, unpack } from './fitdata.js'
import { benefits } from './fitmedia.js'
import { injected } from './education.js'
import { drawingCard } from './drawinglink.js'
import { gridOf, systemOf, portName, stars, isPort, gateDest, herePort, gateWay } from './galaxy.js'
import { orbitOf } from './astrometry.js'
import { resolveDrive, thresholdTime } from './propulsion.js'
import { entryKey, skyCard } from './starseek.js'

const deskKeys = {
  fitting: 'I',
  outfit: 'Alt+F',
  queue: 'K',
  design: 'U',
  desk: 'B',
  hold: 'Alt+C',
  ledger: 'Y',
  story: 'J',
  accord: '[',
  convoy: 'O',
  rescue: 'Alt+K',
  scanner: 'X',
  home: 'G',
  roster: 'F',
  inbox: 'N',
  planner: 'M',
  travel: 'Alt+M',
  regatta: 'Alt+Y',
  parallax: 'Alt+T',
  orbits: '。',
  bookmarks: 'Shift+B',
  packets: 'Alt+L',
  medals: ']',
}
const alias = {
  bluefit:
    '配船 方案库 整套配装 试装 试航 舰船方案 装备 方案码 换装 推进 惯性 加速度 速度 质量 refit build preset fitting loadout simulator',
  outfit: '装配 槽位 试装 模拟 装备 方案 高槽 中槽 低槽 配装 挂点 试航 fitting simulator',
  fitting: '配装 换装 模块 导航 惯性 加速度 制动 加速器 速度 质量 fit fitting modules',
  fleet: '购买舰船 买船 换船 船厂 舰库 hangar shipyard',
  core: '强化 核心 升级',
  cover: '保险 保单',
  paint: '涂装 外观 染色 皮肤 skin',
  design: '制作 蓝图 制造 配方 工业 备料 blueprint',
  jobs: '制造 工单 队列',
  surface: '殖民 地表 采集 开发',
  holdings: '殖民地 产出',
  queue: '训练 学习 技能 排队 skill',
  plans: '技能计划 装配技能 先决条件 训练计划 skill plans',
  ranks: '等级 技能',
  desk: '行情 买卖 交易 市场 价格 market',
  parcel: '买船 卖船 收船 舰船市场 寄售 挂单 打包 重新包装 整装合同 船厂 补给包 玩家卖单',
  merchant: '跑商 贸易 差价 货运',
  book: '限价 订单 交易',
  open: '挂单 出售',
  quay: '面对面 直接交易',
  hold: '背包 仓库 货物 库存 货梯 拆分 装卸 存入 多选 随舰 cargo inventory',
  vault: '仓库 存放 取回',
  assets: '仓库 我的物品 资产 asset',
  packets: '班轮 邮包 物流 托运',
  ledger: '钱 余额 账单 账户 流水',
  fills: '交割 收据',
  transfer: '汇款 转账',
  story: '主线 教学 故事',
  accord: '剧情 选择 结局',
  offers: '日常 合同 任务',
  rescue: '救援 救生舱 生还者 鲸灯 TT41',
  relaySurvey: '通信 中继 勘测',
  convoy: '护送 商船 护航',
  freight: '合同 货运',
  scanner: '残骸 探针 扫描 信号',
  signals: 'NPC 舰船识别 舰影 信标',
  rift: '组队 裂隙',
  home: '组织 公司 公会',
  browse: '公会 军团 加入 招募',
  roster: '组队 邀请',
  meeting: '集合 航标 集结点',
  beacon: '本地 玩家',
  wing: '编队 跃迁 同行',
  inbox: '邮件 收件箱 信箱',
  write: '通信 私信 邮件',
  friends: '好友 名片',
  planner: '星图 导航 地图 规划 路线 自动驾驶 目的地 map',
  nearby: '星座 临近 跳数',
  orbits: '星球 卫星 空间站 星门 行星 距离 轨道图',
  parallax: '天文 星表 视差 测量',
  travel: '足迹 到访 记录',
  regatta: '赛艇 竞速 计时',
  bookmarks: '坐标 收藏 位置 书签 bookmark',
  atlas: '星域 势力',
  ranges: '飞行 参数 环绕 距离',
  identity: '昵称 改名 呼号 头衔',
  medals: '成就 称号 荣誉',
  account: '存档 恢复 备份 找回驾驶员 重新打开 窗口 关窗 选择角色 身份文件 swi',
  preferences: '画面 音效 音量 声音 界面',
  manual: '按键 快捷键 帮助 键盘 操作 教程 跟镜 航迹盘 锁定通道 测矿仪 定量采集 备料',
  guide: '新手 教程 学院',
}
const tools = [
  [
    'lens',
    '黑洞观测',
    'lensHole',
    'Alt+B',
    '引力透镜 吸积盘 光谱 光路',
    '查看星表中的黑洞，比较不同观测位置下的光路与颜色。',
  ],
  [
    'watch',
    '总览方案',
    'overview',
    'Alt+O',
    '排序 定制 筛选 列 预设 标签 多窗口 独立总览 overview',
    '可保存 20 套筛选与数据列。宽屏下右键标签或拖到空处打开独立窗口。',
  ],
  [
    'recognition',
    '舰标图例与舰型识别',
    'p:carrier',
    '',
    '总览 识别卡 舰级 舰体大小 全长 同尺对照 泊位 参照 驾驶员 NPC',
    '从舰标认出舰级，把两艘船放在同一比例下比较，并核对建筑的泊位类型。',
  ],
  [
    'overviewShare',
    '总览分享与备份',
    'watchWindows',
    '',
    '导入 导出 分享方案 历史 恢复替换 聊天链接',
    '分享总览方案和窗口分组，预览收到的配置，或恢复上次替换前的设置。',
  ],
  [
    'throttle',
    '航速控制',
    'boost',
    'Alt+A',
    '惯性 反推 加速度 减速 制动 速度 调速 停船',
    '检查当前质量、惯性和滑行距离，在航行时预估停车位置。',
  ],
  [
    'track',
    '并航仪',
    'fleet',
    'Alt+R',
    '轨迹 预测 速度 相遇 并行',
    '先在本地选中一艘飞行中的舰船，再比较未来六秒的相对轨迹。',
  ],
  [
    'launch',
    '领航艇接引',
    'ferry',
    'Alt+P',
    '引航 雁灯 星门',
    '在空间站或星门附近选择目的地，预览领航艇的接引航线。',
  ],
  [
    'air',
    '随航提示',
    'scan',
    'Alt+X',
    '主线 航篇 任务 教程 新手 引导 代理人',
    '接通当前章节的联络人，查看就近目标、惯性滑行和交付条件。',
  ],
  ['replay', '航程回放', 'log', 'Alt+J', '航程记录 复盘 回看 录像', '重看本次连接中记录的最近一段航程。'],
]
const productName = { module: 'modules', ship: 'hulls', good: 'goods' }
const panel = (page, tab, other = {}) => ({ page, opts: { tab, ...other } })
const art = { desk: '#7dd5e8', goods: '#e5ba81', ship: '#a8c9fb', private: '#7cdcc5' }
const amount = (n) => num(n) + ' 单位'
const cr = (n) => num(n) + ' CR'
const aliasDrive = ['惯性 加速度 制动 减速', '速度 质量 船体', '速度 增压 喷射', '巡航 加速 速度']
const driveMods = (id) => (id >= 17 ? aliasDrive[id - 17] || '' : '')
function craft(h, c, id) {
  const drive = h.drive && resolveDrive(h.drive, h.speed, [], c.modules, [])
  return {
    image: ['ship', id],
    text: h.lore,
    meta: h.code,
    fields: [
      ['全长', num(h.length) + ' m'],
      ['基础航速', num(h.speed) + ' m/s'],
      ['基础质量', drive ? num(drive.mass) + ' kg' : '—'],
      ['静止至 75%', drive ? thresholdTime(drive).toFixed(1) + ' s' : '—'],
    ],
  }
}
function series(s) {
  const b = s.brief,
    c = s.catalog,
    list = [],
    m = s.self
  if (!c || !b || !m) return list
  const state = b.career
  function add(kind, section, i, name, sub, icon, target, attr = {}) {
    list.push({ section, key: kind + i, kind, name, sub, icon, target, idx: i, tint: art[section], ...attr })
  }
  const recipes = c.recipes
  function craftLink(kind, product) {
    const item = recipes.findIndex((t) => t.kind === kind && t.product === product)
    return item >= 0 ? panel('industry', 'design', { item }) : null
  }
  c.hulls.forEach((h, item) =>
    add('hull', 'ship', item, h.name, h.family + ' · ' + h.role, 'ship', panel('ship', 'fleet', { item }), {
      ...craft(h, c, item),
      alias: h.code + ' ' + h.family + ' 机库 飞船 ' + (item === state.active ? '当前驾驶 本舰' : ''),
      extra: craftLink('ship', item),
      open: '查看舰船',
      tint: h.palette,
    }),
  )
  c.npcHulls?.forEach((h, j) =>
    add(
      'npc',
      'ship',
      j,
      h.name,
      h.family + ' · ' + h.code,
      'trader',
      panel('scan', 'signals', { item: 8 + j }),
      {
        alias: 'npc ' + h.family + ' ' + h.code + ' ' + h.maker + ' ' + h.role,
        image: ['ship', 8 + j],
        meta: h.code,
        text: h.memo,
        fields: [
          ['全长', num(h.length) + ' m'],
          ['建造方', h.maker],
          ['职责', h.role],
        ],
        open: '查看舰影档案',
        tint: '#' + h.paint,
        extra: j === 10 && s.features?.rescue ? panel('tasks', 'rescue') : null,
        other: '鲸灯搜救',
      },
    ),
  )
  if (s.features?.equipment && c.hardware) {
    const drawing = unpack(s, state.equipment?.ships?.[state.active])
    c.hardware.forEach((g, id) => {
      if (!id) return
      const times = drawing?.slots.filter((raw) => idOf(raw) === id).length || 0
      const desc =
        benefits(s, id, state.ranks).join(' · ') ||
        c.emitters?.[id - 21]?.detail ||
        c.modules[id]?.text ||
        g.category
      add(
        'mod',
        'ship',
        id,
        g.name,
        slots[g.position] + ' · ' + g.category,
        g.icon,
        panel('ship', 'outfit', { equipment: id }),
        {
          alias: [
            '设备 模块 装配',
            slots[g.position],
            g.category,
            c.modules[id]?.family || '',
            driveMods(id),
            id === 19 ? 'MWD' : g.active === 'boost' ? 'AB 推进器' : '',
            g.corp ? '势力 LP ' + c.workshops[g.corp - 1].name : g.edition === 'two' ? '科技 II T2' : '',
          ].join(' '),
          image: ['hardware', id],
          text: desc,
          meta: slots[g.position],
          fields: [
            ['类型', g.category],
            ...(g.position === 3
              ? [['校准值', g.calibration + ' 点']]
              : g.position < 3
                ? [
                    ['CPU', g.cpu + ' tf'],
                    ['能量栅格', g.pg + ' MW'],
                  ]
                : [['带宽', '15 Mbit/s']]),
            [
              '价格',
              g.corp
                ? g.lp + ' LP + ' + cr(g.cost)
                : g.cost
                  ? cr(g.cost)
                  : [21, 27, 32, 33].includes(id)
                    ? '初始配备'
                    : '需要制造',
            ],
            ...(times ? [['当前舰船', '已装配 ×' + times]] : []),
            ...(g.requires ? [['所需技能', c.skills[g.requires[0]].name + ' ' + g.requires[1] + ' 级']] : []),
          ],
          extra:
            s.features?.equipmentMarket && g.cost
              ? panel('market', 'parts', { item: id })
              : craftLink('module', id),
          open: '打开装配模拟',
        },
      )
    })
  } else
    c.modules.forEach((h, mod) => {
      if (!mod) return
      const slot = state.installed?.[state.active]?.indexOf(mod)
      add(
        'mod',
        'ship',
        mod,
        h.name,
        h.family + ' · ' + h.power + ' MW',
        h.icon,
        panel('ship', 'fitting', { mod, slot: slot >= 0 ? slot : 0 }),
        {
          alias: '设备 模块 装配 ' + h.family + ' ' + driveMods(mod),
          image: ['mod', mod],
          text: h.text,
          meta: '设备 ' + String(mod).padStart(2, '0'),
          fields: [
            ['类型', h.family],
            ['功率', h.power + ' MW'],
            ['授权费', h.cost ? cr(h.cost) : '需要制造'],
            ['状态', slot >= 0 ? '已装配' : state.devices & (1 << mod) ? '已授权' : '未获取'],
          ],
          extra: craftLink('module', mod),
          open: '打开装配模拟',
        },
      )
    })
  c.goods.forEach((g, item) =>
    add(
      'cargo',
      'goods',
      item,
      g.name,
      g.family,
      g.icon,
      g.tradable ? panel('market', 'desk', { item }) : panel('cargo', 'hold', { item }),
      {
        alias: g.family + ' 货物 商品 材料 ' + (g.tradable ? '交易 行情 市场' : '遗物 裂隙'),
        image: ['good', item],
        text: g.description,
        fields: [
          ['类别', g.family],
          ['基准价', g.tradable ? cr(g.base) : '不可交易'],
        ],
        extra: craftLink('good', item),
        open: g.tradable ? '查看行情' : '查看货舱',
      },
    ),
  )
  c.skills.forEach((h, item) =>
    add(
      'skill',
      'ship',
      item,
      h.name,
      h.group + ' · ' + (state.ranks[item] || 0) + ' 级',
      h.icon,
      panel('skills', 'queue', { item }),
      {
        text: h.effect,
        alias: '技能书 注入 研习 训练 ' + h.group + ' ' + h.effect,
        fields: [
          ['当前等级', (state.ranks[item] || 0) + ' / 5'],
          ...(s.features?.skillbooks
            ? [
                ['技能书', injected(s, item) ? '已注入' : '未注入'],
                ['市场基价', cr(h.price)],
              ]
            : [['基础学费', cr(h.price)]]),
        ],
        open: '查看技能',
      },
    ),
  )
  recipes.forEach((r, item) => {
    const h = c[productName[r.kind]][r.product]
    const ins = Object.entries(r.inputs).map(([k, n]) => [c.goods[+k].name, n])
    add(
      'recipe',
      'goods',
      item,
      h.name + '蓝图',
      '单批 ' + r.units + ' 件 · ' + r.seconds + ' 秒',
      'industry',
      panel('industry', 'design', { item }),
      {
        alias: '制造 生产 配方 ' + h.name + ' ' + ins.map((x) => x[0]).join(' '),
        image: [{ module: 'mod', good: 'good', ship: 'ship' }[r.kind], r.product],
        text: '投入 ' + ins.map(([name, n]) => name + ' × ' + n).join('、') + '。',
        fields: [
          ['每批产出', r.units + ' 件'],
          ['基础工时', r.seconds + ' 秒'],
          ['基础费用', cr(r.cost)],
        ],
        open: '查看蓝图',
      },
    )
  })
  c.paints?.forEach((h, paint) =>
    add('paint', 'ship', paint, h.name, h.source, 'tune', panel('ship', 'paint', { paint }), {
      text: h.note,
      alias: '涂装 外观 皮肤 ' + h.source,
      meta: '涂装 ' + String(paint).padStart(2, '0'),
      image: ['paint', paint],
      tint: h.light,
      open: '预览涂装',
    }),
  )
  c.campaign.forEach((h, item) => {
    const agent = c.agents[h.agent]
    add(
      'mission',
      'desk',
      item,
      h.title,
      '寂海航篇 · ' + agent.name,
      'tasks',
      panel('tasks', 'story', { item }),
      {
        text: h.hint,
        alias: '任务 主线 ' + agent.name + ' ' + agent.role + ' ' + agent.network,
        image: ['portrait', agent.portrait],
        meta: '第 ' + (item + 1) + ' 章',
        fields: [
          ['联络人', agent.name],
          ['报酬', cr(h.reward)],
          ['声望', '+' + h.standing],
        ],
        open: '查看航篇',
      },
    )
  })
  c.honors?.forEach((h, item) =>
    add(
      'medal',
      'desk',
      item,
      b.titles[item],
      h.tag + ' · ' + (b.ribbons & (1 << item) ? '已获授' : '未解锁'),
      'flag',
      panel('profile', 'medals', { item }),
      {
        alias: '称号 成就 勋章 荣誉 ' + h.tag,
        text: h.task,
        image: ['medal', item],
        open: '查看勋章',
      },
    ),
  )
  return list
}

export function library(s, directory) {
  const list = series(s)
  for (const { page, tab, group, name, glyph } of directory) {
    const key = 'p-' + page + '-' + tab
    list.push({
      section: 'desk',
      kind: 'tool',
      key,
      name,
      sub: group,
      icon: glyph,
      tint: art.desk,
      alias: [page, tab, group, alias[tab] || ''].join(' '),
      // Keep established short forms stable when a new tab contains the same word.
      exact:
        tab === 'outfit'
          ? ['装配', '配装', 'fitting']
          : tab === 'fitting'
            ? ['配装', 'fitting']
            : tab === 'bluefit'
              ? ['方案库', '配船', 'refit']
              : undefined,
      shortcut: deskKeys[tab],
      target: panel(page, tab),
      open: '打开' + name,
      meta: group,
      text: shortNotes[tab] || '从「' + group + '」进入「' + name + '」。',
    })
  }
  for (const [view, name, icon, shortcut, words, text] of tools) {
    if ((view === 'launch' && !s.features?.pilotage) || (view === 'track' && !s.features?.inertia)) continue
    list.push({
      section: 'desk',
      kind: 'tool',
      key: 'v-' + view,
      name,
      sub: '驾驶舱 · ' + (shortcut || '空间总览'),
      icon,
      shortcut,
      alias: words,
      text,
      target: { view },
      open: '打开' + name,
      tint: art.desk,
    })
  }
  for (const row of list) entryKey(row)
  return list
}
const shortNotes = {
  fitting: '预览模块对舰船质量、推力、功率和加速时间的影响。',
  planner: '比较不同的航线，检查安全等级、星门数量与系内折航距离。',
  parallax: '在两个航区拍摄同一颗恒星，用视差计算距离。',
  rescue: '协助漂航的鲸灯号转移乘员，送回安全的空间站。',
  orbits: '查看行星、卫星、空间站与星门的实际间距，比较不同落点。',
  assets: '汇总各空间站寄存的货物和数量，查看返航路线。',
  fleet: '查看各舰体的性能、价格与机库状态。',
  design: '查看每份蓝图的原料清单、基础工时和费用。',
  jobs: '查看各项制造任务的进度与交付地点。',
  desk: '对比星港收购价、出售价与相邻市场的报价。',
  bookmarks: '在星系里标记自己的三维位置，查看已保存的坐标。',
}
export function personal(s) {
  const list = [],
    b = s.brief,
    g = s.catalog?.goods
  if (!b || !g || !s.self || !s.scene) return list
  for (const d of b.career.designs || []) {
    const entry = drawingCard(s, d)
    if (entry) list.push(entry)
  }
  for (const [pin, m] of (b.career.markers || []).entries()) {
    list.push({
      kind: 'mark',
      key: 'mark' + pin,
      section: 'private',
      name: m.name,
      sub: stars[m.id].name + ' · 个人航标',
      id: m.id,
      way: m.orbit ?? 0,
      icon: 'flag',
      tint: art.private,
      text: '个人航标',
      target: panel('map', 'bookmarks', { pin }),
      open: '查看航标',
      alias: '收藏 书签 bookmark',
    })
  }
  function add(item, n, loc) {
    if (!n || n < 0 || !g[item]) return
    const data = g[item],
      stored = loc != null
    const address = stored
      ? { id: systemOf(loc), way: gridOf(loc) }
      : { id: s.scene.sector.id, way: orbitOf(s) }
    const sub = stored ? portName(loc) : '随舰货舱'
    const target = stored
      ? panel('cargo', loc === herePort(s) ? 'vault' : 'assets', { warehouse: loc, item })
      : panel('cargo', 'hold', { item })
    list.push({
      ...address,
      kind: stored ? 'stock' : 'hold',
      key: (stored ? 'stock' + loc : 'hold') + '-' + item,
      section: 'private',
      name: data.name,
      sub: sub + ' · ' + amount(n),
      meta: sub,
      icon: 'cargo',
      tint: art.private,
      alias: '我的 个人 资产 ' + data.family + ' ' + stars[address.id].name,
      fields: [
        ['数量', amount(n)],
        ['类别', data.family],
      ],
      text: data.description,
      image: ['good', item],
      target,
      open: stored ? '查看仓库' : '查看货舱',
      extra: stored
        ? panel('map', 'planner', { item: address.id, arrival: address.way })
        : data.tradable
          ? panel('market', 'desk', { item })
          : null,
      other: stored ? '预览航线' : '查看行情',
    })
  }
  for (let i = 0; i < g.length; i++) add(i, i ? b.career.items?.[i] : s.self.cargo)
  for (const a of s.exchange?.assets || []) if (isPort(a.id)) a.items.forEach((v, i) => add(i, v, a.id))
  for (const row of list) entryKey(row)
  return list
}
export function recommendations(s, extra) {
  const id = s.scene.sector.id,
    way = orbitOf(s)
  const get = (key) => extra.find((a) => a.key === key)
  const port = skyCard(id, way)
  return [
    skyCard(id),
    port,
    get('hull' + (s.self.class || 0)),
    get('p-map-planner'),
    get('v-watch'),
    get('p-ship-outfit') || get('p-ship-fitting'),
    get('p-cargo-assets'),
    get('p-market-desk'),
    get('p-tasks-rescue'),
    get('v-lens'),
    get('p-map-parallax'),
    get('p-settings-manual'),
  ].filter(Boolean)
}
// For a port, an integer is a berth. For a gate or a body the plan must
// terminate in space on the source side. Crossing is a separate decision.
export function routeTarget(row) {
  if (row.way == null) return null
  return row.kind === 'port' || row.kind === 'stock' ? row.way : { orbit: row.way }
}
export function destinations(row) {
  if (row.target)
    return [row.target, row.extra]
      .filter(Boolean)
      .map((x, i) => ({ ...x, label: i ? row.other || '查看蓝图' : row.open }))
  const { id, kind, way } = row,
    sky = stars[id]
  if (!sky) return []
  const group = kind === 'region' || kind === 'group'
  const orbit = {
    ...panel('map', 'orbits', { system: id, way }),
    label: way != null ? '定位到轨道图' : '星系轨道',
  }
  const plan = {
    ...panel('map', 'planner', { item: id, arrival: routeTarget(row), ...(group ? { scope: kind } : {}) }),
    label: group ? '在星图中查看' : '预览航线',
  }
  const actions = group ? [plan] : way == null ? [plan, orbit] : [orbit, plan]
  if (sky.star === 5 && kind === 'star') actions.push({ view: 'lens', id, label: '黑洞观测' })
  if (kind === 'gate')
    actions.push({
      ...panel('map', 'orbits', { system: gateDest(sky, way), way: gateWay(gateDest(sky, way), id) }),
      label: '查看对端星系',
    })
  return actions
}
