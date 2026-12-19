// The only sources of position, heading, activity and identity are the
// ordinary sector contacts. A hull design can be used for multiple jobs,
// so a survey vessel does not automatically imply a rescue mission.
export const portWorker = (e) => e?.kind === 'trader' && e.variant === 5

const service = { 9: '航道巡检', 10: '装卸货物', 16: '补给交接', 17: '接送人员', 18: '测绘作业' }
export function portActivity(e) {
  if (!portWorker(e)) return ''
  if (e.action === 'dock') return e.hp < e.maxHp ? '受损返航' : '返航入泊'
  if (e.action === 'hold') return service[e.class] || '作业中'
  return '出港航行'
}

export function portSignal(e, entities) {
  if (!portWorker(e)) return ''
  const parent = entities.find((v) => v.id === e.target)
  const speed = e.wake && Math.round(Math.hypot(e.wake[0], e.wake[1], e.wake[2]) / 10)
  return [parent?.name, e.badge, portActivity(e), speed != null && speed + ' m/s'].filter(Boolean).join(' · ')
}
