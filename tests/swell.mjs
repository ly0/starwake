// Measure the production vertex displacement directly, before projection,
// fog, tone mapping or rasterization can hide a small crack in the water.
export async function measureSwell() {
  const { swellVertex } = await import('./underfoot.js')
  const gl = document.createElement('canvas').getContext('webgl2')
  const program = gl.createProgram()
  const buffer = gl.createBuffer()
  function attach(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  try {
    attach(
      gl.VERTEX_SHADER,
      `
      float worldR,starTime,formerWeight;
      mat3 stoneAxes,formerAxes;
      ${swellVertex}
      out vec4 result;
      float sampleAt(vec3 p,float d,float collapse){
        float scale=(worldR+375.)/length(vec3(p.x,worldR,p.z));
        vec3 ground=vec3(p.x*scale,worldR*(scale-1.),p.z*scale);
        vec3 at=stoneAxes*p+vec3(873.,0.,-553.);
        vec3 old=formerAxes*p+vec3(-3264.,0.,1056.);
        return gridSwell(ground,1./d,collapse,at,old);
      }
      void main(){
        int i=gl_VertexID;
        float d=exp2(1.+float((i>>2)&3));
        vec3 delta=d*vec3(float(i&1),0.,float((i>>1)&1));
        vec3 p=2.*d*vec3(float((i*73)%3001-1500),0.,float((i*941)%3001-1500))+delta;
        worldR=(i&16)==0 ? 504000. : 13704000.;
        starTime=float(i%217)*.375;
        formerWeight=float((i>>5)%5)*.25;
        stoneAxes=mat3(1.);
        formerAxes=mat3(.8,0.,.6,0.,1.,0.,-.6,0.,.8);
        float fine=sampleAt(p,d,0.);
        float coarse=.5*(sampleAt(p-delta,d*2.,0.)+sampleAt(p+delta,d*2.,0.));
        float joined=sampleAt(p,d,1.);
        result=vec4(fine,joined-coarse,sampleAt(p,d,.375)-mix(fine,coarse,.375),coarse);
        gl_Position=vec4(0.,0.,0.,1.);
      }`,
    )
    attach(gl.FRAGMENT_SHADER, 'out vec4 color;void main(){color=vec4(0.);}')
    gl.transformFeedbackVaryings(program, ['result'], gl.INTERLEAVED_ATTRIBS)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    const count = 8192
    const data = new Float32Array(count * 4)
    gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, buffer)
    gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, data.byteLength, gl.STREAM_READ)
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffer)
    gl.enable(gl.RASTERIZER_DISCARD)
    gl.beginTransformFeedback(gl.POINTS)
    gl.drawArrays(gl.POINTS, 0, count)
    gl.endTransformFeedback()
    gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, data)
    if (gl.getError() !== gl.NO_ERROR) throw Error('Swell readback failed')
    let edge = 0,
      mid = 0
    const crest = [0, 0, 0, 0]
    for (let i = 0; i < count; i++) {
      const band = (i >> 2) & 3
      crest[band] = Math.max(crest[band], Math.abs(data[i * 4]))
      edge = Math.max(edge, Math.abs(data[i * 4 + 1]))
      mid = Math.max(mid, Math.abs(data[i * 4 + 2]))
    }
    return { count, crest, edge, mid }
  } finally {
    gl.deleteBuffer(buffer)
    gl.deleteProgram(program)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
