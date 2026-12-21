// The receiver can report sixteen neighbours in one flight. Exercise
// both material passes, screen-size hysteresis and a complete departure.
export async function formationFlight(chart) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.createElement('canvas')
  const view = await landscape(canvas, chart)
  const w = 1512,
    h = 944
  view.resize(w, h, 1)
  const home = chart.sites[0].at
  const state = {
    at: home,
    height: 1800,
    pitch: 0,
    yaw: 0,
    bank: 0,
    thrust: 0.03,
    tilt: 1,
    lift: 0.64,
    gear: 0,
    phase: 'air',
    vs: 0,
    groundSpeed: 0,
    skids: 1681,
    surface: { level: 112.4, site: 0 },
  }
  const ship = (i, d, x = 0, y = 0) => ({
    ...state,
    at: offsetPoint(home, x, d, view.c.R),
    height: 1800 + y,
    key: i + 81,
    gear: (i % 3) * 0.5,
    tilt: i / 16,
    thrust: 0.67,
    lift: 0.65,
    bank: 0.1 * Math.sin(i),
    yaw: 0.35 * i - 0.45,
    pitch: 0.14,
  })
  const traffic = Array.from({ length: 16 }, (_, i) =>
    ship(i, 604 + 156 * (i >> 2), ((i % 4) - 1) * 108, (1 - (i >> 2)) * 112),
  )
  const group = view.scene.getObjectByName('Distant dropships')
  const measurements = []
  let step = 0
  const draw = (power, links, y = 0) => {
    view.zoom(view.lens() / power)
    view.render({ ...state, traffic: links }, 2810 + step++ / 30, {
      cut: true,
      force: step === 1,
      camera: [0, 0, 0],
      target: [0, y, -604],
      weather: { preset: 'clear', seconds: 522 },
    })
    const peers = view.scene.children.filter(
      (o) => o.getObjectByName('pressureHull') && o !== view.craft.node,
    )
    const far = group.children[0]?.count ?? 0
    if (
      view.gl.getContext().getError() ||
      far + peers.length !== links.length ||
      group.visible !== !!far ||
      group.children.some((o) => o.count !== far)
    )
      throw Error('Undrawn peers')
    for (const o of peers) {
      const pane = o.getObjectByName('windscreen')
      if (!pane.children[0].material.transparent || pane.children[0].castShadow) throw Error('Opaque canopy')
    }
    measurements.push(far)
  }
  try {
    view.lens(true)
    draw(1, traffic)
    draw(5, traffic, 112)
    draw(1, traffic)
    for (const span of [93, 116, 122, 112, 97]) {
      const distance = (17.15 * h * view.cam.projectionMatrix.elements[5]) / span
      draw(1, [ship(1, distance)])
    }
    draw(1, [ship(1, 480), ship(6, 220), ship(2, 150), ship(7, 9600)])
    draw(1, [])
    view.reset()
    view.zoom(0.01)
    const plane = {
      ...state,
      phase: 'ground',
      height: view.c.level(home) + 6.6272,
      skids: 0,
      lift: 0,
      gear: 1,
    }
    for (let i = 0; i < 12; i++) {
      view.drag(Math.PI / 6, 0)
      view.render(plane, 2820 + i * 0.1, { cut: true, force: !i })
      const distance = view.cam.position.length()
      if (distance < 22.8 || distance > 22.9) throw Error('Incorrect standoff')
    }
    return measurements
  } finally {
    view.dispose()
  }
}
