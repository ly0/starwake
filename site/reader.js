(() => {
  'use strict'
  const $=q=>document.querySelector(q), all=q=>Array.from(document.querySelectorAll(q))
  const script=new URL(document.currentScript.src)
  const root=new URL('./',script)
  // GitHub Pages serves the custom 404 for direct old figure bookmarks.
  // Only accept a loose figure, a chapter directory or an exact slide digest.
  if(document.body.classList.contains('missing')&&location.pathname.startsWith(root.pathname)){
    const key=location.pathname.slice(root.pathname.length)
    if(/^docs\/(?:[\w-]+-\d+\/)?[\w-]+\.jpg$/i.test(key)||/^frames\/[0-9a-f]{64}\.jpg$/.test(key)){
      const next=new URL(key.slice(0,-4)+'.avif',root)
      fetch(next,{method:'HEAD',redirect:'error'}).then(r=>{
        if(r.ok && r.headers.get('Content-Type')?.startsWith('image/'))location.replace(next.href)
      }).catch(()=>{})
    }else if(/^frames\/[0-9a-f]{64}\.(?:webp|png)$/.test(key)){
      fetch(new URL('frames/shared.json',root),{redirect:'error'}).then(r=>r.json()).then(table=>{
        const name=table[key]
        if(/^(?:web|docs|output)\/[\w./-]+\.(?:webp|png)$/.test(name)&&!name.includes('..'))
          location.replace(new URL(name,root).href)
      }).catch(()=>{})
    }
  }
  const finder=$('#finder'),input=$('#query'),result=$('#results'),light=$('#lightbox')
  let searchData,selection=0,displayed=[],timer
  const notify=s=>{clearTimeout(timer);$('#snack').textContent=s;timer=setTimeout(()=>$('#snack').textContent='',2300)}
  const fold=s=>s.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,' ')
  const terms=q=>fold(q).trim().split(' ').filter(Boolean)
  const el=(name,text)=>{const e=document.createElement(name);e.textContent=text;return e}
  const menu=$('#menu')
  const toggle=on=>{
    menu.setAttribute('aria-expanded',String(on));$('#nav').classList.toggle('open',on)
    menu.querySelector('use').setAttribute('href',on?'#i-cross':'#i-menu')
  }
  menu.addEventListener('click',()=>toggle(!$('#nav').classList.contains('open')))
  document.addEventListener('click',e=>{if(!menu.contains(e.target)&&$('#nav').classList.contains('open'))toggle(false)})
  function highlight(parent,raw,match){
    if(!match||!raw){parent.textContent=raw;return}
    const pos=raw.toLowerCase().indexOf(match)
    if(pos<0){parent.textContent=raw;return}
    parent.append(raw.slice(0,pos),el('mark',raw.slice(pos,pos+match.length)),raw.slice(pos+match.length))
  }
  function choose(i,scroll){
    if(!displayed.length)return
    selection=(i+displayed.length)%displayed.length
    displayed.forEach((x,n)=>x.classList.toggle('active',n===selection))
    if(scroll)displayed[selection].scrollIntoView({block:'nearest'})
  }
  function search(){
    if(!searchData)return
    const parts=terms(input.value)
    const seen=new Set(),items=[]
    for(const r of searchData){
      if(!parts.every(t=>r.key.includes(t)))continue
      const [url,name,label,body,category]=r.value
      if(!parts.length&&(category!=='手册'||url.includes('#')||seen.has(url)))continue
      seen.add(url)
      const rank=parts.reduce((total,t)=>total+(r.title===t?115:r.title.startsWith(t)?76:r.title.includes(t)?58:r.meta.includes(t)?28:7),0)+(url.includes('#')?0:4)
      items.push({url,name,label,body,rank,category})
    }
    items.sort((a,b)=>b.rank-a.rank)
    const shown=items.slice(0,parts.length?60:7)
    $('#search-hint').textContent=!parts.length?'从这里开始':items.length?('找到 '+items.length+' 条结果'+(items.length>60?'，显示最相关的 60 条':'')):'没有找到匹配内容。试试「巡灯艇」「母舰」或「停靠」。'
    displayed=shown.map(({url,name,label,body,category},i)=>{
      const link=el('a','')
      link.href=url
      link.append(el('span',category+'　/　'+label))
      const title=el('strong','')
      highlight(title,name,parts[0]);link.append(title)
      if(body){
        const at=parts.length?Math.max(0,body.toLowerCase().indexOf(parts[0])-21):0
        const sample=(at?'…':'')+body.substring(at,at+82)+(body.length>at+82?'…':'')
        const cut=el('p','');highlight(cut,sample,parts[0]);link.append(cut)
      }
      link.addEventListener('pointermove',()=>choose(i,false))
      link.addEventListener('click',()=>finder.close())
      return link
    })
    result.replaceChildren(...displayed);result.scrollTop=0;choose(0,false)
  }
  async function openSearch(){
    if(finder.open)return
    toggle(false)
    finder.showModal();input.focus();input.select()
    if(!searchData){
      $('#search-hint').textContent='正在载入手册索引…'
      try{
        const response=await fetch(new URL('search.json'+script.search,root))
        if(!response.ok)throw Error('Index unavailable')
        searchData=(await response.json()).map(value=>({value,key:fold(value.slice(1).join(' ')),title:fold(value[1]),meta:fold(value[2])}))
      }catch{
        $('#search-hint').textContent='暂时无法读取索引。请从航行手册的分类目录进入。'
        return
      }
    }
    search()
  }
  $('#find').addEventListener('click',openSearch)
  input.addEventListener('input',search)
  finder.addEventListener('keydown',e=>{
    if(e.isComposing)return
    if(e.key==='Escape'){e.preventDefault();finder.close();return}
    if(['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault();choose(selection+(e.key==='ArrowDown'?1:-1),true)
    }
    if(e.key==='Enter'&&e.target===input){e.preventDefault();displayed[selection]?.click()}
  })
  document.addEventListener('keydown',e=>{
    if(e.isComposing||document.querySelector('dialog[open]'))return
    if(e.key==='Escape'){toggle(false);return}
    if(e.target.closest('input,textarea,[contenteditable]'))return
    if((e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!e.altKey)||(e.key.toLowerCase()==='k'&&(e.metaKey||e.ctrlKey))){
      e.preventDefault();openSearch()
    }
  })
  for(const d of [light,finder])d.addEventListener('click',e=>{
    if(e.target!==d)return
    const box=d.getBoundingClientRect()
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)d.close()
  })
  const zoom=light.querySelector('img')
  function openPhoto(node){
    const img=node.matches('img')?node:node.querySelector('img')
    const src=node.matches('a')?node.href:node.src
    const caption=img?.alt||node.textContent.trim()||node.getAttribute('aria-label')||'实机截图'
    light.classList.remove('zoomed')
    zoom.src=src;zoom.alt=caption
    light.querySelector('div').textContent=caption+'　·　点击图片切换原始尺寸'
    light.showModal()
    light.scrollTo(0,0)
  }
  zoom.addEventListener('click',()=>light.classList.toggle('zoomed'))
  light.addEventListener('close',()=>{
    // A queued close can arrive after the next photograph is opened.
    if(light.open)return
    light.classList.remove('zoomed')
    zoom.removeAttribute('src')
  })
  document.addEventListener('keydown',e=>{
    if(e.target.matches('.prose img')&&[' ','Enter'].includes(e.key)){
      e.preventDefault();openPhoto(e.target)
    }
  })
  document.addEventListener('click',async e=>{
    const node=e.target.closest('[data-copy-link],[data-copy-code],.anchor')
    if(node){
      const code=node.hasAttribute('data-copy-code')
      const s=code?node.parentElement.querySelector('code').innerText.trimEnd():node.href||location.href
      try{await navigator.clipboard.writeText(s);notify(code?'命令已复制':'链接已复制')}
      catch{if(!node.href)window.prompt('复制以下内容',s)}
      return
    }
    const picture=e.target.closest('a[data-kind=photo],.prose img')
    if(picture&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){
      e.preventDefault();openPhoto(picture)
    }
  })
  // Two adjacent screenshots titled "对照 <version>" use the same
  // camera. Without scripts both photos and their original captions
  // remain readable, including on GitHub.
  for(const line of all('.prose p')){
    if(line.children.length!==2||line.textContent.trim())continue
    const pair=Array.from(line.children)
    if(!pair.every(img=>img.matches('img[title^="对照 "]')))continue
    const names=pair.map(img=>img.title.slice(3).trim())
    const frame=document.createElement('span'),grip=document.createElement('span')
    const controls=document.createElement('span'),slider=document.createElement('input')
    line.classList.add('comparison')
    frame.className='compare-frame'
    controls.className='compare-controls'
    grip.className='compare-line'
    grip.setAttribute('aria-hidden','true')
    slider.type='range'
    slider.min='0';slider.max='100'
    slider.setAttribute('aria-label','调整 '+names.join(' 和 ')+' 的分界线')
    function show(value){
      slider.value=String(value)
      const part=slider.valueAsNumber
      frame.style.setProperty('--split',part+'%')
      grip.hidden=part===0||part===100
      slider.setAttribute('aria-valuetext',names[0]+' 占 '+part+'%，'+names[1]+' 占 '+(100-part)+'%')
      pair.forEach((img,i)=>{
        const hidden=i?part===100:part===0
        img.tabIndex=hidden?-1:0
        if(hidden)img.setAttribute('aria-hidden','true')
        else img.removeAttribute('aria-hidden')
      })
    }
    function choose(i){
      const button=document.createElement('button')
      button.type='button'
      button.textContent=names[i]
      button.title='只显示 '+names[i]
      button.setAttribute('aria-label',button.title)
      button.onclick=()=>show(i?0:100)
      return button
    }
    for(const img of pair){
      img.draggable=false
      img.removeAttribute('title')
    }
    slider.oninput=()=>show(slider.value)
    show(50)
    controls.append(choose(0),slider,choose(1))
    frame.append(...pair,grip)
    line.replaceChildren(frame,controls)
    // Keep taps available for zoom and vertical swipes for scrolling.
    // A horizontal drag can start anywhere on either photograph.
    let pointer,moved=false
    frame.addEventListener('pointerdown',e=>{
      if(e.button!==0||!e.isPrimary)return
      pointer={id:e.pointerId,x:e.clientX}
      moved=false
    })
    frame.addEventListener('pointermove',e=>{
      if(pointer?.id!==e.pointerId)return
      if(!moved){
        if(Math.abs(pointer.x-e.clientX)<4)return
        moved=true
        frame.setPointerCapture(e.pointerId)
      }
      const rect=frame.getBoundingClientRect()
      show(100*(e.clientX-rect.left)/rect.width)
    })
    const release=e=>{if(pointer?.id===e.pointerId)pointer=null}
    for(const event of ['pointerup','pointercancel','pointerleave'])frame.addEventListener(event,release)
    // Chrome first captures a touch on the child that was pressed.
    // While moving it to the frame, ignore that child's release.
    frame.addEventListener('lostpointercapture',e=>{if(e.target===frame)release(e)})
    frame.addEventListener('click',e=>{
      if(moved&&e.detail){e.preventDefault();e.stopPropagation()}
      moved=false
    },true)
  }
  const filter=$('#filter')
  if(filter){
    const options=all('[data-filter]'),buttons=all('[data-family]')
    let family=''
    const refresh=()=>{
      const words=terms(filter.value)
      let n=0
      for(const x of options){
        const raw=x.dataset.filter
        x.hidden=!!((family&&!raw.includes(family))||!words.every(t=>fold(raw).includes(t)))
        if(!x.hidden)n++
      }
      for(const s of all('.archived'))s.hidden=!s.querySelector('[data-filter]:not([hidden])')
      for(const s of all('.shelf')){
        s.hidden=!s.querySelector('[data-filter]:not([hidden])')
        const link=$('.library-grid aside a[href="#'+s.id+'"]')
        if(link){link.hidden=s.hidden;link.querySelector('b').textContent=s.querySelectorAll('[data-filter]:not([hidden])').length}
      }
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.family===family)))
      if($('#listed'))$('#listed').textContent=n+' / '+options.length
      $('.empty').hidden=!!n
    }
    filter.addEventListener('input',refresh)
    buttons.forEach(b=>b.addEventListener('click',()=>{family=b.dataset.family;refresh()}))
    $('[data-clear]').addEventListener('click',()=>{filter.value='';family='';refresh();filter.focus()})
    refresh()
  }
  const nav=all('.article-jump nav a,.library-grid aside nav a')
  const headings=nav.map(x=>[x,document.getElementById(decodeURIComponent(x.hash.slice(1)))]).filter(x=>x[1])
  if(document.querySelector('.prose')||headings.length){
    let active,raf
    function track(){
      raf=0
      const doc=document.documentElement
      const ratio=Math.min(1,Math.max(0,scrollY/Math.max(1,doc.scrollHeight-innerHeight)))
      $('#progress').style.transform='scaleX('+ratio+')'
      let here
      for(const [a,target] of headings)if(!target.hidden&&(!here||target.getBoundingClientRect().top<139||ratio>.999))here=a
      if(active===here)return
      active?.removeAttribute('aria-current');active=here
      if(active){
        active.setAttribute('aria-current','location')
        if(active.closest('.article-jump')){
          const parent=active.parentNode,box=active.getBoundingClientRect(),cap=parent.getBoundingClientRect()
          if(box.top<cap.top||box.bottom>cap.bottom)parent.scrollTop+=box.top-cap.top-54
        }
      }
    }
    const run=()=>{if(!raf)raf=requestAnimationFrame(track)}
    document.addEventListener('scroll',run,{passive:true})
    window.addEventListener('resize',run);window.addEventListener('load',run);track()
  }
  const player=$('video')
  if(player&&$('.poster-play')){
    const status=$('#media-state'),button=$('.poster-play')
    const failed=()=>{
      button.hidden=true
      if(!quality)status.textContent='当前网络无法直接播放，可点“下载原片”保存到本机。'
      else if(quality.querySelector('[data-quality="4k"][aria-pressed=true]'))
        status.textContent='4K 加载失败。可以切换到高清重试，或下载 4K 原片。'
      else status.textContent='高清版加载失败。可以下载影片，或切换到 4K 重试。'
    }
    button.hidden=!player.paused
    const play=async()=>{
      player.focus({preventScroll:true})
      try{await player.play()}
      catch(error){
        if(player.error)failed()
        else if(error.name!=='AbortError'){
          button.hidden=false
          status.textContent='播放未开始，可用播放器左下角的播放键重试。'
        }
      }
    }
    button.addEventListener('click',play)
    const index=$('.fly-index')
    const lands=all('.fly-worlds button')
    const cuts=all('.fly-cuts button')
    const routes=all('[data-takeoff]')
    let selected, pending
    function follow(second){
      if(!index)return
      const pos=(cuts.length?cuts:lands).findLastIndex(el=>Number(el.dataset.jump)<=second)
      if(pos<0||pos===selected)return
      selected=pos
      if(!cuts.length){
        for(const [i,button] of lands.entries())button.setAttribute('aria-pressed',String(i===pos))
        return
      }
      const group=cuts[pos].parentElement
      for(const [i,row] of all('.fly-cuts').entries()){
        row.hidden=row!==group
        lands[i].setAttribute('aria-pressed',String(row===group))
      }
      for(const [i,cut] of cuts.entries()){
        if(i===pos)cut.setAttribute('aria-current','true')
        else cut.removeAttribute('aria-current')
        routes[i].hidden=i!==pos
      }
    }
    // Keep just the most recent destination if the reader changes
    // chapters before the browser has loaded the film metadata.
    const place=()=>{
      const at=pending
      pending=undefined
      if(at!=null&&at<player.duration)player.currentTime=at
      follow(player.currentTime)
    }
    player.addEventListener('loadedmetadata',place)
    const quality=$('.film-quality')
    if(quality){
      const picks=all('[data-quality]')
      function choose(pick){
        const mode=pick.dataset.quality
        const src=$('[data-download="'+mode+'"]').href
        if(player.src===src)return
        // A selected chapter can precede the first media request. Keep it
        // across source changes and resume only if the film was running.
        const resume=!player.paused&&!player.ended
        pending=pending??(player.ended?0:player.currentTime)
        for(const el of picks)el.setAttribute('aria-pressed',String(el===pick))
        const url=new URL(location.href)
        if(mode==='4k')url.searchParams.set('quality',mode)
        else url.searchParams.delete('quality')
        history.replaceState(history.state,'',url)
        player.src=src
        button.hidden=resume
        if(resume)play()
        else status.textContent=pending?'从第 '+Number(pending.toFixed(2))+' 秒继续。点击播放后加载。':'已切换画质。点击播放后加载。'
      }
      quality.hidden=false
      for(const pick of picks)pick.addEventListener('click',()=>choose(pick))
      if(new URL(location.href).searchParams.get('quality')==='4k')choose(picks[1])
    }
    const seek=()=>{
      const mark=/^#t=(\d+(?:\.\d+)?)$/.exec(location.hash)
      if(!mark){pending=undefined;return}
      pending=Number(mark[1])
      follow(pending)
      if(player.readyState>=1)place()
      else status.textContent='从第 '+pending+' 秒开始。点击播放后加载。'
    }
    if(index){
      follow(0)
      index.hidden=false
      player.addEventListener('timeupdate',()=>follow(pending??player.currentTime))
      index.addEventListener('click',e=>{
        if(e.target.closest('[data-takeoff]'))player.pause()
        const jump=e.target.closest('button[data-jump]')
        if(!jump)return
        history.replaceState(history.state,'','#t='+jump.dataset.jump)
        seek()
        if(player.getBoundingClientRect().bottom<100)player.scrollIntoView({block:'start'})
        play()
      })
    }
    seek()
    window.addEventListener('hashchange',seek)
    if(player.error)failed()
    player.addEventListener('error',failed)
    player.addEventListener('play',()=>{
      button.hidden=true
      status.textContent='正在从 GitHub Releases 加载影片…'
    })
    player.addEventListener('waiting',()=>{if(!player.paused)status.textContent='正在缓冲实飞记录…'})
    player.addEventListener('pause',()=>{if(!player.ended&&!player.error)status.textContent='已暂停。按空格键继续。'})
    player.addEventListener('playing',()=>{status.textContent='正在播放实飞记录。'})
    player.addEventListener('ended',()=>{button.hidden=false;status.textContent='本段播放结束，可重新播放。'})
  }
})()
