// The operator sees only the magazine, public ammunition counts and contacts
// returned on the private deck channel. Previews never consume a round.
import { item, icon, num, esc, dots, grade } from './chartkit.js'
import { metres } from './dropdata.js'
export const seconds = (ms) => (ms / 1000).toFixed(1) + ' s'
export const tracking = (n) => seconds(n * 200)
export const count = (v, id) => v.stock?.[id] || 0
export const mark = (src, id) => src.get(id)?.name || id
export const trimName = (a) => a?.name?.split(' · ').at(-1) || '—'
export const whyLocked = (v, t) =>
  !t
    ? '请选取港外目标'
    : t.range > v.spec.distance
      ? '超出锁定距离'
      : t.left < 0 && v.contacts.filter((c) => c.left >= 0).length >= v.spec.locks
        ? '锁定通道已满'
        : ''
const skin = (a, cls = '') =>
  a ? `<img class="${cls}" src="/art/mill/${a.art || a.id}.webp" alt="" draggable="false">` : ''
export function available(s, r) {
  const family = item(s, r?.mount)?.stats?.family
  return family
    ? [8324, 8325, 8326, 8327, 8328, 8329, 8330]
        .map((id) => item(s, id))
        .filter((a) => a?.stats?.family === family)
    : []
}
export function fireBlock(s, v, r, t, src) {
  const b = item(s, r?.clip.charge)
  return !r
    ? '请先安装城防发射器'
    : r.block ||
        (r.target
          ? '请先停止连射'
          : r.loading
            ? '正在装填'
            : r.next
              ? '发射器冷却中'
              : !b || !r.clip.units
                ? '请先装填弹药'
                : whyLocked(v, t) ||
                  (t.left < 0
                    ? '尚未锁定'
                    : t.left > 0
                      ? '锁定中 · ' + tracking(t.left)
                      : t.reason ||
                        (b.role === 'siegeBomb' && ['bomb', 'drone'].includes(src.get(t.id)?.kind)
                          ? '制导炸弹需要舰船目标'
                          : t.range > (b.stats.velocity * b.stats.durationMS) / 1000
                            ? '超出弹药理论射程'
                            : '')))
}
export const control = (op, label, why = '', cls = '', attrs = '') =>
  `<button type="button" data-bp="${op}" ${attrs} class="${cls}" ${why ? 'disabled title="' + esc(why) + '"' : ''}>${label}</button>`
const pair = (name, value) => `<div><span>${name}</span><b>${value}</b></div>`
const title = (name, value = '') => `<h3>${name}<small>${value}</small></h3>`
export function gauge(r, m) {
  const progress = r.loading
    ? 1 - r.loading / (m?.stats.reloadMS || 1)
    : r.next
      ? 1 - r.next / r.delay
      : (r.clip.units || 0) / Math.max(1, r.capacity)
  return `<i class="bp-meter${r.loading || r.next ? ' busy' : ''}"><i style="width:${Math.min(100, Math.max(0, 100 * progress))}%"></i></i>`
}
const running = (r) =>
  r.block
    ? '离线'
    : r.loading
      ? '装填 ' + seconds(r.loading)
      : r.target
        ? '连射中'
        : r.next
          ? '冷却 ' + seconds(r.next)
          : r.clip.units
            ? '待命'
            : '空仓'
