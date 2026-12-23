// Shared shallow-water response for the fallback film and the composited
// current. Both sample signals in their own renderer. With the same noise
// inputs both must give the same physical thickness, foam and coverage.
const inputs = ['depth', 'dist', 'seconds', 'travel', 'across', 'broad', 'bend', 'detail', 'holes', 'rock']
function make(wgsl) {
  const header = wgsl
    ? 'fn bankSkin(' + inputs.map((k) => k + ':f32').join(',') + ')->vec4f'
    : 'vec4 bankSkin(' + inputs.map((k) => 'float ' + k).join(',') + ')'
  const body = `{
     // Advect along the channel in travel time. Both frequencies have an
     // integer number of turns in eight seconds. Even the thinnest front
     // stays above 14 mm to avoid a reversed smoothstep at a wave trough.
     let q=travel-fract(seconds*.125)*8.;
     let pulse=sin(6.2831853*(q*.375+.083*across)+2.19*bend);
     let fray=sin(6.2831853*(q+across*.371)+3.7*detail);
     let height=mix(.112+.081*broad+.141*bend+.054*pulse+.023*fray,.062+.046*detail,rock);
     let weight=1.-smoothstep(350.,780.,dist);
     let layer=mix(1.,smoothstep(.014,height,depth),weight);
     let front=1.-smoothstep(.036,.147,abs(depth-height-.063));
     let band=weight*(1.-smoothstep(.27,1.82,depth));
     let breakup=1.-band*(.927-.78*holes)*(1.-.96*rock);
     return vec4f(layer,breakup,front*holes,band);
  }`
  return header + (wgsl ? body : body.replaceAll('let ', 'float ').replace('vec4f(', 'vec4('))
}

export const bankFilm = make(false)
export const bankLight = make(true)
