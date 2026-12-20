import {
  act,
  dots,
  esc,
  go,
  icon,
  item,
  jump,
  learn,
  num,
  pads,
  remaining,
  tab,
  when,
} from './chartkit.js'
import { carriedAt, hotkey } from './fitdata.js'
import { at, body, clockText, cycle, point, reach, remaining as ticks } from './shipdevices.js'

const band = ['护盾', '装甲', '结构']
const roles = new Map([
  ['shieldRelay', 0],
  ['armorRelay', 1],
  ['hullRelay', 2],
])
const utc = (t) => new Date(t * 1000).toISOString().slice(5, 19).replace('T', ' ') + ' UTC'
const labels = ['相位屏障', '外覆装甲', '承力框架']
const hatch = (n, t) => Math.max(0, Math.min(1, 1 - n / t))
const percent = (x) =>
  x === 1
    ? '100%'
    : x === 0
      ? '0%'
      : x < 0.001
        ? '<0.1%'
        : x > 0.999
          ? '>99.9%'
          : (100 * x).toFixed(1) + '%'
export const repairable = (d) => d?.item === 5348 || d?.item === 5349
function arcs(d) {
  const circles = d.layers
    .map((cap, i) => {
      const p = hatch(d.wounds[i], cap)
      const r = 77 - i * 13
      return `<g class="fr-${i}"><circle cy="90" cx="90" r="${r}" stroke="currentColor" stroke-opacity=".16"/><circle cx="90" cy="90" r="${r}" pathLength="100" stroke-dasharray="${100 * p} 100" stroke="currentColor"/></g>`
    })
    .join('')
  return `<div class="fr-dial"><svg viewBox="0 0 180 180" fill="none" aria-hidden="true"><g transform="rotate(-90 90 90)" stroke-width="7">${circles}</g><circle cx="90" cy="90" r="87" stroke="#a5cee0" opacity=".45" stroke-dasharray="1 4.47" stroke-width="4"/></svg><div>${icon(d.warm ? 'shield' : 'habitat', 25)}<strong>${d.ready ? (d.warm ? '满功率' : '低功率') : '锚定中'}</strong><small>${d.warm ? '外层 ×4' : '外层 ×1'}</small></div></div>`
}
function pools(d) {
  return d.layers
    .map((n, i) => {
      const gap = d.wounds[i],
        f = hatch(gap, n)
      return `<div class="fr-layer fr-${i}" data-remain="${n - gap}"><div><b>${labels[i]}</b><strong>${esc(percent(f))}</strong></div><i><u style="width:${100 * f}%"></u></i><div><span>${num(n - gap)} / ${num(n)} HP</span><small>抗性 ${i === 2 ? '0' : '75'}%</small></div></div>`
    })
    .join('')
}
function path(s, d) {
  if (d.realm !== s.scene.sector.id) return go('map', '规划航线', { item: d.realm }, 'small')
  if (s.self.docked) return tab('castoff', '离港', {}, 'small')
  if (!d.here) return act('跃迁至现场', 'yard', { ref: d.id }, 'small')
  const locked = s.pinned(d.ref)
  const waiting = s.acquiring(d.ref)
  return tab(
    'frAcquire',
    locked ? '切回战术视图' : waiting ? '锁定中' : '选中并锁定',
    { ref: d.ref },
    'primary',
    waiting ? '等待锁定完成' : '',
  )
}
function state(s, d) {
  if (d.freeze > s.now())
    return [
      '强化防护',
      '还需 ' + when(s, d.freeze) + '　·　' + utc(d.freeze) + ' 结束。当前免疫攻击与维修。',
    ]
  if (d.freeze) return ['结构暴露', '护盾或装甲任一层修满，三层全部恢复。修复结构只能争取时间。']
  if (!d.ready) return [esc(d.phase), '未完工时没有强化周期，不能接入维修设备。']
  if (!d.warm) return ['低功率', '当前没有强化保护。装甲击穿后，余量伤害将直接作用于结构。']
  if (d.wounds.some(Boolean)) return ['正在受损', '现场后勤可以逐层修复。装甲耗尽会触发强化并中断服务。']
  return ['防护完好', '满功率可承受一次结构强化。建筑没有被动维修，也不限制每秒承伤。']
}
function tools(s, d, report, here) {
  const stop =
    d.freeze > s.now()
      ? '强化期间不能维修'
      : !d.ready
        ? '尚未就绪'
        : !here
          ? '先到达现场'
          : !s.pinned(d.ref)
            ? '先锁定建筑'
            : ''
  let list = (report.team || [])
    .map((u) => {
      const a = item(s, u.unit),
        k = roles.get(a?.role)
      if (k == null) return ''
      const v = u.service,
        n = v?.delivered || 0
      const run = at(s, u.slot)
      const reason = u.block || stop || (!v?.coverage ? '超出作用距离' : !d.wounds[k] ? '该层已满' : '')
      const loops = n && d.wounds[k] ? Math.ceil(d.wounds[k] / n) : 0
      const args = { slot: u.slot, unit: u.unit, ref: d.ref, rev: report.revision }
      const after = k !== 0
      const seconds = loops ? Math.ceil(((loops - (after ? 0 : 1)) * u.steps) / 5) : 0
      const detail =
        reason ||
        '本轮 +' +
          num(v.applied) +
          ' HP　·　' +
          num(loops) +
          ' 轮' +
          (seconds ? '　约 ' + remaining(seconds) : '　立即到账')
      const busy = run && (run.repeat ? '连续' : '本轮') + '　' + clockText(ticks(run))
      return `<article class="fr-unit fr-${k}" data-band="${k}"><header><b>${hotkey(u.slot)}</b><strong>${esc(a.name)}</strong><span>${busy || band[k]}</span></header>
    <small>${after ? '周期末' : '周期初'}　·　${clockText(u.steps)}　${num(u.draw)} GJ　${num(u.gain)} HP　·　最佳 ${reach(u.reach)}${u.loss ? ' ＋ ' + reach(u.loss) : ''}</small>
    <footer><div>${esc(detail)}</div>${run ? (run.repeat ? tab('frPulse', '本轮后停机', { ...args, key: run.key, pulse: 3 }, 'small') : '') : tab('frPulse', '一轮', { ...args, pulse: 1 }, 'small', reason) + tab('frPulse', '连续', { ...args, pulse: 2 }, 'small primary', reason)}</footer></article>`
    })
    .join('')
  if (report.aid)
    list += `<article class="fr-unit fr-0"><header><b>C</b><strong>护盾投送</strong><span>16 km</span></header><footer><div>${num(Math.min(report.aid, d.wounds[0]))} HP / 轮</div>${tab('frLight', '投送护盾', { ref: d.ref }, 'small', stop || (!d.wounds[0] ? '护盾已满' : d.distance > 16 ? '请接近到 16 km 以内' : ''))}</footer></article>`
  return (
    (list || `<p>本舰未安装远程维修设备。可使用维修无人机或换乘后勤舰。</p>`) +
    pads(
      jump('wing', '无人机舱', {}, 'small'),
      jump('systems', '舰载设备', { tab: 'shipSystems', sysTab: 'rack', product: 7639 }, 'small'),
      learn(7640, '查市场', 'small'),
    )
  )
}
export function relief(s, _v, b, y, d) {
  const [label, hint] = state(s, d)
  const exposed = d.freeze && d.freeze <= s.now()
  const here = d.here && !b.docked
  const armed = d.ready && d.warm && !d.freeze
  const end = d.wounds.reduce((sum, n, i) => sum + (d.layers[i] - n) * (i < 2 ? 4 : 1), 0)
  const select = here
    ? (s.pinned(d.ref) ? '已锁定' : s.acquiring(d.ref) ? '锁定中' : '未锁定') +
      '　' +
      dots(d.distance, 2) +
      ' km'
    : b.docked
      ? '在站内'
      : '未到现场'
  return `<section class="fr-page" data-relief="${d.id}">
 <header class="${d.freeze ? 'fr-warning' : ''}"><b>${icon('shield', 18)}${label}</b><p>${hint}</p>${path(s, d)}</header>
 <div class="fr-layout">
 <section><header><b>分层耐久</b><span>${num(end)} 有效 HP</span></header>
 <div class="fr-plate">${arcs(d)}<div>${pools(d)}</div></div>
 <div class="fr-progress">${['外层承伤', '结构强化', '远程修复', '重启服务'].map((label, i) => `<span class="${(d.freeze > s.now() ? 1 : exposed ? 2 : !d.warm && d.ready && !d.wounds.some(Boolean) ? 3 : 0) === i ? 'now' : ''}">${label}</span>`).join('')}</div>
 <p>${d.admin ? '防守时段　' + String(y.settings.timer || 0).padStart(2, '0') + ' 时 UTC　·　' : ''}${armed ? '装甲击穿后，取至少一小时后的防守整点，前后浮动 30 分钟。' : d.freeze ? '强化结束后不自动修复。完成复原后需管理者另行支付启动燃料。' : '满功率时护盾与装甲上限各提高至四倍，切换功率保留战损比例。'}</p>
 ${pads(tab('postTab', '设施详情', { k: 'home' }, 'small'), d.admin ? tab('postTab', d.item === 5348 ? '月井服务' : '桥接服务', { k: d.item === 5348 ? 'well' : 'rack' }, 'small') : '', d.admin ? tab('postTab', '防守时段', { k: 'policy' }, 'small') : '')}
 </section>
 <section><header><b>本舰后勤</b><span>${select}</span></header>
 ${tools(s, d, y.repair || {}, here)}
 <p>按单台设备当前输出估计。连续运行消耗电容，失锁、超距或修满时会停止。计时假设电容充足，未计入其他舰船的维修和新的战损。</p>
 </section></div></section>`
}
export function fieldOrder(cmd, x, c) {
  const { s, v, send, toast } = c
  if (
    !s.entities.some(
      (e) => e.id === x.ref && e.kind === 'habitat' && [5348, 5349].includes(e.variant),
    ) ||
    s.self.docked
  )
    return toast('建筑不在本地航区', false)
  if (v.focusPost && v.focusPost !== Number.parseInt(x.ref.slice(5), 16)) return c.need()
  if (cmd === 'frAcquire') {
    c.select(x.ref)
    if (s.selected !== x.ref) return
    if (s.pinned(x.ref)) return c.close()
    if (!s.acquiring(x.ref)) send('lock', { ...point(s), target: x.ref })
    return
  }
  const a = carriedAt(s, body(s), x.slot)
  if (cmd === 'frPulse' && x.pulse === 3) {
    if (a?.id === x.unit && at(s, x.slot)?.key === x.key)
      send('systemCycle', cycle(s, x.slot, a, { pulse: 3 }))
    return
  }
  if (!s.pinned(x.ref)) return toast('请先锁定建筑', false)
  const g = point(s)
  if (cmd === 'frLight')
    return send('activate', { target: x.ref, item: 3, origin: g.origin, slot: g.item + 1 })
  if (!a || a.id !== x.unit || !roles.has(a.role) || at(s, x.slot))
    return toast('设备状态变化，请重新确认', false)
  send('systemCycle', { ...g, ref: x.rev, slot: x.slot, value: x.unit, pulse: x.pulse, target: x.ref })
}
