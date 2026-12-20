// The operator sees only the magazine, public ammunition counts and contacts
// returned on the private deck channel. Previews never consume a round.
import { roundFigures, projectionFigures } from './stationoptics.js'
import { item, icon, num, esc, dots, grade } from './chartkit.js'
import { arcPanel, isArc, liveArc } from './arcbridge.js'
import { rippleUnit, ripples, rippleText, rippleActions } from './rippleplot.js'
import { signalRack, beamRead, signalPanel, transmitLabel } from './signalchair.js'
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
    ? [8324, 8325, 8326, 8327, 8328, 8329, 8330, 8332, 8335, 8336, 8337, 8338, 8339]
        .map((id) => item(s, id))
        .filter((a) => a?.stats?.family === family)
    : []
}
export function fireBlock(s, v, r, t, src) {
  if (!r) return '请先安装驻港武器'
  const m = item(s, r.mount),
    b = item(s, r.clip.charge)
  if (r.block) return r.block
  if (r.target) return '请先停止连射'
  if (r.loading) return '正在装填'
  if (r.next) return '设备冷却中'
  if (!m) return '正在同步设备'
  if (r.cost > v.spec.energy) return '建筑电容不足 · 需要 ' + num(r.cost) + ' GJ'
  if (rippleUnit(r)) return ''
  if (!signalRack(r) && !isArc(r) && m.role !== 'drain' && (!b || !r.clip.units)) return '请先装填弹药'
  if (r.radius) return r.rounds ? '' : '破片弹不足一轮'
  const why = whyLocked(v, t)
  if (why) return why
  if (isArc(r) && !t.capital) return '天弧只能指向旗舰或超级旗舰'
  if (t.left < 0) return '尚未锁定'
  if (t.left > 0) return '锁定中 · ' + tracking(t.left)
  if (t.reason) return t.reason
  if (isArc(r)) return t.arc?.[0] === t.id ? '' : '正在核对跳弧路径'
  if (signalRack(r)) {
    const sol = beamRead(t, r)
    return sol ? sol.block || '' : '正在计算投射效果'
  }
  if (m.role === 'drain') {
    if (!t.powered) return '目标没有可中和的电容'
    const k = projectionFigures(m, v.spec)
    if (t.range >= k.reach + 3 * k.lossM) return '超出中和范围'
    return neutralYield(k, t) ? '' : '目标信号过小'
  }
  if (b.role === 'siegeBomb' && ['bomb', 'drone'].includes(src.get(t.id)?.kind))
    return '制导炸弹需要舰船目标'
  const shot = roundFigures(b, v.spec)
  return t.range > shot.velocity * shot.durationMS * 0.001 ? '超出弹药理论射程' : ''
}
function neutralYield(k, t) {
  if (!t?.powered) return 0
  const lost = Math.max(0, t.range - k.reach) / k.lossM,
    scale = k.filterM ? Math.min(1, t.sig / k.filterM) : 1
  return lost >= 3 ? 0 : Math.round(k.neutralGJ * 2 ** -(lost ** 2) * scale)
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
      : isArc(r) || rippleUnit(r) || signalRack(r) || m?.role === 'drain'
        ? 1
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
          : r.clip.units || (!r.radius && r.cost)
            ? '待命'
            : '空仓'
export function hardware(s, v, active) {
  if (!v.racks?.length) return '<div class="bp-empty">暂无驻港设备。请先在建筑装配中安装城防设备。</div>'
  return v.racks
    .map((r, i) => {
      const a = item(s, r.mount),
        b = item(s, r.clip.charge)
      return control(
        'rack',
        `${skin(a)}<span><strong>${esc((rippleUnit(r) ? ripples[a.id][0] : signalRack(r) ? a.name.split(' · ')[1].replace('可调频谱', '').replace('复合', '').replace('聚焦', '') : trimName(a)).replace('导弹发射器', '').replace('发射器', ''))}</strong>
 <small>${esc(signalRack(r) || rippleUnit(r) ? (r.beam ? (r.beam.hit ? '生效 ' : '未中 ') + seconds(r.beam.leftMS) : r.next ? '冷却 ' + seconds(r.next) : b ? trimName(b) : num(r.cost) + ' GJ') : isArc(r) || a?.role === 'drain' ? num(r.cost) + ' GJ' : b?.name.split(' · ')[0] || running(r))}${b && !signalRack(r) ? ' × ' + num(r.clip.units || 0) : ''}</small></span>
 <kbd>F${i + 1}</kbd>${gauge(r, a)}`,
        '',
        r.target ? 'armed' : '',
        `data-slot="${r.slot}" data-key="r${r.slot}" aria-pressed="${r === active}" title="${signalRack(r) || rippleUnit(r) ? '中槽' : '高槽'} ${r.slot + 1} · ${esc(a?.name || '')} · ${esc(r.block || running(r))}"`,
      )
    })
    .join('')
}
export function balance(v, r) {
  const u = v.spec
  if (!(u.capacity > 0)) return ''
  const f = Math.min(1, u.energy / u.capacity)
  const cost = r?.cost || 0
  const use = (v.racks || []).reduce(
    (n, x) => n + (x.target && x.cost && !x.loading ? (x.cost * 1000) / x.delay : 0),
    0,
  )
  const balance = u.flow - use
  const colour = cost > u.energy ? 'bad' : balance < -0.1 ? 'loss' : ''
  // Horizontal axis is charge, not elapsed time. Use y=(sqrt(x)-x)/.25.
  const pts = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40
    return (3 + 104 * t * t).toFixed(2) + ',' + (30 - 100 * t * (1 - t)).toFixed(2)
  }).join(' ')
  const tooltip =
    '横轴是余量，纵轴是回充速度。25% 处达到峰值 ' +
    dots(u.peak, 1) +
    ' GJ/s。按持续启用的机架估算用量，不计换弹空档。'
  return `<div class="bp-bank ${colour}" title="${tooltip}">
  <div class="bp-charge"><span>建筑电容</span><b>${num(u.energy)} <small>/ ${num(u.capacity)} GJ</small></b></div>
  <div class="bp-meter" role="meter" aria-label="建筑电容" aria-valuenow="${u.energy}" aria-valuemin="0" aria-valuemax="${u.capacity}"><i style="width:${f * 100}%"></i></div>
  <div class="bp-rate"><svg viewBox="0 0 110 35" aria-hidden="true"><path d="M3,30H107M29,1V32" fill="none" stroke="#688596" opacity=".6"/>
   <polyline points="${pts}" fill="none" stroke="#62bbda" stroke-width="1.35"/><circle cx="${3 + 104 * f}" cy="${30 - 100 * (Math.sqrt(f) - f)}" r="2.65" fill="currentColor"/></svg>
   <span>${dots(f * 100, 1)}%<small>峰值 ${dots(u.peak, 1)}</small></span><span>${balance < 0 ? '−' : '+'}${dots(Math.abs(balance), 1)} GJ/s<small>回充 ${dots(u.flow, 1)} · 耗电 ${dots(use, 1)}</small></span></div>
  </div>`
}
function techLabel(v) {
  return `<div class="bp-source">${icon('skills', 15)}建筑工程系统 ${grade[v.spec.engineering]}　耗电 −${2 * v.spec.engineering}%</div>`
}
function drainPanel(v, a, r, t, src) {
  const k = projectionFigures(a, v.spec)
  const amount = neutralYield(k, t)
  const scale = k.filterM && t ? Math.min(1, t.sig / k.filterM) : 1
  const max = k.reach + 3 * k.lossM
  const x = (n) => (4 + (232 * n) / max).toFixed(2)
  const curve = Array.from({ length: 65 }, (_, i) => {
    const meters = (max * i) / 64,
      d = Math.max(0, meters - k.reach) / k.lossM
    return x(meters) + ',' + (50 - 43 * 2 ** -(d * d)).toFixed(2)
  }).join(' ')
  const marker =
    t?.powered && t.range < max
      ? `<line x1="${x(t.range)}" x2="${x(t.range)}" y1="1" y2="50" stroke="#ffe3a2"/>
   <circle cx="${x(t.range)}" cy="${50 - (43 * amount) / k.neutralGJ}" r="3.6" fill="#ffe3a2"/>`
      : ''
  return `${title('高槽 ' + String(r.slot + 1).padStart(2, '0'), running(r))}
 <div class="bp-mount">${skin(a)}<div><small>${esc(a.name.split(' · ')[0])}</small><strong>${esc(trimName(a))}</strong><small>${seconds(r.delay)}　${num(r.cost)} GJ / 轮</small></div></div>
 <div class="bp-clip"><div>${r.target ? '连续中和' : '无需弹药'} <b>${r.target ? esc(mark(src, r.target)) : r.next ? seconds(r.next) : '电容供能'}</b></div>${gauge(r, a)}${r.block ? '<p>' + esc(r.block) + '</p>' : ''}</div>
 ${title('能量中和', '单轮上限')}
 <div class="bp-facts">${pair('最佳射程', metres(k.reach)) + pair('失准距离', metres(k.lossM)) + pair('中和电量', num(k.neutralGJ) + ' GJ') + pair('信号基准', k.filterM ? metres(k.filterM) : '不限')}</div>
 <div class="bp-neut">
 <svg viewBox="0 0 240 61" role="img" aria-label="距离与中和量的关系">
 <path d="M4,7H236M4,28.5H236M4,50H236M${x(k.reach)},2V52M${x(k.reach + k.lossM)},2V52" stroke="#577487" stroke-dasharray="2 4" fill="none"/>
 <polygon points="4,50 ${curve} 236,50" fill="#3787ae" fill-opacity=".14"/>
 <polyline points="${curve}" fill="none" stroke="#82d7ef" stroke-width="1.4"/>${marker}</svg>
 <div><span>0</span><span>${metres(k.reach)} 全效</span><span>${metres(max)} 失效</span></div></div>
 <div class="bp-facts">${pair('预计中和', t?.powered ? num(amount) + ' GJ' : '—') + pair('信号系数', t?.powered ? dots(scale * 100, 1) + '%' : '—')}</div>
 <p class="bp-explain">${t && !t.powered ? '当前目标没有可中和的电容。' : '每轮开始时扣除。实际中和量受目标剩余电量限制。'}</p>
 ${techLabel(v)}`
}

