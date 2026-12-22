// node tools/palms.mjs <folder with the original Poly Haven 1k JPGs> <output.bin>
// See docs/palms-361.md for the four CC0 sources. Keep each phyllotaxy
// mesh independent of these textures so uncompressed views can reuse it.
import { encode, half } from './blocks.mjs'
import { createRequire } from 'node:module'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const sharp = createRequire(new URL('../site/package.json', import.meta.url))('sharp')
const [source, output] = process.argv.slice(2)
const edge = 512
const sets = ['palm_bark', 'palm_tree_bark', 'tree_bark_03', 'bark_bluegum']
const expected = [
  '80cbe5ee11af799db082cdb342601a70b81a5f54b98eb587e87dcb5bf5e1f395',
  'cff5fae37959d26cfb64385d184650f900ff1250612f9dc395de2425b2761cfa',
  '4b558654ea5f92e61fe5be5d3df2f79aedd7e5f0e230a08954c1794a6a20dc25',
  '38da1d987ea88af120cedd66ad7d2f26ea3351d23c061e7d22bebc37ed22d9ef',
  '382a67953ce3cf3dd1d75de0ff20743b455dce0ffc516a1a1fbdbd74bae6f929',
  '37fb300d7db0b3c6de701d533c6fdf0ec7a1028f244813eee63c9a63a867257d',
  '2b48c669a1787d708b1c10b3c726fddf9007099d5eb8873e316d388a8079a12b',
  '1f8ee91fdd8b57b2f2d6cec3b630daefb354b2d2cc0d2d520c71f6f890d3b9fd',
  '36d355a7cb1d5158aa4ae8d36792ec1a4e47434063d7d13d0c56dfeb805c237f',
  '26f79ef77b10520a29f003930dd7c371ad1533097b64bc5d5b219266e2f6edad',
  'e97a25b8f61322ee41794d313a19b2e1a33dfe0fd9418e5b8d7450b38854e68b',
  '794f01cdd3230f9d0e385951ccecf9fce5a2ed06dcae54b61b9245a12b72a242',
]
const data = []
for (const name of sets) {
  const [color, arm, slope] = await Promise.all(
    ['diff', 'arm', 'nor_gl'].map(async (channel, i) => {
      const file = name + '_' + channel + '_1k.jpg'
      const raw = await readFile(join(source, file))
      assert.equal(createHash('sha256').update(raw).digest('hex'), expected[sets.indexOf(name) * 3 + i], file)
      // Palm Tree Bark covers a longer trunk. Keep the full field,
      // restoring its vertical aspect ratio in the surface coordinates.
      const { data, info } = await sharp(raw)
        .toColourspace('srgb')
        .flip()
        .resize(edge, edge, { fit: 'fill' })
        .raw()
        .toBuffer({ resolveWithObject: true })
      assert.equal(info.channels, 3)
      return data
    }),
  )
  const pixels = new Uint8Array(edge * edge * 6)
  for (let k = 0; k < edge * edge; k++) {
    const shade = 0.36 + (0.64 * arm[3 * k]) / 255
    for (let j = 0; j < 3; j++) pixels[6 * k + j] = Math.round(color[3 * k + j] * shade)
    pixels[6 * k + 3] = arm[3 * k + 1]
    pixels[6 * k + 4] = slope[3 * k]
    pixels[6 * k + 5] = slope[3 * k + 1]
  }
  data.push(pixels)
}
const colors = [],
  normals = []
for (let n = edge; n >= 1; n >>= 1) {
  const bytes = 16 * Math.ceil(n / 4) ** 2
  const c = Buffer.alloc(bytes * sets.length),
    s = Buffer.alloc(bytes * sets.length)
  for (let i = 0; i < sets.length; i++) {
    encode(data[i], n, c, s, i * bytes)
    if (n > 1) data[i] = half(data[i], n)
  }
  colors.push(c)
  normals.push(s)
}
const bank = Buffer.concat([Buffer.from('SWRIND01'), ...colors, ...normals])
await writeFile(output, bank)
console.log(createHash('sha256').update(bank).digest('hex'), bank.length)
