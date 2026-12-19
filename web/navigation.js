import { isolated } from './reach.js'
import { circleBench, plotOrbit } from './orbitbench.js'
import { travelLog, drawTravel, travelAction } from './travel.js'
import { pinBoard, mountPin, actPin, savePin } from './pinboard.js'
import { orbits, mountSystem, orbitAction } from './systemchart.js'
import { icon, num, dist, kinds, escapeHTML as esc } from './icons.js'
import { $, timer, at, cargoIcon } from './ui.js'
import {
  button,
  go,
  pick,
  section,
  title,
  inset,
  notice,
  empty,
  amount,
  field,
  actions,
} from './controls.js'

const nearby = (s) => `<div id="planner" data-persist data-key="near-${s.scene.sector.id}"></div>`
const planner = (s) => `<div id="planner" data-persist data-key="map-${s.scene.sector.id}"></div>`
function atlas(s, v) {
  if (!s.atlas) return empty('正在接收星域动态')
  const t = s.atlas,
    live = new Map(t.live?.map((x) => [x.id, x.total]) || [])
  const lights = Object.fromEntries(Object.entries(t.phasings||{}).filter(([id,x])=>x.closes>s.now()))
  const phased = !!v.phased
  const keys = phased ? new Set(Object.keys(lights).map(Number)) : new Set([...live.keys(), ...Object.keys(t.ownership || {}).map(Number)])
  const ids = [...keys]
    .filter((id) => phased || !v.claimed || t.ownership[id])
    .sort((a, b) => phased ? lights[a].closes-lights[b].closes||a-b : (live.get(b) || 0) - (live.get(a) || 0) || a - b)
  const pages = Math.max(1, Math.ceil(ids.length / 30)),
    page = Math.min(v.paging || 0, pages - 1)
  const rows = ids
    .slice(page * 30, (page + 1) * 30)
    .map((id) => {
      const z = t.ownership[id],
        l = s.catalog.sectors[id % 16]
      if(phased){
        const x=lights[id]
        const here=s.scene.sector.id===id && !isolated(s.scene.sector.orbit)
        return `<tr><td>${at(id)}</td><td>${l.name}</td><td>${live.get(id)||0}</td><td>${esc(x.code)} · 前沿 ${x.stage}/4</td><td>${timer(x.closes,'已消散')}</td><td>${here?go('scan','定位',{tab:'signal',signalPane:'scan',seekCode:x.code},'text small'):go('map','航线',{item:id},'text small')}</td></tr>`
      }
      return `<tr><td>${at(id)}</td><td>${l.name}</td><td>${live.get(id) || 0}</td>
     <td>${esc(z?.name) || '—'}</td><td>${z?.contender ? esc(z.attacker) + ' · ' + z.control + '%' : z?.safe > s.now() ? timer(z.safe, '保护结束') : '—'}</td>
     <td>${go('map', '航线', { item: id }, 'text small')}</td></tr>`
    })
    .join('')
  return inset(
    section(
      '在场舰长　' + num(t.live.reduce((n, p) => n + p.total, 0)),
      button('reload', '刷新 ' + icon('reset', 13), {}, 'text'),
    ) +
      `<div class="split">${actions(pick('活跃星系', { claimed: false, phased:false, paging: 0 }, !v.claimed&&!phased ? 'primary' : ''), pick('控制与争夺', { claimed: true, phased:false,paging: 0 }, v.claimed&&!phased ? 'primary' : ''),pick('虹析裂隙',{claimed:false,phased:true,paging:0},phased?'primary':''))}
   <small>共 ${num(ids.length)} 处</small></div>` +
      (rows
        ? `<div class="gridscroll"><table><thead><tr><th>星系</th><th>星区</th><th>在线</th><th>${phased?'识别码 · 阶段':'控制者'}</th><th>${phased?'消散倒计时':'中继状态'}</th><th>导航</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : phased ? empty('暂无公开的虹析裂隙','低安及零安的裂隙首次定位满 20 小时才会公开。可提前用探针找矿。',go('scan','探针扫描',{tab:'signal',signalPane:'scan'}),'scan') : empty(
            '暂无领地中继',
            '军团可在低安星港部署轨道锚。',
            go('guild', '领地规则', { tab: 'frontier' }),
            'relay',
          )) +
      (pages > 1
        ? actions(
            pick('上一页', { paging: page - 1 }, '', page ? '' : '已经是第一页'),
            `<span>${page + 1} / ${pages}</span>`,
            pick('下一页', { paging: page + 1 }, '', page + 1 < pages ? '' : '已经是最后一页'),
          )
        : ''),
  )
}
function ranges(s) {
  const t = s.target()
  return inset(
    title(
      t ? esc(t.name) : '机动参数',
      t ? cargoIcon(t) : icon('orbit', 28),
      '',
      t ? kinds[t.kind] + '　/　' + dist(t.distance) : '快速指令 · 1–24 km',
    ) +
      ['orbit', 'hold']
        .map(
          (
            op,
            i,
          ) => `<form class="line distances" data-form="${op}">${icon(op, 19)}${field(i ? '保持距离 [E]' : '环绕半径 [W]', amount(op + 'Range', s[op], 24, i ? '保持距离' : '环绕半径'))}
   <span>km</span><button class="btn primary">${t && !s.self.docked ? '保存并执行' : '保存'}</button></form>`,
        )
        .join('') +
      (s.features?.rangeSlip
        ? '<form class="line distances" data-form="slipRange">' + icon('slip', 19) +
          field('默认落距 [S]', amount('slipRange', s.slipRange || '', 100, '默认落距，留空恢复引航', 2)
            .replace('autocomplete=', 'placeholder="引航" autocomplete=')) +
          '<span>km</span><button class="btn">仅保存</button></form>' +
          notice('填写 2 至 100 km，清空后保存可恢复默认。默认抵达星门与本地滑跃目标外侧 2 km，远处空间站由引航分配。轮盘调距只影响本次。')
        : '') +
      circleBench(s) +
      notice(
        '保存后会用于后续的航行快捷键。攻击时仍可使用环绕或保持距离，开火范围 ' + s.self.reach + ' km。',
      ),
  )
}
export function render(s, v) {
  return { nearby, orbits, planner, atlas, bookmarks: pinBoard, travel: travelLog, ranges }[v.tab](s, v)
}
export function input(el, { s, v }) {
  if (v.tab === 'ranges' && el.id === 'orbitRange') plotOrbit(s)
}
export function after(ctx) {
  if (ctx.v.tab === 'ranges') plotOrbit(ctx.s)
  if (ctx.v.tab === 'orbits') mountSystem(ctx)
  if (ctx.v.tab === 'travel') drawTravel(ctx)
  if (ctx.v.tab === 'bookmarks') mountPin(ctx)
}
export function action(op, d, ctx) {
  const { s, v, update, close, need, route, send, toast } = ctx
  if (['mooring', 'setOrbit', 'orbitRange', 'waypoint'].includes(op))
    return orbitAction(op, d, { s, v, route, send, close, update, toast })
  if (op === 'reload') return need()
  if (op === 'dest') return update({ destination: +d.dest })
  if (op === 'jump') {
    if (!s.scene.neighbors.some((z) => z.id === +d.dest)) return toast('星门航线已变化')
    route.useGate(+d.dest)
    close()
    return
  }
  if (v.tab === 'travel') return travelAction(op, d, ctx)
  if (v.tab === 'bookmarks') return actPin(op, d, ctx)
}
export function submit(form, ctx) {
  if (form === 'marker' || form === 'pinName') return savePin(form, ctx)
  const { s, act, close } = ctx
  if (form === 'slipRange' && s.features?.rangeSlip) {
    const field = $('#slipRange')
    const km = Number(field.value)
    if (field.validity.badInput || (field.value !== '' && (!Number.isInteger(km) || km < 2 || km > 100)))
      return ctx.toast('请填写 2 至 100 的整数，或留空', false)
    s.slipRange = km
    if (km) localStorage.swSlipRange = String(km)
    else localStorage.removeItem('swSlipRange')
    close()
    return ctx.toast(km ? '默认落距已设为 ' + km + ' km' : '已恢复引航默认值', false)
  }
  if (form === 'orbit' || form === 'hold') {
    s[form] = +$('#' + form + 'Range').value
    localStorage[form === 'orbit' ? 'swOrbit' : 'swHold'] = String(s[form])
    close()
    if (s.target() && !s.self.docked) act(form)
  }
}
