'use strict'
;(() => {
  const $=id=>document.getElementById(id)
  const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const count=n=>Number(n).toLocaleString('zh-CN')
  const pad=n=>String(n).padStart(2,'0')
  const numeral=['','Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ']
  const time=(i,part=true)=>pad(Math.floor(i/300))+':'+pad(Math.floor(i/5)%60)+(part?'.'+(i%5)*2:'')
  const pct=(n,d)=>Math.max(0,Math.min(100,100*n/Math.max(1,d)))
  const groups={all:'全部',alert:'信号清剿',agent:'安保委托',rescue:'协作救援',front:'星座入侵',beacon:'旗舰信标'}
  const familyOrder=Object.keys(groups)
  const art=i=>window.artwork?.[i] || '../../web/media/operations/'+pad(i)+'.webp'
  const ordered=exercises.cases.slice().sort((a,b)=>familyOrder.indexOf(a.Plan.family)-familyOrder.indexOf(b.Plan.family)||a.Plan.id-b.Plan.id)
  const regions=id=>[24,25,26].includes(id)?['high']:id===11?['low']:[6,23].includes(id)?['low','null']:['high','low','null']
  const area=id=>regions(id).map(x=>({high:'高安',low:'低安',null:'零安'}[x])).join(' / ')
  const grades=n=>'<span class="rank" aria-label="难度 '+n+' 级">'+[1,2,3,4,5].map(k=>'<i class="'+(k<=n?'lit':'')+'" style="height:'+(32+k*13)+'%"></i>').join('')+'</span>'
  const value=(name,fact,gold=false)=>'<span>'+esc(name)+'<b class="'+(gold?'d':'')+'">'+esc(fact)+'</b></span>'
  const jump=i=>'<button data-jump="'+i+'">'+pad(i)+'　'+esc(exercises.cases[i-1].Plan.name)+'</button>'
  const squad=n=>n===1?'单人':n+' 人'
  const team=n=>n===1?'one':n<6?'small':'fleet'
  const direct=['sweep','head','swarm','duel']
  const shoot=['pulse','tide','prism','shard','kite']
  const signal={echo:'回波',shatter:'解体',null:'干扰',supply:'作业',link:'支援',nova:'脉冲',scan:'查验',salvage:'打捞'}
  const verbs={repair:'维修',attack:'开火',link:'连接',inspect:'查验',mine:'开采',deliver:'交付',load:'转运',charge:'输电',invert:'放电',idle:'待命',approach:'接近',recoverDrive:'打捞',decode:'解码'}
  const families=$('families'),catalog=$('catalog')
  let family='all',current=null,which=0,serial=0,selection='',frame=0,playing=false,started=0,request=0,baseline=0,page='viewer'
  const scope=Scope.create($('scope'),id=>{selection=id;update(frame,true)},draw)
  const narrow=matchMedia('(max-width:1090px)')

  function draw(){
    if(current&&page==='viewer')scope.draw(current,frame,selection)
  }
  function options(){
    families.innerHTML=familyOrder.map(k=>`<button class="${family===k?'on':''}" data-key="${k}" aria-pressed="${family===k}">${groups[k]}</button>`).join('')
  }
  function filter(scroll=false){
    const key=$('query').value.trim().toLocaleLowerCase(),size=$('party').value,sec=$('security').value
    const visible=ordered.filter(({Plan:a,Enemy:e,Office,Contact})=>
      (family==='all'||a.family===family) && (!size||size===team(a.team)) && (!sec||regions(a.id).includes(sec)) &&
      (!key||[pad(a.id),...Object.values(a),groups[a.family],e.name,e.effect,Office,Contact].join(' ').toLowerCase().includes(key)))
    $('total').textContent=pad(visible.length)+' / 26'
    catalog.innerHTML=visible.map(({Plan:a})=>`<button class="row ${which===a.id?'on':''}" data-plan="${a.id}" aria-current="${which===a.id}">
      <span class="thumb"><img src="${art(a.id)}" alt=""><i>${pad(a.id)}</i></span>
      <span class="desc"><b>${esc(a.name)}</b><span class="sub">${groups[a.family]} <span>·</span> ${squad(a.team)} ${grades(a.grade)}</span></span>
    </button>`).join('')||'<div class="empty">没有匹配行动<button data-reset>清空筛选</button></div>'
    if(scroll)locate()
    else catalog.scrollTop=0
  }
  function locate(){
    const item=catalog.querySelector('[aria-current="true"]')
    if(!item)return
    const dy=item.getBoundingClientRect().top-catalog.getBoundingClientRect().top
    if(dy<0||dy+item.offsetHeight>catalog.clientHeight)catalog.scrollTop+=dy-(catalog.clientHeight-item.offsetHeight)*.38
  }
  function resetFilters(){
    family='all'
    $('party').value=$('security').value=$('query').value=''
    options();filter(true)
  }
  function openDrawer(open) {
    const on=open&&narrow.matches
    $('drawer').classList.toggle('open',on)
    $('shade').hidden=!on
    $('browse').setAttribute('aria-expanded',String(on))
    document.querySelector('main').inert=on
    document.querySelector('header').inert=on
    if(on){
      stop();locate()
      $('close').focus({preventScroll:true})
    }
  }
  families.onclick=e=>{
    if(e.target.dataset.key){
      family=e.target.dataset.key
      for(const b of families.children){
        const selected=b.dataset.key===family
        b.classList.toggle('on',selected)
        b.setAttribute('aria-pressed',String(selected))
      }
      filter()
    }
  }
  catalog.onclick=e=>{
    const item=e.target.closest('[data-plan]')
    if(item){openDrawer(false);select(+item.dataset.plan)}
    if(e.target.hasAttribute('data-reset'))resetFilters()
  }
  $('query').oninput=()=>filter()
  $('party').onchange=$('security').onchange=()=>filter()
  $('browse').onclick=()=>openDrawer(true)
  $('shade').onclick=$('close').onclick=()=>{openDrawer(false);$('browse').focus()}
  narrow.addEventListener('change',()=>openDrawer(false))

  function show(target){
    if(target!=='viewer')stop()
    page=target
    for(const b of $('tabs').querySelectorAll('[data-page]')){
      const on=b.dataset.page===page
      $(b.dataset.page).hidden=!on
      b.classList.toggle('on',on)
      b.setAttribute('aria-pressed',String(on))
    }
    draw()
  }
  $('tabs').onclick=e=>{if(e.target.dataset.page)show(e.target.dataset.page)}
  $('mission').addEventListener('click',e=>{
    const b=e.target.closest('[data-jump],[data-shot],[data-replay]')
    if(!b)return
    if(b.dataset.jump){resetFilters();select(+b.dataset.jump);return}
    if(b.dataset.shot){
      picture(b.dataset.shot)
      $('photo').showModal()
    }
    if(b.dataset.replay!==undefined){
      show('viewer');seek(+b.dataset.replay);document.querySelector('main').scrollTop=0
    }
  })
  function picture(key) {
    const ids=Object.keys(window.shots)
    const i=ids.indexOf(key)
    if(i<0)return
    const caption=document.querySelector('[data-shot="'+key+'"]').innerText
    $('large').src=window.shots[key]
    $('large').alt=caption
    $('caption').textContent=(i+1)+' / '+ids.length+'　'+caption
    $('photo').dataset.selected=key
  }
  function turnPhoto(steps) {
    const ids=Object.keys(window.shots)
    const i=ids.indexOf($('photo').dataset.selected)
    picture(ids[(i+steps+ids.length)%ids.length])
  }
  $('previous').onclick=()=>turnPhoto(-1)
  $('next').onclick=()=>turnPhoto(1)
  $('photo').addEventListener('keydown',e=>{
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
    e.preventDefault()
    turnPhoto(e.key==='ArrowLeft'?-1:1)
  })
  $('done').onclick=()=>$('photo').close()

  function summary(t) {
    const a=t.Plan
    const practice=$('playOp')
    practice.href='http://127.0.0.1:8793/?plan='+a.id
    practice.title='用预配舰演习「'+a.name+'」。若无法连接，双击「启动作战训练.command」。'
    practice.setAttribute('aria-label','用预配舰演习「'+a.name+'」')
    practice.hidden=false
    $('cover').src=art(a.id)
    $('sector').innerHTML=`<b>OP / ${pad(a.id)}</b><span>•</span>${groups[a.family]}<span>•</span>${area(a.id)}`
    $('name').textContent=a.name
    $('summary').innerHTML=`<span>${grades(a.grade)} 难度 ${numeral[a.grade]}</span><span>建议 <b>${squad(a.team)}</b></span><span>时限 <b>${a.minutes} 分钟</b></span><span>最多 <b>${a.waves} 波</b></span>`
    $('number').textContent='STARWAKE / FIELD RECORDS'
    $('stream').textContent='演习地点　'+t.Group+' · '+t.Place+'　'+t.Security.toFixed(1)
    document.title=a.name+' · 星潮作战档案'
  }
  function receipts(t){
    const a=t.Plan,agent=a.family==='agent',war=a.family==='front'
    const lineup={}
    for(const f of t.Frames)for(const p of f.Actors)if(p.Role==='pilot'){
      const name=Scope.actorName(t,p).split(' · ').slice(1).join(' · ')
      ;(lineup[name]??=new Set()).add(p.ID)
    }
    const fleet=Object.entries(lineup).map(([k,s])=>esc(k)+' × '+s.size).join('　')
    const note=agent?'本段止于现场完成，合格人数含待交付的委托人。这里的金额只含现场发给协助者的报酬，委托主奖须返港交付。':
      war?'本场 CR 直接结算。战役 LP 在母舰覆灭后才可领取，领取动作不在本段录像内。':'现场合计按实际达到结算条件的人数统计。'
    return `<section class="statistics"><h3>${esc(t.Outcome)}</h3><div class="metrics">
      ${value('测试队规模',a.team+' 人')+value('有贡献',t.Contributors+' 人')+value('结算合格',t.Settled+' 人')+value('损舰',t.Lost+' 艘')+value('现场合计 CR',count(t.Credits),true)+value(war?'战役暂存 LP':'现场合计 LP',count(t.LP),true)}
      </div><p>${note}</p><p>进场记录　${fleet}。画面仅显示该帧已入场的驾驶员和任务目标。</p>
      <p class="aux">测试预设了技能、舰船与部分前置战役进度。各场分别模拟，演习用时、收支和个人试玩会有差异。${count(t.Length)} 帧共记录 ${count(t.Effects)} 次战斗或作业效果。</p></section>`
  }
  const tasks={
    sweep:'先清外围，剩余目标计入下一批增援的触发条件。完成时保持在现场中心 45 km 以内。',
    head:'先击退警戒舰，再把火力转向领航舰。摧毁指挥目标即可迫使残部撤走。',
    duel:'仅限护卫舰级。先确认武器的有效射程和自身的推进能力。',
    swarm:'观察下一波增援，把中和舰和牵制艇列入优先目标，避免过早耗尽电容。',
    guard:'和被护航舰保持接近。优先消灭破袭舰，锁定友军后可在 6 km 内维修。',
    charge:'锁定友方无畏舰，进入 6 km 后输电。压制中和舰，满电保持 5 秒。',
    relay:'依次摧毁两处供电节点。主目标解除防护后，预判范围脉冲，提前移动。',
    bastion:'先拆三处供电节点。主目标失去防护后注意范围预警，提前驶离打击区。',
    mother:'完成侦察、前锋、突击与指挥四场战斗才能进攻母舰。可让多支小队在同一战场会合。',
    hack:'先锁定两台发射器，在 6 km 内逐个匹配频段。两边都完成后抓紧防护失效的窗口集火。',
    haul:'拦截运输舰，接近转运箱取货，再靠近接收船交付。两次交接都要在 2,500 m 以内。',
    recover:'分工拦截、开采和回运，交货前确认货舱有足够空间。接收船需要保护。',
    mine:'携带采矿装备，分头采完三个矿壳。护航成员要盯住靠近回收船的敌舰。',
    research:'在低安或零安部署，靠近至 2,500 m 内停车。同步与解除固定共 300 秒。35 km 内的蜂群会阻断扫描。',
    drives:'带打捞器或打捞无人机。抢在破袭舰前从八处残骸中救回六份记录。',
    balance:'锁定后在 6 km 内放电，先排除能回充的中继舰。三台储能器都要低于 20%，连续保持 8 秒。',
    inspect:'在 10 km 内锁定待检货船，维持扫描 4 秒。只有已确认通缉的目标才可安全拦截。切勿误击平民。'
  }
  function briefing(t){
    const a=t.Plan,e=t.Enemy
    const doctrine=['电磁','热能','动能','爆炸'].map((k,i)=>`<div><span>${k}来伤</span><b style="color:${['#83c7ef','#ff9c87','#bdabf4','#eabe78'][i]}">${e.incoming[i]}%</b><div class="meter"><div style="width:${e.incoming[i]}%"></div></div><label>抗性 ${e.resistance[i]}%</label></div>`).join('')
    const fee=a.family==='agent'?'在港内受理，委托人在受理星系返港交付后取得主奖。'+(a.grade>1?'守备队声望要求 '+[0,0,1,3,5,7][a.grade].toFixed(2)+'。':'Ⅰ 级没有声望门槛。'):
      a.family==='front'?'首场开启 24 小时战役。五阶段按序推进，击毁母舰才可领取暂存 LP。':
      a.family==='beacon'?'需要可连接的旗舰。若没有可用的分析台，面板会列出租用费用。' :
      '限时额外报酬和进行中的现场以游戏内行动面板为准。'
    return `<section class="info"><h3><span>01</span> ${esc(t.Office)}　${esc(t.Contact)}</h3>
      <p>${esc(a.story)}</p><p><strong>${esc(a.objective)}</strong></p></section>
      <div class="tiles"><section class="tactics"><h3><span>02</span> 执行动作</h3><p>${tasks[a.rule]}</p>
      <p>${esc(a.advice)}</p><button class="action" data-replay="0">从头查看演习</button></section>
      <section class="tactics"><h3><span>03</span> ${esc(e.name)} · 交战情报</h3><div class="mix">${doctrine}</div>
      <p class="aux">${esc(e.effect||'未发现特殊电子战')}。这里列出演习星系的基础比例。换星系后，请在游戏内核对敌军与本舰各层防御。</p></section></div>
      <section class="info"><h3><span>04</span> 报酬与条件</h3><div class="metrics">
      ${value('基础报酬',count(a.pay)+' CR',true)+value('忠诚点',count(a.lp)+' LP',true)+value('仅靠火力时',Math.min(24,a.grade*8)+' 点')+value('结算距离','≤ 45 km')}</div>
      <p>${fee} 作业或有效后勤也能满足贡献门槛。超出建议规模后，公开行动的总预算由合格成员分享。</p></section>
      <div style="height:12px"></div>${receipts(t)}`
  }


  function guide(){
    const scene={
      '01-board':'选择行动与跃迁落点','crew':'公开舰队与分工','03-linked':'拆除节点',
      '22-cockpit':'母舰战现场','operations-alert-receipt':'查看个人结算','operations-alert-revisit':'返场打捞',
      '22-gather':'16 艘舰船集结','22-phase-2':'解除护盾，避开范围打击','22-settled':'母舰覆灭，查看回执'
    }
    const refs=[
      ['CCP · 活动分类','https://support.eveonline.com/hc/en-us/articles/360005719880-The-Agency'],
      ['CCP · 小队行动','https://support.eveonline.com/hc/en-us/articles/9188830559004-Homefront-Operations'],
      ['CCP · 声望','https://support.eveonline.com/hc/en-us/articles/203217152-Standings'],
      ['CCP · 旗舰信标','https://support.eveonline.com/hc/en-us/articles/4408566646162-CONCORD-Rogue-Analysis-Beacon-CRAB'],
      ['EVE University · 战斗地点','https://wiki.eveuniversity.org/Combat_sites'],
      ['EVE University · 入侵','https://wiki.eveuniversity.org/Incursions'],
      ['EVE University · 伤害属性','https://wiki.eveuniversity.org/NPC_damage_types']
    ]
    const photos=Object.entries(window.shots||{}).map(([key,src])=>`<button data-shot="${key}"><img src="${src}" loading="lazy" alt=""><span>${scene[key]}</span></button>`).join('')
    $('guide').innerHTML=`<section class="info"><h3><span>01</span> 第一次出击</h3>
      <p>在同一 Chrome 用户资料下进入试玩服，打开 <kbd>Shift + Y</kbd> 的「作战行动」。先从「信号清剿」选择<strong>失联的巡灯艇</strong>。查本舰防御、火力和射程，带好弹药，离港后选落点，按「跃迁至信号」。</p>
      <p>抵达后，打开行动目标选择敌舰。等锁定完成再开火。检查自己与目标的距离，别让武器打空。清除两波敌舰后，查看个人结算与「行动记录」。若想回收残骸，先保存坐标。</p>
      <div class="deck">${[1,2,3,4].map(jump).join('')}</div></section>
      <div class="tiles"><section class="info"><h3><span>02</span> 想和朋友一起打</h3>
      <p>在「舰队招募」找同目标队伍，或发布自己的分工。「附近战况」能查五跳内的公开行动与航线。若要尝试三人专项行动，先去高安星系。</p>
      <p>我方成员要实际造成伤害、执行任务或有效支援，并在结算前回到中心 45 km 内。击毁保护对象可能导致全队失败。</p>
      <div class="deck">${[24,25,26,12,16].map(jump).join('')}</div></section>
      <section class="info"><h3><span>03</span> 委托、入侵与旗舰</h3>
      <p>安保委托在港内受理，按时返回可领额外 CR。星座入侵由星座内所有星系共同推进。母舰出现前，请先完成前四阶段。</p>
      <p>部署分析信标会公开位置并消耗分析台或租金。连接后舰船会固定 300 秒。先确保有足够火力与支援。</p>
      <div class="deck">${[7,18,22,23].map(jump).join('')}</div></section></div>
      <section class="info"><h3><span>04</span> 如何读图</h3>
      <p>点选图标或使用「追踪对象」列表。滚轮缩放，拖动平移。「全场」恢复视野。斜视图的短垂线表示高度。投影重叠的我方舰船会合并标注。点「尺度」按比例显示服务端提供的包围球。选择一艘船可看与有半径记录的最近我方舰船之间的三维边缘距离。圆圈在平面上交叠时，仍可能有高度差。包围球包住舰体，不能用两倍半径直接推断舰长。范围圈画在打击中心所在的水平面上，判定采用三维距离。</p>
      <p>空格播放与暂停，方向键逐帧查看。关键时刻可以跳到增援、目标变化和范围预警。轨迹和光束会保留片刻，最后一帧是现场结算。离场单位会从选择列表中移除。</p>
      <p>每项演习使用独立测试驾驶员，预先配置舰船、装备、技能和必要的任务进度。服务端按每秒五个时步演算，记录从进入现场开始。自动下达指令，模拟时间加速。这里只读演习数据，不会连接或改变你的存档。</p>
      <p>想追踪更远的信号，可在游戏内「深空探索」进入已有的探针扫描、死亡空间、虫洞、深渊、远征和残骸打捞。</p>
      ${photos?'<div class="gallery">'+photos+'</div>':''}
      ${window.shots?.['22-gather']?'<p>最后三张来自另一场实时联机测试。1 个 Chrome 主驾驶、15 个通过游戏连接参战的辅助驾驶员从港内出发。16 艘船全部到齐才开始进攻，集结时 120 对舰船中最小三维边缘间隙约 150 米。16 人各取得 296,000 CR，主驾驶另领战役暂存的 252 LP。点击大图后可用方向键翻页。</p>':''}</section>
      <section class="info" style="margin-top:12px"><h3><span>05</span> 机制参考</h3>
      <p>档案展示《星潮》自有的任务、数值和演习结果。以下链接介绍参考过的公开规则。</p>
      ${refs.map(([k,url])=>`<a target="_blank" rel="noopener noreferrer" href="${url}">${k} ↗</a>`).join('')}</section>`
  }

  function milestones(t){
    const markers=[]
    let start=0,weight=-Infinity
    for(let i=0;i<t.Frames.length;i++){
      const f=t.Frames[i],p=t.Frames[i-1]
      const danger=f.Pulse>0&&p?.Pulse===0
      let reason=''
      if(!i)reason='入场'
      else if(i===t.Frames.length-1)reason='现场结算'
      else if(danger)reason='脉冲预警'
      else if(f.Phase!==p.Phase)reason=f.Phase
      else if(f.Wave!==p.Wave)reason='第 '+f.Wave+' 波'
      else if(f.Count!==p.Count && ['mother','relay','bastion','drives','inspect','hack','balance'].includes(t.Plan.rule))reason=f.Phase+' '+f.Count+'/'+f.Max
      if(reason)markers.push({i,reason,danger})
      if(!f.Wave||f.Time>t.Frames.length*.83||!f.Actors.length)continue
      const active=f.nEvents-(t.Frames[i-3]?.nEvents||0)
      const marks=f.Actors.filter(a=>a.Role!=='pilot').length
      const score=Math.min(active,7)*2+marks-Math.abs(.26-i/t.Frames.length)*5
      if(score>weight){start=i;weight=score}
    }
    $('points').innerHTML='<option value="">关键时刻</option>'+markers.map(m=>`<option value="${m.i}">${time(m.i)}　${esc(m.reason)}</option>`).join('')
    $('chapters').innerHTML=markers.slice(1,-1).map(m=>`<b class="${m.danger?'danger':''}" style="left:${pct(m.i,t.Frames.length-1)}%"></b>`).join('')
    $('time').max=t.Frames.length-1
    return start
  }

  function phase(t,f){
    const a=t.Plan,last=f.Time===t.Frames.length-1
    let scale=f.Count+'/'+f.Max
    let ratio=pct(f.Count,f.Max)
    if(direct.includes(a.rule)||a.id===8){
      scale='已过 '+Math.max(0,f.Wave-1)+' 波'
      ratio=pct(Math.max(0,f.Wave-1),a.waves)
    } else if (a.rule==='charge')scale=f.Count+'%'
    else if (a.rule==='hack'&&f.Window>0)scale=f.Window+' s'
    else if(a.id===12||a.rule==='research')scale+=' s'
    else if(a.rule==='haul'||a.rule==='recover')scale+=' m³'
    if(last){scale='已完成';ratio=100}
    $('wave').textContent=f.Wave?'第 '+f.Wave+' / '+a.waves+' 波':'尚未接敌'
    $('phase').innerHTML=esc(f.Phase)+'<span>'+esc(scale)+'</span>'
    $('fill').style.width=ratio+'%'
    $('order').textContent=f.Instruction
    $('callout').hidden=f.Pulse<=0
    if(f.Pulse>0)$('callout').textContent='范围打击　'+(f.Pulse/5).toFixed(1)+' 秒　半径 '+(t.radius/1000).toFixed(1)+' km'
  }
  function watch(t,f,force) {
    const actor=$('actor'),units=f.Actors
    const sorted=units.slice().sort((a,b)=>Scope.priority(a)-Scope.priority(b))
    const key=sorted.map(x=>x.ID+'/'+x.Role).join('|')
    if(force||actor.dataset.signature!==key){
      actor.dataset.signature=key
      actor.innerHTML=sorted.map(a=>`<option value="${esc(a.ID)}">${esc(Scope.actorName(t,a))}</option>`).join('')||'<option>当前无目标</option>'
      actor.disabled=!units.length
    }
    let a=f.contacts.get(selection)
    if(!a||!selection){
      a=sorted[0]
      selection=a?.ID||''
    }
    if(!a){$('kind').textContent='';$('detail').innerHTML='';return}
    actor.value=selection
    const col=Scope.color(a.Role),stats=t.Actors[selection]
    actor.style.color=col
    $('kind').style.color=col
    $('kind').textContent=Scope.label(a)
    const line=(k,v,bar)=>`<div class="line"><span>${esc(k)}</span><span>${esc(v)}</span></div>${bar||''}`
    const pool=(k,n,max,c)=>line(k,count(n)+' / '+count(max),`<div class="meter"><div style="width:${pct(n,max)}%;background:${c}"></div></div>`)
    const range=(Math.hypot(...a.XYZ)/1000).toFixed(2)
    let detail=line('距现场中心',range+' km')
    if(stats.Shield>0)detail+=pool('护盾',a.Shield,stats.Shield,'#75bee4')
    if(stats.HP>0)detail+=pool(a.Role==='pilot'?'船体':'耐久',a.HP,stats.HP,col)
    if(a.Role==='pilot')detail+=line('贡献 / 电量',count(a.Score)+' / '+count(a.Power))
    if(scope.camera.physical){
      detail+=line('包围球半径',stats.Rim>0?count(stats.Rim)+' m':'无读数')
      if(stats.Rim>0){
        let best=Infinity,nearby=null
        for(const other of units){
          const rim=t.Actors[other.ID].Rim
          if(other.ID===a.ID||other.Role!=='pilot'||!rim)continue
          const gap=Math.hypot(...a.XYZ.map((v,i)=>v-other.XYZ[i]))-stats.Rim-rim
          if(gap<best){best=gap;nearby=other}
        }
        if(nearby)detail+=line('距我方 '+Scope.actorName(t,nearby).slice(0,2)+' 边缘',best>0?count(Math.round(best))+' m':'包围球相交')
      }
    }
    if(a.Role==='core')detail+=line('防护场',a.Protected?'已联通':'已解除')
    if(a.Role==='bank')detail+=pool('储能',a.Step,100,col)
    if(a.Role==='relay')detail+=line('匹配频段',a.Step+' / 3')
    if(a.Role==='cargo')detail+=line('查验状态',a.Step>0?'还需 '+(a.Step/5).toFixed(1)+' 秒':'尚未确认')
    if(a.Role==='crate'||a.Role==='ore')detail+=line('剩余',a.Units)
    if(a.Role!=='pilot'&&verbs[a.Action]&&a.Role!=='cargo'&&a.Role!=='core')detail+=line('可用操作',verbs[a.Action])
    $('detail').innerHTML=detail
  }
  function interaction(t,f,force) {
    $('packet').textContent=f.nEvents+' / '+t.Bursts.length
    if(!force&&$('log').dataset.packet===String(f.nEvents))return
    $('log').dataset.packet=f.nEvents
    const rows=t.Bursts.slice(Math.max(0,f.nEvents-24),f.nEvents).reverse().map(b=>{
      const moment=t.Frames[b.At],prev=t.Frames[b.At-1]
      const get=id=>moment.contacts.get(id)||prev?.contacts.get(id)
      const src=get(b.Source),dst=get(b.Victim)
      const col=Scope.color(src?.Role)
      const name=p=>p?Scope.label(p):'现场'
      const effect=signal[b.Effect]||(shoot.includes(b.Effect)?'命中':'作业')
      const line=b.Effect==='shatter'?name(dst)+' 解体':b.Effect==='nova'?'范围脉冲':name(src)+' '+effect+' '+name(dst)
      const title=Scope.actorName(t,src)+' → '+(dst?Scope.actorName(t,dst):effect)
      return `<div class="line" title="${esc(title)}"><small>${time(b.At)}</small><span>${line}</span><b style="color:${col}">${b.Amount?count(b.Amount):'·'}</b></div>`
    }).join('')
    $('log').innerHTML='<div>'+(rows||'<span class="aux">等待第一次交互</span>')+'</div>'
  }


  function update(i,force=false){
    const t=current
    if(!t)return
    const end=t.Frames.length-1
    const n=Math.max(0,Math.min(Math.round(i),end))
    if(!force&&n===frame)return
    frame=n
    const f=t.Frames[n]
    const slider=$('time')
    slider.value=n
    slider.style.setProperty('--played',pct(n,end)+'%')
    slider.setAttribute('aria-valuetext',time(n)+'，'+f.Phase)
    $('now').innerHTML='<b>'+time(n)+'</b> / '+time(end)
    phase(t,f)
    watch(t,f,force)
    interaction(t,f,force)
    draw()
    document.body.dataset.frame=n
  }
  function stop(){
    cancelAnimationFrame(request)
    playing=false
    $('play').textContent='▶'
    $('play').setAttribute('aria-label','播放回放')
  }
  function seek(i){stop();update(i)}
  function tick(now){
    if(!playing||!current)return
    const speed=+$('speed').value
    update(Math.floor(baseline+Math.max(0,now-started)*speed/200))
    if(frame>=current.Frames.length-1)stop()
    else request=requestAnimationFrame(tick)
  }
  function toggle(){
    if(playing){stop();return}
    if(!current)return
    if(frame===current.Frames.length-1)update(0)
    started=performance.now()
    baseline=frame
    playing=true
    $('play').textContent='Ⅱ'
    $('play').setAttribute('aria-label','暂停回放')
    request=requestAnimationFrame(tick)
  }
  function first(){
    const found=location.hash.match(/^#(?:op-)?(\d{1,2})(?:-(\d{1,5}))?$/)
    if(!found||+found[1]<1||+found[1]>26)return [22]
    return [+found[1],found[2]===undefined?undefined:+found[2]]
  }
  async function select(id,at){
    const rec=exercises.cases[id-1]
    if(!rec)return
    $('playOp').hidden=true
    const version=++serial
    stop()
    which=id
    current=null
    selection=''
    $('fail').hidden=true
    $('mission').setAttribute('aria-busy','true')
    delete document.body.dataset.loaded
    for(const item of catalog.querySelectorAll('button.row')){
      const on=Number(item.dataset.plan)===id
      item.classList.toggle('on',on)
      item.setAttribute('aria-current',String(on))
    }
    locate()
    try {
      const packed=Uint8Array.from(atob(rec.Tape),x=>x.charCodeAt(0))
      const json=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))
      const data=await new Response(json).arrayBuffer()
      if(version!==serial)return
      if(crypto.subtle){
        const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
        const hash=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')
        if(hash!==rec.Hash)throw Error('记录校验失败')
      }
      const t=Scope.load(JSON.parse(new TextDecoder().decode(data)))
      if(t.Frames.length!==rec.Length||t.Plan.id!==id)throw Error('记录不完整')
      if(version!==serial)return
      summary(rec)
      show('viewer')
      const best=milestones(t)
      $('result').innerHTML=receipts(t)
      $('brief').innerHTML=briefing(t)
      $('speed').value=id===23?'8':id===24?'4':'1'
      scope.fit()
      current=t
      update(at??best,true)
      document.querySelector('main').scrollTop=0
      document.body.dataset.loaded=id
      if(location.hash!=='#op-'+pad(id)&&location.protocol!=='about:'){
        const hash='#op-'+pad(id)+(at===undefined?'':'-'+frame)
        try{history.replaceState(null,'',hash)}catch{ /* local sandbox may prohibit history changes */ }
      }
    }catch(error){
      if(version!==serial)return
      $('fail').hidden=false
      $('fail').textContent='读取失败，请用新版 Chrome 重新打开本地档案。'+error.message
      console.error(error)
    }finally{
      if(version===serial)$('mission').setAttribute('aria-busy','false')
    }
  }
  $('time').oninput=e=>seek(+e.target.value)
  $('play').onclick=toggle
  $('start').onclick=()=>seek(0)
  $('speed').onchange=()=>{started=performance.now();baseline=frame}
  $('points').onchange=e=>{
    if(e.target.value!=='')seek(+e.target.value)
    e.target.value=''
  }
  $('actor').onchange=e=>{selection=e.target.value;update(frame,true)}
  $('shrink').onclick=()=>scope.zoom(1/1.3)
  $('grow').onclick=()=>scope.zoom(1.3)
  $('fit').onclick=scope.fit
  $('tilt').onclick=()=>{
    scope.camera.tilted=!scope.camera.tilted
    $('tilt').textContent=scope.camera.tilted?'切换俯视':'切换斜视'
    scope.fit()
  }
  $('physical').onclick=()=>{
    scope.camera.physical=!scope.camera.physical
    $('physical').setAttribute('aria-pressed',String(scope.camera.physical))
    update(frame,true)
  }
  $('tags').onclick=()=>{
    scope.camera.tags=!scope.camera.tags
    $('tags').setAttribute('aria-pressed',String(scope.camera.tags))
    draw()
  }
  window.addEventListener('hashchange',()=>select(...first()))
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&$('drawer').classList.contains('open')){$('close').click();return}
    if(page!=='viewer'||!current||!$('shade').hidden||e.target.closest('select,input,a,dialog')||e.altKey||e.metaKey||e.ctrlKey)return
    if(e.code==='Space'&&(!e.target.closest('button')||e.target.id==='play')){e.preventDefault();toggle();return}
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(frame+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?25:1))}
  })
  guide();options();filter();select(...first())
})()

