(() => {
  const flights=[{"id":"0","departure":"白鹿径 · 白鹿庭医研院","name":"白鹿庭医研院","au":2.3736508,"fare":7.6,"flight":[58.4,58.6,60.4],"gap":2212},{"id":"5","departure":"白鹿径 I · 近日能源站","name":"近日能源站","au":0.0003429,"fare":5.8,"flight":[58.4,35.0,60.4],"gap":2212},{"id":"12","departure":"白鹿径 VIII · 远洋船坞","name":"远洋船坞","au":39.2101299,"fare":15.0,"flight":[58.4,83.4,60.4],"gap":2212},{"id":"19","departure":"白鹿径 IV-1 · 月面精炼所","name":"月面精炼所","au":2.374769,"fare":7.6,"flight":[58.4,58.6,60.4],"gap":2212},{"id":"21","departure":"白鹿径 V-1 · 凝霜冰库","name":"凝霜冰库","au":5.3679719,"fare":8.6,"flight":[58.4,60.8,60.4],"gap":2212}]
  const $=id=>document.getElementById(id)
  const buttons=[...document.querySelectorAll('[data-key]')]
  const dialog=document.querySelector('dialog')
  const print=(id,s)=>{$(id).textContent=s}
  const view=matchMedia('(max-width:675px)')
  const base='Starwake-156-passenger/'
  const media='Starwake-156-approach/'
  const secs=t=>t.toFixed(1)+' 秒'
  const meters=n=>n.toLocaleString('en-US')+' m'
  const options={
    quote:['先看清出发舰和目的港的船','停在出发站时按 I，选中已经停在白鹿天垒的自有舰，点「站间客运」。对照票面的两行船名，再选择到站方式。','出发舰 · 太阳熔炉','目的港 · 巡光者'],
    transit:['想反悔，可以在倒计时结束前取消','点右侧「站间客运」进度条上的取消按钮。本次班次终止，你会留在原港，仍然驾驶原舰。','仍在出发站','原舰 · 太阳熔炉'],
    pod:['选「仅到站」，以太空舱到达','在机库看「客运到站」卡片。你现在使用太空舱，可以先查看舰船和泊位，再选择城塞中停靠的自有舰。','当前 · 太空舱','巡光者仍在库'],
    board:['选「到站后登上」，直接换乘自有舰','到站后会登上票面指定的巡光者。若想使用泰坦，订票前应先在机库中选中有驾驶资格、已停在城塞里的那一艘。','当前 · 巡光者','原舰留港']
  }
  let phase='quote'
  const from=$('from')
  for(const row of flights)from.add(new Option(row.departure,row.id))
  function ticket(){
    const row=flights.find(r=>r.id===from.value)
    print('distance',row.au<.01?Math.round(row.au*149597870.7).toLocaleString('en-US')+' km':row.au.toFixed(2)+' AU')
    print('fast',secs(row.fare))
    const sum=row.flight.reduce((a,b)=>a+b,0)
    print('slow',secs(sum))
    $('bar').replaceChildren(...row.flight.map(t=>{const f=document.createElement('i');f.style.flex=t+' 0 0';return f}))
    print('details',row.flight.map((s,i)=>['校准','折航','接近'][i]+' '+s.toFixed(1)+' s').join('　'))
    print('gap',meters(row.gap))
    const [title,detail,first,last]=options[phase]
    print('stage',title)
    print('explain',detail)
    const tags=document.querySelectorAll('.stat')
    tags[0].textContent=first
    tags[1].textContent=last
    buttons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.key===phase))
    $('picture').classList.toggle('shipview',phase==='transit')
    const px=phase!=='transit'&&view.matches?390:1440
    const alt=row.name+' → 白鹿天垒　'+title
    $('shot').alt=alt
    $('shot').src=base+row.id+'-'+phase+'-'+px+'.jpg'
    $('still').alt=alt
    $('still').src=base+row.id+'-'+phase+'-1440.jpg'
    print('source',row.name+' → 白鹿天垒')
  }
  buttons.forEach(b=>b.addEventListener('click',()=>{phase=b.dataset.key;ticket()}))
  from.addEventListener('change',ticket)
  view.addEventListener('change',ticket)
  $('picture').onclick=()=>dialog.showModal()
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
  ticket()
  const vids=[...document.querySelectorAll('video')]
  const {ring,hold}=window.measuredLanding.voyages
  const offset=[ring.legend[0][0],hold.legend[0][0]]
  const slider=$('scrub')
  const lo=Number(slider.min),hi=Number(slider.max)
  const jump=[...document.querySelectorAll('[data-seek]')]
  let position=Number(slider.value),playing=false,epoch=0,frame=0
  function refresh(t){
    position=t
    slider.value=t
    const msg=(t<0?'抵达前 ':'抵达后 ')+Math.abs(t).toFixed(1)+' s'
    print('elapsed',msg)
    slider.setAttribute('aria-valuetext',msg)
    print('a',t<0?'减速中　·　保留停靠申请':t>ring.seconds-offset[0]?'已在机库　·　录像结束':'已在机库　·　入港记录 854 m')
    const r=hold.legend.findLast(x=>x[0]<=offset[1]+t+.001)
    print('b',!r?'减速中　·　已撤销停靠':(r[2]===0?'站外停稳':'惯性滑行')+'　·　'+meters(r[1])+'　·　'+r[2]+' m/s')
  }
  const ready=v=>v.readyState>=1?Promise.resolve():new Promise((resolve,reject)=>{
    v.addEventListener('loadedmetadata',resolve,{once:true})
    v.addEventListener('error',reject,{once:true})
  })
  const target=(i,t)=>Math.max(0,Math.min(offset[i]+t,vids[i].duration-1/24))
  function stop(){
    ++epoch
    cancelAnimationFrame(frame)
    playing=false
    for(const v of vids)v.pause()
    print('play',position>=hi-.01?'再看一次':'同步播放')
  }
  function set(t){
    stop()
    for(let i=0;i<vids.length;i++)if(vids[i].readyState>=1)vids[i].currentTime=target(i,t)
    refresh(t)
    print('play',position>=hi-.01?'再看一次':'同步播放')
  }
  function step(){
    if(!playing)return
    const t=vids[1].currentTime-offset[1]
    if(t>=hi||vids[1].ended){set(hi);return}
    const a=vids[0]
    const wanted=target(0,t)
    if(!a.seeking&&Math.abs(a.currentTime-wanted)>.105)a.currentTime=wanted
    refresh(t)
    frame=requestAnimationFrame(step)
  }
  async function play(){
    if(playing){stop();return}
    if(position>=hi-.01)set(lo)
    playing=true
    const token=++epoch
    print('play','暂停')
    try{
      await Promise.all(vids.map((v,i)=>offset[i]+position<v.duration-1/24?v.play():Promise.resolve()))
      if(token===epoch)step()
    }catch(e){
      if(token===epoch){stop();print('elapsed','请点播放重试')}
    }
  }
  slider.addEventListener('input',()=>set(Number(slider.value)))
  $('play').addEventListener('click',play)
  jump.forEach(b=>b.onclick=()=>set(Number(b.dataset.seek)))
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  $('picture').addEventListener('click',stop)
  Promise.all(vids.map(ready)).then(()=>{set(position);$('play').disabled=false}).catch(()=>print('elapsed','请检查录像文件'))
})()
