import assert from 'node:assert/strict'
const sizes = [
  [1920, 1080],
  [2560, 1080],
  [1440, 900],
  [1280, 720],
  [1024, 600],
  [920, 540],
  [900, 480],
  [880, 462],
  [844, 390],
  [820, 520],
  [768, 1024],
  [736, 414],
  [680, 336],
  [660, 480],
  [650, 500],
  [620, 460],
  [612, 380],
  [568, 320],
  [540, 324],
  [512, 820],
  [450, 840],
  [410, 748],
  [390, 844],
  [360, 640],
  [320, 568],
  [320, 460],
  [320, 420],
  [520, 360],
  [1024, 536],
  [2560, 1440],
]
sizes.push(
  [320, 320],
  [320, 375],
  [375, 667],
  [390, 532],
  [375, 376],
  [480, 531],
  [760, 535],
  [758, 570],
  [915, 412],
  [1024, 768],
  [1180, 650],
  [1180, 670],
  [1280, 800],
)

export async function berthWidths({ p, snapshot }, errors) {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  const bad = []
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(335)
    const status = await p.evaluate(() => {
      const q = (s) => document.querySelector(s)
      const shelf = q('#gateWatch')
      const all = [...shelf.querySelectorAll('button,[data-gb]:not(svg *)')].filter(
        (x) => x.clientWidth,
      )
      const overflow = all
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => e.className || e.innerText)
      const rect = (s) => q(s).getBoundingClientRect()
      const box = rect('#gateWatch'),
        hud = rect('.vitals'),
        chat = rect('#radio'),
        side = rect('#overview')
      const [n, r, yaw, pitch, x, y, z, fov, ox, oy] = q('#world')
        .dataset.berthEye.split(' ')
        .map(Number)
      const list = messages.scene.entities.filter(
        (e) => e.kind === 'player' && e.id !== messages.self.id,
      )
      const hits = []
      const screens = [box, hud, chat, side].filter((b) => b.width > 0 && b.height > 0)
      for (const e of list) {
        const dx = e.x - x,
          dy = (e.z || 0) - y,
          dz = -e.y - z
        const u = dx * Math.cos(yaw) + dz * Math.sin(yaw)
        const along = dx * Math.sin(yaw) - dz * Math.cos(yaw)
        const v = dy * Math.cos(pitch) + along * Math.sin(pitch)
        const dep = r + along * Math.cos(pitch) - dy * Math.sin(pitch)
        const k = (innerHeight * 0.5) / Math.tan((fov * Math.PI) / 360) / dep
        const ex = ox + u * k,
          ey = oy - v * k
        const rx = Math.max(2, k * 0.17)
        if (
          screens.some(
            (b) => ex > b.left - rx && ex < b.right + rx && ey > b.top - rx && ey < b.bottom + rx,
          ) ||
          ex < 0 ||
          ey < 0 ||
          ex > innerWidth ||
          ey > innerHeight ||
          dep <= 0
        )
          hits.push([Math.round(ex), Math.round(ey)])
      }
      const bounds = (b) => [b.left, b.top, b.right, b.bottom].map((v) => Math.round(v))
      return {
        bounds: screens.map(bounds),
        n,
        r,
        ox,
        oy,
        scroll: shelf.scrollWidth - shelf.clientWidth,
        overflow,
        hits,
        base: box.bottom,
        off:
          box.left < 0 || box.right > innerWidth + 2 || box.top < 0 || box.bottom > innerHeight + 1,
      }
    })
    if (status.scroll > 2 || status.off || status.overflow.length || status.hits.length) {
      bad.push([width, height])
      console.log(width, height, JSON.stringify(status))
      await snapshot('berthfit-' + width + 'x' + height)
    }
    assert.deepEqual(errors, [])
  }
  console.log('Layouts', sizes.length, 'issues', bad.length)
  assert.deepEqual(bad, [])
}
