import * as T from 'three'

// A single set of printed equipment plates, applied in bind coordinates.
// Marking paint shares the finish, backlight and shadows of the part.
export function workStamps() {
  const paper = document.createElement('canvas')
  paper.width = 512
  paper.height = 1024
  const c = paper.getContext('2d')
  const keys = ['COM', 'AUX', 'NAV', 'PWR', 'SIG', 'SYS', 'RLY', 'TAC']
  c.textBaseline = 'middle'
  for (let k = 0; k < 16; k++) {
    const y = k * 64
    c.fillStyle = '#1e252c'
    c.fillRect(0, y + 1, 512, 62)
    c.fillStyle = k % 3 === 0 ? '#d99a43' : '#ccd5d0'
    c.fillRect(9, y + 7, 97, 50)
    c.fillRect(118, y + 7, 196, 3)
    c.fillRect(118, y + 54, 196, 3)
    c.font = 'bold 42px monospace'
    c.fillText(keys[k % 8], 121, y + 33)
    c.font = 'bold 26px monospace'
    c.fillText(' / ' + (152 + k * 7), 206, y + 33)
    for (let n = 0; n < 19; n++) c.fillRect(330 + n * 5, y + 9, 1 + ((n * 29 + k) % 3), 46)
    c.fillStyle = '#1c252e'
    c.font = 'bold 45px monospace'
    c.fillText(String(k + 1).padStart(2, '0'), 30, y + 34)
    c.fillStyle = '#dca041'
    for (let j = 0; j < 3; j++) {
      const x = 435 + j * 22
      c.beginPath()
      c.moveTo(x, y + 54)
      c.lineTo(x + 9, y + 54)
      c.lineTo(x + 25, y + 10)
      c.lineTo(x + 16, y + 10)
      c.fill()
    }
  }
  const map = new T.CanvasTexture(paper)
  map.name = 'Watch station markings'
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export const stampGLSL = `
uniform sampler2D markings;
vec3 enamel(vec3 patina,vec3 p,float role,float wear){
  vec2 st=vec2(-1.);
  if(role==5.&&p.z>-.01&&p.z<.1&&localNormal.z>.84){
    st=(p.xy-vec2(-.109,2.169))/vec2(.574,.092)+.5;
    if(p.y>.3&&p.y<1.942&&p.x<-.17){
      float row=mod(p.y-.101,.236);
      st=vec2((p.x+.315)/.177,(row-.056)/.031)+.5;
    }
  }else if(role==4.&&p.z< -1.022&&localNormal.z<-.84){
    st=(p.xy-vec2(.283,1.072))/vec2(-.364,.067)+.5;
  }else if(role==3.&&p.z>.201&&localNormal.z>.84){
    st=(p.xy-vec2(0.,.548))/vec2(.227,.042)+.5;
  }else if(role<2.5&&p.z>.132&&p.z<.154&&localNormal.z>.71){
    st=(p.xy-vec2(0.,(role<1.5?.551:1.02)+.271))/vec2(.109,.021)+.5;
  }
  if(min(st.x,st.y)<0.||max(st.x,st.y)>1.)return patina;
  vec2 uv=vec2(st.x,1.-(floor(variation*16.)+1.-st.y)/16.);
  vec4 ink=texture(markings,uv);
  float alpha=ink.a*(.68+.24*wear)*(1.-smoothstep(.15,.46,fwidth(st.y)));
  return mix(patina,ink.rgb,alpha);
}`
