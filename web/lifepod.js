import { coolingBerth } from './berthwatch.js'
import { herePort, portName } from './galaxy.js'
import { icon, escapeHTML as esc } from './icons.js'
import { items, own, shipImg } from './ui.js'
import { capsuleClass, pilotingPod, vehicleSpec } from './capspec.js'

export function returnHull(s) {
  const c = s.brief.career,
    id = (c.lastShip || 0) - 1
  if (id >= 0 && s.catalog.hulls[id] && own(c, id)) return id
  return Math.max(
    0,
    s.catalog.hulls.findIndex((_, i) => own(c, i) && present(s, i)),
  )
}
function present(s, id) {
  const c = s.brief.career
  return (
    s.self.docked &&
    (c.berths?.[id] || herePort(s) + 1) === herePort(s) + 1 &&
    (c.quays?.[id] || 0) === (s.self.citadel || 0)
  )
}
function localReceipts(s) {
  return (s.brief.berthReceipts || []).filter(
    (b) => s.self.docked && b.port === herePort(s) && (b.quay || 0) === (s.self.citadel || 0),
  )
}
export function podService(s) {
  if (!s.features?.capsule) return ''
  const c = s.brief.career,
    pod = pilotingPod(s)
  const id = pod ? returnHull(s) : capsuleClass
  const ready = pod && own(c, id) && present(s, id)
  const label = pod
    ? ready
      ? '登舰 · ' + s.catalog.hulls[id].name
      : '查看舰船与泊位'
    : '离舰 · 进入太空舱'
  const hint = !pod
    ? '舰船留在本港'
    : ready
      ? '本港待命'
      : c.berths?.[id]
        ? portName(c.berths[id] - 1, s, c.quays?.[id])
        : '私人机库'
  const issue = pod && c.noStarter && !s.self.citadel
  const receipts = localReceipts(s)
  const parcel = receipts.find((b) => b.hull === id)
  const cargo =
    pod || !receipts.length
      ? ''
      : `<button class="pod-service" data-act="collectBerth" data-receipt="${receipts[0].ticket}" title="从本港取回寄存货物 · ${esc(s.catalog.hulls[receipts[0].hull].name)}">${icon('cargo', 24)}<strong>取回离舰寄存</strong><small>${receipts[0].space} m³</small>${icon('right', 14)}</button>`
  return (
    cargo +
    (issue
      ? `<button class="pod-service" data-act="starter" title="由学院补发一艘民用初始舰">${shipImg(0)}<strong>申领初始舰</strong><small>免费 · 仅补缺失舰</small>${icon('right', 14)}</button>`
      : '') +
    `<button class="pod-service"  data-act="${pod ? (ready ? 'returnShip' : 'podHangar') : 'leaveShip'}" data-hull="${id}" title="${esc(label)} · ${esc(hint)}">${shipImg(id)}<strong>${esc(label)}</strong><small>${parcel && ready ? parcel.space + ' m³ 随舰' : esc(hint)}</small>${icon('right', 14)}</button>`
  )
}
export function podFlight(s) {
  const flight = !s.self.docked,
    t = s.target?.()
  const btn = (op, label, key, image = op) =>
    `<button class="module" data-act="${op}" aria-label="${label}" title="${label}"><span class="disc">${icon(image, 24)}</span>${key ? '<kbd>' + key + '</kbd>' : ''}${label}</button>`
  return (
    btn(flight ? 'dock' : 'undock', flight ? '停靠' : '离港', 'D') +
    btn('directory', '航点', ';', 'station') +
    btn('podHangar', '机库', 'I', 'ship') +
    (flight && t?.kind === 'vacant'
      ? btn('takeShip', '登舰', '', 'ship')
      : flight
        ? btn('stop', '停车', '', 'stop')
        : '') +
    btn('podWard', '母港', '', 'skills')
  )
}
export function transferStatus(s) {
  if (!s.features?.capsule || !s.brief || !s.self) return
  const seat = Math.ceil((s.brief.career?.transferUntil || 0) - s.now())
  const n = Math.max(seat,Math.ceil(coolingBerth(s)/5))
  const pod = pilotingPod(s)
  for (const b of document.querySelectorAll(
    '#modules [data-act=undock], #modules [data-act=dock], #modules [data-act=takeShip], #commands [data-act=takeShip]',
  )) {
    if (!pod) continue
    const k = b.querySelector('kbd')
    // Docking may require a long flight to a different port.
    const left = b.dataset.act === 'dock' ? 0 : n
    if (left > 0) {
      if (!b.disabled) b.disabled = true
      if (!b.dataset.changing) b.dataset.changing = '1'
      if (k && k.textContent !== left + 's') k.textContent = left + 's'
    } else if (b.dataset.changing) {
      b.disabled = false
      delete b.dataset.changing
      if (k) k.textContent = 'D'
    }
  }
  for(const node of document.querySelectorAll('#services .portbuttons :is([data-act=castoff],[data-act=lightDesk])')){
    if(node.disabled!==(n>0))node.disabled=n>0
  }
  const b = document.querySelector('#services .portbuttons button[data-act="undock"]')
  if (b) {
    if (b.disabled !== n > 0) b.disabled = n > 0
    const k = b.querySelector('kbd')
    const value = n > 0 ? n + ' s' : 'D'
    if (k && k.textContent !== value) k.textContent = value
  }
  updateEscape(s)
  for (const key of document.querySelectorAll('#services .pod-service')) {
    const el = key.querySelector('small')
    if (!el.dataset.hint) el.dataset.hint = el.textContent
    const disabled = n > 0 && key.dataset.act !== 'podHangar'
    if (key.disabled !== disabled) key.disabled = disabled
    const label = n > 0 && key.disabled ? '切换中 ' + n + ' s' : el.dataset.hint
    if (el.textContent !== label) el.textContent = label
  }
}
export function capsuleActions(s, { send, toast, panel, route, select }) {
  function ask({ title, heading, detail, ok, danger = false, run }) {
    if (document.getElementById('capsule-confirm')) return
    const d = document.createElement('dialog')
    d.id = 'capsule-confirm'
    d.classList.toggle('danger', danger)
    d.setAttribute('aria-labelledby', 'pod-title')
    d.setAttribute('aria-describedby', 'pod-description')
    d.innerHTML = `<header>${icon(danger ? 'alert' : 'ship', 19)}<b id="pod-title">${esc(title)}</b></header>
      <div class="pod-review">${shipImg(capsuleClass)}<div><strong>${esc(heading)}</strong><p id="pod-description">${esc(detail)}</p></div></div>
      <footer><button autofocus data-cancel>取消</button><button data-accept>${esc(ok)}</button></footer>`
    d.addEventListener('close', () => d.remove(), { once: true })
    d.querySelector('[data-cancel]').onclick = () => d.close()
    d.querySelector('[data-accept]').onclick = () => {
      d.close()
      run()
    }
    document.body.append(d)
    d.showModal()
  }
  return function perform(op, subject) {
    if (!s.features?.capsule || !s.brief || !s.self) return
    const c = s.brief.career,
      m = s.self,
      z = s.scene.sector
    const pilot = s.id,
      id = m.class || 0
    const name = vehicleSpec(s.catalog, id).name
    const match = () =>
      pilot === s.id &&
      (s.self.class || 0) === id &&
      s.self.docked === m.docked &&
      (s.self.citadel || 0) === (m.citadel || 0) &&
      z.id === s.scene.sector.id &&
      (z.orbit || 0) === (s.scene.sector.orbit || 0)
    if (op === 'podHangar') return panel.open('ship', { tab: 'fleet', item: returnHull(s) })
    if (op === 'dismissEscape') return dismissEscape()
    if (op === 'collectBerth') {
      const box = localReceipts(s).find((b) => b.ticket === Number(subject))
      if (!box || pilotingPod(s)) return toast('寄存凭证已变化，请重新确认')
      if (items(m)) return toast('请先清空当前货舱再提取寄存货物')
      return send('collectBerth', {
        origin: herePort(s) + 1,
        ref: box.ticket,
        item: id,
        mode: 'hangar',
      })
    }
    if (op === 'starter') return send('starter', { origin: herePort(s) + 1, mode: 'school' })
    if (op === 'locateShip') {
      const ref = c.escape?.hullRef
      if (ref && s.entities.some((x) => x.id === ref && x.kind === 'vacant')) return select(ref)
      return toast('当前航区内找不到原舰')
    }
    if (op === 'cancelDestruct') return send('podDestruct', { mode: 'cancel' })
    if (op === 'podDestruct' && pilotingPod(s) && !m.docked && !m.podDeadline) {
      const home = c.institute?.ward ? c.institute.ward - 1 : c.registry?.landing || 0
      const n = c.institute?.implants?.filter(Boolean).length || 0
      const loss = n
        ? '当前身体的 ' + n + ' 枚植入体和普通增效剂会永久损失。'
        : '当前身体的普通增效剂将失效。'
      return ask({
        title: '太空舱自毁 · 启动倒计时',
        heading: '120 秒后在' + portName(home, s) + '复苏',
        danger: true,
        detail:
          loss +
          '技能与备用克隆保留。此操作不会召回任何舰船。倒计时结束前可以手动取消，跃迁也会取消自毁。',
        ok: '启动 120 秒自毁',
        run: () => {
          if (!match()) return toast('航区已变化，请重新确认')
          route.interrupt()
          send('podDestruct', {
            mode: 'space',
            note: 'loseCurrentBody',
            origin: z.id + 1,
            value: z.orbit || 0,
            item: id,
            ref: home + 1,
            slot: n,
          })
        },
      })
    }
    if (op === 'returnShip') {
      const k = returnHull(s)
      if (!pilotingPod(s) || !own(c, k) || !present(s, k) || (subject != null && Number(subject) !== k))
        return toast('泊位已变化，请重新选择舰船')
      return send('board', { item: k })
    }
    if (op === 'takeShip') {
      const e = subject ? s.entities.find((x) => x.id === subject) : s.target()
      if (!pilotingPod(s) || !e || e.kind !== 'vacant' || m.docked)
        return toast('请在太空舱内选择一艘无人舰船')
      return send('boardEmpty', {
        target: e.id,
        mode: 'space',
        item: e.class || 0,
        origin: z.id + 1,
        value: z.orbit || 0,
      })
    }
    if (op === 'leaveShip' && m.docked && !pilotingPod(s)) {
      const volume = items(m)
      const storage = volume
        ? '货舱内 ' + volume + ' m³ 物资和蓝图将封存在本泊位，回来登舰时取回。'
        : ''
      const port = herePort(s),
        site = m.dockName || portName(port, s)
      return ask({
        title: '在港离舰',
        heading: name + '  →  归鸟 · 太空舱',
        detail:
          name +
          ' 和装配将留在' +
          site +
          '。' +
          storage +
          '太空舱可进普通空间站，不能载货或作战。切换后等待 10 秒即可离港。',
        ok: '确认离舰',
        run: () => {
          if (!match() || port !== herePort(s) || items(s.self) !== volume)
            return toast('货舱或泊位已变化，请重新确认')
          if (
            send('leaveShip', {
              item: id,
              mode: 'hangar',
              origin: port + 1,
              ref: m.citadel || 0,
              value: volume,
            })
          )
            panel.close()
        },
      })
    }
    if (op === 'eject' && !m.docked && !pilotingPod(s)) {
      const critical = m.maxHull - m.hull >= vehicleSpec(s.catalog, id).armor
      return ask({
        title: critical ? '危险 · 弹射将摧毁当前舰船' : '站外弹射 · 舰船可能永久丢失',
        heading: critical ? name + ' 将在弹射时解体' : '离开' + name + '，进入太空舱？',
        detail: critical
          ? '舰体受损超过基础承载极限。离舰会立即失去驾驶加成，舰船和装配将被摧毁。建议先维修或停靠。'
          : '原舰、装配及货物将留在太空，其他驾驶员可能将它开走或击毁。失去驾驶加成后，重伤舰船可能解体。安全离舰请先停靠。弹射后 10 秒内不能登舰。',
        danger: true,
        ok: critical ? '放弃舰船并弹射' : '确认站外弹射',
        run: () => {
          if (!match()) return toast('舰船或航区已变化，请重新确认')
          route.interrupt()
          send('eject', {
            mode: 'space',
            note: critical ? 'abandonDamaged' : '',
            origin: z.id + 1,
            value: z.orbit || 0,
            item: id,
          })
        },
      })
    }
  }
}

