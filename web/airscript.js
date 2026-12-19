// The campaign is server-owned. Cards only describe one possible next step.
// Use live data, including the current grid, instead of caching an order.
import { items, cargo, enemies, progressFor } from './ui.js'
import { leg, orbitOf, separation } from './astrometry.js'
import { herePort, portName, stars } from './galaxy.js'

const signed = [
  '星砂够了。先把这份采集单交给我，再听霍衍报进港灯。',
  '船已经停稳。第一炉玻璃交给你来烧。',
  '玻璃里映出的光，多了一束。萨伊在听。',
  '那段频率又出现了。去找发信的人。',
  '邮筒里没有收件人，只有半枚密钥。',
  '识别灯熄了。让我把这份记录转给调度台。',
  '两座星门之间，十一秒的空白还在。',
  '凭据到手。边界仓库已把日志转给泊鸥。',
  '找到了，是邮船的黑匣子。多谢你没丢下它。',
  '铭牌已经刻好。新船会记得你的名字。',
  '封蜡完好。两半密钥终于在同一座港口了。',
  '两封信相差七十年，却写在同一个晚上。',
  '警报止住了。这里的航标开始重新闪光。',
  '出口已经畅通。带着那段影像，回家吧。',
  '最后一盏灯亮了。往后这条航线，由你来命名。',
]
const chart = (label = '星系图') => page(label, 'map', { tab: 'orbits' })
const page = (label, name, options = {}) => ({ label, page: name, options })
const fly = (label, op, e, key) => ({ label, op, target: e?.id, key })
const openBook = page('航篇', 'tasks', { tab: 'story' })
const pulse = fly('发射探针', 'scanPulse', null, 'F6')
const halt = fly('停船', 'stop', null, '空格')
const space = ['mine', 'scan', 'recover', 'kill', 'jump', 'salvage', 'surge']
const dockside = ['dock', 'sell', 'commission', 'forge']
const nearest = (s, filter) => {
  let found
  for (const e of s.entities) if (filter(e) && (!found || e.distance < found.distance)) found = e
  return found
}
function air(text, order, side = openBook, focus) {
  return { text, buttons: [order, side].filter(Boolean), focus }
}
function clearHold(s) {
  return air(
    '先给回收物留出空舱。可在站内把物资转到仓库。',
    s.self.docked ? page('港内仓库', 'cargo', { tab: 'vault' }) : returnToPort(s),
    page('货舱', 'cargo'),
  )
}
function returnToPort(s) {
  const port = s.entities.find((e) => e.kind === 'station')
  if (port) return fly('停靠本港', 'dock', port, 'F5')
  return orbitOf(s) ? fly('折航回主港', 'dock', null, 'F5') : chart('选择空间站')
}
function forJob(s, job) {
  const queue = page('生产队列', 'industry', { tab: 'jobs' })
  const local = job.dock === herePort(s)
  if (!local)
    return air(
      `货物需在原厂领取。查阅队列，返航至${portName(job.dock)}。`,
      queue,
      page('规划', 'map', { item: job.dock, berth: true }),
    )
  if (!s.self.docked) return air('这座港口有你的生产单。停靠后从队列提货。', returnToPort(s), queue)
  if (!job.ready) return air('生产线正在运转。完工后记得提货，出库才算交单。', queue)
  const recipe = s.catalog.recipes[job.recipe]
  const need = recipe.kind === 'good' ? recipe.units * job.count - (s.self.capacity - items(s.self)) : 0
  if (need > 0)
    return air(
      `产品已完工，货舱还差 ${need} m³。先把多余物资转到仓库。`,
      page('港内仓库', 'cargo', { tab: 'vault' }),
      queue,
    )
  return air('产品已完工。在生产队列确认领取，提货后才记录进度。', queue, page('货舱', 'cargo'))
}
function navigator(s, evt, index) {
  const m = s.self,
    c = s.brief.career,
    op = m.action,
    free = m.capacity - items(m)
  const ship = page('机库与采购', 'ship', { tab: 'fleet', item: 1 })
  const yard = page('工业台', 'industry', { tab: 'design', item: 0 })
  const orders = c.jobs || []
  const trial =
    s.features?.lightRun && s.entities.some((e) => e.kind === 'station')
      ? { label: '试航', desk: true }
      : openBook
  if (m.lightRun || s.brief.trial) return air('保持赛道，完成本次航程后再继续追踪。', openBook, null)
  if (['cross', 'slip', 'jump', 'align', 'standby'].includes(op))
    return air('保持航向。抵达后我会重新核对航点。', openBook, null)
  if (evt === 'forge' && orders.length)
    return forJob(
      s,
      orders.find((j) => j.ready && j.dock === herePort(s)) ||
        orders.find((j) => j.dock === herePort(s)) ||
        orders[0],
    )
  if (m.docked && (evt === 'mine' || evt === 'recover' || evt === 'salvage') && free <= 0) return clearHold(s)
  if (m.docked && (space.includes(evt) || evt === 'dock')) {
    const line =
      evt === 'dock'
        ? '这份进港单刚刚生效。离港后重新停靠，才能留下记录。'
        : evt === 'scan'
          ? '带上探针。离港后按 F6 扫描，保留 18 点电容。'
          : evt === 'kill' || evt === 'surge'
            ? '确认装备和维修状态，再出港。需要支援可以先找队友。'
            : '目标在港外。离港后我会给你新的方位。'
    return air(line, fly('离港', 'undock', null, 'D'), trial)
  }
  if (!m.docked && dockside.includes(evt)) {
    const port = s.entities.find((e) => e.kind === 'station')
    if (!port && orbitOf(s)) {
      const hop = leg(s.scene.sector.id, orbitOf(s), 0, m.class || 0)
      return air(
        `本航区没有泊位。主港在 ${separation(hop.au)} 外，折航后会自动接近停靠。`,
        returnToPort(s),
        chart('其他站'),
      )
    }
    if (!port) return air('等航区坐标同步，再选择空间站。', chart('选择空间站'))
    if (op === 'dock') return air(`正在进入${port.name}。引航系统会减速，等停靠完成。`, halt, trial, port)
    return air(
      evt === 'dock'
        ? index === 1
          ? '让引航系统带你进港。它会在泊位前减速，别急着按停船。'
          : '最后一程。选一座港口，把影像带回档案室。'
        : '先停靠空间站，再办理这笔业务。',
      returnToPort(s),
      trial,
      port,
    )
  }
  switch (evt) {
    case 'mine': {
      if (free <= 0) return clearHold(s)
      const valid = (e) => e.kind === 'asteroid' && e.hp > 0
      const running = op === 'mine'
      const e = running
        ? s.entities.find((x) => x.id === m.target)
        : nearest(s, (x) => valid(x) && !x.variant) || nearest(s, valid)
      if (!e && running) return air('正在核对新的矿脉坐标。', halt)
      if (!e) {
        const system = s.scene.sector.id
        const ore = stars[system].belts.find(([, material]) => material === 0)?.[0]
        if (ore == null || ore === orbitOf(s))
          return air('矿脉已采空，等候补给或改选另一条矿带。', fly('选择矿带', 'findBelt'))
        const km = leg(system, orbitOf(s), ore, m.class || 0)
        return air(
          '星砂矿带在 ' + separation(km.au) + ' 外。折航抵达后选中矿脉，按 F2 接近并开采。',
          fly('折航至星砂矿带', 'oreTrip'),
          fly('其他矿带', 'findBelt'),
        )
      }
      if (running)
        return air(
          e.distance > 2
            ? '接近矿脉中。进入 2 km 采集圈后会自动减速。'
            : '采集链路已接通。够数后先领取报酬，再进港。',
          halt,
          page('货舱', 'cargo'),
          e,
        )
      return air(
        e.variant
          ? '星砂暂时采空了。这里的其他矿物同样能交单。'
          : '我标出了星砂。点「采集」就会靠近矿脉，留 20 份给熔炉。',
        fly('采集', 'mine', e, s.selected === e.id ? 'F2' : ''),
        trial,
        e,
      )
    }
    case 'forge': {
      const ore = cargo(s, 0),
        recipe = s.catalog.recipes[0],
        need = recipe.inputs[0]
      if (ore < need)
        return air(
          `随舰星砂 ${ore}/${need}。可从仓库提取，或在市场补足 ${need - ore} 份。`,
          page('港内仓库', 'cargo', { tab: 'vault' }),
          page('市场', 'market', { tab: 'desk', item: 0 }),
        )
      return air(
        `随舰星砂 ${ore}/${need}。用折光玻璃蓝图排产一批，完工再提货。`,
        page('玻璃蓝图', yard.page, yard.options),
        page('队列', 'industry', { tab: 'jobs' }),
      )
    }
    case 'scan':
    case 'recover':
    case 'surge': {
      const survey = page('信号分析', 'scan')
      const rift = page('裂隙行动', 'scan', { tab: 'rift' })
      if (m.sectorScan) return air('探针已发出。等频谱稳定，不用重复发射。', survey)
      if (evt === 'surge' && s.scene.rift) {
        const { wave, next } = s.scene.rift
        if (!wave) return air('舰队集结中。第一波信号即将抵达，先检查护盾和电容。', rift)
        if (next > 0) return air(`第 ${wave} 波已清除。留在裂隙旁，准备迎接第 ${wave + 1} 波。`, rift)
        const e = nearest(s, (x) => x.kind === 'warden') || nearest(s, (x) => x.kind === 'raider')
        if (!e) return air(`第 ${wave} 波。留意下一批信号，裂隙仍未关闭。`, rift)
        const pick =
          m.fire === e.id || (op === 'attack' && m.target === e.id)
            ? fly('停火', 'cease')
            : { label: '选中目标', pick: e.id }
        return air(
          `裂隙第 ${wave} 波。${e.kind === 'warden' ? '留意守望者的脉冲预警。' : '保持队形，留意护盾。'}`,
          pick,
          rift,
          e,
        )
      }
      if (evt === 'surge' && op === 'breach') return air('正在接近裂隙，保持引航直到行动开始。', halt, rift)
      if (evt === 'surge' && s.entities.some((e) => e.kind === 'breach'))
        return air('裂隙已定位。先整备，再邀请队友共同完成三波行动。', rift, page('舰队', 'fleet'))
      if (evt === 'recover') {
        if (free <= 0) return clearHold(s)
        if (m.signal) return air('对照上方的参考波形，点选相同的那条。每次尝试消耗 4 点电容。', halt, null)
        if (op === 'recover')
          return air(
            '接近邮筒后会显示三条波形，找出和参考线重合的那条。',
            halt,
            null,
            s.entities.find((e) => e.id === m.target),
          )
        const e = nearest(s, (e) => e.kind === 'echo')
        if (e)
          return air(
            index === 11
              ? '还差 ' + (s.catalog.campaign[index].qty - c.achieved) + ' 份记录。接近下一处遗迹，保留电容。'
              : '这里还有一只邮筒在发信。接近后比对波形。',
            fly('接近解码', 'recover', e),
            survey,
            e,
          )
      }
      if (m.energy < 18) return air('电容不足。等它恢复到 18 点再发射探针。', survey)
      if (index === 11 && c.achieved > 0)
        return air('已收到第一段记录。现有邮筒已空，再发探针寻找第二段。', pulse, survey)
      return air(
        evt === 'scan'
          ? '发射一枚探针，听听航标以外的声音。消耗 18 点电容。'
          : '本地还没找到目标。先发射探针，再检查信号分析。',
        pulse,
        survey,
      )
    }

    case 'kill':
    case 'salvage': {
      if (evt === 'salvage') {
        if (free <= 0) return clearHold(s)
        if (op === 'salvage')
          return air(
            '保持回收链路。传输完成前不要离开残骸。',
            halt,
            null,
            s.entities.find((e) => e.id === m.target),
          )
        const e = nearest(s, (e) => e.kind === 'wreck')
        if (e)
          return air(
            '残骸仍有信号。接近后保持打捞，别让它漂走。',
            fly('接近打捞', 'salvage', e),
            page('货舱', 'cargo'),
            e,
          )
      }
      const active = m.fire || (op === 'attack' && m.target)
      if (active)
        return air(
          '留意护盾和电容。需要中止接战时点停火。',
          fly('停火', 'cease'),
          openBook,
          s.entities.find((e) => e.id === active),
        )
      const e = nearest(s, (e) => enemies.includes(e.kind) && e.hp > 0)
      if (!e) {
        const rift = page('裂隙行动', 'scan', { tab: 'rift' })
        if (s.scene.rift) return air('行动正在进行。下一批信号出现时，我会更新追踪。', rift, openBook)
        if (op === 'breach') return air('正在接近裂隙。队伍集结后再选择目标。', halt, rift)
        if (m.sectorScan) return air('探针已发出。等频谱稳定，再查看裂隙。', page('信号分析', 'scan'))
        if (!s.entities.some((x) => x.kind === 'breach')) {
          if (m.energy < 18)
            return air('本地没有敌舰。等待电容恢复到 18 点，再发射探针。', page('信号分析', 'scan'))
          return air('本地没有敌舰。先发射探针寻找裂隙，也可选择航路护航。', pulse, chart('寻找航区'))
        }
        return air('发现裂隙。先在行动面板选择难度，接近后等待第一波信号。', rift, chart('寻找航区'))
      }
      return air(
        evt === 'salvage'
          ? '还没有残骸。先解决敌对目标，等信号出现再打捞。'
          : '选中后再决定是否按 F1 接战。留意距离，随时准备修复。',
        { label: '选中目标', pick: e.id },
        openBook,
        e,
      )
    }
    case 'jump':
      return air(
        '开星图核对目的地安等，再选一座相邻星系。到门前还需过门。',
        page('规划航线', 'map'),
        chart('查看星门'),
      )
    case 'sell': {
      const list = s.catalog.goods.map((_, i) => cargo(s, i))
      const most = list.indexOf(Math.max(...list))
      if (list[most] <= 0)
        return air(
          '没有可售商品。可从仓库提取，或去矿带采集。',
          page('港内仓库', 'cargo', { tab: 'vault' }),
          page('市场', 'market', { tab: 'desk' }),
        )
      return air(
        `还差 ${s.catalog.campaign[index].qty - c.achieved} 件。卖给港口才算，玩家间转手不计。`,
        page('区域行情', 'market', { tab: 'desk', item: most }),
        page('货舱', 'cargo'),
      )
    }
    case 'commission':
      return air('在机库挑选一艘新舰，或自己造一艘。提货后查收铭牌。', ship, yard)
    case 'deliver': {
      const task = c.task
      const live = page('任务追踪', 'tasks', { tab: 'active' })
      if (task?.event === 'deliver')
        return air(
          progressFor(task, s)[2]
            ? '已到指定收件站。打开任务追踪，确认交付。'
            : '核对收件站和截止时间。送达后在任务追踪交付。',
          live,
        )
      if (task?.event) return air('你手上还有一份委托。先处理它，再接港际快递。', live)
      if (!m.docked) return air('先停靠空间站，在星港委托里找快递。', returnToPort(s))
      return air(
        '找一份快递合同。检查押金和收件站，再决定接单。',
        page('星港委托', 'tasks', { tab: 'offers' }),
      )
    }
    default:
      return air('有一份新的航路档案。', openBook, null)
  }
}

export function airGuide(s) {
  const c = s.brief.career,
    idx = c.chapter
  const q = s.catalog.campaign[idx]
  if (!q)
    return {
      idx,
      end: true,
      ...air(
        '寂海的灯，终于又连成了一条线。去看看今天的星港委托吧。',
        page('星港委托', 'tasks', { tab: 'offers' }),
        openBook,
      ),
    }
  if (c.achieved >= q.qty) {
    const stopping = idx === 0 && s.self.action === 'mine'
    return {
      idx,
      q,
      ready: true,
      ...air(
        signed[idx] || '可以交付这份档案了。',
        { claim: idx, label: '领取 ' + q.reward.toLocaleString('en-US') + ' CR' },
        stopping ? halt : openBook,
      ),
    }
  }
  const advice=navigator(s,q.event,idx)
  if(s.brief?.career?.equipment?.ships?.[s.self.class||0]){
    advice.buttons=advice.buttons.map(b=>b?.key?{...b,key:b.key.replace(/^F([1-6])$/,'$1')}:b)
    advice.text=advice.text.replace(/F([1-6])(?= )/g,'$1')
  }
  return { idx,q,...advice }
}
