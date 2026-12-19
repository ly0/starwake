import { claimScope, claimCrew } from './claimband.js'
import { pulseStudy } from './riftbridge.js'
import { icon, dist, kinds, color, escapeHTML as esc } from './icons.js'
import {
  $,
  roman,
  pads,
  loc,
  price,
  bar,
  seconds,
  at,
  items,
  modelImage,
  portrait,
  good,
  enemies,
  signals,
  taskNames,
  deadline,
  progressFor,
  cargoIcon,
} from './ui.js'
import {
  button,
  go,
  pick,
  cmd,
  fly,
  tab,
  KV,
  section,
  inset,
  notice,
  empty,
  actions,
  cols,
  row,
  listItem,
} from './controls.js'

import { sector } from './routes.js'
import { dispatchList, mailPanel, sailMail } from './postal.js'

const operation = {
  mine: '采集',
  dock: '返航',
  forge: '工业',
  scan: '探测',
  recover: '解码',
  kill: '战斗',
  jump: '导航',
  sell: '贸易',
  salvage: '打捞',
  commission: '采购',
  deliver: '物流',
  surge: '会战',
}
const signalText = {
  echo: '靠近后匹配参考波形。三次同步可解码遗迹，分析倍率达到 3 时仅需两次。每次尝试消耗 4 点电容。',
  breach: '可在这里开启本星系共享的三波裂隙行动。所有到场人员均可参与。',
  wreck: '无声织群的残骸可在 2.5 km 内取货，锁定后可用高槽打捞器或无人机拆解。一般残骸可直接接近打捞。',
  flotsam: '先打捞未清空的残骸，货物会留在原位货柜里。靠近至 2.5 km 内可查看清单。',
}
const guidance = {
  mine: '在资源总览选择星砂矿带，按 S 折航。抵达后选择矿脉，按 2 自动接近并持续采矿。星砂矿可以用来制造折光玻璃。',
  dock: '按 D 或 5 返回空间站。停靠会自动整备舰体，并将你带进船坞。',
  forge: '把 20 单位星砂矿放进随舰货舱，在工业台排产一批折光玻璃。制成后在原港取货。',
  scan: '离港后按 6 发射探针。它会标记当前星系里的遗迹和深空裂隙。',
  recover: '先用探针找到遗迹，再从总览的信号分类接近并解码。注意保留电容和空余货舱。',
  kill: '开启裂隙行动或加入护航后，从总览的敌对分类选择目标，按 1 自动接战。可按 W 环绕、4 修复或空格中止。',
  jump: '在总览选中远处的星门，按 D 折航并过门。按 S 贴门停船，或点观测带在 7.8 km 外停船。按 M 可规划避开低安的航线。',
  sell: '将货物带回港口，通过区域行情卖给星港。玩家间转让不计入本章。',
  salvage: '击毁敌舰后，在总览的信号分类里寻找残骸，接近后保持链路直至回收完成。',
  commission: '选择机库与采购，购买任意一艘新舰，或在工业台制造并领取舰船。',
  deliver: '在星港委托中接受一份快递，停靠指定收件站后返回任务追踪交付。站间配送也可完成本章。',
  surge: '扫描并前往深空裂隙，完成三波清剿。建议先升级核心、安装防御设备并邀请队友。',
}
const narratives = [
  '把这封信交给下一座星港的航路官。信号会被干扰，纸上的字不会。',
  '医疗舱还在运转，冷剂只够再撑一段航程。装卸时不要拆掉铅封。',
  '环城的折光板正在换代。把你能采到的原矿带回去，记录会直接送来。',
  '巡逻线传回了失踪商船的航迹。帮我们清理航道，我会核对最后的交战记录。',
  '观测站的存储器分散在不同的频段。把那些坐标解出来，我们就能找回沉睡的船。',
  '裂隙震荡穿过了三层防护带。与其他舰长一道抵达现场，让这片星域重新平静下来。',
]
const nearest = (s, test) => s.entities.filter(test).sort((a, b) => a.distance - b.distance)[0]
const locate = (s, op) => {
  if (op === 'mine')
    return (
      nearest(s, (e) => e.kind === 'asteroid' && e.hp && (e.variant || 0) === 0) ||
      nearest(s, (e) => e.kind === 'asteroid' && e.hp)
    )
  if (op === 'kill') return nearest(s, (e) => enemies.includes(e.kind))
  if (op === 'salvage') return nearest(s, (e) => e.kind === 'wreck')
  if (op === 'recover') return nearest(s, (e) => e.kind === 'echo')
}
export const picture = (n, inner = '', cls = '') =>
  `<div class="framefilm ${cls}"><div class="still" style="background-position:${(n % 3) * 50}% ${Math.floor(n / 3) * 25}%"></div>${inner}</div>`
