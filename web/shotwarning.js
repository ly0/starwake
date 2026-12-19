const actions={own:'本舰武器',target:'本舰被定向锁定',inside:'本舰位于作用区内',drain:'本舰位于电容冲击区内',path:'本舰位于扫掠路径上'}
const roles={daystar:'定向末日',sunbeam:'长矛',sweep:'扫掠',cone:'锥形投射',pulse:'电子脉冲',pike:'干扰长矛'}
export function warning(hud){
  if(!hud)return ()=>{}
  const title=hud.querySelector('strong'),name=hud.querySelector('span'),timer=hud.querySelector('time'),bar=hud.querySelector('i')
  let stamp='',clock=''
  return (zones,s)=>{
    const z=zones[0]
    if(!z?.state){
      if(!hud.hidden)hud.hidden=true
      stamp=''
      return
    }
    const x=z.source,n=zones.filter(q=>q.state&&q.state!=='own').length
    const id=[x.sender,x.key,z.state,n,!!x.delay].join('/')
    if(id!==stamp){
      stamp=id
      clock=''
      hud.hidden=false
      hud.dataset.risk=z.state
      hud.dataset.phase=x.delay?'warming':'active'
      title.textContent=actions[z.state]+(n>1?'　× '+n:'')
      const device=s.products?.articles?.[x.weapon-5000]
      name.textContent=(device?.name||roles[x.shape])+' · '+(x.delay?'蓄能中':'释放中')
    }
    const label=((x.delay||x.remain||0)*.2).toFixed(1)+' s'
    if(label!==clock){
      timer.textContent=clock=label
      bar.style.transform='scaleX('+(x.delay?1-x.delay/x.warmup:1)+')'
    }
  }
}
