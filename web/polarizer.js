export function hasWaterFilm(chart) {
  return !chart.broken && (chart.terrain === 0 || chart.terrain === 7)
}

// Relative reflected radiance behind an exposure-compensated polarizer.
// Both backends use the same power ratios, for air over water (n = 4/3).
// The film's up axis is projected onto each viewing ray's transverse
// plane. On a sloping wave this can differ from the local p axis.
export function waterAnalyzer(wgsl) {
  const signature = wgsl
    ? 'fn polarized(eye:vec3f, facet:vec3f, axis:vec3f, setting:f32)->f32'
    : 'float polarized(vec3 eye, vec3 facet, vec3 axis, float setting)'
  const real = wgsl ? 'let' : 'float'
  return `${signature} {
    ${real} mu=clamp(dot(eye,facet),0.,1.);
    ${real} cosT=sqrt(.4375+.5625*mu*mu);
    ${real} rs=(.75*mu-cosT)/(.75*mu+cosT);
    ${real} rp=(mu-.75*cosT)/(mu+.75*cosT);
    ${real} contrast=(rs*rs-rp*rp)/(rs*rs+rp*rp);
    ${real} vertical=dot(axis,eye);
    ${real} aligned=dot(axis,facet)-vertical*mu;
    ${real} norm2=max(0.,(1.-vertical*vertical)*(1.-mu*mu));
    ${real} twice=clamp(2.*aligned*aligned/max(1e-6,norm2)-1.,-1.,1.);
    return 1.-.96*setting*contrast*twice*smoothstep(1e-6,1e-4,norm2);
  }`
}