function flakPanel(v, r, k) {
  return `<div class="bp-facts">
 ${pair('外缘延伸', metres(r.extent || k.radiusM)) + pair('混合伤害', num(r.volley) + ' HP') + pair('消耗 / 轮', num(k.salvoUnits) + ' 发') + pair('耗电 / 轮', num(r.cost) + ' GJ') + pair('余量', (r.rounds || 0) + ' 轮') + pair('可见风险', (r.exposed || 0) + ' 个目标')}
 </div><p class="bp-explain"><b>全向齐射 · 可能命中友舰</b>　无需锁定。波及飞弹、探针和未受保护的舰船。范围内有 ${r.sheltered || 0} 个受保护目标。</p>${techLabel(v)}`
}

export function dataPanel(s, v, r, choice, t, src) {
  const a = item(s, r?.mount),
    b = item(s, r?.clip.charge),
    q = item(s, choice)
  if (!a)
    return (
      title('建筑传感器') +
      '<div class="bp-empty">可进行目标锁定与监视。安装城防设备后可在此操作。</div>'
    )
  if (rippleUnit(r)) return rippleText(s, v, r, src, t)
  if (signalRack(r)) return signalPanel(s, v, a, r, choice, t, src, available(s, r), control)
  if (isArc(r)) return arcPanel(s, v, a, r, t, src)
  if (a.role === 'drain') return drainPanel(v, a, r, t, src)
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
  const stats = r.radius ? null : roundFigures(q, v.spec)
  const flight = stats ? stats.velocity * stats.durationMS * 0.001 : 0
  const splash = stats?.radiusM
  const scale = stats?.family === 1548 ? 1 + 0.02 * v.spec.study : v.spec.gain
  const damage = stats ? Math.round(stats.band * 4 * scale) : 0
  const ratio = t && stats ? t.sig / stats.explosionRadius : 0
  const applied =
    t && stats
      ? Math.min(1, ratio, ((ratio * stats.expansion) / Math.max(0.000001, t.speed)) ** stats.exponent)
      : 0
  const read = stats
    ? `
 <div class="bp-facts">
 ${pair('飞行速度', dots(stats.velocity) + ' m/s') + pair('航时', dots(stats.durationMS / 1000, 3) + ' s')}
 ${pair('理论射程', metres(flight)) + pair('爆炸半径', metres(stats.explosionRadius))}
 ${pair('爆炸速度', dots(stats.expansion) + ' m/s') + pair('基础齐射', num(damage) + ' HP')}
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
 ${r.target ? (r.radius ? '<p>全向连续齐射</p>' : '<p>持续攻击 · ' + esc(mark(src, r.target)) + '</p>') : r.block ? '<p>' + esc(r.block) + '</p>' : ''}</div>
 ${title('公共储罐', '余量 · 枚')}<div class="bp-bay">${rounds}</div>
 <div class="bp-buttons">
 ${control('load', (topup ? '补满' : b ? '换弹' : '装填') + (amount ? ' × ' + amount : ''), blocked, 'bp-blue')}
 ${control('unload', '退弹', loading || (!b ? '弹仓已空' : ''))}</div>
 ${title(esc(q?.name || '弹药诸元'), room ? room + ' 枚满载' : '')}
 ${
   r.radius
     ? flakPanel(v, r, st)
     : read +
       `
 <div class="bp-source">${icon('skills', 15)}建筑导弹系统 ${grade[v.spec.study]}　+${2 * v.spec.study}%</div>`
 }`
}
const lockState = (c) =>
  c.left === 0 ? '已锁定' : c.left > 0 ? tracking(c.left) : c.reason ? '保护' : '许可'