export function hardware(s, v, active) {
  if (!v.racks?.length)
    return '<div class="bp-empty">高槽暂无发射器。请先在建筑装配中安装城防设备。</div>'
  return v.racks
    .map((r, i) => {
      const a = item(s, r.mount),
        b = item(s, r.clip.charge)
      return control(
        'rack',
        `${skin(a)}<span><strong>${esc(trimName(a).replace('导弹发射器', '').replace('发射器', ''))}</strong>
 <small>${esc(b?.name.split(' · ')[0] || running(r))}${b ? ' × ' + num(r.clip.units || 0) : ''}</small></span>
 <kbd>F${i + 1}</kbd>${gauge(r, a)}`,
        '',
        r.target ? 'armed' : '',
        `data-slot="${r.slot}" data-key="r${r.slot}" aria-pressed="${r === active}" title="高槽 ${r.slot + 1} · ${esc(a?.name || '')} · ${esc(r.block || running(r))}"`,
      )
    })
    .join('')
}
export function dataPanel(s, v, r, choice, t, src) {
  const a = item(s, r?.mount),
    b = item(s, r?.clip.charge),
    q = item(s, choice)
  if (!a)
    return (
      title('建筑传感器') +
      '<div class="bp-empty">可进行目标锁定与监视。装设高槽武器后可在此管理弹仓。</div>'
    )
  const st = a.stats
  const loading = r.loading || r.next ? '请等待当前周期结束' : r.target ? '请先停止连射' : ''
  const topup = b === q,
    stock = count(v, choice),
    room = q ? Math.floor((st.storage * 1000) / q.volume) : 0
  const amount = Math.max(0, Math.min(stock, room - (topup ? r.clip.units || 0 : 0)))
  const blocked = loading || r.block || (!stock ? '公共储罐中没有这种弹药' : !amount ? '弹仓已满' : '')
  const rounds = available(s, r)
    .map((m) =>
      control(
        'charge',
        `${skin(m)}<span>${esc(m.name.replace('城防', ''))}</span><b>${num(count(v, m.id))}</b>`,
        '',
        '',
        `data-item="${m.id}" data-key="a${m.id}" aria-pressed="${m === q}"`,
      ),
    )
    .join('')
  const stats = q?.stats
  const flight = stats ? stats.velocity * stats.durationMS * 0.001 : 0
  const splash = stats?.radiusM
  const damage = stats ? Math.round(stats.band * 4 * v.spec.gain) : 0
  const ratio = t && stats ? t.sig / stats.explosionRadius : 0
  const applied =
    t && stats
      ? Math.min(1, ratio, ((ratio * stats.expansion) / Math.max(0.000001, t.speed)) ** stats.exponent)
      : 0
  const read = stats
    ? `
 <div class="bp-facts">
 ${pair('飞行速度', num(stats.velocity) + ' m/s') + pair('航时', dots(stats.durationMS / 1000) + ' s')}
 ${pair('理论射程', metres(flight)) + pair('爆炸半径', metres(stats.explosionRadius))}
 ${pair('爆炸速度', num(stats.expansion) + ' m/s') + pair('基础齐射', num(damage) + ' HP')}
 ${pair('对当前目标', t ? num(Math.round(damage * applied)) + ' HP' : '—') + pair('伤害比例', t ? dots(applied * 100, 1) + '%' : '—')}
 </div>
 <p class="bp-explain">${splash ? '<b>波及半径 ' + metres(splash) + '</b> · ' : ''}按当前信号、速度估算，不含抗性。</p>`
    : ''
  return `${title('高槽 ' + String(r.slot + 1).padStart(2, '0'), running(r))}
 <div class="bp-mount">
 ${skin(a)}<div><small>${esc(a.name.split(' · ')[0])}</small>
 <strong>${esc(trimName(a))}</strong>
 <small>周期 ${dots(r.delay / 1000, 3)} s　装填 ${st.reloadMS / 1000} s</small></div></div>
 <div class="bp-clip"><div>${esc(b?.name || '弹仓为空')} <b>${b ? `${r.clip.units || 0} / ${r.capacity}` : st.storage + ' m³'}</b></div>
 ${gauge(r, a)}
 ${r.target ? '<p>持续攻击 · ' + esc(mark(src, r.target)) + '</p>' : r.block ? '<p>' + esc(r.block) + '</p>' : ''}</div>
 ${title('公共储罐', '余量 · 枚')}<div class="bp-bay">${rounds}</div>
 <div class="bp-buttons">
 ${control('load', (topup ? '补满' : b ? '换弹' : '装填') + (amount ? ' × ' + amount : ''), blocked, 'bp-blue')}
 ${control('unload', '退弹', loading || (!b ? '弹仓已空' : ''))}</div>
 ${title(esc(q?.name || '弹药诸元'), room ? room + ' 枚满载' : '')}
 ${read}
 <div class="bp-source">${icon('skills', 15)}建筑导弹系统 ${grade[v.spec.study]}　+${2 * v.spec.study}%</div>`
}
const lockState = (c) =>
  c.left === 0 ? '已锁定' : c.left > 0 ? tracking(c.left) : c.reason ? '保护' : '许可'
