// A published guide never probes a visitor's loopback address. A user can
// explicitly follow a local link after starting a server on their machine.
(() => {
  const script=document.currentScript
  const root=new URL('./',script.src)
  const localHelp=new URL('read/welcome/',root)
  const confirmed=new WeakSet()
  document.addEventListener('click',event=>{
    const anchor=event.target.closest?.('a[href]')
    if(!anchor || confirmed.has(anchor) || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return
    const u=new URL(anchor.href,location.href)
    if(!['127.0.0.1','localhost'].includes(u.hostname)||u.protocol!=='http:'||!['8793','8787','8791'].includes(u.port))return
    event.preventDefault()
    const drill=u.port==='8793',legacy=u.port==='8791'
    const dialog=document.createElement('dialog')
    dialog.lang='zh-CN'
    dialog.setAttribute('aria-label','本机服务')
    dialog.style.cssText='margin:auto;max-width:min(460px,88vw);max-height:90dvh;box-sizing:border-box;color:#f2f9ff;background:#0b1825;border:1px solid #456679;border-radius:12px;padding:26px;box-shadow:0 0 0 100vmax #010813bb;line-height:1.75;font:15px/1.75 system-ui,sans-serif;text-align:left;z-index:99999'
    const title=document.createElement('strong')
    title.style.cssText='display:block;font:600 21px/1.4 system-ui;color:#f3f9ff'
    title.textContent=drill?'在本机进入演习':legacy?'打开专用试玩服':'在本机进入驾驶舱'
    const copy=document.createElement('p')
    copy.style.cssText='margin:14px 0;color:#c6d5e3;line-height:1.8;font-size:14px'
    copy.textContent=legacy?'这个入口来自历史试玩环境，需要本机已运行 8791 端口的专用服务。新玩家可从启动指南进入游戏或临时演习。':
      '这个地址指向你自己的电脑。'+(drill?'演习使用临时舰队，结束后不保留进度。':'正式航程会保存进度，也有损失舰船的风险。')+'若还没有启动服务，请先看启动指南。'
    const label=document.createElement('div')
    label.textContent=u.origin
    label.style.cssText='color:#6ddfe4;font:14px/2.2 monospace'
    const bar=document.createElement('div')
    bar.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:14px;margin-top:15px'
    const hide=()=>dialog.close()
    for(const [i,caption] of ['返回','启动指南','已启动，继续 ↗'].entries()){
      const el=document.createElement(i?'a':'button')
      el.textContent=caption
      el.style.cssText='display:inline-flex;align-items:center;width:auto;min-height:36px;padding:0 5px;border:0;line-height:1.35;font:500 14px system-ui;cursor:pointer;color:#d6f5ff;background:none;box-shadow:none;white-space:nowrap;text-decoration:none'
      if(i===2)el.style.cssText+=';padding:8px 12px;background:#7de9ed;color:#03151c;border-radius:5px;margin-inline-start:auto'
      if(i){
        el.href=i===1?localHelp.href:u.href
        if(i===2){confirmed.add(el);el.target='_blank';el.rel='noopener noreferrer'}
      }
      el.addEventListener('click',hide)
      bar.append(el)
    }
    dialog.append(title,copy,label,bar)
    dialog.addEventListener('close',()=>{dialog.remove();anchor.focus({preventScroll:true})},{once:true})
    document.body.append(dialog)
    dialog.showModal()
  },true)
})()
