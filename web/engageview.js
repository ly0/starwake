import { lossInView } from './rupture.js'
import { hullAxes } from './hullaxes.js'
import { duelPose, firingWindow, surveyPose, linkPose } from './engagement.js'
import { sceneMarks, priorityMark } from './operationflight.js'

const panels = '#overview,#incident,#deep-card,#underfire,#drive-console,#banner,#locks,#toasts,.location'
const angles = ['duel','field','free']

function viewport(w,h,bare) {
  const boxes = []
  if (!bare) {
    for (const el of document.querySelectorAll(panels)) {
      const rect = el.getBoundingClientRect()
      if (!rect.width || !rect.height) continue
      boxes.push({id:el.id, side:el.hasAttribute('data-rail'), left:rect.left, top:rect.top, right:rect.right, bottom:rect.bottom,
        height:rect.height, width:rect.width})
    }
  }
  return firingWindow(w,h,boxes,bare)
}

export function engagementView(canvas, reduced, command) {
  let mode = 'free', field = '', window, end = 0, screen = '', viewId = ''
  let contacts, oldScene, oldOrder
  let oldSubject = '', last, hold = 0
  const select = (style, key) => {
    if (style === 'free') {
      if (canvas.dataset.encounter) delete canvas.dataset.encounter
      if (canvas.dataset.encounterSubject) delete canvas.dataset.encounterSubject
      viewId = ''
      return
    }
    if (style !== canvas.dataset.encounter) canvas.dataset.encounter = style
    if (key !== viewId) {
      if (key) canvas.dataset.encounterSubject = key
      else delete canvas.dataset.encounterSubject
      viewId = key
    }
  }
  const clear = () => {
    last = null
    oldSubject = ''
    contacts = oldScene = oldOrder = null
    end = 0
    select('free','')
  }
  function handOver() {
    mode = 'free'
    clear()
  }
  const sync = (s, t = performance.now() / 1000) => {
    const q = s.scene?.rift?.objective
    const finale = q?.outcome && mode === 'duel' && lossInView(s, oldSubject, t, reduced.matches)
    const here = q && (!q.outcome || finale) && !s.self?.docked
      ? s.scene.sector.id+'/'+s.scene.sector.orbit+'/'+q.id : ''
    if (here !== field) {
      field = here
      clear()
      mode = field && !reduced.matches ? 'duel' : 'free'
    }
    return mode
  }
  const choose = (s,next) => {
    if (!angles.includes(next) || s.tactical || !s.scene?.rift?.objective || s.scene.rift.objective.outcome) return
    sync(s)
    if (!field || !command(next)) return
    clear()
    mode = next
  }
  function frame(s, actors, ship, vehicle, length, yaw, w, h, t, available, manual) {
    sync(s, t)
    if (!field || mode === 'free') return null
    if (manual) {
      handOver()
      return null
    }
    if (!available) {
      clear()
      return null
    }
    // Hold the last firing line just long enough to see the confirmed
    // loss. The retired contact must leave the UI and targeting immediately.
    if (mode === 'duel' && last && !actors.has(oldSubject) && lossInView(s, oldSubject, t, reduced.matches)) {
      select(mode, '')
      return last
    }
    const bare = document.body.classList.contains('cinema')
    const layout = w+'/'+h+'/'+bare
    if (t >= end || t < end-.25 || layout !== screen) {
      window = viewport(w,h,bare)
      end = t+.2
      screen = layout
    }
    const q = s.scene.rift.objective
    if (!contacts || oldScene !== s.entities || oldOrder !== q) {
      oldOrder = q
      oldScene = s.entities
      contacts = sceneMarks(s,q)
    }
    const here = ship.position
    const relative = e => {
      const obj = actors.get(e?.id)?.obj
      if (!obj?.visible) return null
      return {x:obj.position.x-here.x, y:obj.position.y-here.y, z:obj.position.z-here.z,
        radius:Math.max(.018,(e.rimM||0)*.001, obj.scale.x*.55)}
    }
    const works = s.entities.find(e=>e.kind==='beacon' && e.variant===9140+q.plan)
    const site = relative(works)
    const center = s.entities.find(e=>e.kind==='beacon' && e.variant===9110+q.plan)
    let pose, subject = ''
    if (mode === 'field') {
      const units = contacts.map(m=>relative(m.e)).filter(Boolean)
      const marker = relative(center)
      if (marker) units.push(marker)
      const az = site ? Math.atan2(site.x,-site.z) : yaw
      pose = surveyPose(window,h,length,units,az+.38)
    } else {
      const selected = priorityMark(s,contacts)
      const target = selected && relative(selected.e)
      // Wait for reinforcements over the last firing vector. Never pursue a
      // stale entity or swing back to the installation between two waves.
      if (!target && last && oldSubject && t < hold) {
        select(mode,'')
        return last
      }
      if (!site && !target) {
        clear()
        return null
      }
      subject = target ? selected.id : works.id
      const shield = target && ['node','relay'].includes(selected.role) &&
        relative(contacts.find(m=>m.role==='core'&&!m.act)?.e)
      ship.updateMatrix()
      const shape = {vertices:hullAxes[vehicle], matrix:ship.matrix.elements}
      pose = shield
        ? linkPose(window,h,length,shield,target,shape)
        : duelPose(window,h,length,target||site,yaw,!target,shape)
      if (target) hold = t+3
    }
    oldSubject = subject
    last = pose
    select(mode,subject)
    return pose
  }
  return {frame, choose, handOver, current:sync, subject:()=>viewId}
}