const className = (c) => (c.left === 0 ? 'fixed' : c.left > 0 ? 'seeking' : c.reason ? 'safe' : 'open')
export const tag = (c) => `<small class="bp-${className(c)}">${lockState(c)}</small>`
export function board(s, v, t, src, filter) {
  const list = (v.contacts || []).filter((c) => !filter || c.left >= 0 || !c.reason || c === t)
  return (
    list
      .map((c) => {
        const e = src.get(c.id),
          out = c.range > v.spec.distance
        return control(
          'select',
          `<i>${icon(c.left < 0 ? (c.reason ? 'shield' : 'ship') : 'target', 15)}</i><b>${esc(mark(src, c.id))}</b><span>${metres(c.range)}</span>${out ? '<small>超距</small>' : tag(c)}
 ${c.left > 0 ? `<i class="bp-fill" style="width:${100 * (1 - c.left / c.total)}%"></i>` : ''}`,
          '',
          `bp-${className(c)}`,
          `data-mark="${esc(c.id)}" data-key="${esc(c.id)}" aria-pressed="${c === t}" title="${esc((e?.name || c.id) + ' · ' + (c.reason || '有交战许可') + ' · ' + num(c.speed) + ' m/s')} "`,
        )
      })
      .join('') ||
    `<div class="bp-empty">${filter ? '当前没有获准攻击的目标' : '尚未发现港外目标'}</div>`
  )
}
export function contact(s, v, t, src, track) {
  if (!t) return '<div class="bp-empty">选中目标后可跟踪、锁定或取消锁定。</div>'
  const e = src.get(t.id),
    name = mark(src, t.id)
  const markKind =
    e?.kind === 'player'
      ? s.catalog?.hulls[e.class || 0]?.name
      : {
          trader: '商船',
          pirate: '海盗',
          warden: '守卫',
          raider: '袭击者',
          guard: '执法舰',
          drone: '无人机',
          vacant: '空舰',
          bomb: '炸弹',
        }[e?.kind]
  const status =
    t.left < 0 ? '锁定需 ' + tracking(t.total) : t.left === 0 ? '锁定完成' : '尚需 ' + tracking(t.left)
  return `${title(esc(markKind || '目标'), status)}
 <div class="bp-identity"><b title="${esc(name)}">${esc(name)}</b><span>${metres(t.range)}</span></div>
 <div class="bp-life" title="结构耐久">${e?.maxHp ? `<i style="width:${Math.max(0, Math.min(100, (100 * (e.hp || 0)) / e.maxHp))}%"></i>` : ''}</div>
 <div class="bp-facts">${pair('信号', num(t.sig) + ' m') + pair('航速', num(t.speed) + ' m/s')}</div>
 <div class="bp-buttons">
 ${control(t.left < 0 ? 'lock' : 'unlock', icon('target', 16) + (t.left < 0 ? '锁定目标' : t.left ? '取消锁定' : '解除锁定'), t.left < 0 ? whyLocked(v, t) : '', 'bp-blue', `data-aim="${esc(t.id)}"`)}
 ${control('track', icon('focus', 16) + (track ? '返回' : '跟踪'))}
 </div>`
}
export function status(s, v, t, r, src) {
  const reason = fireBlock(s, v, r, t, src)
  const label = r?.target
    ? '持续攻击 · ' + mark(src, r.target)
    : r?.loading
      ? '装填剩余 ' + seconds(r.loading)
      : r?.next
        ? '冷却剩余 ' + seconds(r.next)
        : reason || '许可开火 · ' + mark(src, t.id)
  return `<div class="bp-permit"><i class="${r?.target ? 'armed' : reason ? 'hold' : 'free'}"></i><span title="${esc(label)}">${esc(label)}</span></div>
 ${control('once', '单发', reason, 'bp-shot', `data-aim="${esc(t?.id || '')}"`)}${r?.target ? control('halt', icon('stop', 15) + '停射', '', 'bp-hot') : control('repeat', '连射', reason, 'bp-shot', `data-aim="${esc(t?.id || '')}"`)}${control('cease', '全部停火', v.racks?.some((m) => m.target) ? '' : '无连续发射任务')}`
}
