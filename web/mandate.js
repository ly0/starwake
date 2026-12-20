import { capsuleClass } from './capspec.js'
import { shelter } from './tether.js'
import { personalMark } from './relations.js'

// Explain the public marker separately from protection and from the right
// to start a cycle. The sector independently checks every activation.
const markers = {
  criminal: ['刑事', '违法者，所有飞行员均可交战', '#ff7078'],
  suspect: ['嫌疑', '嫌疑期间，所有飞行员均可交战', '#ffc66f'],
  outlaw: ['通缉', '个人安等达到通缉线，所有飞行员均可交战', '#ff946b'],
  belt: ['矿匪', '追踪采矿活动的掠袭者，可自由交战', '#ff7770'],
  raider: ['掠袭', '危险航区掠袭者，可自由交战', '#ff7770'],
  intercept: ['劫掠', '截击护航船队的敌舰，可自由交战', '#ff7770'],
  rift: ['裂隙', '裂隙入侵舰，可自由交战', '#ff716f'],
  police: ['执法', '响应高安刑事事件的执法舰', '#80baff'],
  marshal: ['巡缉', '依本地安等门槛派出的巡缉舰。被巡缉不等于允许他人交战', '#9db6f9'],
  sentry: ['哨卫', '在低安港区或门区响应违法交战的警备艇', '#91cce4'],
  patrol: ['巡防', '当地巡防舰，受辖区保护', '#91b9fe'],
  civil: ['民用', '民用舰船，受辖区保护', '#87c2c8'],
  convoy: ['护航', '在途货船，受辖区保护', '#8ddcce'],
  service: ['公共', '公共服务舰，受辖区保护', '#92d4d5'],
  infrastructure: ['设施', '公共设施，受辖区保护'],
  vacant: ['无人', '驾驶太空舱接近至 6,500 m 内可尝试登舰。其他人已锁定时，仅原驾驶员可登舰。', '#fed093'],
  salvage: ['残骸', '可回收或清除，摧毁将损失残存物资'],
  limited: ['对练', '双边交战许可，仅对双方生效', '#67e3ec'],
  fleet: ['舰队', '同一舰队，编队不授予交战许可', '#75d9ff'],
  guild: ['军团', '同一军团，成员身份不授予交战许可', '#8bddcd'],
  neutral: ['中立', '中立飞行员，受辖区保护', '#c9d9e5'],
  own: ['本舰', '本舰所属机群', '#71eac4'],
}
// The local directory publishes active system-wide offences only. It
// cannot establish visibility, location, pursuit, or permission to act.
export function localStatus(row) {
  const tag = row?.flag
  if (tag !== 'suspect' && tag !== 'criminal') return null
  const [short, , tone] = markers[tag]
  return { tag, short, tone }
}

// Older local servers may still be serving this web directory during an
// upgrade. Use their actual cutoff and do not offer unsupported settings.
export const outlawLimit = (s) => (s.features?.safety ? -495 : -500)
export const outlawText = (s) => (s.features?.safety ? '−4.95' : '−5.00')
export const levels = [
  { code: 'green', name: '完全保护', effect: '拦截会引发嫌疑或刑事标记的操作' },
  { code: 'yellow', name: '部分保护', effect: '允许嫌疑行为，仍拦截刑事行为' },
  { code: 'red', name: '保护关闭', effect: '允许嫌疑和刑事行为，仍需逐次确认' },
]
export const safetyLevel = (s) => ([1, 2].includes(s.self?.safety) ? s.self.safety : 0)
export const prevents = (s, risk, level = safetyLevel(s)) =>
  !!s.features?.safety && !!risk && (risk === 'suspect' ? level < 1 : level < 2)
export const orderGrid = (s) => ({ origin: s.scene.sector.id + 1, item: s.scene.sector.orbit || 0 })
export const sampleSeconds = (s) => Math.floor((s.scene?.sampled || 0) / 1000)
export const ruleTime = (seconds) => {
  const n = Math.max(0, Math.ceil(seconds))
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
}
// Only public contact state belongs in the overview. A patrol's target
// is visible, but the target's personal standing is never sent to a peer.
export function pursuitLimit(security) {
  return security >= 0.5 ? -700 + Math.round(security * 500) : null
}

export function patrolOn(s, e) {
  if (!s.features?.justice || !e || e.remote || !['player', 'drone'].includes(e.kind)) return
  const id = e.principal || e.id
  return s.entities?.find(
    (a) => a.kind === 'guard' && a.target === id && ['marshal', 'police', 'sentry'].includes(a.flag),
  )
}

