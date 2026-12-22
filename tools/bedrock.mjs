// Offline texture compiler. See the illustrated geology page for CC0 credits.
// Brash and the two hot layers in the scoria pack read ambientCG 2K-JPG downloads by their full names.
// Other packs use the 2k JPG diffuse, ARM, displacement and OpenGL normal maps
// from Poly Haven. Keep the names from the asset downloads. Sharp is an
// authoring dependency of the handbook, never required by a game server.
import { encode, half } from './blocks.mjs'
import { createRequire } from 'node:module'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const sharp = createRequire(new URL('../site/package.json', import.meta.url))('sharp')
const source = process.argv[2]
const shore = process.argv.includes('--shore')
const playa = process.argv.includes('--playa')
const polar = process.argv.includes('--brash')
const littoral = process.argv.includes('--littoral')
const lunar = process.argv.includes('--regolith')
const volcanic = process.argv.includes('--scoria')
assert([shore, playa, polar, volcanic, lunar, littoral].filter(Boolean).length <= 1)
const name = littoral
  ? 'littoral'
  : lunar
    ? 'regolith'
    : volcanic
      ? 'scoria'
      : polar
        ? 'brash'
        : playa
          ? 'playa'
          : shore
            ? 'shingle'
            : 'bedrock'
const output =
  (!process.argv[3]?.startsWith('--') && process.argv[3]) ||
  new URL('../web/media/descent/' + name + '.bin', import.meta.url)
const ordered = littoral
  ? ['coast_sand_03', 'coast_sand_04', 'coral_ground_02', 'coral_mud_01']
  : lunar
    ? ['moon_01', 'moon_04', 'moon_dusted_03', 'moon_meteor_02']
    : volcanic
      ? ['dark_rock_02', 'rocky_gravel', 'Lava001', 'Lava003']
      : polar
        ? ['Snow008A', 'Snow010A', 'Ice001', 'Ice002']
        : playa
          ? ['marble_cliff_05', 'rock_boulder_dry', 'dry_ground_rocks', 'cracked_red_ground']
          : shore
            ? ['ganges_river_pebbles', 'low_tide_rocks']
            : ['cliff_side', 'rock_face_03', 'rocky_terrain_02', 'forest_ground_04']
