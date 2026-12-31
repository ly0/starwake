// A stable local entrance to the existing drill service. The public
// address holds neither a game credential nor a fleet session. Each tab
// gets its own Classroom, and only embarking creates a temporary world.
import {createServer} from 'node:http'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {Classroom} from '../舰队演习/port.mjs'
import {loadGame} from '../舰队演习/deployment.mjs'
import {exhibition} from '../../tools/academy/siege.mjs'
import {school} from '../../tools/academy/school.mjs'

const loopback = '127.0.0.1'
const idle = 12 * 60 * 1000
const type = 'starwake-local-exercises'

function send(res,status,value) {
  if (res.writableEnded || res.destroyed) return
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(value))
}

// No inner listener is opened for a classroom. Its normal handler still
// checks the origin, session, body, and current sortie for every order.
class Room extends Classroom {
  constructor(game, lobby) {
    super(game)
    this.host = lobby.host
    this.origin = lobby.origin
    this.lobby = lobby
  }
  async shutdown() {
    this.lobby.rooms.delete(this.ticket)
    if (this.changing) await this.changing.catch(()=>{})
    if (this.live) await this.live.close()
    this.live = null
  }
}

export async function openLobby(port=8793) {
  const game = await loadGame()
  const lobby = {rooms:new Map(), game}
  const pages = new Classroom(game)
  // The ordinary terminal launcher continues to use its original JS.
  pages.assets.set('/bridge.js',pages.assets.get('/helm.js'))
  pages.assets.set('/helm.js',[fileURLToPath(new URL('./entry.js',import.meta.url)),'text/javascript; charset=utf-8'])
  const academy = await school(game,pages.assets)
  const show = await exhibition(game.web,pages.assets)
  const tasks = new Set()
  let closing = false
  const liveCount = () => [...lobby.rooms.values()].filter(x=>x.live || x.changing).length
  const cleanup = room => {
    const task = room.close().catch(() => {console.error('临时演习清理失败。')})
      .finally(() => tasks.delete(task))
    tasks.add(task)
    return task
  }
  async function handle(req,res) {
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'")
    if (req.socket.remoteAddress!==loopback || req.headers.host!==lobby.host)
      return send(res,403,{error:'仅限本机访问。'})
    if (closing) return send(res,503,{error:'演习入口正在关闭。'})
    if (req.method==='GET') {
      if (req.url==='/status') return send(res,200,{service:type,edition:'0.522.0',scenarios:game.catalog.length,workshops:academy.catalog.length})
      if (/^\/\?plan=(?:[1-9]|1\d|2[0-6])$/.test(req.url)) req.url='/'
      if (await show(req,res)) return
      if (academy.routes.has(req.url)) req.url='/academy.html'
      return pages.handle(req,res)
    }
    if (req.method!=='POST' || req.headers.origin!==lobby.origin ||
        req.headers['content-type']!=='application/json' ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin'))
      return send(res,403,{error:'请从本机演习页面进入。'})
    const ticket = req.headers['x-drill-session']
    let room = lobby.rooms.get(ticket)
    if (req.url==='/arrive' || req.url==='/briefing') {
      const kind=req.headers['x-starwake-lobby']
      const selected=kind==='yard'?academy:game
      if (room && room.game!==selected) return send(res,409,{error:'此席位属于另一类演习。'})
      if (!['open','yard'].includes(kind) || req.headers['transfer-encoding'] ||
          Number(req.headers['content-length']||0)!==0)
        return send(res,400,{error:'请刷新演习入口。'})
      // Browsing a flight from the handbook or film never reserves a room.
      // Only the same tab reloading an existing exercise needs /session.
      if (req.url==='/briefing') {
        if (kind!=='yard') return send(res,400,{error:'请选择军团演习。'})
        return send(res,200,room ? {resume:true} : {catalog:academy.catalog})
      }
      if (!room) {
        if (lobby.rooms.size >= 48) return send(res,429,{error:'本机训练窗口过多，请先退出闲置演习。'})
        room=new Room(selected,lobby)
        lobby.rooms.set(room.ticket,room)
      }
      room.last=Date.now()
      return send(res,200,{ticket:room.ticket})
    }
    if (!room || room.closing)
      return send(res,409,{error:'临时演习已结束。刷新此页可以重新选择行动。'})
    if (req.url==='/course' && !room.live && liveCount() >= 8)
      return send(res,429,{error:'本机正在运行八场演习。请先结束空闲场次。'})
    return room.handle(req,res)
  }
  const http=createServer({requestTimeout:9000,headersTimeout:6500},(req,res)=>{
    handle(req,res).catch(()=>send(res,500,{error:'无法准备本机演习，请刷新后重试。'}))
  })
  http.setTimeout(25000)
  http.listen(port,loopback)
  await once(http,'listening')
  lobby.host=pages.host=loopback+':'+http.address().port
  lobby.origin=pages.origin='http://'+lobby.host
  lobby.expire = (now=Date.now()) => Promise.all([...lobby.rooms.values()]
    .filter(room=>!room.changing && now-room.last>idle).map(cleanup))
  const guard = setInterval(()=>lobby.expire(),20000)
  guard.unref()
  lobby.close = () => {
    if (closing) return closing
    clearInterval(guard)
    const stopped=new Promise(resolve=>http.close(resolve))
    http.closeIdleConnections()
    closing=(async()=>{
      await Promise.all([...lobby.rooms.values()].map(cleanup))
      await Promise.all(tasks)
      await stopped
    })()
    return closing
  }
  return lobby
}