export function mineralRisk(sec) {
  if(sec<=0)return {label:sec<0?'隔离区':'零安',text:'此处没有联防响应'}
  if (sec >= 0.9) return { label: '静区', text: '普通矿带没有随机矿匪' }
  if (sec >= 0.5) return { label: '警戒', text: '持续采矿可能引来矿匪' }
  return { label: '低安', text: '普通矿带有常驻掠袭舰' }
}

export function standingAlert(s) {
  const limit = pursuitLimit(s.scene?.sector.security)
  return limit != null && (s.self?.law?.standing || 0) <= limit
}
// A public watch has no link to an offender. Its own shift follows the
// timestamp in the observed grid, independently of all personal timers.
export function watchDuty(s) {
  const watch = s.scene?.watch
  if (!watch || !(watch.untilMs > s.scene.sampled) || !Number.isInteger(watch.seconds)) return null
  const ship = s.entities.find(e => e.id === watch.id && e.kind === 'guard' && e.flag === 'police' && !e.target)
  if (!ship) return null
  return { ship, delay: watch.seconds, left: ruleTime((watch.untilMs - s.scene.sampled) / 1000) }
}

// Service identity and damage are independent of legal permission. The
// older protocol does not distinguish response units from installations.
export function integrity(e) {
  if (!e) return ''
  if (e.immortal) {
    if (e.kind === 'station') return 'NPC 空间站 · 公共设施不可损坏'
    if (e.kind === 'gate') return '星门 · 公共设施不可损坏'
    if (e.kind === 'asteroid') return '矿量随采集变化'
    return '不可损坏'
  }
  if (e.kind !== 'guard') return ''
  if (e.flag === 'police') return '护盾 ' + (e.shield || 0) + ' / 300 · 舰体受保护，追缉不会中止'
  return ['marshal','sentry'].includes(e.flag) ? '可击毁，辖区会调派替补' : '可击毁，攻击将被记录'
}

// A mission can prevent damage even when attacking the faction is lawful.
// Only the current objective can expose the core. Never infer permission
// from a missing local model, an elapsed UI timer or an empty sensor slot.
export function objectiveGuard(q, e) {
  if (!q || !e) return null
  const core = q.marks?.find(m => m.id === e.id && m.role === 'core')
  if (!core || (core.act === 'attack' && !e.immortal && !q.outcome)) return null
  if (q.outcome) return { reason: '本次行动已结束', short: '已结束', prerequisites: [] }
  if (q.rule === 'hack') {
    const prerequisites = q.marks.filter(m => m.role === 'relay' && m.act === 'decode')
    return {
      short: '匹配频段 ' + (q.count || 0) + '/' + (q.total || 6),
      reason: '先在 6 km 内匹配蓝线和金线发射器的频段',
      prerequisites,
    }
  }
  const prerequisites = q.marks.filter(m => m.role === 'node' && m.act === 'attack')
  const n = prerequisites.length
  return {
    short: n ? '剩余节点 ' + n : '受保护',
    reason: n ? '先摧毁供电节点 · 还剩 ' + n + ' 座' : '等待解除防护',
    prerequisites,
  }
}

