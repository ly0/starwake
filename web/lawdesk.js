import { portSeal, portDisplay } from './berthwatch.js'
import { pilotingPod } from './capspec.js'
import { icon, escapeHTML as esc, dist } from './icons.js'
import { safetyDesk } from './safety.js'
import {
  outlawLimit,
  outlawText,
  safetyLevel,
  prevents,
  orderGrid,
  warrant,
  ruleTime,
  sampleSeconds,
  standingAlert,
  integrity,
} from './mandate.js'
import { updateDOM } from './controls.js'

const consequences = {
  criminal:
    '首次启动将扣减个人安等，获得 15 分钟刑事标记。执法舰会赶来摧毁本舰。高安区内无法跃迁、停靠或过门。',
  suspect: '首次启动将扣减个人安等，获得 15 分钟嫌疑标记。其他人可合法攻击你。站区与门区的哨卫会还击。',
}
const allowed = (s) => !s.self?.docked && !['slip', 'cross'].includes(s.self?.action)
const publicText = { criminal: '刑事', suspect: '嫌疑', outlaw: '通缉' }

export function lawDesk(s, { send, select, route, toast }) {
  const port=portDisplay()
  const box = document.querySelector('#jurisdiction'),
    dialog = document.querySelector('#consequences')
  const at = () => sampleSeconds(s)
  const safety = safetyDesk(s, { send, select, toast, ask })
  let pending = null
  function cancel(confirmed = false) {
    const drop = pending?.drop
    pending = null
    if (confirmed !== true) drop?.()
    if (dialog.open) dialog.close()
  }
  function stale() {
    cancel()
    toast('状态已变化，未执行操作。请重新核对目标。', false)
  }
  function ask({ mode, tag, heading, name, note, details, agree, check, commit, drop }) {
    if (dialog.open) return
    const captain = s.id,
      grid = orderGrid(s),
      until = at() + 30
    pending = {
      check: () =>
        s.id === captain &&
        s.scene &&
        s.self &&
        at() < until &&
        orderGrid(s).origin === grid.origin &&
        orderGrid(s).item === grid.item &&
        check(),
      commit,
      drop,
    }
    dialog.className = mode
    dialog.innerHTML = `<div class="judicial-strip">${icon(mode === 'duel' ? 'fleet' : 'shield', 20)}<b>辖区规约</b><span>${esc(tag)}</span></div>
    <div class="judicial-body"><h2 id="judge-title">${esc(heading)}</h2>
    <div class="subject-law"><b>${esc(name)}</b><small>${esc(note)}</small></div>
    ${details
      .filter(Boolean)
      .map((t) => `<p>${esc(t)}</p>`)
      .join('')}
    <div class="judicial-buttons"><button data-verdict="cancel" type="button" autofocus>取消</button>
    <button data-verdict="yes" type="button">${esc(agree)}</button></div></div>`
    dialog.showModal()
    dialog.querySelector('[autofocus]').focus()
  }
  dialog.addEventListener('cancel', cancel)
  dialog.addEventListener('close', () => {
    if (!dialog.open && pending) cancel()
  })
  dialog.addEventListener('click', (ev) => {
    const key = ev.target.closest('button')?.dataset.verdict
    if (key === 'cancel') return cancel()
    if (key !== 'yes' || !pending) return
    if (!pending.check()) return stale()
    const act = pending.commit
    cancel(true)
    act()
  })
  // Keep keyboard activation of a default-cancel prompt out of helm shortcuts.
  window.addEventListener(
    'keydown',
    (ev) => {
      if (dialog.open) ev.stopImmediatePropagation()
    },
    true,
  )

  function fire(op, e, channel = {}) {
    const w = warrant(s, e)
    if (!w || w.blocked) return toast(w?.blocked || '请先选择本地目标', false)
    const target = e.id,
      mode = w.risk
    const commit = () => {
      if (op === 'attack') route.interrupt()
      return send(op, { ...orderGrid(s), ...channel, target, mode })
    }
    if (!mode) return commit()
    if (prevents(s, mode)) return safety.open({ target, mode, action: '交战' })
    const level = safetyLevel(s)
    const owner = w.owner
    const head = s.self.rack?.head?.[s.self.class || 0] || 0,
      hull = s.self.class || 0
    ask({
      mode,
      tag: mode === 'criminal' ? '刑事风险' : '嫌疑风险',
      heading: w.ally
        ? '目标属于友方，仍要交战吗？'
        : e.immortal
          ? '目标不可损坏，仍要启动吗？'
          : channel.slot ? '对受保护目标启动所选装备？' : '对受保护目标启动主回路？',
      name: e.name,
      note: [
        w.short,
        dist(e.distance),
        s.scene.sector.name + ' ' + s.scene.sector.security.toFixed(1),
        w.player && e.principal && '机主 ' + w.near?.name,
      ]
        .filter(Boolean)
        .join(' · '),
      details: [
        w.ally &&
          (w.ally === 'fleet' ? '舰队' : '军团') + '关系并未授权交战。可向飞行员发起双方自愿的限时演练。',
        op==='array'?'电子干扰属于攻击行为。即使未命中，也会触发交战计时。':integrity(e),
        consequences[mode],
        '仅授权本次连续激活。锁定本身不违法，交战后 60 秒内无法停靠或过门。',
      ],
      agree: mode === 'criminal' ? '确认并承担追缉' : '确认并承担嫌疑',
      check: () => {
        const p = s.target(),
          x = warrant(s, p)
        return (
          p?.id === target &&
          p.name === e.name &&
          x?.owner === owner &&
          !x.blocked &&
          x.risk === mode &&
          safetyLevel(s) === level &&
          !prevents(s, mode) &&
          x.ally === w.ally &&
          p.immortal === e.immortal &&
          (s.self.class || 0) === hull &&
          (!channel.slot || channel.ref === (s.brief.career.equipment?.order || 0) &&
            channel.note === s.brief.career.equipment?.ships?.[hull]) &&
          (s.self.rack?.head?.[hull] || 0) === head
        )
      },
      commit,
    })
  }
  function duel(mode) {
    const invite = s.self.invite
    const offer = mode === 'offer'
    const target = offer ? s.selected : invite?.from
    const peer = s.entities.find((e) => e.id === target)
    if (!peer || peer.kind !== 'player' || !allowed(s)) return toast('请在当前航区选择在航的飞行员', false)
    const ref = offer ? 0 : invite.until
    const commit = () => send('duel', { ...orderGrid(s), mode, target, ref })
    if (mode === 'decline') return commit()
    const title = offer ? '向飞行员发出演练邀请？' : '接受限时交战邀请？'
    ask({
      mode: 'duel',
      tag: '双方许可',
      heading: title,
      name: peer.name,
      note: offer ? '邀请 30 秒有效' : '剩余 ' + ruleTime(ref - at()),
      details: [
        '双方同意后，彼此可以合法交战 5 分钟，每次对舰激活会续期。此许可不向其他舰队成员开放。',
        '接受邀请不解除离港保护。仍受保护的舰船暂时不能被锁定。',
        '舰船和货物存在实际损失。交战后 60 秒内仍无法停靠或过门。',
      ],
      agree: offer ? '发送邀请' : '同意交战',
      check: () => {
        const e = s.entities.find((a) => a.id === target)
        const agreement = warrant(s, e, true)
        return (
          e?.kind === 'player' &&
          !e.flag &&
          !agreement?.blocked &&
          !agreement?.right &&
          allowed(s) &&
          (offer
            ? s.selected === target
            : s.self.invite?.from === target && s.self.invite?.until === ref && at() < ref)
        )
      },
      commit: () => {
        commit()
        if (!offer) select(target)
      },
    })
  }
  function dangerousExit() {
    return (
      !pilotingPod(s) && s.self?.docked && s.scene?.sector?.security >= 0.5 && (s.self.law?.criminal > at() || standingAlert(s))
    )
  }
  // Navigation, helpers and direct undocks share this boundary. Some
  // shortcuts synchronously issue an undock followed by a destination.
  // Hold just that pair until the pilot confirms this exact departure.
  let trip = null
  const onward = ['dock', 'arrivalOrbit', 'transferOrbit', 'convoy', 'jump', 'standby', 'returnMark']
  function dispatch(op, extra, transmit) {
    if (!['aidCheck', 'ping', 'roster'].includes(op)) safety.cancelReview()
    if (trip && onward.includes(op)) {
      if (trip.length !== 1) return false
      trip.push([op, { ...extra }])
      return true
    }
    const exits =
      op === 'undock' ||
      op === 'castoff' ||
      (op === 'pilotage' && extra.mode === 'undock') ||
      (op === 'rescue' && extra.mode === 'depart')
    if (!exits || !dangerousExit()) return transmit(op, extra)
    if (dialog.open) return false
    const m = s.self,
      ship = m.class || 0
    const criminal = m.law?.criminal || 0
    const outlaw = m.law?.standing <= outlawLimit(s)
    const batch = [[op, { ...extra }]]
    trip = batch
    queueMicrotask(() => {
      if (trip === batch) trip = null
    })
    ask({
      mode: 'criminal',
      tag: '离港警告',
      heading: criminal > at() ? '离港后将遭到执法追缉' : '离港后将遭到当地巡缉',
      name: s.scene.sector.name,
      note: '个人安等 ' + ((m.law?.standing || 0) / 100).toFixed(2),
      details: [
        criminal > at()
          ? '刑事标记剩余 ' +
            ruleTime(criminal - at()) +
            '。高安区内无法跃迁、过门或停靠。可在港内等待计时结束。'
          : '个人安等已触发本地巡缉。巡缉舰会追击本舰。',
        outlaw && '个人安等已达到 ' + outlawText(s) + ' 通缉线，其他玩家可以交战，且本舰在高安区无法停靠。',
        !outlaw && criminal <= at() && '仅受巡缉不会授予其他飞行员交战许可。仍可正常申请停靠。',
      ],
      agree: '仍然离港',
      check: () =>
        dangerousExit() &&
        (s.self.class || 0) === ship &&
        m.law?.standing === s.self.law?.standing &&
        (s.self.law?.criminal || 0) === criminal,
      drop: () => route.cancel(),
      commit: () => {
        for (const call of batch)
          if (!transmit(...call)) {
            route.cancel()
            break
          }
      },
    })
    return true
  }
  let positionTask = 0
  const site = document.querySelector('.where [data-chart-at="site"]')
  const locks = document.querySelector('#locks')
  const arrange = () => {
    if (box.hidden || positionTask || box.parentElement.id === 'overview') return
    positionTask = requestAnimationFrame(() => {
      positionTask = 0
      if (box.hidden || box.parentElement.id === 'overview') return
      const a = site.getBoundingClientRect(),
        b = locks.getBoundingClientRect()
      const edge = b.width > 10 ? b.left - 7 : innerWidth - 345
      const room = edge - a.right - 12
      const wide = innerWidth > 840 && a.width && room >= Math.min(209, box.scrollWidth)
      const anchor = wide ? a : document.querySelector('.location').getBoundingClientRect()
      const x = wide ? a.right + 10 : Math.max(6, anchor.left)
      const top = wide ? a.top + a.height / 2 - box.offsetHeight / 2 : Math.max(8, anchor.bottom + 4)
      const max = wide ? room : Math.min(innerWidth - x - 10, innerWidth > 760 ? innerWidth - 348 : 420)
      box.style.cssText = `left:${Math.round(x)}px;top:${Math.round(top)}px;max-width:${Math.max(100, Math.floor(max))}px`
    })
  }
  const measure = new ResizeObserver(arrange)
  for (const el of [site, locks, box]) measure.observe(el)
  window.addEventListener('resize', arrange)
  function draw() {
    safety.draw()
    if (pending && !pending.check()) stale()
    if (!s.features?.justice || !s.self || !s.scene) {
      box.hidden = true
      port(null)
      return
    }
    const m = s.self,
      now = at(),
      law = m.law || {},
      invite = m.invite
    const tiles = []
    if (m.portClock || m.change || m.gateWait) tiles.push(portSeal(m))
    function item(key, label, time, help, op = 'law') {
      tiles.push(
        `<button type="button" data-act="${op}" class="seal-${key}" title="${esc(help)}"><strong>${label}</strong>${time ? '<time>' + ruleTime(time) + '</time>' : ''}</button>`,
      )
    }
    if (!m.docked && m.combat?.jam > 0)
      item('jam', '回充干扰', m.combat.jam / 5, '电容回充减缓，点击查看主回路状态', 'battery')
    if (invite?.until > now) {
      item('duel', '演练邀请', invite.until - now, invite.name + ' 邀请你交战，点击核对', 'acceptDuel')
      item('decline', '谢绝', 0, '谢绝演练邀请', 'declineDuel')
    }
    const mark =
      law.criminal > now
        ? 'criminal'
        : law.suspect > now
          ? 'suspect'
          : law.standing <= outlawLimit(s)
            ? 'outlaw'
            : ''
    if (mark) item(mark, publicText[mark], law[mark] ? law[mark] - now : 0, '查看个人安等、执法和计时')
    if (!m.docked && law.intercept && s.scene.sector.security >= 0.5) {
      const left = Math.max(0, (law.intercept - s.scene.sampled) / 1000)
      item(
        'police',
        left > 1 ? '执法响应' : left ? '执法抵达' : '执法中',
        left,
        '预计首次处置时间。执法结案和公开刑事标记分别计时。',
      )
    } else if (!m.docked && (law.response || standingAlert(s)) && s.scene.sector.security >= 0.5) {
      item(
        'police',
        law.criminal > now
          ? law.response > now
            ? '执法响应'
            : '执法中'
          : law.response > now
            ? '巡缉响应'
            : '巡缉中',
        Math.max(0, (law.response || 0) - now),
        law.criminal > now ? '高安执法队' : '个人安等已触发本地巡缉',
      )
    }
    if (law.weapons > now) item('weapons', '交战', law.weapons - now, '暂时无法停靠或过门')
    const rights = law.rights?.filter((r) => r.until > now).sort((a, b) => a.until - b.until)
    if (rights?.length)
      item(
        'duel',
        '许可' + (rights.length > 1 ? ' ×' + rights.length : ''),
        rights[0].until - now,
        '查看双方许可和有效时间',
      )
    box.hidden = !tiles.length
    updateDOM(box, tiles.join(''))
    port(m)
    if (!box.hidden && !box.style.cssText) arrange()
  }
  return {
    draw,
    duel,
    fire,
    safety,
    cancel() {
      safety.reset()
      cancel()
    },
    dispatch,
  }
}

