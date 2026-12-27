import { rangeBearing, offsetPoint } from './geodesy.js'

const facilities=Object.freeze({
  center:'指挥中心', ecu:'开采控制单元', basic:'初级加工厂',
  advanced:'高级加工厂', tech:'高精制造厂', storage:'仓储设施',
  pad:'轨道发射台', mine:'采掘场',
})

export function siteLabel(site){
  const part=facilities[site.kind] || '地面设施'
  if (site.mine) return '独立矿点 · '+part+' '+site.mine
  if (!site.pin) return part
  return (site.estate ? '园区 '+site.estate+' · ' : '')+part+' #'+site.pin
}
export function siteCode(site){
  if (site?.mine) return 'm'+site.mine
  if (site?.pin) return 'p'+(site.estate||0)+'/'+site.pin
  return ''
}
export function directory(chart){
  return chart.buildings?.filter(a=>a.mine||a.pin) || []
}
export function atBuilding(chart,mark){
  if(mark) return chart.buildings?.find(a=>a.at[0]===mark[0]&&a.at[1]===mark[1])
}
export function nearbyBuilding(chart,state){
  if(!state || !['air','ground'].includes(state.phase) || state.auto ||
    Math.abs(state.groundSpeed ?? state.speed)>4 || Math.abs(state.vs)>4 || state.height>14500 ||
    !chart.buildings?.length) return
  let length=190, best
  for(const site of chart.buildings) {
    const d=Math.hypot(rangeBearing(state.at,site.at,chart.radius).range,state.height-site.h)
    if (d<length){
      length=d
      best=site
    }
  }
  return best
}

// At close scale the outline is the actual 22 by 17 metre platform,
// with the same north-up equipment arrangement as the 3D model.
export function plotRoof(g,proj,site,radius) {
  const p=proj.place(site.at)
  if(!p||proj.metres>1.44)return
  const [x,y]=p
  const e=proj.place(offsetPoint(site.at,10,0,radius))
  const s=proj.place(offsetPoint(site.at,0,-10,radius))
  if(!e||!s)return
  g.save()
  g.transform((e[0]-x)/10,(e[1]-y)/10,(s[0]-x)/10,(s[1]-y)/10,x,y)
  function rect(x,y,w,h,color) {
    g.fillStyle=color
    g.fillRect(x-w/2,y-h/2,w,h)
  }
  function disk(x,y,r,color){
    g.fillStyle=color
    g.beginPath()
    g.arc(x,y,r,0,Math.PI*2)
    g.fill()
  }
  const pale='#cbd7d4',iron='#374753',gold='#e8ae4a',oxide='#c6582d',black='#10202e'
  rect(1,1,23,18,'rgba(0,0,0,.59)')
  rect(0,0,22.2,17,gold)
  rect(0,0,21.66,16.5,iron)
  for (const x of [-10,10]) for(const y of [-7.27,7.27])disk(x,y,.43,pale)
  if(site.kind==='pad'){
    disk(0,0,6.45,pale)
    disk(0,0,5.45,iron)
    disk(0,0,2.1,oxide)
    for(const x of [-7.76,7.76]) rect(x,-2.66,2.3,2.4,gold)
  }else if(site.kind==='center'){
    rect(-.8,-1.3,13,8,pale)
    disk(-.8,-.7,4.21,black)
    disk(-.8,-.7,3.92,pale)
    rect(-.8,-.7,7.1,1.08,gold)
    disk(8,-3.1,1.5,pale)
  }else if(site.kind==='mine'||site.kind==='ecu'){
    rect(-4.65,-.36,6.88,8.03,oxide)
    rect(-4.65,-.36,5.1,6,pale)
    rect(5.4,-1.24,6.83,7.29,pale)
    rect(0,5.7,17.2,1.3,black)
    for(let i=0;i<7;i++)rect(-7+i*2.34,5.7,1.46,.95,i%3?iron:gold)
  }else if(site.kind==='storage'){
    rect(0,-3.88,17.8,5.76,pale)
    for(let j=0;j<4;j++)rect(-6.7+j*4.48,3,4.1,5.8,j%2?oxide:'#5496b6')
    rect(0,1.47,19.68,1.38,gold)
  }else{
    rect(0,-1.18,14,8.5,pale)
    rect(0,5.62,16,1.8,black)
    for(const x of [-8.31,8.31])for(const y of [-2.08,1.96])disk(x,y,1.3,oxide)
    const n=site.kind==='tech'?3:site.kind==='advanced'?2:1
    for(let i=0;i<n;i++)disk((i-(n-1)/2)*4.19,-1.81,1.84,black)
  }
  g.restore()
}
