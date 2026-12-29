// Optional film capture. Keep the raw images, timing and effects track
// in a fresh local directory for encoding. No production save or inputs.
import { join, resolve } from 'node:path'
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { game } from './harness.mjs'
import { prepare, record } from './capture.mjs'

assert(process.env.SW_ARMADA_FILM, 'Set SW_ARMADA_FILM to an empty capture directory')
const dir = resolve(process.env.SW_ARMADA_FILM)
await mkdir(dir, { recursive: true })
assert.equal((await readdir(dir)).length, 0, 'Choose a fresh directory with SW_ARMADA_FILM')
const serverBinary = process.env.SW_SYSTEM_SERVER
const command = serverBinary ? [serverBinary, []] : ['go', ['run', './cmd/server']]
const seed = JSON.parse(execFileSync(command[0], [...command[1], '-rehearsal', 'armada']))
await game(
  async (pilot, errors) => {
    const { p, click, wait } = await pilot(2560, 1440, 0)
    const press = (k) => p.keyboard.press(k)
    await wait(() => messages.scene?.armada?.tick > 0)
    // A real gesture wakes the effects track. All orders are ordinary
    // pilot inputs and pass through the server's lock and weapons checks.
    await press('Shift')
    const id = await p.evaluate(() => messages.scene.armada.flags[1])
    await click('#rows [data-select="' + id + '"]')
    await press('l')
    await press('F1')
    await press('Control+F9')
    await wait(
      () =>
        document.body.matches('.cinema.clean-view') &&
        document.querySelector('#world').dataset.armada === 'shot-1',
    )
    await wait(() => filmSource?.stream?.active && filmSource.context.state === 'running')
    await p.mouse.move(2, 1)
    await p.evaluate(() => {
      window.poses = []
      window.shots = []
      let prev
      function frame(t) {
        const v = document.querySelector('#world').dataset.armada
        const { tick, result } = messages.scene.armada
        poses.push([performance.timeOrigin + t, v, tick, result, !!messages.self?.fire])
        if (v !== prev) {
          shots.push([v, tick, Math.round(performance.timeOrigin + t)])
          prev = v
        }
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
    await record(p, dir, async () => {
      await wait(() => messages.scene.armada.result, null, 135000)
      await wait(() => document.querySelector('#world').dataset.armada === 'aftermath', null, 8000)
      await p.waitForTimeout(2600)
    })
    const take = await p.evaluate(() => ({
      poses,
      shots,
      held: messages.scene.armada.result,
      tick: messages.scene.armada.tick,
      body: document.body.className,
    }))
    await writeFile(join(dir, 'captured.json'), JSON.stringify(take))
    assert(take.poses.some((row) => row[4]) && take.poses.every((row) => row[1]))
    assert.equal(take.held, 'held')
    assert.deepEqual(errors, [])
    const name = join(dir, 'timing.json')
    const timing = JSON.parse(await readFile(name, 'utf8'))
    const names = new Map([
      ['shot-1', '晨昏线交火'],
      ['shot-3', '恒火级的舰尾'],
      ['escort', '巡洋舰穿阵'],
      ['shot-7', '蚀日旗舰'],
      ['shot-9', '两翼合围'],
      ['loss', '旗舰解体'],
    ])
    for (const [shot, , t] of take.shots) {
      if (!names.has(shot)) continue
      const time = timing.marks.length ? t / 1000 - timing.start : 0
      const n = timing.images.findIndex((row) => row.t >= timing.start + time)
      assert(n >= 0)
      timing.marks.push([names.get(shot), time, n])
    }
    assert.equal(timing.marks.length, names.size)
    await writeFile(name, JSON.stringify(timing))
    console.log(timing.marks)
  },
  {
    ...seed,
    serverBinary,
    prepare: async (p) => {
      await prepare(p)
      await p.addInitScript(() => {
        localStorage['sw.music'] = '0'
        localStorage['sw.effects'] = '100'
        localStorage.swSound = 'on'
      })
    },
  },
)
