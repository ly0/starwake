// A running orbital scene may already own station or gate textures.
// Use the game's import map and origin on a separate drawing surface so
// the lifetime and request counts belong to this set of meshes alone.
export async function surfaceKit(live, errors) {
  const map = await live
    .locator('script[type="importmap"]')
    .first()
    .evaluate((n) => n.outerHTML)
  const url = new URL('/material-check.html', live.url()).href
  const page = await live.context().browser().newPage()
  page.on('pageerror', (err) => errors.push(err.stack || err.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.route(url, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html>' + map + '<title>Material study</title>',
    }),
  )
  await page.goto(url)
  return page
}
