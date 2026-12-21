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
      vec2 focus;
      out vec4 result;
      float sampleAt(vec3 p,float d,float collapse,float edge){
        float scale=(worldR+375.)/length(vec3(p.x,worldR,p.z));
        vec3 ground=vec3(p.x*scale,worldR*(scale-1.),p.z*scale);
        vec3 base=vec3(focus.x,worldR,focus.y);
        vec3 anchor=base*(worldR/length(base))-vec3(0.,worldR,0.);
        vec2 phase=vec2(starTime*1.43,starTime);
        vec2 at=swellPhase((stoneAxes*anchor).xz+vec2(873.,-553.))+phase;
        vec2 old=swellPhase((formerAxes*anchor).xz+vec2(-3264.,1056.))+phase;
        return gridSwell(ground,1./d,collapse,at,old,focus,edge);
      }
      float sampleAt(vec3 p,float d,float collapse){return sampleAt(p,d,collapse,0.);}
      void main(){
        int i=gl_VertexID%8192,caseId=gl_VertexID/8192;
        float d=exp2(1.+float((i>>2)&3));
        vec3 delta=d*vec3(float(i&1),0.,float((i>>1)&1));
        vec3 p=2.*d*vec3(float((i*73)%3001-1500),0.,float((i*941)%3001-1500))+delta;
        worldR=(i&16)==0 ? 504000. : 13704000.;
        starTime=float(i%217)*.375;
        formerWeight=float((i>>5)%5)*.25;
        stoneAxes=mat3(1.);
        formerAxes=mat3(.8,0.,.6,0.,1.,0.,-.6,0.,.8);
        // Measure the inner part of each band, a variety of slopes
        // across the two envelopes, then the quiet water beyond them.
        float theta=float(i%31)*.194;
        float radius=caseId==0 ? 40.*d : caseId==1 ? float((i*521)%700) : 720.;
        focus=p.xz-radius*vec2(cos(theta),sin(theta));
        if(caseId==3){
          // An inserted diagonal crossing is a chord on each mesh, even
          // though the two edges it follows have different orientations.
          d=(i&4)==0?4.:8.;
          vec3 diagonal=vec3(.5*d,0.,.5*d);
          vec3 opposite=vec3(.5*d,0.,-.5*d);
          p=floor(p/(2.*d))*(2.*d)+vec3(d,0.,0.);
          focus=p.xz-float((i*199)%590)*vec2(cos(theta),sin(theta));
          float kept=sampleAt(p,4.,1.,1.)-sampleAt(p,8.,0.);
          p+=diagonal;
          float a=.5*(sampleAt(p-diagonal,d,0.)+sampleAt(p+diagonal,d,0.));
          float b=.5*(sampleAt(p-opposite,2.*d,0.)+sampleAt(p+opposite,2.*d,0.));
          result=vec4(sampleAt(p,d,0.,2.)-a,sampleAt(p,d,1.,2.)-b,
               sampleAt(p,d,.375,2.)-mix(a,b,.375),kept);
          gl_Position=vec4(0.,0.,0.,1.);
          return;
        }
        float fine=sampleAt(p,d,0.);
        float coarse=.5*(sampleAt(p-delta,d*2.,0.)+sampleAt(p+delta,d*2.,0.));
        float joined=sampleAt(p,d,1.);
        // Even/even vertices are the exact same physical post on both
        // grids. Rolling the clipmap must not lift an aligned vertex.
        float pin=(i&3)==0 && d<8. ? joined-fine : 0.;
        result=vec4(fine,joined-coarse,sampleAt(p,d,.375)-mix(fine,coarse,.375),pin);
        gl_Position=vec4(0.,0.,0.,1.);
      }`,
    )
    attach(gl.FRAGMENT_SHADER, 'out vec4 color;void main(){color=vec4(0.);}')
    gl.transformFeedbackVaryings(program, ['result'], gl.INTERLEAVED_ATTRIBS)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    const count = 4 * 8192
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
      mid = 0,
      pin = 0,
      diagonal = 0,
      far = 0
    const crest = [0, 0, 0, 0]
    for (let i = 0; i < count; i++) {
      const band = (i >> 2) & 3
      if (i < 8192) crest[band] = Math.max(crest[band], Math.abs(data[i * 4]))
      if (i >= 24576) diagonal = Math.max(diagonal, Math.abs(data[i * 4]))
      else if (i >= 16384) far = Math.max(far, Math.abs(data[i * 4]))
      pin = Math.max(pin, Math.abs(data[i * 4 + 3]))
      edge = Math.max(edge, Math.abs(data[i * 4 + 1]))
      mid = Math.max(mid, Math.abs(data[i * 4 + 2]))
    }
    return { count, crest, edge, mid, pin, diagonal, far }
  } finally {
    gl.deleteBuffer(buffer)
    gl.deleteProgram(program)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
