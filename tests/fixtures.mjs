import { createHash, randomBytes } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Seed one disposable legacy checkpoint to exercise migration as well as
// distant locations. No runtime debug endpoints or credentials on disk.
// Optional stable public pilot ids reproduce a particular approach lane.
export async function fixtures(dir, states, pilotIds = [], pilotNames = [], universe, school = false) {
  // Flight school runs in a separate, sealed world with working pads.
  // Ordinary migration and production fixtures never inherit this flag.
  if (school) {
    if (universe) throw Error('Use the supplied universe or a flight school fixture')
    universe = { surveySchool: true }
    states ??= [{}]
  }
  if (!states?.length) return []
  await mkdir(dir, { mode: 0o700 })
  const tokens = states.map(() => randomBytes(32).toString('base64url'))
  const records = states.map((state, index) =>
    JSON.stringify({
      ...(index===0&&universe?{universe}:{}),
      hash: createHash('sha256').update(tokens[index]).digest('hex'),
      id: pilotIds[index] ?? 'u' + randomBytes(8).toString('hex'),
      name: pilotNames[index] ?? '试航员-' + (index + 1),
      state: universe && !school ? state : {
        Version: 1,
        Sector: 0,
        X: 0,
        Y: 0,
        Level: 1,
        Credits: 28500,
        Blueprints: 1,
        Hull: 1000,
        Shield: 1000,
        Energy: 100,
        Active: true,
        ...state,
      },
    }),
  )
  if(universe){
    // Checksum of the serialized snapshot in the disposable test directory.
    const safe = s => s.replace(/[<>&\u2028\u2029]/g,x=>'\\u'+x.charCodeAt(0).toString(16).padStart(4,'0'))
    const seal=createHash('sha256').update(safe(records.join('\n')+'\n')).digest('hex')
    records[0]='{"seal":"'+seal+'",'+records[0].slice(1)
  }
  await writeFile(join(dir, 'pilots.jsonl'), records.join('\n') + '\n', { mode: 0o600, flag: 'wx' })
  return tokens
}
