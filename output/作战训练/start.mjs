import {spawn} from 'node:child_process'
import {openLobby} from './lobby.mjs'

process.umask(0o077)
const checking=process.argv.includes('--check')
const terminal=process.argv.includes('--terminal')
const url='http://127.0.0.1:8793/'
let lobby
async function finish(){
  if (!lobby) return
  await lobby.close()
  console.log('本次作战训练已关闭。')
}
for (const signal of ['SIGINT','SIGHUP','SIGTERM']) process.on(signal,finish)
async function available(){
  try {
    const x=await fetch(url+'status',{redirect:'error',signal:AbortSignal.timeout(1500)})
    const v=await x.json()
    return v.service==='starwake-local-exercises' && v.edition==='0.512.11' && v.scenarios===26 && v.workshops===38
  }catch{return false}
}
try{
  if (+process.versions.node.split('.')[0]<22 || typeof WebSocket!=='function') throw Error('请使用 Node.js 22.4 或更新版本。')
  if (checking) {
    lobby=await openLobby(0)
    const status=await (await fetch(lobby.origin+'/status')).json()
    if(status.scenarios!==26||status.workshops!==38) throw Error('演习目录不完整。')
    console.log('星潮 0.512.11 · '+status.scenarios+' 场作战训练与 '+status.workshops+' 场军团演习就绪。')
    await finish()
  } else {
    if (!await available()) lobby=await openLobby()
    console.log('星潮 · 临时舰队演习\n'+url)
    if (lobby) console.log('保留此窗口。按 Control + C 可关闭演习入口并结束临时战斗。')
    else console.log('入口已开放，保留正在进行的演习。')
    if (!terminal) {
      const child=spawn('/usr/bin/open',['-a','Google Chrome',url],{stdio:'ignore'})
      child.once('error',()=>console.error('请在 Chrome 里打开上方网址。'))
    }
  }
}catch(e){
  console.error(e.code==='EADDRINUSE'?'本机 8793 端口已有其他服务在运行，未做改动。':e.message)
  process.exitCode=1
  await finish()
}
