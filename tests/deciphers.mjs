import assert from 'node:assert/strict'

// Operate only revealed controls. The simulated board stays on the server.
export async function solveSurvey(a, prefix = '') {
  const { wait, p, stable } = a
  const room = a.room ?? (() => a.read(() => messages.survey?.room))
  const next = a.nextRevision ?? ((rev) => wait((t) => messages.survey?.room?.decode?.rev !== t, rev, 5000))
  let core = false
  for (let move = 0; move < 72; move++) {
    const d = (await room())?.decode
    if (!d) break
    const tool = d.belt.findIndex((o) => o.kind === 'patch' || o.kind === 'guard')
    if (tool !== -1) {
      await p.keyboard.press(String(tool + 1))
      await next(d.rev)
      continue
    }
    const empty = d.belt.find((o) => !o.kind)
    const values = {
      core: 2000,
      guard: empty ? 1000 : 0,
      lens: empty ? 900 : 0,
      edge: 500,
      wall: 200,
      drain: 150,
      patch: empty ? 700 : 0,
      hush: 650,
      restore: 630,
      wave: empty ? 870 : 0,
      sealed: 80,
    }
    const options = d.board
      .map((cell, i) => ({
        cell,
        i,
        score: (values[cell.kind] || 0) + 10 * (i % 6) - Math.floor(i / 6),
      }))
      .filter((x) => values[x.cell.kind])
      .sort((a, b) => b.score - a.score)
    assert(options.length)
    const { cell, i } = options[0]
    if (cell.kind === 'core' && !core) {
      core = true
      await stable(prefix + 'core')
      const arm = d.belt.findIndex((o) => o.kind === 'wave' || o.kind === 'lens')
      if (arm >= 0) await p.keyboard.press(String(arm + 1))
    }
    const slot = await p
      .locator('#content .ct-cell')
      .evaluateAll((a, k) => a.findIndex((b) => JSON.parse(b.dataset.meta).args.slot === k), i)
    assert(slot >= 0, 'visible tile')
    await p.locator('#content .ct-cell').nth(slot).click()
    await next(d.rev)
  }
  assert(core)
}
