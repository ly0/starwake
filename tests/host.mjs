import { strict as assert } from 'node:assert'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { sceneDecoder } from '../web/stream.js'

// Disposable TCP server and clients. Never connect to the developer's world.
export async function universe(test) {
  const dir = await mkdtemp(join(tmpdir(), 'starwake-net-'))
  const binary = join(dir, 'server'),
    storage = join(dir, 'test-data')
  let server, base
  let failed
  const peers = new Set()
  async function start() {
    server = spawn(binary, ['-data', storage, '-addr', '127.0.0.1:0'], {
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    const [chunk] = await once(server.stderr, 'data')
    base = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
    assert.ok(base, chunk.toString())
    server.stderr.on('data', (msg) => {
      if (/panic|error|failed/i.test(msg)) failed = new Error(msg.toString())
    })
  }
  async function stop() {
    // A close() call only initiates the WebSocket closing handshake.
    // If we stop the process first, the client's reply may race the TCP
    // shutdown and mask an otherwise successful save/reload assertion.
    for (const peer of peers) peer.close()
    const deadline = Date.now() + 3500
    while (peers.size && Date.now() < deadline) await pause(10)
    if (peers.size && !failed)
      failed = Error('Server did not complete ' + peers.size + ' closing handshakes')
    if (server && server.exitCode === null && server.signalCode === null) {
      const done = once(server, 'exit')
      server.kill('SIGINT')
      const [status] = await done
      assert.equal(status, 0)
    }
    if (failed) throw failed
  }
  async function wait(fn, ms = 18000, label = fn.toString().slice(0, 100)) {
    const end = Date.now() + ms
    while (!fn()) {
      if (failed) throw failed
      if (Date.now() > end) throw Error('Timed out: ' + label)
      await pause(20)
    }
  }
  async function connect(name, { token = '', compact = true, privateFix = false } = {}) {
    const decode = sceneDecoder({ privateFix })
    const ws = new WebSocket(base.replace('http:', 'ws:') + 'ws')
    ws.binaryType = 'arraybuffer'
    const p = {
      raw: 0,
      packed: 0,
      bundles: 0,
      scopes: 0,
      notices: [],
      history: new Map(),
      send(op, fields = {}) {
        ws.send(JSON.stringify({ op, ...fields }))
      },
      close() {
        ws.close()
      },
      me() {
        return p.scene.entities.find((e) => e.id === p.welcome.id)
      },
      wait,
    }
    peers.add(p)
    ws.addEventListener('open', () =>
      p.send('join', {
        mode: compact === 's1' || compact === 's2' ? compact : compact ? 's3' : '',
        name,
        token,
      }),
    )
    ws.addEventListener('close', () => peers.delete(p), { once: true })
    ws.addEventListener('error', (event) => {
      failed ??= Error(
        'Socket failed at readyState ' +
          ws.readyState +
          ': ' +
          (event.error?.message || 'transport closed'),
      )
    })
    ws.addEventListener('message', (e) => {
      try {
        const m = decode(e.data)
        if (!m) {
          p.scopes++
          p.raw += Buffer.byteLength(e.data)
          return
        }
        if (m.type === 'error') throw Error('Server rejected request: ' + m.text)
        p[m.type] = m
        if (m.type === 'notice') p.notices.push(m.text)
        // JSON and s1 send self just after the corresponding public scene.
        // s2 and s3 bundle them. Test observers must never join samples
        // by a wall-clock timer half way through a two-message delivery.
        if (m.type === 'self' || m.owner) p.onSelf?.(m.owner || m, p.scene)
        if (m.type === 'scene') {
          if (m.owner) {
            p.self = m.owner
            delete m.owner
            p.bundles++
          }
          p.history.set(m.frame, m)
          if (p.history.size > 200) p.history.delete(p.history.keys().next().value)
          if (typeof e.data === 'string') p.raw += Buffer.byteLength(e.data)
          else p.packed += e.data.byteLength
        }
      } catch (err) {
        failed = err
      }
    })
    await wait(() => p.welcome && p.scene && p.self, 9000, 'first snapshot')
    return p
  }
  try {
    execFileSync('go', ['build', '-o', binary, './cmd/server'])
    await start()
    await test({
      connect,
      wait,
      pause,
      restart: async () => {
        await stop()
        await start()
      },
      get url() {
        return base
      },
    })
  } finally {
    try {
      await stop()
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }
}
