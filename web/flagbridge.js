// The only guest bridge is the public allied flagship in the exercise.
// Neither the local helm nor the simulation ever takes ownership of it.
export function flagContact(state, id) {
  const q = state.scene?.armada
  if (!q || q.result || !id || q.flags?.[0] !== id || !document.body.classList.contains('cinema')) return
  return state.entities.find((e) => e.id === id && e.kind === 'guard' && e.hp > 0)
}

// The observer's range and heading are relative to the borrowed seat.
// Retain only plotted contacts already visible to this particular pilot.
export function observerScope(id) {
  const snapshot = { id, entities: [], observation: true, tally: [0, 0] }
  return (state, flag, deck, actors, home) => {
    const { entities, tally } = snapshot
    let count = 0
    tally[0] = tally[1] = 0
    snapshot.self = flag
    snapshot.saver = state.saver
    snapshot.selected = state.selected && state.selected !== id ? state.selected : state.scene.armada.flags[1]
    // The player's hull is rendered separately from the contact map.
    // Include its centre without making the self marker pickable.
    snapshot.home = home?.visible ? home : null
    if (snapshot.home) {
      const row = (entities[count++] ??= {})
      row.id = state.id
      row.kind = 'pilot'
      row.name = '恒火级'
      row.distance = home.position.distanceTo(deck.position)
      snapshot.distance = row.distance
    }
    for (const e of state.entities) {
      if (!Number.isFinite(e.distance) || e.distance < 0) continue
      if (e.livery === flag.livery && e.hp > 0) {
        if (e.kind === 'guard') tally[0]++
        if (e.kind === 'pirate') tally[1]++
      }
      if (e.id === state.id || e.id === id) continue
      const target = actors.get(e.id)?.obj
      if (!target?.visible) continue
      const row = (entities[count] ??= {})
      row.id = e.id
      row.kind = e.kind
      row.name = e.name
      row.distance = target.position.distanceTo(deck.position)
      count++
    }
    entities.length = count
    return snapshot
  }
}

// Fleet broadcasts expose shield and structure, but no capacitor or
// inventory. Keep the observer displays limited to what is reported.
export function drawFlagReadings(state, text, box, stroke, az, el) {
  const m = state.self,
    speed = Math.round(m.driveSpeed || 0)
  const blue = '#70d9ef',
    gold = '#ffbb69',
    ink = '#72a2b7'
  const life = m.hp / Math.max(1, m.maxHp)
  const paint = life < 0.23 ? '#ff7157' : blue
  text('白昼旗舰', 87, 26, 21, blue)
  text('观战', 204, 26, 19, gold)
  stroke([9, 46, 240, 46])
  text('护盾', 45, 79, 23, ink)
  text(m.shield || 0, 164, 79, 29, blue)
  text('舰体', 45, 125, 23, ink)
  text(m.hp, 164, 125, 29, paint)
  for (let k = 0; k < 20; k++) box(18 + 11 * k, 157, 9, 21, k < life * 20 ? paint : '#233848')
  text('舰速', 45, 216, 23, ink)
  text(speed + ' m/s', 164, 216, 27)
  text('永 昼 王 座', 512, 146, 50)
  if (state.home) text('恒火级　' + state.distance.toFixed(1) + ' km', 512, 206, 26, '#84ffbf')
  else text('旗 舰 舰 桥', 512, 206, 24, blue)
  stroke([306, 231, 718, 231], blue)
  const metrics = [
    m.shield || 0,
    m.hp,
    Math.round(life * 100) + '%',
    speed,
    ...state.tally,
    az + '°',
    el + '°',
  ]
  for (let i = 0; i < 8; i++) {
    const x = 64 + 128 * i
    box(x - 49, 269, 98, 4, i === 5 ? gold : blue)
    text(['护盾', '舰体', '完整度', '米 / 秒', '白昼', '蚀日', '航向', '仰角'][i], x, 304, 22, ink)
    text(metrics[i], x, 349, 29)
  }
}
