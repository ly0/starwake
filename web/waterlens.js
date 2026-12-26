// Project the virtual image of the marine bed and its attached colonies
// together, without moving any world-space contact or shadow. For a plane
// interface, apparent/real depth is tan(transmitted) / tan(incident).
// Solve for the incident angle at each vertex. The water shader traces
// only the remaining displacement from waves in this same space.
export function apparentShelf(s, shared) {
  if (!shared?.shelfView) return
  s.uniforms.shelfView = shared.shelfView
  s.vertexShader =
    'uniform vec3 shelfView;\n' +
    s.vertexShader.replace(
      '#include <project_vertex>',
      `
  #include <project_vertex>
  if(shelfView.z>0.){
     vec3 eyeOffset=mvPosition.xyz*mat3(viewMatrix);
     vec2 foot=eyeOffset.xz+cameraPosition.xz;
     float depth=-(shelfView.x+eyeOffset.y+dot(foot,foot)*shelfView.y);
     if(depth>0. && dot(eyeOffset,eyeOffset)<883600.){
       float r2=dot(eyeOffset.xz,eyeOffset.xz);
       float height=max(.1,shelfView.x);
       float k=.61;
       for(int j=0;j<3;j++){
         float y=height+k*depth;
         k=clamp(.75*y*inversesqrt(y*y+.4375*r2),.26,.75);
       }
       float bend=(1.-k)*shelfView.z*(1.-smoothstep(440.,940.,length(eyeOffset)));
       mvPosition.xyz+=viewMatrix[1].xyz*depth*bend;
       gl_Position=projectionMatrix*mvPosition;
     }
  }
  `,
    )
}
