import {spawn} from 'node:child_process'
import {loadGame} from './deployment.mjs'
import {Classroom} from './port.mjs'

process.umask(0o077)
let room
async function finish(){
  if(!room)return
  try{await room.close()}catch{process.exitCode=1;console.error('临时机库关闭失败。')}
}
for(const sig of ['SIGINT','SIGTERM','SIGHUP']) process.on(sig,finish)
try{
  const game=await loadGame()
  room=await new Classroom(game).boot()
  if (process.argv.includes('--check')){
    try{
      await room.switchTo(1)
      await room.switchTo(22)
      if(room.live.wing.seats.length!==15)throw Error('僚舰报到异常')
      console.log('星潮 0.512.12 · 26 项演习，单人与 16 人临时机库启动正常。')
    }finally{await finish()}
  }else{
    console.log('星潮 · 舰队演习    0.512.12')
    console.log('临时角色及报酬只在本场有效。请保留此窗口，按 Control + C 可结束。')
    console.log('仅本机本次有效的演习入口，请勿分享')
    console.log(room.link)
    if(!process.argv.includes('--terminal')){
      const child=spawn('/usr/bin/open',['-a','Google Chrome',room.link],{stdio:'ignore'})
      child.on('error',()=>console.error('请将上方演习入口复制到 Chrome。'))
      child.on('exit',code=>{if(code)console.error('请将上方演习入口复制到 Chrome。')})
    }
  }
}catch(e){
  process.exitCode=1
  console.error('演习室启动中断。'+e.message)
  await finish()
}