export function warrant(s, e, consentOnly = false) {
  if (!s.features?.justice || !e || e.remote) return null
  const at = sampleSeconds(s)
  const player = e.kind === 'player' || e.kind === 'drone'
  const owner = player ? e.principal || e.id : ''
  const peer = e.principal ? s.entities?.find((a) => a.id === owner) : e
  const ally =
    player &&
    owner !== s.id &&
    (s.fleet?.members?.some((p) => p.id === owner)
      ? 'fleet'
      : peer?.badge && peer.badge === s.me?.badge
        ? 'guild'
        : '')
  const right = player && s.self?.law?.rights?.find((r) => r.peer === owner && r.until > at)
  const free = player && ['criminal', 'suspect', 'outlaw'].includes(e.flag)
  const tag = player
    ? owner === s.id
      ? 'own'
      : free
        ? e.flag
        : right
          ? 'limited'
          : ally || 'neutral'
    : e.flag
  const [label = '', baseReason = '', officialTone] = markers[tag] || []
  const watch = tag === 'police' && !e.target && s.scene?.watch?.id === e.id && watchDuty(s)
  const short = watch ? '值守' : label
  const managed = e.kind === 'habitat' || e.kind === 'depot'
  const reason = managed
    ? e.kind === 'habitat' ? '玩家建筑' : '部署设施'
    : watch
    ? '结案后现场值守，剩余 ' + watch.left + '。当前没有追缉目标'
    : tag === 'patrol'
    ? s.scene?.sector.security >= .5
      ? '例行巡防，受辖区保护。联防会另派执法舰响应刑事事件'
      : '当地巡防，受辖区保护。低安区没有联防执法响应'
    : baseReason
  // Public and bilateral statuses outrank personal preference. Keep the
  // neutral verdict intact even when the pilot has chosen a red label.
  const personal = player && personalMark(s, owner)
  const tone = tag === 'neutral' && personal ? personal.tone : officialTone
  let blocked = ''
  if (e.id === s.id || owner === s.id) blocked = '本舰及所属机群不可交战'
  else if (s.self?.docked || peer?.docked || e.docked) blocked = '停靠期间无法交战'
  else if (['slip', 'cross'].includes(s.self?.action) || ['slip', 'cross'].includes(peer?.action) || e.action==='slip')
    blocked = '跃迁期间无法交战'
  else if (player && s.scene?.reception?.[owner] > 0) blocked = '目标仍在离门保护中'
  else if (e.kind==='player' && shelter(s,owner) && !(consentOnly && s.scene?.tethers?.[owner]?.departure)) blocked = '目标处于' + shelter(s,owner) + '，无法锁定或攻击'
  else if (player && (!peer || e.immortal)) blocked = '目标受保护'
  else if (e.maxHp > 0 && !e.hp) blocked = '目标已失效'
  const hostile = ['pirate', 'raider', 'warden'].includes(e.kind)
  const protection = hostile && objectiveGuard(s.scene?.rift?.objective, e)
  if (!blocked && protection) blocked = '目标受保护 · ' + protection.reason
  if (!blocked && hostile && e.immortal) blocked = '目标受保护，无法交战'
  if(!blocked&&e.kind==='defender')blocked='防卫导弹无法锁定'
  if(!blocked&&e.kind==='fieldProbe')blocked='拦截探针免疫定向火力'
  if(!blocked&&managed&&e.immortal)blocked='设施处于保护期'
  if(!blocked&&managed&&e.principal===s.id)blocked='不能对自己的设施交战'
  const debris = e.kind === 'wreck' || e.kind === 'flotsam'
  // Shared cargo, fleet and corporation status confer no right to fire.
  const unprotected = debris && (!s.features.playerWrecks || !e.principal || e.principal === s.id ||
    s.self?.law?.rights?.some((r) => r.peer === e.principal && r.until > at) ||
    s.entities?.some((a) => a.id === e.principal && ['criminal','suspect','outlaw'].includes(a.flag)))
  if (!blocked && debris && !unprotected && s.schools?.systems?.includes(s.scene.sector.id))
    blocked='学区内不能攻击他人残骸和货柜'
  const silo = e.kind === 'silo'
  if (!blocked && silo && e.immortal) blocked = '试剂仓处于封存期'
  const open = !protection && !(hostile && e.immortal) && !!((e.kind==='vacant' && e.principal===s.id) || hostile || (silo && !e.immortal) || e.kind==='bomb' || e.kind==='coffer' || unprotected || free || right)
  if (!blocked && !(player || hostile || managed || silo || e.kind==='bomb' || e.kind==='vacant' || e.kind==='coffer' || ['station', 'gate', 'guard', 'trader', 'wreck','flotsam'].includes(e.kind)))
    blocked = '仅可锁定，无法造成损伤'
  const sec = s.scene?.sector.security || 0
  const risk = blocked || open || sec <= 0 ? '' : e.kind==='depot'?'suspect':sec >= 0.5 || (e.kind==='player' && e.class===capsuleClass) ? 'criminal' : 'suspect'
  const due = risk === 'criminal' ? '会触发刑事追缉' : risk === 'suspect' ? '会触发嫌疑标记' : ''
  const pressure = contactPressure(s, e)
  const detail = [
    !protection && !(hostile && e.immortal) && reason,
    personal && '私人标记「' + personal.label + '」不改变交战许可',
    attentionText[pressure],
    right && '许可剩余 ' + ruleTime(right.until - at),
    silo ? '局部护盾低于 10% 时可接入余量仓' : !protection && integrity(e),
    e.principal && peer?.name && '机主 ' + peer.name,
    blocked,
  ]
    .filter(Boolean)
    .join(' · ')
  const note = [detail, due, prevents(s, risk) && '交战保护将拦截'].filter(Boolean).join(' · ')
  return {
    owner,
    detail,
    pressure,
    player,
    ally,
    tag,
    short,
    officialTone,
    tone,
    personal,
    note,
    right,
    hostile: hostile || free,
    protection,
    blocked,
    open,
    risk,
    near: peer,
  }
}
export function paintWarrant(n, w) {
  paintPressure(n, w?.pressure, n.firstElementChild)
  paintIdentity(n, w)
}
export function paintIdentity(n, w) {
  const badge =
    w &&
    [
      'criminal',
      'suspect',
      'outlaw',
      'police',
      'marshal',
      'sentry',
      'limited',
      'belt',
      'fleet',
      'guild',
      'own',
    ].includes(w.tag)
      ? w.short
      : w?.tag === 'neutral' && w.personal
        ? '私·' + w.personal.label
        : ''
  if ((n.dataset.seal || '') !== badge) {
    if (badge) {
      n.dataset.seal = badge
      n.style.setProperty('--reason', JSON.stringify(badge))
    } else {
      delete n.dataset.seal
      n.style.removeProperty('--reason')
    }
  }
  if (n._identityColor !== w?.tone) {
    if (w?.tone) n.style.setProperty('--seal', w.tone)
    else n.style.removeProperty('--seal')
    n._identityColor = w?.tone
  }
}

