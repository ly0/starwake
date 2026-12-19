import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'

await game(async (pilot, errors) => {
  const { p, wait, close, snapshot, tab, click } = await pilot(1440, 900, 0)
  try {
    await wait(() => messages.self?.docked && messages.self.class === 199 && messages.brief?.citadels?.length)
    await p.keyboard.press('g')
    await wait(() => messages.social?.guild?.tag === 'TIDE' && messages.social?.premises?.some(x => x.name === '鹭岛'))
    const id = await p.evaluate(() => messages.social.premises.find(x => x.name === '鹭岛').id)
    const entry = '#content .premise[data-site="' + id + '"]'
    await p.locator('.guild-ledger [data-go=industry]').waitFor()
    assert.match(await p.locator('#content').innerText(), /团长/)
    await snapshot('home')
    await tab('premises')
    for (const [width, height] of [[1440,900],[1030,710],[820,710],[390,844]]) {
      await p.setViewportSize({width,height})
      await p.locator(entry).waitFor()
      await p.waitForTimeout(350)
      const actual = await p.locator(entry).evaluate(row => ({
        title:row.querySelector('strong').textContent,
        ready:row.innerText.includes('正常运行'),
        allowed:row.innerText.includes('本军团'),
        fuel:row.innerText.includes('燃料约'),
        width:row.scrollWidth-row.clientWidth,
        offscreen:row.getBoundingClientRect().right-window.innerWidth,
        loaded:row.querySelector('img').naturalWidth
      }))
      console.log(width,actual)
      assert.equal(actual.title,'鹭岛')
      assert(actual.ready && actual.allowed && actual.fuel && actual.width <= 1 && actual.offscreen <= 1)
      if(width>530) assert(actual.loaded>0)
      await snapshot('properties-'+width)
    }
    await click(entry+' [data-go=industry]')
    await wait((id)=>messages.workshop?.pages?.stead?.current?.id===id,id)
    const post = await p.evaluate(()=>messages.workshop.pages.stead.current)
    assert(post.tag==='TIDE' && post.corp && post.allowed && post.admin && post.policy==='corp')
    await snapshot('access')
    await close()
    await p.setViewportSize({width:1440,height:900})
    await p.keyboard.press('g')
    await tab('home')
    await click('#content .guild-ledger [data-go=industry]')
    await wait((id)=>messages.workshop?.pages?.stead?.current?.id===id && document.querySelector('#content')?.innerText.includes('所属军团'),id)
    assert.match(await p.locator('#content').innerText(), /军团金库/)
    await snapshot('post')
    await close()
    assert.equal(errors.length,0,errors.join('\n'))
    console.log('PASS corporate register, membership, treasury, access, shortcut')
  } catch(e) {
    await snapshot('failed')
    console.log((await p.locator('#content').innerText()).slice(0,500))
    throw e
  }
},await chartworld('citadel'))

