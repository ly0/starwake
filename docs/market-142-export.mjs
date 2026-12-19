// Build a single-file copy with local screenshots, artwork, rules and a UTF-8 CSV.
// External citations and the link to the game are only followed on request.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const dir = dirname(fileURLToPath(import.meta.url))
const file = (name) => readFileSync(join(dir, name))
const body = file('market-142.html').toString('utf8')
const { records, flow } = JSON.parse(
  body.split('<script id="market-copy" type="application/json">')[1].split('</script>')[0],
)
const sources = [
  ...Object.keys(flow).map((id) => 'market-142-' + id + '.jpg'),
  ...new Set(records.filter((o) => o.asset.includes('/')).map((o) => '../web/' + o.asset)),
  '../web/media/freight.webp',
  '../web/media/intertide.webp',
  'market-142.csv',
  'market-142.md',
]
const mime = {
  jpg: 'image/jpeg',
  webp: 'image/webp',
  csv: 'text/csv;charset=utf-8',
  md: 'text/plain;charset=utf-8',
}
const bundle = Object.fromEntries(
  sources.map((p) => {
    assert.match(p, /^(?:market-142[-a-z]*\.(?:jpg|csv|md)|\.\.\/web\/media\/(?:[a-z]+\/)?[a-z0-9-]+\.webp)$/)
    return [p, [mime[p.split('.').at(-1)], file(p).toString('base64')]]
  }),
)
assert.equal(sources.length, 126)
const marker = 'const el=id=>document.getElementById(id)'
const loader = `
const parts=JSON.parse(document.getElementById('bundle').textContent)
const files=new Map()
function media(path) {
 if(!files.has(path)){
  const [type,b64]=parts[path]
  const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0))
  files.set(path,URL.createObjectURL(new Blob([bytes],{type})))
 }
 return files.get(path)
}
for(const node of document.querySelectorAll('[data-local]')){
 const u=media(node.dataset.local)
 if(node.tagName==='IMG')node.src=u
 else node.href=u
}
document.documentElement.style.setProperty('--nebula','url('+media('../web/media/intertide.webp')+')')
`
let portable = body.replace(
  '<script id="market-copy"',
  () =>
    '<script id="bundle" type="application/json">' +
    JSON.stringify(bundle) +
    '</script>\n<script id="market-copy"',
)
const rewrite = (a, b, count = 1) => {
  assert.equal(portable.split(a).length - 1, count, a)
  portable = portable.replaceAll(a, () => b)
}
rewrite(marker, loader + marker)
rewrite('url(../web/media/intertide.webp)', 'var(--nebula)', 2)
rewrite('url(../web/media/freight.webp)', 'url(${media("../web/media/freight.webp")})')
rewrite('src="../web/media/hulls/5.webp"', 'data-local="../web/media/hulls/5.webp"')
rewrite('src="market-142-directory.jpg"', 'data-local="market-142-directory.jpg"')
rewrite('src="../web/${txt(o.asset)}"', 'src="${media(\'../web/\'+o.asset)}"')
rewrite("const src='market-142-'+id+'.jpg'", "const src=media('market-142-'+id+'.jpg')")
rewrite('href="market-142.csv"', 'data-local="market-142.csv"')
rewrite('href="market-142.md"', 'data-local="market-142.md" target="_blank" rel="noopener"')
rewrite('<a href="first-order-141.html">查看制造流程</a>', '<a href="#examples">回看交易步骤</a>')
rewrite('请打开同目录的 market-142.md 阅读文字版指南。', '请在 Chrome 中启用 JavaScript 以查看离线目录。')
const output = join(dir, '../output/Starwake-142-market.html')
if (process.argv.includes('--check')) assert.equal(readFileSync(output, 'utf8') === portable, true)
else {
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, portable)
}
console.log(
  'Portable market handbook',
  Object.keys(bundle).length,
  'files,',
  Buffer.byteLength(portable),
  'bytes',
)
