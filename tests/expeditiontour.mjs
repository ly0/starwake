// Drive an ordinary ship through live server-owned chambers, including
// the gate timer, range check, multiple waves, cargo pickup and exit.
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'

const stage = process.env.SW_WALK || 'launch'
const dive = !['rail', 'code'].includes(stage)
await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    const { p, wait, read, click, hit, set, close, arrive, shortcut, stable, snapshot } = a
    const at = async () => read(() => messages.survey?.room)
    const act = async (key) => p.keyboard.press(key)
    const approach = async () => {
      await hit('siteAction', '接近')
    }
    if (stage === 'launch') {
      await shortcut('survey', 'x')
      await set('深渊')
      await stable('no-party')
      assert(await a.cmd('signal').filter({ hasText: '激活' }).first().isDisabled())
      await close()
      await act('f')
      await p.fill('#fleetName', 'NIGHT')
      await p.locator('#fleetName').press('Enter')
      await wait(() => messages.fleet?.members.length === 1)
      await close()
      await shortcut('survey', 'x')
      await set('深渊')
      await stable('in-party')
      await hit('signal', '激活')
      await click('[data-do=yes]')
      await wait(() => messages.survey?.room?.kind === 'abyss')
      await stable('entry')
      await close()
    } else if (!dive) {
      await wait(() => messages.survey?.room?.open)
      await act('a')
      await arrive('survey')
      await stable('rail-start')
      await hit('signal', '启动加速轨道')
      await close()
    }
    let until = 0,
      rooms = dive ? 3 : 1
    for (let i = 1; i <= rooms; i++) {
      await wait(
        (i) =>
          messages.survey?.room?.stage === i &&
          messages.scene.sector.orbit === messages.survey.site &&
          !['slip', 'align', 'spool', 'cross'].includes(messages.self.action),
        i,
        49000,
      )
      const r = await at()
      if (!until) until = r.until
      if (dive) assert.equal(until, r.until)
      rooms = r.rooms
      if (dive) assert(r.gap >= 34.9 && r.gap <= 70.1, 'unexpected entry distance ' + r.gap)
      console.log('layer', i, 'of', rooms, r.title, r.gap, r.weather)
      await wait(() => messages.scene.rift && document.querySelector('#commands [data-act=fieldVisit]'))
      if (dive) {
        const difference = await read(
          () => messages.scene.rift.time / 5 - (messages.survey.room.until - messages.survey.time),
        )
        assert(Math.abs(difference) < 5, 'one server deadline')
      }
      await click('#commands [data-act=approach]')
      await wait(() => messages.scene.rift?.remaining)
      await snapshot('wave-' + i)
      const out = new Set()
      const started = Date.now()
      for (let j = 0; j < 240; j++) {
        const row = await read(() => {
          const { self, scene, survey } = messages
          return {
            zone: scene.sector.orbit,
            docked: self.docked,
            active: self.action,
            damage: self.hp || self.hull,
            cap: self.maxHp || self.maxHull,
            field: self.shield,
            maxField: self.maxShield,
            energy: self.energy,
            reach: self.reach,
            fire: self.fire,
            sensors: self.sensors,
            kind: survey?.room?.kind,
            stage: survey?.room?.stage,
            ready: survey?.room?.open,
            wave: scene.rift?.wave,
            left: scene.rift?.remaining,
            foes: scene.entities
              .filter((e) => ['raider', 'warden'].includes(e.kind) && e.hp > 0)
              .map((e) => ({ id: e.id, hp: e.hp, shield: e.shield, variant: e.variant })),
          }
        })
        if (row.docked || !row.kind || row.stage !== i) throw Error('lost flight ' + JSON.stringify(row))
        if (row.ready) break
        row.foes.sort((a, b) => (b.variant === 3) - (a.variant === 3))
        const first = row.foes[0]
        if (j % 15 === 0)
          console.log('health', row.damage, row.field, row.energy, row.fire, row.active, row.wave, row.foes)
        if (row.energy > 70 && (row.damage < row.cap - 25 || row.field < row.maxField - 60) && j % 5 === 4) {
          await act('4')
        }
        if (first && !out.has(first.id)) {
          await click('#rows [data-select="' + first.id + '"]')
          await click('#commands [data-act="attack"]')
          out.add(first.id)
          console.log('engaged', first.id, 'at', Math.round((Date.now() - started) / 1000))
        }
        await p.waitForTimeout(460)
      }
      assert((await at()).open)
      await snapshot('clear-' + i)
      await click('#deep-card button')
      await arrive('survey')
      if (dive) {
        const prize = () => p.locator('.ct-cache').first()
        const b = (await at()).boxes[0]
        assert.equal(b.hp, 300)
        await prize().locator('button').filter({ hasText: '开启外壳' }).click()
        await wait(() => messages.survey?.room?.boxes?.[0]?.hp === 0, null, 78000)
        await stable('broken-' + i)
        if ((await at()).boxes[0].gap > 2.5)
          await prize().locator('button').filter({ hasText: '接近' }).click()
        await wait(() => messages.survey?.room?.boxes?.[0]?.gap < 2.49, null, 62000)
        await hit('signal', '回收物资')
        await wait((k) => messages.workshop?.cargo?.[7080] === 3 * k, i)
        await hit('signal', '回收残体')
        await wait((k) => messages.workshop?.cargo?.[7078] === k, i)
        if ((await at()).gap > 4.95)
          await p.locator('.ct-scene [data-cmd=siteAction]').filter({ hasText: '接近' }).first().click()
        await wait(() => messages.survey?.room?.gap < 4.95, null, 65000)
      } else {
        if ((await at()).gap > 5) await approach()
        await wait(() => messages.survey?.room?.gap < 4.95, null, 65000)
        if (stage === 'code' && i === 1) {
          assert.equal((await at()).access?.burns, true)
          assert.equal((await at()).access?.held, 0)
          assert(await a.cmd('signal').filter({ hasText: '启动加速轨道' }).isDisabled())
          await stable('lock')
        }
        await hit('signal', '拾取补给')
        await wait((k) => messages.workshop?.cargo?.[7077] >= k, i)
      }
      assert.equal((await at()).spoils, false)
      await stable('loot-' + i)
      console.log('recovered', i)
      if (dive || i < rooms) {
        await hit('signal', !dive ? '启动加速轨道' : i === 3 ? '启动返航门' : '进入下一层')
        if (stage === 'code' && i === 1) {
          await wait(() => document.querySelector('[data-do=yes]')?.getClientRects().length)
          await snapshot('warning')
          await click('[data-do=yes]')
          await wait(() => completedStep?.done === 'step' && completedStep.room?.stage === 1 && completedStep.room?.access?.held === 0)
        }
        await close()
      }
    }
    if (dive) {
      await wait(() => messages.scene?.sector.orbit === 4 && !messages.self.docked)
      assert.equal((await a.peek()).cargo[7080], 9)
      await snapshot('return')
    }
    assert.deepEqual(errors, [])
  },
  await chartworld(stage),
)
