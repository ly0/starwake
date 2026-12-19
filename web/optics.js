import * as T from 'three'
import { orbitalDepth } from './depthrange.js'
import { diaphragm, opticalScatter, measureSource } from './diaphragm.js'

// Resolve the scene in linear light. Use successively wider footprints to
// scatter light off the bright sky, port windows and engine cores. The HUD
// is composed afterwards, so small ranges and labels stay razor sharp.
export function optics(renderer,world) {
  const depth = orbitalDepth(renderer,world)
  let target
  const screen = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const aperture = diaphragm()
  const uniforms = {
    ...aperture.uniforms,
    field: { value: null },
    smoothEdges: { value: false },
    unit: { value: new T.Vector2() },
  }
  const shader = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      ${measureSource}
      varying vec2 fieldUV;
      void main(){transmitted=maskLight(); fieldUV=uv; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
      uniform sampler2D field;
      uniform bool smoothEdges;
      uniform vec2 unit;
      ${opticalScatter}
      varying vec2 fieldUV;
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
      void main(){
        vec3 base=textureLod(field,fieldUV,0.).rgb;
        if(smoothEdges)base=resolveEdge(base);
        vec3 near=halo(2.);
        vec3 far=halo(5.);
        vec3 scatter=near*.35+far*.65;
        vec3 c=base*.95+scatter*.12+scatter*scatter*.32;
        c+=veil(fieldUV);
        c=mix(vec3(dot(c,vec3(.255,.664,.081))),c,.93);
        c*=vec3(1.,.985,.985);
        // Gentle highlight rolloff, keep dark-side windows visible.
        c=max(c,vec3(.0001));
        vec3 signal=pow(c,vec3(.488));
        signal*=mix(vec3(.92,.98,1.06),vec3(1.035,1.,.982),smoothstep(.09,.66,signal));
        vec3 knee=max(vec3(0.),signal-.84);
        signal=signal-knee+knee/(1.+4.*knee);
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        gl_FragColor=vec4(signal+.011*(grain-.5),1.);
      }`,
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), shader)
  quad.frustumCulled = false
  screen.add(quad)
  function resize(enabled) {
    if (!enabled) {
      target?.dispose()
      target = null
      uniforms.field.value = null
      return
    }
    const width = renderer.domElement.width,
      height = renderer.domElement.height
    // Avoid multiplying the colour and depth buffers on a 4K display.
    const samples = width * height <= 3932160 && renderer.capabilities.maxSamples >= 4 ? 4 : 0
    uniforms.smoothEdges.value = !samples
    if (!target || target.samples !== samples) {
      target?.dispose()
      target = new T.WebGLRenderTarget(width, height, {
        samples,
        generateMipmaps: true,
        colorSpace: T.SRGBColorSpace,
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
    aperture.prepare(scene, cam, source, target)
    if (target) {
      target.resolveDepthBuffer = !!glass
      renderer.setRenderTarget(target)
    }
    const floating = target?.depthTexture?.type === T.FloatType
    const reversed = depth.draw(scene,cam,floating && !glass)
    if (world === scene && renderer.domElement?.dataset) {
      const value = reversed ? 'reverse32' : 'linear'
      if (renderer.domElement.dataset.depth !== value) renderer.domElement.dataset.depth = value
    }
    if (target) {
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
      const submitted = renderer.compileAsync(object, cam, scene)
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
  return { resize, draw, prepare, sampling, precise:() => target?.depthTexture?.type === T.FloatType }
}
