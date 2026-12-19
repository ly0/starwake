// Appended only to the disposable origin's client module. The shell can open
// the native task window. The only automatic player command is fleet enrolment.
;((options) => {
  if (window.parent === window || !sessionStorage.swGuest) return
  const {portal, code, size, id, plan, family} = options
  let connected = false, enlisted = false, field = 0, last = 0
  const ready = () => authenticated && s.self && s.scene && s.brief && s.id===id
  const tell = event => parent.postMessage(event,portal)
  const present = () => {
    if (!ready()) return
    panel.open('tasks',{tab:'operations', opPlan:plan, opFamily:family, opReading:true},true)
  }
  addEventListener('message',e=>{
    if (e.origin!==portal || e.source!==parent || !ready()) return
    if (e.data?.type==='flight-show') present()
    if (e.data?.type==='flight-return') window.focus()
    if (e.data?.type==='flight-group' && size>1 && s.fleet?.code!==code) {
      send('fleet',{text:code})
    }
  })
  function report(){
    if (!ready()) {
      if (connected) tell({type:'flight-pilot',view:{id,online:false}})
      connected=false
      enlisted=false
      return
    }
    const p=s.self
    const q=s.scene.rift?.objective
    const entry=s.operations?.rows?.find(row=>row.id===plan)
    const journal=s.operations?.journal
    const active=q?.plan===plan
    if (active) field=q.id
    else if (entry?.ref && (s.operations.done==='launch'||s.operations.done==='deploy'||!p.docked)) field=entry.ref
    const recent=journal?.history?.find(r=>r.id===field&&r.plan===plan)
    const credit=s.operationStatus?.id===field?s.operationStatus:null
    const receipt=recent?.income?recent:credit?.receipt||recent
    const group=size===1||s.fleet?.code===code
    if (!connected || (!enlisted && group)) document.title='演习 · '+p.name+' · 星潮'
    connected=true
    if (!enlisted && group) enlisted=true
    if (!group && !enlisted && performance.now()-last>1200) {
      last=performance.now()
      send('fleet',{text:code})
    }
    tell({type:'flight-pilot',view:{
      id,online:true,group,joined:s.fleet?.members?.length||0,departed:!p.docked,ref:field,
      here:active&&!q.outcome,fire:p.fire||p.sensors?.fire||'',
      phase:active?q.phase:'',wave:active?q.wave:0,action:p.action||'',hull:p.class||0,
      instruction:active?q.instruction||'':'',outcome:active?q.outcome||'':'',
      points:credit?.personal?.points||receipt?.points||0,
      ticket:journal?.ticket?.plan===plan?(journal.ticket.complete?2:1):0,
      settled:!!credit?.settled||!!recent,remaining:s.operations?.front?.redeem||0,
      pending:credit?.pending||'',income:receipt?.income||0,lp:receipt?.lp||0,
      status:receipt?.status||'',cash:s.brief.career?.equipment?.loyalty?.[0]||0,
    }})
  }
  setInterval(report,400)
  addEventListener('pagehide',()=>tell({type:'flight-pilot',view:{id,online:false}}))
})(__FLIGHT_OPTIONS__)