const className = (c) => (c.left === 0 ? 'fixed' : c.left > 0 ? 'seeking' : c.reason ? 'safe' : 'open')
export const tag = (c) => `<small class="bp-${className(c)}">${lockState(c)}</small>`
export function board(s, v, t, src, filter) {
  const list = (v.contacts || []).filter((c) => !filter || c.left >= 0 || !c.reason || c === t)
  const c = s.scene?.convoy
  const threats = new Set(c?.arrival?.raiders?.map((r) => r.id) || [])
  const rank = (a) => (threats.has(a.id) ? 0 : a.id === c?.id ? 1 : 2)
  if (c?.arrival) list.sort((a, b) => rank(a) - rank(b))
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
          `bp-${className(c)} ${threats.has(c.id) ? 'pier-hostile' : c.id === s.scene?.convoy?.id ? 'pier-cargo' : ''}`,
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
          drone: item(s, e?.variant)?.branch === 'fighter' ? '舰载机中队' : '无人机',
          vacant: '空舰',
          bomb: '炸弹',
        }[e?.kind]
  const status =
    t.left < 0 ? '锁定需 ' + tracking(t.total) : t.left === 0 ? '锁定完成' : '尚需 ' + tracking(t.left)
  return `${title(esc((t.capital ? '旗舰 · ' : '') + (markKind || '目标')), status)}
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
  if (rippleUnit(r)) return rippleActions(s, v, r, reason, control)
  if (isArc(r)) {
    const firing = liveArc(s, v)
    const note = firing
      ? '正在蓄能 · ' + seconds(firing.fuseMS)
      : r.next
        ? '冷却剩余 ' + seconds(r.next)
        : reason || '预计命中 ' + t.arc.length + ' 艘 · 可能波及友舰'
    return `<div class="bp-permit"><i class="${firing ? 'armed' : reason ? 'hold' : 'free'}"></i><span title="${esc(note)}">${esc(note)}</span></div>
    ${control('once', '天弧放电', reason, 'bp-shot', `data-aim="${esc(t?.id || '')}"`)}${control('cease', '全部停火', v.racks?.some((m) => m.target) ? '' : '无连续发射任务')}`
  }
  if (signalRack(r)) {
    const aim = `data-aim="${esc(t?.id || '')}"`
    const note =
      transmitLabel(r, src) ||
      (r.next ? '再次可用 · ' + seconds(r.next) : reason || '可投射 · ' + mark(src, t?.id))
    return `<div class="bp-permit"><i class="${r.beam?.hit ? 'armed' : reason ? 'hold' : 'free'}"></i><span title="${esc(note)}">${esc(note)}</span></div>
 ${control('once', '投射', reason, 'bp-shot', aim)}${r.target ? control('halt', '停止续投', '', 'bp-hot', 'title="停止续投，本轮有效至结束"') : control('repeat', '持续', reason, 'bp-shot', aim)}${control('cease', '全部停火', v.racks?.some((m) => m.target) ? '' : '无连续任务')}`
  }
  const label = r?.target
    ? r.radius
      ? '连续齐射 · 可能命中友舰'
      : '持续攻击 · ' + mark(src, r.target)
    : r?.loading
      ? '装填剩余 ' + seconds(r.loading)
      : r?.next
        ? '冷却剩余 ' + seconds(r.next)
        : reason ||
          (r?.radius
            ? '可能命中友舰 · 范围内 ' + (r.exposed || 0) + ' 个可见目标'
            : '许可开火 · ' + mark(src, t?.id))
  return `<div class="bp-permit"><i class="${r?.target ? 'armed' : reason ? 'hold' : 'free'}"></i><span title="${esc(label)}">${esc(label)}</span></div>
 ${control('once', r?.radius ? '齐射' : r?.cost ? '中和' : '单发', reason, 'bp-shot', `data-aim="${esc(t?.id || '')}"`)}${r?.target ? control('halt', icon('stop', 15) + '停射', '', 'bp-hot') : control('repeat', '连射', reason, 'bp-shot', `data-aim="${esc(t?.id || '')}"`)}${control('cease', '全部停火', v.racks?.some((m) => m.target) ? '' : '无连续发射任务')}`
}