let shown = '',
  dismissed = ''
function dismissEscape() {
  dismissed = shown
  document.getElementById('life-support')?.remove()
}
function updateEscape(s) {
  const c = s.brief.career,
    x = c?.escape
  const recovery = x?.mode === 'medical' || x?.mode === 'abyss'
  const now = s.now()
  const isLoss = x?.mode === 'loss'
  let b = document.getElementById('life-support')
  if (s.self.podDeadline && pilotingPod(s) && !s.self.docked) {
    if (b?.dataset.mode !== 'timer') {
      b?.remove()
      b = document.createElement('aside')
      b.id = 'life-support'
      b.dataset.mode = 'timer'
      b.setAttribute('role', 'alert')
      b.innerHTML = `<div>${shipImg(capsuleClass)}<div><b>太空舱自毁倒计时</b><small>自毁将损失当前植入体。跃迁可中止。</small></div></div>
        <footer><span></span><button data-act="cancelDestruct">取消自毁</button></footer>`
      document.body.append(b)
    }
    const t = Math.max(0, Math.min(120, Math.floor(s.self.podDeadline / 1000) - now))
    const out = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0')
    const label = b.querySelector('footer span')
    if (label.textContent !== out) label.textContent = out
    return
  }
  const live =
    x &&
    now - x.at < 90 &&
    (pilotingPod(s) || x.mode === 'abyss') &&
    (recovery ? s.self.docked : !s.self.docked)
  if (!live) {
    b?.remove()
    shown = ''
    return
  }
  shown = [s.id, x.at, x.mode, x.hullRef].join('-')
  if (shown === dismissed) {
    b?.remove()
    return
  }
  const id = x.hullRef,
    present = id && s.entities.some((e) => e.kind === 'vacant' && e.id === id)
  const stamp = shown + !!present
  if (!b) {
    b = document.createElement('aside')
    b.id = 'life-support'
    b.setAttribute('role', 'status')
    document.body.append(b)
  }
  if (b.dataset.stamp !== stamp) {
    b.dataset.stamp = stamp
    b.dataset.mode = x.mode
    const name = vehicleSpec(s.catalog, x.hull)?.name || '舰船'
    const headline = recovery ? '医疗克隆已激活' : isLoss ? name + ' 已被击毁' : '已弹射 · ' + name
    const detail = recovery
      ? portName(x.home, s) + ' · 损失 ' + (x.implants || 0) + ' 枚植入体 · 技能保留'
      : isLoss
        ? '太空舱已脱离，请立即跃迁至安全地点。'
        : present
          ? '原舰仍在附近，其他驾驶员可将它开走。'
          : '原舰已离开当前总览。'
    const operation = recovery ? 'podWard' : isLoss ? 'directory' : 'locateShip'
    const label = recovery ? '医疗母港' : isLoss ? '星系航点' : '选中原舰'
    b.innerHTML = `<div>${shipImg(capsuleClass)}<div><b>${esc(headline)}</b><small>${esc(detail)}</small>${isLoss && x.saved ? '<small>获救货物 ' + x.saved + ' 件已送至' + esc(portName(x.home, s)) + '</small>' : ''}</div>
    <button data-act="dismissEscape" aria-label="关闭通知">${icon('close', 15)}</button></div><footer><span></span>
    ${x.record && s.features?.playerWrecks ? '<button data-act="casualties" data-record="' + x.record + '">战损报告</button>' : ''}
    ${recovery || isLoss || !present ? '' : '<button data-act="takeShip" data-empty="' + esc(id) + '">登回原舰</button>'}
    ${recovery || isLoss || present ? '<button data-act="' + operation + '">' + label + '</button>' : ''}</footer>`
  }
  const n = Math.max(0, (c.transferUntil || 0) - now, Math.ceil(coolingBerth(s)/5))
  const take = b.querySelector('[data-empty]')
  if (take) take.disabled = !!n
  const status = n ? '切换中 · ' + n + ' s' : recovery ? '已复苏' : isLoss ? '仅限航行' : '太空舱'
  if (b.querySelector('footer span').textContent !== status)
    b.querySelector('footer span').textContent = status
}
