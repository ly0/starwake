// Runs only on the fresh local game origin, appended below client.js.
// The parent may request a lens, a native window, or an explicit dock / undock.
;((setup)=>{
  if(parent===window||!sessionStorage.swGuest)return
  const {portal,seat,pilot,orbit,lens,span,radius}=setup
  let ready=false,busy=false,seen=false
  const sendView=data=>parent.postMessage({type:'bay-view',seat,...data},portal)
  const connected=()=>authenticated&&s.id===pilot&&s.self&&s.scene&&s.brief&&s.catalog
  const home=()=>s.scene?.sector?.id===0&&s.scene?.sector?.orbit===orbit
  const clean=()=>document.body.classList.contains('cinema')
  const layout=quiet=>{if(quiet!==clean())act('hide')}
  function showOrders(){
    layout(false)
    panel.open('tasks',{tab:'operations',opPlan:1,opFamily:'alert',opReading:true},true)
  }
  const closeDialog=()=>{if(document.querySelector('#dialog[open]'))panel.close()}
  function command(order,pose){
    if(!connected()||!ready)return
    if(order==='mission')showOrders()
    if(order==='retain'&&lens&&home()&&!s.self.docked&&Array.isArray(pose)&&pose.length===3
      &&pose.every(Number.isFinite)&&Math.abs(pose[0])<1e4&&Math.abs(pose[1])<=1.49&&pose[2]>=-0.01&&pose[2]<=4510){
      view.flightLens(pose)
    }
    if(order==='hud'){
      closeDialog()
      layout(!clean())
    }
    if(order==='resetView'&&lens&&home()&&!s.self.docked){
      closeDialog()
      if(view.isFollowing())view.followSight(false)
      view.flightLens(lens)
    }
    if(order==='berth'&&home()){
      closeDialog()
      layout(false)
      if(s.self.docked)act('castoff')
      else if(s.self.action==='castoff')act('castoffCamera')
      else if(s.self.action==='dock')act('berthCamera')
      else {
        const port=s.entities.find(e=>e.kind==='station')
        if(port){select(port.id);act('stationDock')}
      }
    }
    window.focus()
  }
  addEventListener('message',e=>{
    if(e.origin!==portal||e.source!==parent||e.data?.type!=='bay-order'||e.data?.seat!==seat)return
    command(e.data.order,e.data.pose)
  })
  let ok=false
  async function present(){
    const [{structure},{stationRadii}]=await Promise.all([import('./dimensions.js'),import('./stationgauge.js')])
    if(!connected())return
    const port=structure(0,orbit,s.catalog)
    if(!port||Math.round(port.span*1000)!==span||stationRadii[+port.key.slice(4)]!==radius)throw Error('空间站的模型与航行资料不匹配。')
    ok=true
  }
  function state(){
    const p=s.self
    const target=s.scene?.rift?.objective
    const report=s.operationStatus?.receipt
    const called=target?.plan===1
    const ship=s.entities.find(o=>o.id===p.id)
    const goal=s.entities.find(o=>o.kind==='station')
    const gap=ship&&goal&&!p.docked&&home()?Math.hypot(ship.x-goal.x,ship.y-goal.y,(ship.z||0)-(goal.z||0)):null
    const [x,y,z]=setup.origin
    const fixed=!!(lens&&home()&&!p.docked&&p.class===125&&ship&&p.action==='idle'
      &&Math.hypot(ship.x-x,ship.y-y,(ship.z||0)-z)<.025)
    const pose=fixed?view.flightPose():null
    sendView({online:true,home:home(),quiet:clean(),docked:!!p.docked,action:p.action,pose,fixed,
       departure:p.helm?.departure?.phase||'',arrival:!!p.helm?.berth,
       speed:p.speed,ship:p.class,meters:Number.isFinite(gap)?Math.round(gap*1000):null,span,
       stage:called?(target.outcome||target.phase||''):p.docked?'机库内':'',
       wave:called?target.wave||0:0,award:report?.plan===1?report.income||0:0,lp:report?.plan===1?report.lp||0:0})
  }
  const timer=setInterval(async()=>{
    if(!connected()){
      if(seen)sendView({online:false})
      seen=false
      return
    }
    if(busy)return
    busy=true
    try{
      if(!ok)await present()
      if(!ok||!connected())return
      if(!ready){
        document.title='曙光星港 · 独立试飞'
        if(lens&&home()&&!s.self.docked&&s.self.action==='idle'){
          layout(true)
          if(!view.flightLens(lens))return
        }
        if(setup.view==='sortie'&&home())showOrders()
        ready=true
      }
      seen=true
      state()
    }catch(e){
      clearInterval(timer)
      sendView({failure:'试飞舱初始化失败，请重新载入。'})
      console.error(e)
    }finally{busy=false}
  },250)
  addEventListener('pagehide',()=>{clearInterval(timer);sendView({online:false})})
})(__BAY_SETTINGS__)