export function nextStep(s, op) {
  const target = locate(s, op)
  if (s.self.docked && ['mine', 'scan', 'recover', 'salvage', 'kill', 'jump', 'surge'].includes(op))
    return fly('undock', '离港', null, 'primary')
  if (op === 'deliver')
    return go('tasks', '前往快递委托', { tab: s.brief.career.task.event ? 'active' : 'offers' }, 'primary')
  if (op === 'forge') return go('industry', '折光玻璃蓝图', { item: 0 }, 'primary')
  if (op === 'sell') return go('market', '前往市场', {}, 'primary')
  if (op === 'jump') return go('map', '打开星图', {}, 'primary')
  if (op === 'dock')
    return s.self.docked
      ? fly('undock', '再次离港', null, 'primary')
      : fly('dock', '停靠空间站', null, 'primary')
  if (op === 'commission') return go('ship', '机库与采购', { tab: 'fleet', item: 1 }, 'primary')
  if (op === 'surge') return go('scan', '查看裂隙', { tab: 'rift' }, 'primary')
  if (target)
    return fly(
      op === 'kill' ? 'attack' : op,
      { kill: '交战', mine: '采集', salvage: '打捞', recover: '接近解码' }[op] + ' · ' + esc(target.name),
      target.id,
      'primary',
    )
  if (op === 'mine') return fly('findBelt', '定位星砂矿带', null, 'primary')
  if (op === 'kill' || op === 'salvage') return go('scan', '寻找裂隙', { tab: 'rift' }, 'primary')
  return fly(
    'scanPulse',
    s.self.sectorScan ? '探针扫描中' : '发射探针',
    null,
    'primary',
    s.self.sectorScan ? '探测中' : '',
  )
}
function campaign(s, v) {
  const c = s.brief.career,
    all = s.catalog.campaign
  const pos = c.chapter,
    idx = Math.min(v.item, all.length - 1),
    q = all[idx]
  const active = idx === pos,
    past = idx < pos
  const amount = past ? q.qty : active ? c.achieved : 0,
    done = amount === q.qty
  const agent = s.catalog.agents[q.agent]
  const left =
    section('寂海航篇', `<small>${Math.min(pos, all.length)} / ${all.length}</small>`) +
    `<div class="shelf-track">${all.map((x, n) => listItem(`<span class="chap-index ${n < pos ? 'finished' : ''}">${n < pos ? icon('check', 16) : pads(n + 1)}</span>`, x.title, operation[x.event] + '　·　' + s.catalog.agents[x.agent].name, n === idx, { item: n }, n === pos ? '<em class="gold">当前</em>' : '')).join('')}</div>`
  const banner = picture(
    idx,
    `<div class="chapter-title"><small>寂海航篇　/　${pads(idx + 1)}</small><h3>${q.title}</h3></div>`,
  )
  const caption = `<div class="transcript">${portrait(agent.portrait, agent.name)}<div><b>${agent.name}</b><small>${agent.network} · ${agent.role}</small><p>${q.text}</p></div></div>`
  const goal =
    section(q.hint, `<span class="${done ? 'gain' : ''}">${amount} / ${q.qty}</span>`) +
    bar(amount, q.qty, done ? 'success' : 'accent')
  const reward = `<div class="chapter-reward">${icon('wallet', 17)}${price(q.reward)}<span>${icon('flag', 16)}声望 +${q.standing}</span>${s.features?.equipmentMarket && s.catalog.workshops.some((w) => w.name === agent.network) ? `<span title="${agent.network}">+120 LP</span>` : ''}</div>`
  const choose = active
    ? done
      ? cmd('完成章节　' + icon('right', 16), { op: 'chapter', item: idx }, 'primary')
      : nextStep(s, q.event)
    : pos < all.length
      ? pick('返回当前章节', { item: pos }, 'primary')
      : tab('offers', '查看星港委托', 'primary')
  const following = active && !!s.air?.active()
  const foot = `<div class="split chapter-end">${reward}${following ? '' : choose}</div>`
  return cols(
    left,
    banner +
      inset(
        (active || past ? caption : '') +
          goal +
          (past
            ? notice('章节已完成，报酬已发放。', 'gain', 'check')
            : active
              ? following
                ? ''
                : `<p class="instructions">${guidance[q.event]}</p>`
              : notice('完成前面的章节后，可接收这段通讯。')) +
          (active ? s.air?.desk() || '' : '') +
          foot,
        'reader',
      ),
    'chapters',
  )
}
function showContract(s, a, index, owned) {
  if (a.ports) return mailPanel(s, a, index, owned)
  const b = s.brief,
    m = s.self,
    c = b.career
  const [n, total, complete] = progressFor(a, s)
  const courier = a.event === 'deliver',
    recipient = s.catalog.agents[a.agent]
  const atDest = a.dest === s.scene.sector.id
  const needRoom = a.units > m.capacity - items(m),
    open = !!c.task.event
  const why = open
    ? '请先结清已有委托'
    : !m.docked
      ? '请先停靠'
      : needRoom
        ? '舱位不足'
        : m.credits < a.cost
          ? '押金不足'
          : ''
  const expires = owned ? deadline(a) : seconds(a.until - b.time)
  const stop = button('abandon', '放弃委托', { ref: a.until }, 'red')
  const hand = cmd('交付　' + price(a.cost + a.pay), { op: 'deliver', ref: a.until }, 'primary')
  const accept = cmd(
    why || '接受委托',
    { op: 'contract', item: index, value: b.sector, ref: Math.floor(b.time / 1200), price: a.pay },
    'primary',
    why,
  )
  const next = courier
    ? atDest
      ? fly('dock', '停靠交货', null, 'primary')
      : m.docked
        ? fly('undock', '离港', null, 'primary')
        : go('map', '规划交货航线', { item: a.dest }, 'primary')
    : nextStep(s, a.event)
  const image = { deliver: 10, mine: 0, kill: 5, recover: 4, surge: 13 }[a.event]
  return (
    picture(
      image,
      `<div class="chapter-title"><small>${owned ? '执行中' : '星港合约'}　/　${loc(a.origin)}</small><h3>${taskNames[a.event]}</h3></div>`,
      'dispatchArt',
    ) +
    inset(
      `<div class="transcript">${portrait(a.agent)}<div><b>${recipient.name}</b><small>${recipient.network} · ${recipient.role}</small>
    <p>${owned && courier ? '旧版快递可在指定星系任一座空间站停靠并交付。' : owned ? guidance[a.event] : narratives[index]}</p></div></div>` +
        `<div class="pairs">${KV(!owned && courier && b.facilities?.[0] > s.now() ? '航标接力 +25%' : '委托报酬', `<span class="gold">${price(a.pay)}${s.features?.equipmentMarket ? '　+160 LP' : ''}</span>`)}${KV(owned ? '剩余时间' : '完成时限', expires)}
   ${KV('押金', a.cost ? price(a.cost) : '无')}${KV(courier ? '封装体积' : '任务数量', courier ? a.units + ' m³' : owned ? n + ' / ' + total : total)}
   ${courier ? KV('目的地', go('map', at(a.dest) + icon('right', 14), { item: a.dest }, 'text small')) + KV('舱位剩余', m.capacity - items(m) + ' m³') : ''}</div>` +
        (courier
          ? notice(
              (sector(a.dest).security < 0.5 ? '目的地为低安星系。' : '') +
                '放弃或超时将失去押金。完成后须及时交付，押金随报酬返还。',
              'warning',
            )
          : '') +
        (owned
          ? actions(stop, complete ? hand : next)
          : actions(
              !m.docked
                ? fly('dock', '前往空间站')
                : open
                  ? tab('active', '我的委托')
                  : needRoom
                    ? go('cargo', '卸货')
                    : '',
              accept,
            )),
      'reader',
    )
  )
}
function contracts(s, v) {
  if (!s.brief.offers?.length)
    return empty(
      '此处没有委托站',
      '常规星门网络外的空间没有港口运输板。返回常规星系后可以接取委托。',
      go('scan', '查看信号', { tab: 'signal' }, 'primary'),
    )
  const { side, i } = dispatchList(s, v)
  return cols(side, showContract(s, s.brief.offers[i], i, false), 'offerlist')
}
function tracking(s) {
  const c = s.brief.career,
    a = c.task,
    m = s.self
  const recurring =
    section('航路局 · 循环委托', m.mission ? price(m.reward) : '待接取') +
    (m.mission ? KV(m.mission, m.progress + ' / ' + m.goal) + bar(m.progress, m.goal) : '') +
    actions(
      !m.mission
        ? cmd('领取下一份', { op: 'mission' }, 'primary')
        : m.progress >= m.goal
          ? cmd('领取报酬', { op: 'claim' }, 'primary')
          : fly('objective', '前往目标', null, 'primary'),
    )
  const main = s.catalog.campaign[c.chapter]
  const story =
    section('寂海航篇', tab('story', '查看章节', 'text')) +
    (main
      ? KV(main.title, c.achieved + ' / ' + main.qty) + bar(c.achieved, main.qty, 'accent')
      : notice('已完成所有章节', 'gain', 'check'))
  return cols(
    inset(
      story +
        (s.features?.relaySurvey && c.relay
          ? section('中继选址', tab('relaySurvey', '继续委托', 'text')) +
            KV('定向测量', Number(!!c.relay.toPort) + Number(!!c.relay.toGate) + ' / 2')
          : '') +
        recurring,
    ),
    a.event
      ? showContract(s, a, 0, true)
      : empty(
          '没有进行中的时限委托',
          '在空间站选择一份运输、采集、清剿或探索合同。',
          tab('offers', '查看本港委托', 'primary'),
          'tasks',
        ),
    'tracking-board',
  )
}
function contacts(s) {
  return s.entities.filter((e) => signals.includes(e.kind)).sort((a, b) => a.distance - b.distance)
}
function radar(s) {
  const list = contacts(s),
    m = s.self
  const size = 236,
    k = 1.07,
    cx = size / 2
  const lines = Array.from(
    { length: 12 },
    (_, n) => `<path d="M118 118 V9" transform="rotate(${n * 30} 118 118)"/>`,
  ).join('')
  const dots = list
    .map((e) => {
      const x = cx + k * (e.x - s.me.x),
        y = cx + k * (e.y - s.me.y)
      return `<g transform="translate(${x} ${y})" stroke="${color[e.kind]}" fill="${color[e.kind]}"><circle r="8" fill="none" opacity=".56"/><circle r="2"/></g>`
    })
    .join('')
  const scan = m.sectorScan || 0
  return `<div class="sonar"><svg viewBox="0 0 ${size} ${size}" aria-label="当前星系信号分布">
   <defs><radialGradient id="shell"><stop stop-color="#4688ac" stop-opacity=".2"/><stop offset="1" stop-color="#183849" stop-opacity=".12"/></radialGradient></defs>
   <g stroke="#639ebb47" stroke-width=".7" fill="none"><circle cx="118" cy="118" r="109" fill="url(#shell)"/>${lines}
   ${[27, 54, 81, 108].map((r) => `<circle cx="118" cy="118" r="${r}"/>`).join('')}
   <circle cx="118" cy="118" r="113" stroke-dasharray="1 4" stroke-width="2"/></g>
   ${scan ? `<circle stroke="#7ffbdf" fill="#7ffbdf12" cx="118" cy="118" r="${107 * (1 - scan / m.scanTotal)}"/>` : ''}
   ${dots}<path d="M118 112l5 12-5-3-5 3Z" fill="#fff"/></svg>
   <div class="scanline ${scan ? 'sweeping' : ''}"></div></div>`
}
function survey(s) {
  const list = contacts(s),
    m = s.self
  const rows = list
    .map((e) => {
      const op = { echo: 'recover', wreck: 'salvage', flotsam: 'salvage', breach: 'breach' }[e.kind],
        label = { echo: '解码', wreck: '回收', flotsam: '取货', breach: '会战' }[e.kind]
      return `<div class="signalentry">${row(cargoIcon(e), esc(e.name), kinds[e.kind] + '　·　' + dist(e.distance) + (e.ttl ? '　/　' + seconds(e.ttl) : ''))}
   ${fly('', '选中', e.id, 'text small')}
   ${e.kind === 'breach' ? tab('rift', label, 'warm') : fly(op, label, e.id, 'primary', m.docked ? '请先离港' : '')}</div>`
    })
    .join('')
  const scan = m.sectorScan
  const send = cmd(
    scan ? '发射中　' + (scan / 5).toFixed(1) + 's' : icon('scan', 16) + ' 发射探针',
    { op: 'scan' },
    'primary wide',
    m.docked ? '请先离港' : scan ? '探测中' : m.energy < 18 ? '电容不足' : '',
  )
  const left =
    radar(s) +
    inset(
      KV('信号', list.length + ' 处') +
        KV('分析倍率', '× ' + s.brief.stats.scan) +
        (s.brief.stats.receiver
          ? KV('扫描分辨率', s.brief.stats.receiver.resolution + ' mm') +
            KV('锁定距离', s.brief.stats.receiver.range + ' km') +
            KV('信号半径', s.brief.stats.receiver.signature + ' m')
          : '') +
        KV('发射电容', '18 / ' + m.energy) +
        (scan ? bar(m.scanTotal - scan, m.scanTotal) : '') +
        actions(m.docked ? fly('undock', '离开空间站', null, 'primary wide') : send),
    )
  return cols(
    left,
    inset(
      section('远距航道', 'Shift+D') +
        actions(fly('longwave', '长波测向', null, 'wide', m.docked ? '离港后可用' : '')) +
        section('本地频谱', loc(s.scene.sector.id)) +
        (rows ||
          empty(
            scan ? '正在分离信号' : '未捕获信号',
            scan
              ? '探针完成后，结果会同步至本星系的所有飞行员。'
              : '离港后按 6 发射探针，或调查交战结束后的残骸。',
            '',
            'radar',
          )) +
        section('识别指南') +
        Object.entries(signalText)
          .map(
            ([k, txt]) =>
              `<div class="signal-guide"><span style="color:${color[k]}">${icon(k, 22)}</span><div><b>${kinds[k]}</b><p>${txt}</p></div></div>`,
          )
          .join(''),
    ),
    'signaldesk',
  )
}

