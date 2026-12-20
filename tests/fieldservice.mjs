import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'

const mode = process.argv[2] || 'shield'
const fixture = await chartworld('relief-' + mode)
fixture.pilotNames = fixture.pilotIds.map((_, i) => ['青岚', '泽河', '云川'][i])
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1600, 1000)
    const read = async (u) => (await u.peek()).pages.stead
    const photo = async (u, k) => {
      await u.p.waitForTimeout(240)
      await u.snapshot(k)
      const issues = await u.read(() =>
        [
          ...document.querySelectorAll(
            '.ct-window,.fr-page,.fr-page header,.fr-layer,.fr-layer div,.fr-unit,.fr-unit footer,.fr-progress,.fr-layout,.fr-layout>section,.ct-posttabs',
          ),
        ]
          .filter(
            (el) =>
              el.clientWidth &&
              el.scrollWidth > el.clientWidth + 3 &&
              window.getComputedStyle(el).overflowX !== 'auto',
          )
          .map((el) => [el.className, el.clientWidth, el.scrollWidth]),
      )
      assert.deepEqual(issues, [], k)
    }
    const enter = async (u) => {
      await u.shortcut('stead', 'o')
      const data = await read(u)
      const post = data.list.find((x) => x.item === (mode === 'well' ? 5348 : 5349) && x.here)
      assert(post, JSON.stringify(data.list.map((x) => [x.id, x.item, x.here])))
      if (data.current?.id !== post.id) await u.pick('chooseYard', post.id)
      await u.wait((n) => messages.workshop.pages.stead.current?.id === n, post.id)
      assert.equal(await u.qFor('yardRepair').count(), 0)
      await u.hit('postTab', '现场远修')
      await u.wait((n) => +document.querySelector('[data-relief]')?.dataset.relief === n, post.id)
      return post
    }
    try {
      const post = await enter(a)
      if (mode === 'well') {
        assert.deepEqual(post.layers, [4000000, 4000000, 24000000])
        assert.deepEqual(post.wounds, [4000000, 650001, 0])
        await photo(a, 'fr-well')
      } else {
        const rr = (await read(a)).repair
        assert(rr?.team.length === 3, JSON.stringify(rr))
        assert(!rr.locked)
        assert.deepEqual(post.layers, [500000, 500000, 12000000])
        const buttons = (k) => a.p.locator('.fr-unit[data-band="' + k + '"] [data-cmd=frPulse]')
        if (mode === 'freeze') {
          assert(await buttons(0).first().isDisabled())
          await photo(a, 'fr-freeze')
          if(!process.argv.includes('--gl')){
            for(const [width,height] of [[1024,765],[768,740],[412,885],[340,736]]){
              await a.p.setViewportSize({width,height})
              await photo(a,'fr-'+width)
            }
            await a.p.setViewportSize({width:1600,height:1000})
          }
          if (process.argv.includes('--gl')) {
            await a.hit('pilot', '查看设施')
            await a.wait(() => !document.querySelector('#dialog[open]'))
            await a.p.mouse.move(825, 458)
            await a.p.waitForTimeout(4500)
            await a.snapshot('fr-screen')
            await a.p.mouse.move(784, 393)
            await a.p.mouse.down()
            await a.p.mouse.move(1120, 490, { steps: 20 })
            await a.p.mouse.up()
            await a.p.waitForTimeout(1900)
            await a.snapshot('fr-angle')
            assert.deepEqual(errors, [])
            console.log('PASS Chrome WebGL local bridge view')
            return
          }
          await a.hit('postTab', '装配')
          await a.wait(() => !!document.querySelector('[data-meta*=yardEnable]'))
          assert(await a.qFor('yardEnable').first().isDisabled())
        } else {
          const k = ['shield', 'armor', 'hull'].indexOf(mode)
          assert(await buttons(k).first().isDisabled())
          await a.hit('frAcquire')
          await a.wait(() => messages.workshop?.pages.stead?.repair?.locked)
          await a.wait(
            (k) =>
              !!document.querySelector(
                '.fr-unit[data-band="' + k + '"] [data-cmd=frPulse]:not(:disabled)',
              ),
            k,
          )
          await photo(a, 'fr-' + mode + '-lock')
          const observer = mode === 'armor' ? await charter(pilot, 1, 1366, 865) : null
          if (observer) await enter(observer)
          await buttons(k)
            .nth(k === 0 ? 0 : 1)
            .click()
          if (k !== 0) {
            await a.wait(
              (k) => messages.self?.systems?.runs?.find((r) => r.slot === k && r.left >= 1),
              k,
            )
            assert.equal((await read(a)).current.wounds[k], post.wounds[k])
            await photo(a, 'fr-' + mode + '-pulse')
          }
          if (k === 2) {
            await a.wait(
              (n) => messages.workshop.pages.stead.current.wounds[2] < n,
              post.wounds[2],
              30000,
            )
            assert((await read(a)).current.freeze)
            await a.hit('frPulse', '本轮后停机')
            await a.wait(() => !messages.self.systems?.runs?.some((r) => r.repeat))
            await photo(a, 'fr-hull-partial')
          } else {
            for (const u of [a, observer].filter(Boolean)) {
              await u.wait(
                () => messages.workshop?.pages.stead?.current?.wounds?.every((x) => x === 0),
                null,
                35000,
              )
              const now = (await read(u)).current
              assert(!now.warm && !now.freeze)
              await photo(u, u === a ? 'fr-restored' : 'fr-observer')
            }
            await a.hit('postTab', '装配')
            await a.trade('yardEnable')
            await a.wait(() => messages.workshop?.pages.stead?.current?.warm)
            assert.deepEqual((await read(a)).current.layers, [2000000, 2000000, 12000000])
            await a.hit('postTab', '现场远修')
            await a.wait(() => !!document.querySelector('.fr-page'))
            await photo(a, 'fr-online')
          }
        }
      }
      console.log('PASS', mode, 'field maintenance, bounds and service controls')
      assert.deepEqual(errors, [])
    } catch (e) {
      console.log(
        await a.read(() => [
          messages.scene?.sector?.id,
          messages.workshop?.request,
          document.querySelector('.ct-window')?.innerText.slice(-700),
          messages.self?.sensors?.tracks,
          messages.self?.systems?.runs,
        ]),
      )
      await a.snapshot('failure')
      console.log(errors)
      throw e
    }
  },
  { ...fixture, gpu: process.argv.includes('--gl') },
)
