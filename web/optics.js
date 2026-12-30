import * as T from 'three'
import { gasField } from './astralfog.js'
import { fireGlass, lensFront, lightPyramid, radianceFormat } from './flareglass.js'
import { incidentLight, expandingFront } from './battlelight.js'
import { orbitalMist, suspendedDust } from './orbitdust.js'
import { orbitalDepth } from './depthrange.js'
import { diaphragm, opticalScatter, measureSource } from './diaphragm.js'

// Resolve the scene in linear light. Use successively wider footprints to
// scatter light off the bright sky, port windows and engine cores. The HUD
// is composed afterwards, so small ranges and labels stay razor sharp.
// Only a scene which supplies a ray filter compiles the extra lens.
// Ordinary cockpit and orbital rendering incur no disk integration.
export function optics(renderer, world, warp = null) {
  const depth = orbitalDepth(renderer,world)
  const wide = radianceFormat(renderer)
  const bloom = lightPyramid()
  const mist = orbitalMist(renderer)
  let target
  const screen = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const aperture = diaphragm()
  const uniforms = {
    ...warp?.uniforms,
    ...aperture.uniforms,
    ...mist.uniforms,
    field: { value: null },
    glare: { value: null },
    action: { value: 0 },
    sphere: { value: new T.Vector4() },
    lens: { value: new T.Vector4() },
    limits: { value: new T.Vector3() },
    strength: { value: 0 },
    shellGrain: { value: gasField() },
    shellAxes: { value: new T.Matrix3() },
    shellSeed: { value: 0 },
    surfaceZ: { value: null },
    filmPlane: { value: new T.Vector2() },
    smoothEdges: { value: false },
    unit: { value: new T.Vector2() },
  }
  const shader = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      ${measureSource}
      varying vec2 unbent;
      void main(){transmitted=maskLight(); unbent=uv; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
      uniform sampler2D field;
      uniform bool smoothEdges;
      uniform vec2 unit;
      ${opticalScatter}
      ${fireGlass}
      ${lensFront}
      ${suspendedDust}
      ${warp?.fragment || ''}
      vec2 fieldUV;
      varying vec2 unbent;
      vec3 halo(float level){
        vec2 k=unit*exp2(level)*.6;
        return .25*(textureLod(field,fieldUV+k,level).rgb
          +textureLod(field,fieldUV-k,level).rgb
          +textureLod(field,fieldUV+vec2(-k.x,k.y),level).rgb
          +textureLod(field,fieldUV+vec2(k.x,-k.y),level).rgb);
      }
      // Directional edge reconstruction on large single-sample targets.
      // Keep tiny emissive windows, fine panel lines and the HUD intact.
      float tone(vec2 uv) {
        return sqrt(dot(textureLod(field,uv,0.).rgb,vec3(.24,.65,.11)));
      }
      vec3 resolveEdge(vec3 base) {
        vec2 h=unit*.5;
        float tl=tone(fieldUV+vec2(-h.x,h.y)),tr=tone(fieldUV+h);
        float bl=tone(fieldUV-h), br=tone(fieldUV+vec2(h.x,-h.y));
        float lo=min(min(tl,tr),min(bl,br)),hi=max(max(tl,tr),max(bl,br));
        float contrast=hi-lo;
        if(contrast<max(.033,.105*hi))return base;
        vec2 dir=vec2(tl+tr-bl-br,tl+bl-tr-br);
        float span=length(dir);
        if(span<.048)return base;
        vec2 along=unit*dir*(.84/span);
        vec3 smoothed=.5*(textureLod(field,fieldUV-along,0.).rgb+
                          textureLod(field,fieldUV+along,0.).rgb);
        float edge=smoothstep(.045,.21,contrast)*smoothstep(.05,.45,span);
        return mix(base,smoothed,.58*edge);
      }
      // Circle of confusion in image-height units. Gather in linear
      // light and reject nearer silhouettes before averaging distant
      // highlights. The plate at exact focus remains the resolved pixel.
      uniform vec2 filmPlane;
      vec3 focusPlate(vec3 base){
        float z=sceneRange(fieldUV);
        float defocus=1.-filmPlane.x/z;
        float radius=min(5.,filmPlane.y/unit.y*min(1.4,abs(defocus)));
        if(radius<.47)return base;
        vec3 total=base*.74;
        float weight=.74;
        float level=clamp(log2(radius)-.97,0.,1.32);
        vec2 direction=vec2(.75,.66144);
        for(int i=0;i<11;i++){
          vec2 p=fieldUV+unit*direction*(radius*sqrt((float(i)+.52)/11.));
          float other=sceneRange(p);
          // Mask the focussed plane at both occlusion boundaries.
          float alt=1.-filmPlane.x/other;
          float k=smoothstep(.015,.22,abs(alt));
          k*=1.-smoothstep(.19,.63,abs(alt-defocus));
          vec3 tap=textureLod(field,p,level).rgb;
          k*=1.+min(.58,dot(tap,vec3(.13,.29,.05)));
          total+=tap*k;
          weight+=k;
          direction=mat2(-.73737,.67549,-.67549,-.73737)*direction;
        }
        float bright=max(base.r,max(base.g,base.b));
        float keep=.51*smoothstep(.74,2.1,bright);
        return mix(base,total/weight,smoothstep(.47,1.34,radius)*(1.-keep));
      }
      void main(){
        vec3 ejecta;
        fieldUV=transmit(unbent,ejecta);
        ${warp ? 'vec4 warped; fieldUV=bendRay(fieldUV,warped);' : ''}
        vec3 base=textureLod(field,fieldUV,0.).rgb;
        if(smoothEdges)base=resolveEdge(base);
        if(filmPlane.y>0.)base=focusPlate(base);
        base=throughDust(base,fieldUV);
        vec3 near=halo(2.);
        vec3 far=halo(5.);
        vec3 scatter=near*.35+far*.65;
        if (action>0.) {
          // A single bad half-float texel must never black out an
          // entire mip footprint in the resolve.
          if (any(isnan(base)) || any(isinf(base))) base=vec3(0.);
          if (any(isnan(scatter)) || any(isinf(scatter))) scatter=vec3(0.);
          base=clamp(base,0.,32.);
          scatter=clamp(scatter,0.,8.);
        }
        vec3 c=base*.95+scatter*.12+scatter*scatter*.32;
        vec3 sun=veil(fieldUV);
        c+=sun;
        c=mix(vec3(dot(c,vec3(.255,.664,.081))),c,.93);
        c*=vec3(1.,.985,.985);
        // Gentle highlight rolloff, keep dark-side windows visible.
        c=max(c,vec3(.0001));
        vec3 signal=pow(c,vec3(.488));
        signal*=mix(vec3(.92,.98,1.06),vec3(1.035,1.,.982),smoothstep(.09,.66,signal));
        vec3 knee=max(vec3(0.),signal-.84);
        signal=signal-knee+knee/(1.+4.*knee);
        if(action>0.) {
          vec3 lit=base*.957+scatter*.046+sun*1.38+diffuseLight(fieldUV)+ejecta;
          ${warp ? 'lit=lit*warped.a+warped.rgb;' : ''}
          signal=mix(signal,develop(lit,fieldUV),action);
        }
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        gl_FragColor=vec4(signal+.011*(grain-.5),1.);
      }`,
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), shader)
  quad.frustumCulled = false
  screen.add(quad)
  function resize(enabled, hdr = target?.texture.type === T.HalfFloatType) {
    if (!enabled) {
      target?.dispose()
      target = null
      uniforms.field.value = uniforms.glare.value = uniforms.surfaceZ.value = null
      bloom.clear()
      mist.clear()
      return
    }
    const width = renderer.domElement.width,
      height = renderer.domElement.height
    // Avoid multiplying the colour and depth buffers on a 4K display.
    const samples = width * height <= 3932160 && renderer.capabilities.maxSamples >= 4 ? 4 : 0
    uniforms.smoothEdges.value = !samples
    const type = hdr && wide(samples,width,height) ? T.HalfFloatType : T.UnsignedByteType
    if (!target || target.samples !== samples || target.texture.type !== type) {
      target?.dispose()
      target = new T.WebGLRenderTarget(width, height, {
        samples,
        generateMipmaps: true,
        type,
        colorSpace: type === T.HalfFloatType ? T.LinearSRGBColorSpace : T.SRGBColorSpace,
        minFilter: T.LinearMipmapLinearFilter,
        depthBuffer: true,
        resolveDepthBuffer: false,
        depthTexture: new T.DepthTexture(width, height, depth.supports(samples) ? T.FloatType : T.UnsignedIntType),
      })
    } else target.setSize(width, height)
    uniforms.field.value = target.texture
    uniforms.unit.value.set(1 / width, 1 / height)
  }
  function draw(scene, cam, source = null, glass = null) {
    const power=target ? incidentLight(scene) : 0
    if (target) {
      const hdr=target.texture.type === T.HalfFloatType
      if (hdr && !power || !hdr && power>.38 && wide(target.samples,target.width,target.height)) resize(true,!hdr)
    }
    uniforms.action.value=power
    const front = power > 0 && !glass && cam.isPerspectiveCamera && expandingFront(scene)
    uniforms.strength.value = front ? front.strength : 0
    uniforms.shellSeed.value = front ? front.seed : 0
    if (front) uniforms.shellAxes.value.copy(front.axes)
    const gas = !!target && scene === world && mist.active() && cam.isPerspectiveCamera
    uniforms.hasDust.value = false
    const useDepth = !!front || gas || warp?.active() || uniforms.filmPlane.value.y > 0
    uniforms.surfaceZ.value = useDepth ? target.depthTexture : null
    aperture.prepare(scene, cam, source, target)
    if (target) {
      target.resolveDepthBuffer = !!glass || useDepth
      renderer.setRenderTarget(target)
    }
    const floating = target?.depthTexture?.type === T.FloatType
    const reversed = depth.draw(scene,cam,floating && !glass)
    if (world === scene && renderer.domElement?.dataset) {
      const value = reversed ? 'reverse32' : 'linear'
      if (renderer.domElement.dataset.depth !== value) renderer.domElement.dataset.depth = value
    }
    if (target) {
      if (useDepth) {
        const m = cam.projectionMatrix.elements
        if (front) uniforms.sphere.value.copy(front.sphere)
        uniforms.lens.value.set(m[0],m[5],m[8],m[9])
        uniforms.limits.value.set(cam.near,cam.far,Number(reversed))
      }
      if (gas) mist.render(scene, cam, target, camera)
      uniforms.glare.value = power ? bloom.render(renderer,camera,target) : null
      renderer.setRenderTarget(null)
      renderer.render(screen, camera)
    }
    glass?.draw(renderer, cam, target)
  }
  // Three r187 checks completion in compileAsync, but leaves diagnostics
  // and uniform/attribute reflection for the first draw. A site behind the
  // camera can remain undrawn until the pilot turns. Finish just these
  // programs, preserving diagnostics. Never query a released program or
  // wait on a program belonging to a later asset delivery.
  function compiled(object) {
    const programs = new Set()
    object.traverse(({ material }) => {
      if (!material || !renderer.properties?.has?.(material)) return
      const program = renderer.properties.get(material)?.currentProgram
      if (program) programs.add(program)
    })
    return () => {
      for (const program of programs) {
        if (program.program && program.isReady?.()) program.getUniforms?.()
      }
    }
  }
  // Submit the real incoming meshes before their first visible frame.
  // Compile against the same colour space as draw(), then put the
  // previous framebuffer back before any other camera is rendered.
  function prepare(object, scene, cam) {
    if (!renderer.extensions.has('KHR_parallel_shader_compile')) return
    const previous = renderer.getRenderTarget()
    try {
      if (target !== previous) renderer.setRenderTarget(target ?? null)
      const submitted = depth.compile(object, scene, cam, target?.depthTexture?.type === T.FloatType)
      return submitted.then(compiled(object)).catch((error) => {
        // Ordinary drawing remains available when parallel compilation fails.
        console.warn('并行准备材质失败', error.message)
      })
    } finally {
      if (renderer.getRenderTarget() !== previous) renderer.setRenderTarget(previous)
    }
  }
  const sampling = () =>
    target
      ? target.samples
        ? 'MSAA ×' + target.samples
        : '边缘抗锯齿'
      : renderer.getContext().getContextAttributes()?.antialias
        ? '画布抗锯齿'
        : '直接渲染'
  return {
    dust: mist.configure,
    focus: (distance, aperture = 0) => uniforms.filmPlane.value.set(distance, aperture),
    resize, draw, prepare, sampling,
    precise: () => target?.depthTexture?.type === T.FloatType,
  }
}
