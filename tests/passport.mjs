import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'

await game(
  async (pilot) => {
    const from = await pilot()
    const phrase = randomBytes(18).toString('hex')
    const id = await from.p.evaluate(() => messages.self.id)
    await from.click('#pilot')
    await from.tab('identity')
    await from.p.locator('.portraits button').nth(4).click()
    await from.action('identity')
    await from.wait(() => messages.brief.career.emblem === 4)
    await from.tab('account')
    await from.p.fill('#passphrase', phrase)
    await from.p.fill('#repeatPhrase', phrase)
    const [file] = await Promise.all([
      from.p.waitForEvent('download'),
      from.click('[data-form=backup] button'),
    ])
    const path = await file.path()
    const to = await pilot()
    await to.click('#pilot')
    await to.tab('account')
    const other = await to.p.evaluate(() => messages.self.id)
    assert.notEqual(id, other)
    await to.p.setInputFiles('#restoreFile', {
      name: 'passport.swi',
      mimeType: 'application/octet-stream',
      buffer: await readFile(path),
    })
    async function submit(guess) {
      await to.p.fill('#restorePhrase', guess)
      await to.click('[data-form=restore] button')
      await to.click('#checkAction [data-do=yes]')
    }
    await submit(phrase + '0')
    await to.wait(() => document.querySelector('#panelNotice').textContent.includes('无法解密'))
    assert.equal(await to.p.evaluate(() => messages.self.id), other)
    await from.p.close()
    await Promise.all([to.p.waitForEvent('load'), submit(phrase)])
    await to.wait((id) => messages.self?.id === id && messages.brief?.career?.emblem === 4, id)
    await to.click('#pilot')
    await to.tab('account')
    await to.action('previous')
    await Promise.all([to.p.waitForEvent('load'), to.click('#checkAction [data-do=yes]')])
    await to.wait((u) => messages.self?.id === u, other)
    console.log(
      'PASS identity export, invalid phrase rejection, import in a fresh browser and restoration of the prior identity',
    )
  },
  { gpu: false },
)
