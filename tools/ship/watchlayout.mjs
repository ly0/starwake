// The authored gallery has one fixed eye. Export its actual metres and
// equipment transforms to Blender for diffuse lighting only.
import { writeFileSync } from 'node:fs'
import { watchPlan } from '../../web/galleryframe.js'

const tier = Number(process.argv[2])
if (![1, 2, 3, 4, 5].includes(tier)) throw Error('Expected gallery level between 1 and 5')
const plan = watchPlan(tier)
writeFileSync(process.argv[3], JSON.stringify({ tier, ...plan }))
