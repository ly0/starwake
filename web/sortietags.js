// Identity is supplied by the simulation. No parsing translated names.
export function operationModel(e) {
  const k=e?.variant||0
  if(e?.kind==='silo')return 9181
  if(e?.kind==='signalNode')return 9180
  if(e?.kind==='beacon') {
    if(k===9182 || k>=9101&&k<=9108 || k>9110&&k<=9136 || k>9140&&k<=9166) return k
  }
  if(e?.livery===72){
    if(e.kind==='trader'&&k===9109)return k
    if(e.kind==='raider'&&e.class===52)return 9170
  }
  return 0
}
export function labModel(e) {
  const k=e?.variant
  return ((e?.kind==='beacon' && (k===9410||k===9411)) ||
          (e?.kind==='archive' && k>=9412 && k<=9415)) ? k : 0
}
export function targetTag(e) {
  if(labModel(e))return e.kind==='beacon'?'实验设施':e.livery===2?'解封舱':'封存节点'
  const id=operationModel(e)
  if(id===9182)return '太空电梯轨道港'
  if(id===9181)return '轨道试剂仓'
  if(id===9180)return '星座指挥节点'
  if(id===9170)return '敌方供能节点'
  if(id>9140)return '轨道设施'
  if(id>9110)return '行动坐标'
  if(id===9109)return '分析信标'
  if(id>9105)return '储能回路'
  if(id>9102)return '转运箱'
  if(id)return '信号发射器'
  if(e?.livery===72 && e.kind==='trader')return '友方舰船'
  if(e?.livery===72 && ['warden','raider'].includes(e.kind))return '敌方舰船'
  return ''
}
