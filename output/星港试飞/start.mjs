import {spawn} from 'node:child_process'
import {prepare,Bay} from './field.mjs'
process.umask(0o077)
let room,ending=false
async function end(){
  ending=true
  try{await room?.close()}catch{process.exitCode=1;console.error('临时试飞舱未正常关闭。')}
}
for(const sig of ['SIGHUP','SIGTERM','SIGINT'])process.on(sig,end)
try{
  const game=await prepare()
  if(!ending){
    room=new Bay(game)
    await room.boot()
    if(process.argv.includes('--check')){
      try{
        for (const index of [0,1,2]){
          const scenario=game.catalog.find(c=>c.orbit===6&&c.index===index&&c.view==='drift')
          const a=await room.switchTo(scenario.id)
          if(!a)break
          const status=await fetch(a.origin+'/training.html',{signal:AbortSignal.timeout(5000)})
          if(!status.ok||!(await status.text()).includes(room.origin))throw Error('无法进入试飞。')
        }
        if(!ending)console.log('星潮 0.512.10 · 四处星港，九种站体，39 个起点。三套本机服务启动正常。')
      }finally{await end()}
    }else if(ending)await end()
    else{
      console.log('星潮 · 曙光星港试飞    0.512.10')
      console.log('本机临时驾驶员。请保留本窗口，按 Control + C 可结束。')
      console.log('下方入口只在本次试飞中有效，请勿转发。')
      console.log(room.link)
      if(!process.argv.includes('--terminal')){
        const child=spawn('/usr/bin/open',['-a','Google Chrome',room.link],{stdio:'ignore'})
        const fallback=()=>console.error('请复制上方临时入口到 Chrome。')
        child.on('error',fallback)
        child.on('exit',code=>{if(code)fallback()})
      }
    }
  }
}catch(e){
  process.exitCode=1
  console.error('无法开始星港试飞。'+e.message)
  await end()
}

