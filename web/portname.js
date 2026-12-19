// Physical illuminated signs are part of the light batch. The first
// strip is white so the other lamps can share the material unchanged.
import { CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three'

function legend(title) {
  if (/医研|疗养|医疗/.test(title)) return ['医疗港', 'MEDICAL', '#98e8da']
  if (/岚港|商贸|交易|商港|贸易/.test(title)) return ['商贸港', 'EXCHANGE', '#99def8']
  if (/生态|环农|温室/.test(title)) return ['生态港', 'BOTANY', '#9bf0be']
  if (/能源|电场/.test(title)) return ['集能站', 'SOLAR', '#ffd788']
  if (/精炼|冶炼|矿物|冰采|冰库|船坞/.test(title)) return ['作业港', 'INDUSTRY', '#ffb969']
  if (/要塞|哨港/.test(title)) return ['警戒区', 'SECURITY', '#ffa77b']
  if (/学宫|光学|测绘|观测/.test(title)) return ['研究站', 'RESEARCH', '#bed2ff']
  return ['接驳港', 'TRANSIT', '#97dafa']
}
function print(ctx, title) {
  const [kind, letters, tint] = legend(title)
  const W = 1344,
    H = 192
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.translate(64, 0)
  const line = (pairs, color, w) => {
    ctx.beginPath()
    for (const [x, y] of pairs) ctx.lineTo(x, y)
    ctx.lineWidth = w
    ctx.strokeStyle = color
    ctx.stroke()
  }
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#264353')
  bg.addColorStop(0.65, '#0d202c')
  bg.addColorStop(1, '#163041')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 1280, H)
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, 12, H)
  ctx.fillRect(24, 0, 8, H)
  if (letters === 'MEDICAL') {
    line(
      [
        [62, 99],
        [98, 99],
        [117, 53],
        [141, 146],
        [160, 92],
        [201, 92],
      ],
      tint,
      11,
    )
    line(
      [
        [73, 71],
        [124, 19],
        [187, 68],
      ],
      '#fad49c',
      8,
    )
    line(
      [
        [84, 126],
        [125, 171],
        [191, 121],
      ],
      '#fad49c',
      8,
    )
  } else {
    line(
      [
        [75, 145],
        [120, 35],
        [153, 106],
        [113, 106],
      ],
      tint,
      15,
    )
    line(
      [
        [173, 44],
        [153, 44],
        [190, 135],
        [117, 135],
      ],
      '#fff4d8',
      8,
    )
  }
  const font = ' "PingFang SC","Microsoft Yahei",sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#edfafb'
  ctx.font = '600 93px' + font
  ctx.fillText(title, 239, 101, 661)
  ctx.fillStyle = tint
  ctx.fillRect(936, 32, 4, 128)
  ctx.font = '600 52px' + font
  ctx.fillText(kind, 975, 72)
  ctx.font = '600 27px monospace'
  ctx.fillText(letters, 978, 127)
  for (let i = 0; i < 2; i++)
    line(
      [
        [1182 + i * 37, 59],
        [1211 + i * 37, 96],
        [1182 + i * 37, 133],
      ],
      i ? tint : '#56808f',
      12,
    )
  ctx.fillStyle = '#03122026'
  for (let k = 3; k < H; k += 4) ctx.fillRect(0, k, 1280, 1)
  ctx.restore()
}