function breach(s, v) {
  const r = s.scene.rift,
    a = contacts(s).find((e) => e.kind === 'breach'),
    m = s.self,
    id = r ? r.level - 1 : v.item
  const levels = [
    ['静海回声', '侦察巡航', 14800, 1],
    ['暗潮侵入', '强化舰队', 36800, 2],
    ['恒星之墓', '深空远征', 78600, 4],
  ]
  const [name, , cash, qty] = levels[id]
  const difficulty = `<div class="difficulty">${levels.map(([name, team], j) => pick(`<span>${roman[j + 1]}</span><b>${name}</b><small>${team}</small>`, { item: j }, id === j ? 'chosen' : '', r ? '裂隙已开启' : '')).join('')}</div>`
  const rewards = `<div class="spoils">${row(good(16), '潮汐结晶 × ' + qty, '声望 +' + 35 * (id + 1), price(cash))}</div>`
  const active = `<div class="event-title"><small>寂海　/　第 ${roman[id + 1]} 级</small><h3>${name}</h3></div>`
  const fleet = s.entities.filter((e) => ['raider', 'warden'].includes(e.kind))
  const enemies = fleet
    .map(
      (e) =>
        `<div class="signalentry">${row(cargoIcon(e), esc(e.name), dist(e.distance) + '　护盾 ' + (e.shield || 0) + ' / 舰体 ' + e.hp)}${fly('attack', '交战', e.id, 'primary', m.docked ? '先离港' : '')}</div>`,
    )
    .join('')
  const start = m.docked
    ? fly('undock', '离开空间站', null, 'primary')
    : !a
      ? tab('scanner', '扫描裂隙', 'primary')
      : r
        ? fly('approach', '前往战场', r.id, 'primary')
        : button('launch', icon('breach') + ' 开启裂隙', { target: a.id, level: id + 1 }, 'primary')
  if (r?.post)
    return (
      section(esc(r.name), '第 ' + r.wave + ' 波 · 干扰中') +
      enemies +
      notice('守卫分析台或争夺区信号源。敌群存活时暂停计时。') +
      actions(fly('activePost', '设施总览', null, 'primary'))
    )
  const detail = r
    ? section(
        r.wave ? '第 ' + r.wave + ' / ' + (r.waves || 3) + ' 波' : '集结中',
        '倒计时 ' + seconds(r.time / 5),
      ) +
      (r.pulse
        ? notice('距守望者脉冲结算 ' + (r.pulse / 5).toFixed(1) + ' 秒，驶离预警范围。', 'warning', 'flare')
        : '') +
      (enemies || notice((r.wave ? '下一批增援　' : '首批信号　') + seconds(r.next / 5)))
    : ''
  return `<div class="event-panel">
   ${(r && claimScope(s)) || `<div class="riftPoster"><div class="event-blaze"></div>${modelImage(8)}${active}<span>门阙　/　寂海守望者</span></div>`}
   ${inset(
     difficulty +
       (r ? detail + claimCrew(s) : pulseStudy(s, id + 1)) +
       section('基础报酬', a ? dist(a.distance) : '尚未定位') +
       rewards +
       `<p>会战限时五分钟，强度随到场舰船数量变化。第二波注意修复体，第三波沿任意方向驶出预警球。</p>` +
       notice(
         '有效伤害和护盾修复合计至少 24 点。修复已参战队友时，你要在距观测站 26 km 内。最后一波结束时，留在观测站 30 km 内的太空中。',
         '',
         'fleet',
       ) +
       actions(go('ship', '整备舰船'), go('fleet', '邀请同伴'), start),
   )}
 </div>`
}
export function render(s, v) {
  switch (v.tab) {
    case 'story':
      return campaign(s, v)
    case 'offers':
      return contracts(s, v)
    case 'active':
      return tracking(s)
    case 'scanner':
      return survey(s)
    case 'rift':
      return breach(s, v)
  }
}
export function action(op, d, { s, close, commit, confirm, toast, route, select }) {
  if (op === 'air') return s.air.toggleDesk()
  if (op === 'mailPlot' || op === 'mailSail') return sailMail(op, d, { s, route, toast, confirm, close })
  if (op === 'abandon') {
    const ref = +d.ref
    return confirm(
      '放弃合同',
      '放弃后会失去押金，随舰的密封快件将被收回。',
      () => commit({ op: 'abandon', ref }),
      '放弃',
    )
  }
  if (op === 'launch') {
    if (!s.entities.some((e) => e.kind === 'breach' && e.id === d.target)) return toast('裂隙信号已消失')
    close()
    route.cancel()
    select(d.target)
    commit({ op: 'breach', value: +d.level, target: d.target })
  }
  if (op === 'list') {
    close()
    if ($('#overview').classList.contains('collapsed')) $('[data-act=collapseList]').click()
    $('#tabs [data-filter=' + d.kind + ']').click()
  }
}