// Edges around a contact indicate its current activity towards me.
// The nameplate separately describes standing and legal permissions.
export const attentionText = {
  lock: '已锁定本舰',
  chase: '正在追踪本舰',
  active: '正在攻击本舰',
  inbound: '在途信号指向本舰',
}
export function receiveNotices(s, m) {
  const entries = m.incoming || []
  const prior = s.contactNotices
  if (
    (prior?.size || 0) === entries.length &&
    entries.every((c) => prior.get(c.source) === (c.active ? 'active' : 'lock'))
  )
    return false
  s.contactNotices = new Map(entries.map((c) => [c.source, c.active ? 'active' : 'lock']))
  return true
}
export function contactPressure(s, e) {
  if (!s.features?.justice || !s.id || !e || e.remote || s.me?.docked || s.self?.docked ||
    e.docked || e.id === s.id) return ''
  if (e.kind === 'player') {
    const tag = s.contactNotices?.get(e.id) || ''
    if (tag !== 'active' && s.scene?.signals?.some((f) => f.ship === e.id && f.mark === s.id))
      return 'inbound'
    return tag
  }
  // Navigation also identifies the carrier as the orbit / recall target.
  // A homeward flight or a maintenance drone is not a hostile contact.
  if (e.kind === 'drone' && (e.principal===s.id || ['link','slip','orbit','idle','align'].includes(e.action) ||
    s.products?.articles?.[e.variant-5000]?.branch==='tender')) return ''
  // Operation combat publishes the chosen prey and the scan/attack phase.
  // FX expire during gun cooldown. A protected core can still be firing.
  const site = s.scene?.rift?.objective
  if (site && e.target === s.id && ['raider', 'pirate', 'warden'].includes(e.kind)) {
    const mark = site.marks?.find((m) => m.id === e.id)
    if (mark) {
      if (site.outcome || e.hp === 0 || mark.role === 'cargo' || mark.role === 'clear') return ''
      if (e.action === 'attack') return 'active'
      return e.action === 'approach' ? 'chase' : ''
    }
  }
  if (e.target === s.id && (e.action === 'attack' || e.kind === 'drone')) {
    return s.scene?.effects?.some((f) => f.source === e.id && f.victim === s.id && f.amount > 0)
      ? 'active'
      : 'chase'
  }
  return ''
}
export function paintPressure(node, stage, host) {
  if ((node.dataset.pressure || '') === (stage || '')) return
  if (!stage) {
    delete node.dataset.pressure
    node._pressurePin?.remove()
    node._pressurePin = null
    return
  }
  node.dataset.pressure = stage
  if (!node._pressurePin) {
    const pin = document.createElement('span')
    pin.className = 'attention-pin'
    pin.setAttribute('aria-hidden', 'true')
    host.appendChild(pin)
    node._pressurePin = pin
  }
}