export function markPort(group, lights, boards, name) {
  if (!boards.length || typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 1344
  const extra = boards.some(b => b[3])
  canvas.height = extra ? 960 : 192
  const ctx = canvas.getContext('2d', { alpha: false })
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const { geometry, material } = lights
  const uv = new Float32Array(geometry.attributes.position.count * 2)
  for (const [i, left, right,panel] of boards) {
    const [x,y,w,h]=fields[panel]
    const a=(x+1+(w-2)*left)/canvas.width
    const b=(x+1+(w-2)*right)/canvas.width
    const v=1-(y+h-3)/canvas.height
    const u=1-(y+3)/canvas.height
    uv.set([a,v,b,v,b,u,a,u], 2*i)
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  material.map = map
  material.addEventListener('dispose', () => map.dispose())
  // Some scene caches are keyed only by design. Repainting the existing
  // texture keeps names local to the address while retaining the casting.
  group.userData.postName = (name) => {
    const value = name?.split(' · ').at(-1)?.trim() || '轨道接驳站'
    if (map.name === value) return
    if (extra) directions(ctx,value)
    print(ctx, value)
    map.name = value
    map.needsUpdate = true
  }
  group.userData.postName(name)
}

// One strip of white runs the full height of the atlas, including the
// texel at (0,0). The flight lights use it too. No sprite faces the viewer.
const fields=[
 [64,0,1280,192],
 [72,208,283,477],[368,208,283,477],[664,208,283,477],[960,208,373,477],
 [72,700,491,249],[573,700,426,249],[1013,700,320,249]
]
function directions(c,title) {
  const [kind,code,accent]=legend(title)
  const chinese=' "PingFang SC","Microsoft YaHei",sans-serif'
  c.fillStyle='#fff'
  c.fillRect(0,0,c.canvas.width,c.canvas.height)
  c.fillStyle='#0c1c2a'
  c.fillRect(64,190,1280,770)
  for(let k=1;k<fields.length;k++){
    const [x,y,w,h]=fields[k]
    c.save()
    c.translate(x,y)
    c.beginPath()
    c.rect(0,0,w,h)
    c.clip()
    const ink=['',accent,'#ffd69a','#98cdfb','#afe9ef','#8adaa8','#ffc381','#b8e8ff'][k]
    const night=['','#1a637d','#944328','#283987','#2b6777','#136265','#b94727','#16436b'][k]
    const bg=c.createLinearGradient(0,0,w,h)
    bg.addColorStop(0,night)
    bg.addColorStop(.27,'#172638')
    bg.addColorStop(.59,'#112335')
    bg.addColorStop(1,night)
    c.fillStyle=bg
    c.fillRect(0,0,w,h)
    const font=(label,x,y,f,colour='#eeffff',width=w-42)=>{
      c.fillStyle=colour
      c.font='700 '+f+'px'+chinese
      c.textBaseline='middle'
      c.fillText(label,x,y,width)
    }
    const stroke=(points,tint,width)=>{
      c.beginPath()
      c.strokeStyle=tint
      c.lineWidth=width
      for(const [u,v] of points)c.lineTo(u,v)
      c.stroke()
    }
    stroke([[8,0],[8,h]],ink,11)
    stroke([[w-4,0],[w-4,h]],ink,6)
    if(k<=4){
      const r=w*.32,cx=.5*w,cy=178
      font(k===2?'SHUTTLE':k===3?'ORBITAL':code,27,37,32,ink)
      c.strokeStyle=ink
      for(let j=0;j<3;j++){
        c.lineWidth=j?3:9
        c.beginPath()
        c.arc(cx,cy,r+j*9,.63+j,-1.62+2*Math.PI+j)
        c.stroke()
      }
      if(k===1&&code==='MEDICAL'){
        stroke([[29,181],[84,181],[118,122],[155,241],[181,168],[197,182],[w-24,182]],ink,16)
      }else if(k===3){
        for(let j=0;j<3;j++)stroke([[77,211-42*j],[143,247-42*j],[208,211-42*j]],j?ink:'#fff',21)
      }else if(k===4){
        stroke([[cx-76,234],[cx-31,124],[cx+51,226],[cx+95,134],[cx+16,184],[cx-82,181]],ink,17)
      }else{
        stroke([[76,224],[138,99],[203,214],[104,211],[76,224]],ink,14)
        stroke([[104,181],[224,137]],'#fff',9)
      }
      font([null,kind,'接驳','轨道','中转区'][k],27,346,92,'#fff')
      font(['',code,'TRANSIT','LANE','TRANSFER'][k],28,424,39,ink)
    }else{
      const line=k===5?'接驳港':k===6?'货运':'出口'
      font(line,27,89,105)
      font(k===5?'SHUTTLES':k===6?'CARGO':'EXIT',27,198,46,ink,w*.66)
      for(let j=0;j<2;j++)stroke([[w-87+j*29,172],[w-63+j*29,199],[w-87+j*29,226]],ink,13)
    }
    c.fillStyle=ink
    for(let i=0;i<21;i++)c.fillRect(22+12*i,h-11,i%3?7:3,6)
    c.fillStyle='#02162233'
    for(let i=0;i<h;i+=4)c.fillRect(0,i,w,1)
    c.restore()
  }
}
