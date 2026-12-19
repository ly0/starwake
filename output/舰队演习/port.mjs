// Controller for exactly one private exercise. It can launch only the included
// 26 rosters, and will not proxy connections or write to the regular server.
import {randomBytes} from 'node:crypto'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {once} from 'node:events'
import {files,Sortie} from './deployment.mjs'

function about(portal) {
  return {catalog:portal.game.catalog,active:portal.live?.brief()||null}
}
function send(res,status,data) {
  if (res.destroyed || res.writableEnded) return
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(data))
}
function fail(res,status,reason){return send(res,status,{error:reason})}

export class Classroom {
  constructor(game){
    this.game=game
    this.assets=new Map([
      ['/',[join(files,'room.html'),'text/html; charset=utf-8']],
      ['/chart.css',[join(files,'chart.css'),'text/css; charset=utf-8']],
      ['/helm.js',[join(files,'helm.js'),'text/javascript; charset=utf-8']],
      ['/instructions.js',[join(files,'instructions.js'),'text/javascript; charset=utf-8']],
      ['/logo.svg',[join(game.web,'logo.svg'),'image/svg+xml']],
      ...game.catalog.map(({plan})=>['/cover/'+plan.id,[join(game.web,'media/operations',String(plan.id).padStart(2,'0')+'.webp'),'image/webp']])
    ])
    this.ticket=randomBytes(32).toString('hex')
    this.last=Date.now()
    this.http=createServer({requestTimeout:7500,headersTimeout:6000},(req,res)=>{
      this.handle(req,res).catch(()=>fail(res,500,'演习资料加载失败，请核对启动器。'))
    })
    this.http.setTimeout(25000)
  }
  async boot(){
    this.http.listen(0,'127.0.0.1')
    await once(this.http,'listening')
    this.host='127.0.0.1:'+this.http.address().port
    this.origin='http://'+this.host
    this.link=this.origin+'/#'+this.ticket
    // Ordinary Chrome background tabs keep sending a heartbeat. A closed tab
    // should not leave the practice server and 15 connections behind.
    this.guard=setInterval(()=>{
      if (Date.now()-this.last>12*60000) this.close().catch(()=>{process.exitCode=1})
    },20000)
    return this
  }
  async switchTo(n){
    const old=this.live
    this.live=null
    if (old) await old.close()
    if (n===0 || this.closing) return null
    const next=new Sortie(this.game,n,this.origin)
    try {
      await next.init()
      if (this.closing) {await next.close();return null}
      this.live=next
      return next.brief()
    } catch(error) {await next.close();throw error}
  }
  async handle(req,res){
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'self'; img-src 'self'; script-src 'self'; frame-src http://127.0.0.1:*; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    if (req.headers.host!==this.host || req.socket.remoteAddress!=='127.0.0.1') return fail(res,403,'限本机')
    const file=this.assets.get(req.url)
    if (req.method==='GET'&&file) {
      const body=await readFile(file[0])
      res.writeHead(200,{'Content-Type':file[1]})
      res.end(body)
      return
    }
    if (req.method!=='POST' || !['/session','/course','/sync','/finish'].includes(req.url)) return fail(res,404,'无此航线')
    if (req.headers.origin!==this.origin || req.headers['x-drill-session']!==this.ticket || req.headers['content-type']!=='application/json') return fail(res,403,'请用本机演习启动器打开此页。')
    if (this.closing) return fail(res,409,'机库已关闭')
    let body='',payload
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body+=chunk
      if (body.length>4096) return fail(res,413,'指令过长')
    }
    try {payload=JSON.parse(body)} catch {return fail(res,400,'指令格式错误')}
    if (!payload || typeof payload!=='object'||Array.isArray(payload)) return fail(res,400,'指令格式错误')
    this.last=Date.now()
    if (this.changing) return fail(res,409,'机库正在换场')
    if (req.url==='/session') return send(res,200,about(this))
    if ((this.live?.id||null)!==payload.id) return fail(res,409,'演习场次已经变化，请刷新本页。')
    if (req.url==='/sync') {
      if (!this.live) return send(res,200,{})
      if (this.live.error) return fail(res,503,this.live.error)
      return send(res,200,this.live.sync(payload.pilot,payload.order))
    }
    if (req.url==='/finish') {
      send(res,200,{closed:true})
      setImmediate(()=>this.close().catch(()=>{process.exitCode=1}))
      return
    }
    if (!Number.isInteger(payload.plan)||payload.plan<0||payload.plan>this.game.catalog.length) return fail(res,400,'演习编号无效')
    try{
      this.changing=this.switchTo(payload.plan)
      const active=await this.changing
      this.last=Date.now()
      send(res,200,{active})
    }catch{
      fail(res,503,'临时机库未就绪，请刷新后重试。')
    }finally{this.changing=null}
  }
  close(){
    if (!this.closing) this.closing=this.shutdown()
    return this.closing
  }
  async shutdown(){
    clearInterval(this.guard)
    this.http.close()
    if (this.changing) await this.changing.catch(()=>{})
    if (this.live) await this.live.close()
    this.live=null
    this.http.closeIdleConnections()
  }
}