const ambientMaps = {
  'Lava001_2K-JPG_Color.jpg': '706a012169adf13c4465e1798f34df0edb744b0a3d1d3bd3334ac95de83b1a21',
  'Lava001_2K-JPG_Displacement.jpg': '47c86f7b2b475375963df38c449f4e4ef0ebd47885bbbc19a62808e12503c5f7',
  'Lava001_2K-JPG_Emission.jpg': 'b28b107ba8ea09ad297b4319b305d1711b0c99886c42371f2f64e5e069d5586b',
  'Lava001_2K-JPG_NormalGL.jpg': 'd491accb2653228f9fd18655b01d440a2f4bae0f3cf740d4e8d9bd85d2887c49',
  'Lava001_2K-JPG_Roughness.jpg': 'e9a1baf35bcb5bcb29463e91b788da893feede5f3f100c1109671902c27fca2a',
  'Lava003_2K-JPG_Color.jpg': 'aebd90431b9023346709f9bcaab71c10dfd3c0e22c0133fc56e98e3750961412',
  'Lava003_2K-JPG_Displacement.jpg': '5eddd6bbf66d0110fcc44c4d7b5974c096654857712f8e24083e517b712239aa',
  'Lava003_2K-JPG_Emission.jpg': '3dc1e4c247ae21ed93eb5b10d98eec3cecdb66862b3647146136a0f1ad6624c2',
  'Lava003_2K-JPG_NormalGL.jpg': 'c1dbb4f6226eb51d606f5437e75732a6aa3d37f761ba1546a4b731872abb7bf5',
  'Lava003_2K-JPG_Roughness.jpg': '85a88cd149807576eac0276d9cdc97beaaf5030ceb531f6d665093819297e71c',
  'Snow008A_2K-JPG_AmbientOcclusion.jpg': '68b9decd7b3081485c458d903e793295cdbbe3cc5c3b2ad68d1c272b6cfad471',
  'Snow008A_2K-JPG_Color.jpg': '57fb9985019f0a0adad12347eacface0f7b1789f140abfad47af0904dabf344c',
  'Snow008A_2K-JPG_Displacement.jpg': '9dd91a1ddf12e76873528a908987ede324292dc72f3fd53efe4bd590f92ba584',
  'Snow008A_2K-JPG_NormalGL.jpg': 'f466f5efb724d2da1c59dc4e0284062f4d0c3de6b3516603b1b534288478126f',
  'Snow008A_2K-JPG_Roughness.jpg': 'ff96701a99758ee12828ca60704008e4de56fc45148fd222a278a23d38839849',
  'Snow010A_2K-JPG_AmbientOcclusion.jpg': 'cc9009fec9e0aba53f1f56f7817097d31de622944044cae6cb6125c7ab7e70f9',
  'Snow010A_2K-JPG_Color.jpg': '4e70505d5563869a67633924bb74b0c4b058c613cf3b6cb9c18a9c513abce704',
  'Snow010A_2K-JPG_Displacement.jpg': 'acff4a8334a6ed3e53d6b45c734c607f3a246d1a7baf221b24e44c439a1508f2',
  'Snow010A_2K-JPG_NormalGL.jpg': '5f8ac9fcc1eb9f40b1e8dfc37ab1bb3ba4fbb71f16af0181ca6372798a7f20c7',
  'Snow010A_2K-JPG_Roughness.jpg': 'e2b90d7ee366cdc1af96a44c0ed08429f5bffa02c550d8e544780d251a719d73',
  'Ice001_2K-JPG_Color.jpg': '397e2fcf9b79c53a5c131a0d7029e52dd955dafe18084b2fbf933f973b0b6124',
  'Ice001_2K-JPG_Displacement.jpg': 'b282c0845d98e9da724d20425a7a1cea7f93032cab89cea1c557cc97c8f83ce7',
  'Ice001_2K-JPG_NormalGL.jpg': '2014646e3132ab14678539905d9790d3dbb8e31708830155caf8f7a69a8d3b10',
  'Ice001_2K-JPG_Roughness.jpg': 'c747048e5f5803086becaf9ebc4e99c39f9c209c450a2b364c38daaecf19822a',
  'Ice002_2K-JPG_Color.jpg': '51c8739c243f91a62cdd03d239e7901ff9d6b71fa05f614822baf1905f94ddfe',
  'Ice002_2K-JPG_Displacement.jpg': '3c8357ed17f2f09bba9477203abb3de031fc3057511d3298dae562b27c199ca8',
  'Ice002_2K-JPG_NormalGL.jpg': 'f036a5f3b492c1223dd6b63d9ad5eb4bd27c18bd3016491f1e3c0ed1e272cc42',
  'Ice002_2K-JPG_Roughness.jpg': '67e4bdaf10cb286efc3654d157021ee873336adc2259581558c792a393120fe0',
}
const hashes = {
  coast_sand_03_arm: '10870cd287cdcb13fcc3fbc4060f3fac6b3daf3223c9a2f90ec2626e1043eced',
  coast_sand_03_diff: 'b64e5eb08f7d83d05ef2f277e67c78e4619bd1b87a34638458f03868def2fb89',
  coast_sand_03_disp: 'f8626c7fe4f342ac15d7a2b60d50dc10bdc84770b4038f9cda30e94cc68386e7',
  coast_sand_03_nor_gl: '4f3c0865e73288670522f5c426d18e21f53bf122e88b2b61e442af94cf8cb623',
  coast_sand_04_arm: '40ea69a79f8f88a1158ca62c3211f54a756e6014b835415021469b225d47f6c4',
  coast_sand_04_diff: '02744081f9aef538b829b00db8ef9d5a11d25c22fc439d5acb4c4353d7dcd4dc',
  coast_sand_04_disp: '1ff0807523f41af8f8a3a894cbd6dfc4a430d5a1684b4767a5f3d69d658fc806',
  coast_sand_04_nor_gl: 'c2cd2fdd652229e0f4978ac7d6db2935d9845bcccb3dadecb01d6005221e17df',
  coral_ground_02_arm: '65523533461cd3b07c9d2d5559a6351e31585609f23884b9834e50c01032937d',
  coral_ground_02_diff: '2905e2711da7e5945bd0e92d22277102c30d58388f9dd3719611c80646e03797',
  coral_ground_02_disp: '4e2525d789cf88ace0279fac8dd386cc67851dcd8643ebfb32323640e0431e3a',
  coral_ground_02_nor_gl: '9d97d761d7bae874cbda178c8d3d8ed22c8ac88b03754c58b3519e4ec8373e34',
  coral_mud_01_arm: 'b1836f91403b08a8027eaef00e819c5b8956c4463490e7956397523242b5375f',
  coral_mud_01_diff: '1487c5b8ab1189460dd63f64a0f57fd9e7288f78e222af1d03e5087f7a0edafa',
  coral_mud_01_disp: '5802489b01717be2e06c2b674be7b8fc62ae2dd18ab100290ec47721f0430ec9',
  coral_mud_01_nor_gl: '05e4d1ce25646c55e99380b7cb45959ce14fad9790a771bc960c6d577e1df9a5',
  moon_01_arm: 'bb26c585fbabaf2c52c32bbe7bd50301e7e917e264c7e2fef55a651c67146a85',
  moon_01_diff: '9527d2c2abba5751c84df872514227e49f64e5041b7ee48178e5cb5da0a6b374',
  moon_01_disp: '63f074dec515d82a45b890eb1d791f70785c81cf91bdd286df7caacc5f088cce',
  moon_01_nor_gl: '073f01d6540b346f338dd41eaf04f2d5594fb5e90ec0fec34d6c690e0b9b219f',
  moon_04_arm: '98fb6301ed8e1cf03a5a3ad6c8db98e53b9b901afb2edd0f8f0a644f40479c8e',
  moon_04_diff: '8d0021790b5ccbb7fce0ea09a59bd1b8579439ae1d05c4469a38eb783f3d262d',
  moon_04_disp: '9f2b89bb5453e389057f6a62ed2228384ed1b023744f560d03276671cbe55ee3',
  moon_04_nor_gl: 'f73d40eee1c1353271ae3baa489a21fa418abdf974d9106de5c80ea5bdc0486b',
  moon_dusted_03_arm: '845c2adf910524fab37b69f835660d1d3920a30bf64efdfa70b8c8db1c229e46',
  moon_dusted_03_diff: '6898563858ec0c448d908b77924266160c636ee1fedc0ed630deb333079886ec',
  moon_dusted_03_disp: '8083a0566eb67df724cc09bc2f228c4205ac8275954afa700bc097611e1daf7d',
  moon_dusted_03_nor_gl: 'a4b06601162c79803ac349fa2c396a4fa16475d72e6fbf91208f4f939828d320',
  moon_meteor_02_arm: '2a66cfe67b88a02379f94fbaca884e4d105df5fd625d550680f75bf49da8c4e5',
  moon_meteor_02_diff: 'de84c5919fe8098918c4ff4891262ab920a71196697c6e7d359fc50b8ad5ace6',
  moon_meteor_02_disp: 'df1a65bf8d9b4c95ff2241d9d09488a728fc1a9790a98c0cc467ff074e6ca8d4',
  moon_meteor_02_nor_gl: 'b8d8d77710d5800b3b38f27480c74330f944829fa5ba82c082d37c71048ff74f',
  dark_rock_02_arm: 'e34aa572f0c578eadbf9d812ad514a22775880c7b19a6b98e979d99474fccbb5',
  dark_rock_02_diff: 'da78fb6dd90414ada98f6e1627aca6bc1acb480c8bce7aabfbde8e3beb666a71',
  dark_rock_02_disp: '65cf6d7072bfabab4736d165e986c4ae6e0cb2789be1babbb55618bf010779ea',
  dark_rock_02_nor_gl: '37710c782598f158e07310dcbd3a8a89247d31255e6f21136707f66c3653bdec',
  rocky_gravel_arm: '856d37d4ab6b2e0ab6e4e217ef3f5f0264995fdf9040367e19af8e60f3e16adc',
  rocky_gravel_diff: '641b0a87d3c793c1670f6e6c68f4799e8c5045268b5c42632b8a4b6dddef4697',
  rocky_gravel_disp: '7ff7e4e1b61c9617e581511f53d68853378db13a642b9d76b62a8ec4c6ed219b',
  rocky_gravel_nor_gl: '12769e23229fa996ac5b8173410304cbe6f536baf69969def7c2d0ee1d8fc2a3',
  marble_cliff_05_arm: 'fce24f3c8de2096d58da03f2e1cd22cfe65af97de81247c23db03e7334cda7b0',
  marble_cliff_05_diff: '3b3cc8260290b381a0625047d8c6220f2a4ce7b1d1c7613c41cf2180288e7518',
  marble_cliff_05_disp: 'ddd73ee439e87be54731826216a1ab5603616ca352a197c0b2b7c52faed3b87a',
  marble_cliff_05_nor_gl: '98ba11141e4d6e7e12430ac1c88f388935736b68e35b7db63db9d377e9b035a3',
  rock_boulder_dry_arm: '9ef398eebef2a9477daa6a260ebe85003de0790bb7d8f7e5fd0d80b6943ea70e',
  rock_boulder_dry_diff: 'c66de7f7b48ef1ba542c17af780787ca6d43da2160a46ff3544dd9fcdf65ca30',
  rock_boulder_dry_disp: 'e8ef6d94411f6b8396425426c08d9848feb0c81ac29c4a6acae28342786f17a1',
  rock_boulder_dry_nor_gl: '72a3c96d563fc17ac36c568802e106222e6480512d98e07318e1f431cea33dd6',
  dry_ground_rocks_arm: 'b50476ee925418fe81560bc0b2cb709f7f2d0309eed4e4ada89c6f47330f018f',
  dry_ground_rocks_diff: 'ebfb8b98b48a4fcafac354d1e206944824c549e93ea6d977f69664f0dc3dbb6a',
  dry_ground_rocks_disp: 'a0fea34701a09a6d073768ac35d3b979e7ec7befb1fdc83976cd15f8eaeca63e',
  dry_ground_rocks_nor_gl: '6e4d9e19c8fb010aaebf7b95105d8b501c08590a0e03e0dbcc8cf98886edae4e',
  cracked_red_ground_arm: 'b7fed827ba46fb798baa2cf978c096ad31c76c81fa16b6e44589f00aa7c665b4',
  cracked_red_ground_diff: 'c8ad67508a7bd54c7490a8b7d619b09b3c48a1fb7794c99fde286407272f2db0',
  cracked_red_ground_disp: 'f6d020181b2ef55341bb6dfb6c5eef0bda647ed8cd0d58ba4680493258e21704',
  cracked_red_ground_nor_gl: '53b92d5436f6c5faadf0f43a2e49541a68d6416e1b47c68938f3093ec16defc5',
  ganges_river_pebbles_diff: '4284c19b6a546c8536a2d5383e5dcdbbae83ab6c2c337c7a0fb25284b0bea419',
  ganges_river_pebbles_nor_gl: 'c73e2ea059f50f25d7f8dd719048d26bc0ca355d3009b0ef806898531231d03b',
  ganges_river_pebbles_arm: '0eff7b74b212195259a5b84daaa06bf57f8d4cb22ff9c568dd89bccc1b0a55dc',
  ganges_river_pebbles_disp: 'b94d0412ba92f1dba019a73f915b2aaffd2737111c605dd9a6ff166f3cb3b536',
  low_tide_rocks_diff: '69c2f628ac3802a55df5c39776bdb9ba0c7d1d8e98c91ef904133c5f203e73fc',
  low_tide_rocks_nor_gl: '608935ab834ee2d51d6489ed21ce6bf1ed87183f7a5c801b25b09246e026a663',
  low_tide_rocks_arm: 'cfcf5e2a2b3a03063a8b5d1bbaf6295a020008f023fde87f7df4969f7c1f0d85',
  low_tide_rocks_disp: '32cec0c89a9d4c8ac627bc356c42f24e60679404a8bbdcf7d7b1812d972d9492',
  cliff_side_arm: '4c7eda3983f14892717baea852690840e6b4f6e7f30fb95f4f2c7c25b1856230',
  cliff_side_diff: 'bc6f92d72eb6383ecc3a1094ed9f5b37efb36ccf83cf29699bb5990e6775afee',
  cliff_side_disp: '33ee73491688bccbdf6c23098c6357c1fa866007859e31a708aa50e1b70e1b7a',
  cliff_side_nor_gl: 'eec5c0bb3daa1ad72f0f9c1d19caf78e84dfedcf3283b35b5a5dcf163718025f',
  forest_ground_04_arm: 'a6086cb5611fabcc3dd4c9ac74bcf6cf8ed5d07e136ebe51255a5a3bea9e42c6',
  forest_ground_04_diff: '24b8aaf4c8547305d80b0e029ec365219ab1b90748d4ca5651bdc9e75bfde5e6',
  forest_ground_04_disp: '2ab943aedc87e4f258db43365c65d9cb834923c85817bc8fc8262397014a35a5',
  forest_ground_04_nor_gl: 'b37ac799ed410976541e0011c246fca254e74eaa3f096ae7a7d74178db5a6d9b',
  rock_face_03_arm: '1921303981d12bccf72dd29d8a8daf823f1d9bb60400b447c64757203c1e2dad',
  rock_face_03_diff: '644ee79df7ffbf5f6afc330b64dd3f33794bab8820915fe61ffe0c88ecfd7ece',
  rock_face_03_disp: '5d24ec5a7f4f7333bcf9c158f63d0059d9a3ba234eeff7570a5f6cf2f4522cd5',
  rock_face_03_nor_gl: 'a498cef4ba6191f6959b6d03fb835263c77271948264a289af24497ab7111dec',
  rocky_terrain_02_arm: '8d658c2836ca4b8e436b29cc4b909ac273289f689cd064c459d7e9ae0d554789',
  rocky_terrain_02_diff: '9b042fe0618ffbc3650592456d7d8d265ba9a1cb5ce802f5f1d86b7ee79508a1',
  rocky_terrain_02_disp: '84a544dad4d12da56962297dbc7c64813c918ca4942cc8b71b5a18799e454c24',
  rocky_terrain_02_nor_gl: '556ed903180a9431b253fc1c334c769dc4615c5c0f4ef1cedf20533ae8409ce8',
}
const width = 1024
// The scans carry a broad illumination ramp. Removing it once here
// keeps the shore from repeating a square shadow every 3–4 metres.
// Use two separable box passes with a wrapped border, so the correction
// and its slope are continuous in every mip level.
function levelBeach(texels) {
  const w = width,
    total = w * w
  const src = new Float64Array(total),
    scratch = new Float64Array(total)
  function row(input, output, span) {
    for (let y = 0; y < w; y++) {
      const off = y * w
      let sum = 0
      for (let k = -span; k <= span; k++) sum += input[off + ((k + w) % w)]
      for (let x = 0; x < w; x++) {
        output[x * w + y] = sum / (2 * span + 1)
        sum += input[off + ((x + span + 1) % w)] - input[off + ((x - span + w) % w)]
      }
    }
  }
  for (const [channel, amount] of [
    [0, 0.976],
    [1, 0.88],
    [2, 0.89],
    [3, 0.76],
    [4, 0.86],
    [5, 0.86],
  ]) {
    let avg = 0
    for (let i = 0; i < total; i++) {
      src[i] = texels[6 * i + channel]
      avg += src[i]
    }
    avg /= total
    for (const span of [29, 31]) {
      row(src, scratch, span)
      row(scratch, src, span)
    }
    if (channel >= 4) avg = 128
    for (let i = 0; i < total; i++) {
      const value = texels[6 * i + channel] + amount * (avg - src[i])
      texels[6 * i + channel] = Math.round(Math.min(255, Math.max(0, value)))
    }
  }
}
async function read(name) {
  const raw = await readFile(join(source, name.endsWith('.jpg') ? name : name + '_2k.jpg'))
  assert.equal(createHash('sha256').update(raw).digest('hex'), ambientMaps[name] ?? hashes[name], name)
  const { data, info } = await sharp(raw)
    .toColourspace('srgb')
    .flip()
    .raw()
    .toBuffer({ resolveWithObject: true })
  assert.ok(info.width === 2 * width && info.height === 2 * width && info.channels === 3)
  return data
}
// Linear albedo, roughness and signed average normal XY. Preserve
// orientation by flipping the rows once at the image/texture boundary.
async function material(asset) {
  // The ice volumes have separate roughness and no ambient map.
  // Snow has an additional ambient occlusion channel.
  const hot = asset.startsWith('Lava')
  const [d, n, a, h, shade] =
    polar || hot
      ? await Promise.all(
          [
            'Color',
            'NormalGL',
            'Roughness',
            'Displacement',
            ...(asset.startsWith('Snow') ? ['AmbientOcclusion'] : hot ? ['Emission'] : []),
          ].map((k) => read(asset + '_2K-JPG_' + k + '.jpg')),
        )
      : await Promise.all(['diff', 'nor_gl', 'arm', 'disp'].map((k) => read(asset + '_' + k)))
  const texels = new Uint8Array(width * width * 6)
  for (let row = 0, write = 0; row < width; row++) {
    for (let x = 0; x < width; x++) {
      let r = 0,
        g = 0,
        b = 0,
        m = 0,
        u = 0,
        v = 0
      for (let k = 0; k < 4; k++) {
        const i = 3 * ((row * 2 + (k >> 1)) * width * 2 + x * 2 + (k & 1))
        const ambient =
          (0.18 + 0.82 * ((hot ? 255 : polar ? (shade?.[i] ?? 255) : a[i]) / 255) ** 1.47) *
          (0.86 + (0.24 * h[i]) / 255)
        if (littoral) {
          // Store warm mineral colour along a luminance and a red-blue
          // axis. Roughness occupies B. Keep relief independent of both
          // endpoint palettes for the short, grazing tide-line rays.
          const value = 0.273 * d[i] + 0.611 * d[i + 1] + 0.116 * d[i + 2]
          r += value * value * (0.53 + (0.47 * a[i]) / 255)
          g += Math.min(255, Math.max(0, 83 + 1.68 * (d[i] - d[i + 2]))) ** 2
          b += a[i + 1] ** 2
          m += h[i]
        } else if (lunar) {
          // Keep the elevation profile in the independent 8-bit channel.
          // RG is dust reflectance and ambient, B surface roughness.
          const luma = 0.26 * d[i] + 0.651 * d[i + 1] + 0.089 * d[i + 2]
          r += luma * luma
          g += a[i] ** 2
          b += a[i + 1] ** 2
          m += h[i]
        } else if (hot) {
          // Use the independent BC3 alpha endpoints for the seam temperature.
          // RG keeps the dark crust and reflected red, B carries roughness.
          r += d[i + 2] ** 2 * ambient
          g += d[i] ** 2 * ambient
          b += a[i + 1] ** 2
          m += shade[i] * 0.71 + shade[i + 1] * 0.26 + shade[i + 2] * 0.03
        } else {
          r += d[i] * d[i] * ambient
          g += d[i + 1] * d[i + 1] * ambient
          b += d[i + 2] * d[i + 2] * ambient
          m += a[i + 1]
        }
        u += n[i]
        v += n[i + 1]
      }
      for (const l of [r, g, b]) texels[write++] = Math.min(255, Math.round(Math.sqrt(l * 0.25)))
      for (const l of [m, u, v]) texels[write++] = Math.round(l * 0.25)
    }
  }
  if (littoral && asset.startsWith('coast_sand_')) levelBeach(texels)
  return texels
}
let inputs = []
for (const name of ordered) inputs.push(await material(name))
const albedo = [],
  normal = []
for (let size = width; size >= 1; size >>= 1) {
  const bytes = Math.ceil(size / 4) ** 2 * 16
  const colors = Buffer.alloc(bytes * ordered.length),
    normals = Buffer.alloc(bytes * ordered.length)
  for (let k = 0; k < inputs.length; k++) {
    encode(inputs[k], size, colors, normals, bytes * k)
    if (size > 1) inputs[k] = half(inputs[k], size)
  }
  albedo.push(colors)
  normal.push(normals)
}
const bytes = Buffer.concat([
  Buffer.from(
    littoral
      ? 'SWFOAM01'
      : lunar
        ? 'SWDUST01'
        : volcanic
          ? 'SWSCR001'
          : polar
            ? 'SWBRSH01'
            : playa
              ? 'SWPLAY01'
              : shore
                ? 'SWBANK01'
                : 'SWBED001',
  ),
  ...albedo,
  ...normal,
])
console.log(bytes.length, createHash('sha256').update(bytes).digest('hex'))
await writeFile(output, bytes)
