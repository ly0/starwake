"""Starwake operation briefings. All solid ships come from the local flight meshes.
Run Blender -b -t 4 --factory-startup -P tools/ship/sortie_gallery.py -- web/media/operations 1 2 ...
SW_GALLERY_SCALE and SW_GALLERY_SAMPLES are optional production settings.
"""
from pathlib import Path
from math import pi,cos,sin,tau
import struct, sys, random, os
import bpy, numpy as np
from mathutils import Vector as V, Euler

root=Path(__file__).resolve().parents[2]
params=sys.argv[sys.argv.index('--')+1:]
folder=Path(params[0]).resolve()
folder.mkdir(exist_ok=True,parents=True)
scale=int(os.getenv('SW_GALLERY_SCALE','100'))
samples=int(os.getenv('SW_GALLERY_SAMPLES','18'))
# hull, second hull, angle of attack, bank, pitch, key temperature, environment
shots=[
 None,
 (8,9,-.54,-.63,.16,0,'flight'),(68,52,.29,.53,.13,1,'cross'),(112,28,-.69,-.45,-.18,2,'post'),
 (24,28,.43,.88,.33,3,'cross'),(116,20,-.69,.32,.24,4,'swarm'),(168,112,.27,-.51,-.17,5,'post'),
 (208,8,.52,-.62,.17,3,'flight'),(209,40,-.32,.66,-.08,5,'cross'),(72,20,-.56,-.75,-.30,4,'post'),
 (114,53,.51,.2,.22,0,'post'),(169,64,-.62,.5,.12,1,'cross'),
 (64,42,-.47,-.44,.14,3,'flight'),(156,72,.32,.57,-.24,2,'beam'),(75,40,.38,-.64,.18,0,'post'),
 (140,208,-.46,.75,-.09,5,'flight'),(136,39,.44,-.48,.16,2,'rock'),(138,41,-.39,.37,.21,4,'rock'),
 (69,8,-.51,.71,-.32,1,'cross'),(157,72,.51,-.74,.13,3,'beam'),(73,56,-.48,-.44,.27,5,'post'),
 (170,112,.39,.55,.10,2,'post'),(191,112,-.40,.51,.14,1,'swarm'),(160,72,.56,.63,.13,0,'beacon'),
 (137,55,-.53,.34,.09,5,'rock'),(60,68,.54,-.55,.31,4,'beacon'),(208,25,-.44,-.31,.15,3,'flight'),
]
pairs=[
 ((.019,.117,.222),(.14,.62,1.),(1.,.48,.19)),
 ((.117,.031,.024),(1.,.21,.032),(.21,.65,1.)),
 ((.18,.087,.038),(1.,.47,.095),(.10,.69,1.)),
 ((.025,.133,.134),(.074,.87,.85),(1.,.49,.22)),
 ((.075,.056,.195),(.43,.24,1.),(1.,.53,.21)),
 ((.036,.074,.130),(.345,.61,1.),(1.,.26,.034)),
]
def attach(owner,ob):
    owner.collection.objects.link(ob)
    return ob
def newmat(name):
    a=bpy.data.materials.new(name)
    a.use_nodes=True
    return a,a.node_tree.nodes,a.node_tree.links
def emitter(name,col,t):
    a,n,l=newmat(name)
    b=n.get('Principled BSDF').inputs
    b['Base Color'].default_value=(*col,1)
    b['Emission Color'].default_value=(*col,1)
    b['Emission Strength'].default_value=t
    return a
def scaled(v,t):return tuple(c*t for c in v)
def surface(lit):
    a,n,l=newmat('Recessed lights' if lit else 'Ceramic plating')
    p=n.get('Principled BSDF').inputs
    col=n.new('ShaderNodeVertexColor');col.layer_name='Dyed alloy'
    l.new(col.outputs['Color'],p['Base Color'])
    p['Roughness'].default_value=.345
    p['Metallic'].default_value=.52
    normals=n.new('ShaderNodeAttribute');normals.attribute_name='Forged normals'
    direction=n.new('ShaderNodeVectorTransform')
    direction.convert_from='OBJECT';direction.convert_to='WORLD';direction.vector_type='NORMAL'
    l.new(normals.outputs['Vector'],direction.inputs['Vector'])
    l.new(direction.outputs['Vector'],p['Normal'])
    if lit:
        l.new(col.outputs['Color'],p['Emission Color'])
        p['Emission Strength'].default_value=7.2
    else:
        tex=n.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value=76
        bump=n.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.18
        bump.inputs['Distance'].default_value=.008
        l.new(tex.outputs['Fac'],bump.inputs['Height'])
        l.new(direction.outputs['Vector'],bump.inputs['Normal'])
        l.new(bump.outputs['Normal'],p['Normal'])
    return a
def fleet(h):
    if h in library:return library[h]
    index=h+(15 if h>=200 else 14)
    pieces=[]
    src=(root/'web/media/hulls'/f'{index}.bin').read_bytes()
    magic,k,n,i,m,j=struct.unpack_from('<4s5I',src)
    assert magic==b'SWF1' and k==n
    off=24+(k+3)//4*4
    for glow,(vertices,indices) in enumerate(((n,i),(m,j))):
        vals=np.frombuffer(src,dtype=[('point','<i2',(3,)),('normal','i1',(3,)),('tint','u1',(3,))],offset=off,count=vertices)
        off+=vertices*12
        tris=np.frombuffer(src,dtype='<i4',offset=off,count=indices)
        off+=indices*4
        if not vertices:continue
        mesh=bpy.data.meshes.new('Flight model '+str(h))
        points=vals['point'][:,[0,2,1]].astype(np.float32)
        points[:,1]*=-1
        if not glow:
            extent=points[:,0].ptp() if hasattr(points[:,0],'ptp') else np.ptp(points[:,0])
            mid=(points.max(axis=0)+points.min(axis=0))*.5
        points=(points-mid)/extent
        mesh.vertices.add(vertices);mesh.vertices.foreach_set('co',points.ravel())
        mesh.loops.add(indices);mesh.loops.foreach_set('vertex_index',tris)
        mesh.polygons.add(indices//3)
        mesh.polygons.foreach_set('loop_start',np.arange(0,indices,3,dtype=np.int32))
        mesh.update(calc_edges=True)
        normals=vals['normal'][:,[0,2,1]].astype(np.float32)/127
        normals[:,1]*=-1
        mesh.attributes.new('Forged normals','FLOAT_VECTOR','POINT').data.foreach_set('vector',normals.ravel())
        colors=mesh.color_attributes.new(name='Dyed alloy',type='FLOAT_COLOR',domain='POINT')
        c=np.ones((vertices,4),dtype=np.float32)
        c[:,:3]=(vals['tint'].astype(np.float32)/255)**2.18
        colors.data.foreach_set('color',c.ravel())
        mesh.validate(clean_customdata=False)
        mesh.materials.append(metal[glow])
        pieces.append(mesh)
    assert off==len(src)
    library[h]=pieces
    return pieces
def vessel(h,pos,span,turn):
    for mesh in fleet(h):
        o=attach(scene,bpy.data.objects.new('Hull '+str(h),mesh))
        o.location=pos;o.scale=(span,)*3;o.rotation_euler=turn
    return o
def stitch(name,points,mat,rad):
    c=bpy.data.curves.new(name,'CURVE')
    c.dimensions='3D';c.bevel_depth=rad;c.bevel_resolution=2;c.resolution_u=2
    line=c.splines.new('POLY');line.points.add(len(points)-1)
    for p,a in zip(line.points,points):
        p.co=(*a,1)
    c.materials.append(mat)
    return attach(scene,bpy.data.objects.new(name,c))
def lamp(name,pt,c,energy,size,aim=V((0,0,0))):
    key=bpy.data.lights.new(name,'AREA')
    o=attach(scene,bpy.data.objects.new(name,key))
    o.location=pt
    o.rotation_euler=(aim-V(pt)).to_track_quat('-Z','Y').to_euler()
    key.energy=energy;key.color=c;key.shape='DISK';key.size=size
    return o
def ramp(n,l,socket,keys):
    r=n.new('ShaderNodeValToRGB')
    l.new(socket,r.inputs[0])
    stops=r.color_ramp.elements
    stops.remove(stops[1])
    for j,(k,v)in enumerate(keys):
        e=stops[0] if j==0 else stops.new(k)
        e.position=k;e.color=(*v,1)
    return r.outputs[0]
def noise(n,l,pos,scale,detail,rough,distort):
    tex=n.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value=scale;tex.inputs['Detail'].default_value=detail
    tex.inputs['Roughness'].default_value=rough;tex.inputs['Distortion'].default_value=distort
    if pos:l.new(pos,tex.inputs[0])
    return tex
def smooth():
    o=bpy.context.object
    o.data.polygons.foreach_set('use_smooth',np.ones(len(o.data.polygons),dtype=np.bool_))
    return o
def sky(dust,flare):
    a,n,l=newmat('Interstellar filaments')
    pos=n.new('ShaderNodeTexCoord').outputs['Generated']
    drift=n.new('ShaderNodeVectorMath');drift.operation='ADD'
    l.new(pos,drift.inputs[0]);drift.inputs[1].default_value=tuple(rng.uniform(-30,30)for _ in range(3))
    tex=noise(n,l,drift.outputs[0],rng.uniform(3.3,5.5),12,.65,rng.uniform(.32,1.08))
    fog=ramp(n,l,tex.outputs[0],[(.2,(.0002,.0003,.001)),(.41,(.003,.008,.018)),(.52,scaled(dust,.17)),(.57,scaled(dust,.6)),(.62,scaled(flare,.36)),(.8,(1.3,1.2,1.1))])
    node=n.new('ShaderNodeEmission');l.new(fog,node.inputs['Color'])
    l.new(node.outputs[0],n.get('Material Output').inputs[0])
    bpy.ops.mesh.primitive_plane_add(size=2,location=(0,119,0),rotation=(pi/2,0,rng.uniform(-.08,.08)))
    ob=bpy.context.object;ob.scale=(87,57,1)
    ob.data.materials.append(a)
    ob.rotation_euler.rotate_axis('Z',rng.uniform(-.2,.2))
    ob.visible_diffuse=False;ob.visible_glossy=False;ob.visible_shadow=False
    verts=[];tri=[]
    for j in range(1800):
        x,z=rng.uniform(-51,51),rng.uniform(-24,24)
        y=rng.uniform(88,110)
        r=.014+rng.random()**11*.051
        t=len(verts)
        verts.extend([(x-r,y,z),(x,y,z-r),(x+r,y,z),(x,y,z+r)])
        tri.extend([(t,t+1,t+2),(t,t+2,t+3)])
    points=bpy.data.meshes.new('Perseids')
    points.from_pydata(verts,[],tri)
    points.materials.append(emitter('Starlight',(.56,.75,.99),3.5))
    o=attach(scene,bpy.data.objects.new('Perseids',points));o.visible_diffuse=False
def planet(center,radius,dust,flare):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=224,ring_count=144,radius=radius,location=center)
    o=smooth();o.rotation_euler=(rng.uniform(.15,1.5),rng.uniform(-.6,.65),rng.uniform(-.3,.8))
    a,n,l=newmat('Cloud field')
    p=n.get('Principled BSDF').inputs
    uv=n.new('ShaderNodeTexCoord').outputs['Generated']
    map=n.new('ShaderNodeVectorMath');map.operation='MULTIPLY';map.inputs[1].default_value=(2.7,2.1,12.)
    l.new(uv,map.inputs[0])
    atm=noise(n,l,map.outputs[0],3.5,11,.64,.61)
    c=ramp(n,l,atm.outputs[0],[(.2,(.02,.04,.08)),(.45,dust),(.55,scaled(dust,1.9)),(.7,(.88,.76,.59))])
    l.new(c,p['Base Color'])
    edge=n.new('ShaderNodeLayerWeight').outputs['Facing']
    edge2=ramp(n,l,edge,[(0.,(.002,.003,.014)),(.39,scaled(dust,.17)),(.78,scaled(flare,.18)),(.972,scaled(flare,1.03)),(1.,scaled(flare,3.6))])
    l.new(edge2,p['Emission Color']);p['Emission Strength'].default_value=1
    o.data.materials.append(a)
    lamp('Limb light',V(center)+V((19,-8,21)),(1,.74,.52),8304,17,V(center))
def rocks(material,n=56):
    for k in range(n):
        f=rng.random()
        y=rng.uniform(2,14)
        x=rng.choice((-1,1))*(5+f*8)
        r=rng.uniform(.08,1.7)*(.35+f)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=1,location=(x,y,rng.uniform(-6,6)))
        s=bpy.context.object
        s.scale=(r,r*rng.uniform(.46,1),r*rng.uniform(.72,1.22))
        for v in s.data.vertices:
            v.co*=1+rng.uniform(-.105,.096)+.13*sin(3*v.co.z+4*v.co.x)
        s.data.materials.append(material)
def aperture(x,kind,mat):
    anchor=V((x,8,.0))
    steel=emitter('Array cladding',(.08,.14,.18),.12)
    mark=emitter('Arrestor bands',(.96,.32,.074),2.8)
    for r in ((4.,4.12,4.35) if kind=='post' else (2.,2.35,3.9,4.)):
        track=[anchor+V((cos(t)*r,sin(t)*.82,sin(t)*r)) for t in np.linspace(0,tau,163)]
        stitch('Scan torus',track,mat,.022 if r==4 else .009)
    for k in range(24):
        a=k*tau/24
        def at(a,r,h):
            return anchor+V((cos(a)*r,sin(a)*.82+h,sin(a)*r))
        for h in (-.1,.29):
            stitch('Flange',[at(a+t,4.072,h)for t in np.linspace(.012,.249,12)],steel,.086)
        stitch('Lattice brace',[at(a,3.99,-.1),at(a+.207,4.1,.33)],steel,.065)
        stitch('Array seam',[at(a+.019,4.065,-.23),at(a+.048,4.065,-.23)],mark,.019)
    for k in range(8):
        a=k*tau/8
        dirs=V((cos(a),sin(a)*.24,sin(a)))
        stitch('Telescopic receiver',[anchor+dirs*3.86,anchor+dirs*(4.62+k%3*.24)],mat,.035)
def composite():
    tree=bpy.data.node_groups.new('Stellar optics','CompositorNodeTree')
    scene.compositing_node_group=tree
    tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    n=tree.nodes;l=tree.links
    source=n.new('CompositorNodeRLayers')
    glare=n.new('CompositorNodeGlare')
    glare.inputs['Type'].default_value='Fog Glow'
    glare.inputs['Quality'].default_value='High'
    for k,v in [('Threshold',1.12),('Strength',1.05),('Size',.36)]:
        if k in glare.inputs:glare.inputs[k].default_value=v
    l.new(source.outputs['Image'],glare.inputs['Image'])
    l.new(glare.outputs[0],n.new('NodeGroupOutput').inputs[0])
def render(i):
    global scene,library,metal,rng
    library={}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.edit.use_global_undo=False
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=samples;scene.cycles.use_denoising=True;scene.cycles.max_bounces=3
    scene.cycles.use_adaptive_sampling=True
    scene.render.resolution_x=1200;scene.render.resolution_y=552
    scene.render.resolution_percentage=scale
    scene.render.image_settings.file_format='WEBP';scene.render.image_settings.quality=93
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.world=bpy.data.worlds.new('Sky scatter')
    scene.world.color=(.098,.137,.208)
    rng=random.Random(29144+i*281)
    main,wing,yaw,bank,pitch,tone,kind=shots[i]
    dust,flare,warm=pairs[tone]
    metal=[surface(False),surface(True)]
    cam=bpy.data.cameras.new('Vista')
    cam.lens=47
    scene.camera=attach(scene,bpy.data.objects.new('Bridge',cam))
    scene.camera.location=(0,-20,0)
    scene.camera.rotation_euler=(pi/2,0,0)
    sky(dust,flare)
    side=1 if i%3==1 else -1
    if i%4==0:
        planet((side*13.,39,-15.),12.+i%5,dust,flare)
    elif i%5==0:
        planet((-10.,42.,25.),26.,dust,flare)
    else:
        planet((side*(17+i%4),38,16-i%3*5),18+i%6,dust,flare)
    heat=emitter('Salt plasma',warm,12)
    beam=emitter('Doppler line',flare,8)
    light=emitter('Receiver',flare,1.7)
    if kind=='rock':rocks(emitter('Basalt',(.116,.095,.082),.018))
    if kind in ('beacon','post'):aperture(side*6.1,kind,light)
    # Shoot from both sides of the convoy. Engines and weapons remain in
    # the ship's own coordinates, including the reverse-angle photographs.
    if i in (2,4,6,8,9,11,14,17,19,21):
        yaw=pi-yaw
    rot=Euler((bank,-pitch,yaw))
    pos=V((1.31 if i in [1,3,13,23] else .86,.02,.32))
    span=9.75 if kind in ('swarm','post','rock','beacon') else 10.23
    target=vessel(main,pos,span,rot)
    # An escort passes between the primary hull and the planetary limb.
    for n in range((9 if kind=='swarm' else 3)):
        v=V(((-5.3 if n%2==0 else 6.2)+rng.uniform(-.62,.72),rng.uniform(3,12), (1 if not n%3 else -1)*(1.63+rng.random()*1.83)))
        small=rot.copy();small.z+=rng.uniform(-.19,.34);small.y+=rng.uniform(-.14,.24)
        ln=rng.uniform(1.23,2.7)
        escort=vessel(wing,v,ln,small)
        for channel in (-1,1):
            aft=v+small.to_matrix()@V((-ln*.43,channel*.029,0))
            end=aft+small.to_matrix()@V((-rng.uniform(1.25,3.48),0,0))
            stitch('Thruster',[aft,end],beam,.005)
    # Blue-white wash at each drive bank is a point emitter, only visible
    # on the side of the hull that faces the camera.
    stern=pos+rot.to_matrix()@V((-.49*span,0,0))
    if sin(yaw)>0:lamp('Drive reflection',stern+rot.to_matrix()@V((-1.05,.1,.21)),(.09,.55,1.),155,1.03,stern)
    if kind in ('cross','beam','swarm','post','flight'):
        for j in range(7 if kind=='flight' else 12):
            x=rng.uniform(-8.3,8.3)
            a=V((x,rng.uniform(-2.3,8.8),rng.choice([-1,1])*rng.uniform(1.14,3.6)))
            b=a+V((rng.uniform(.36,2.5),rng.uniform(-.8,.69),-.42 if i%2 else .31))
            stitch('Tracer',[a,b],heat if j%3 else beam,.0048 if j%3 else .007)
    if kind=='beam':
        bow=pos+rot.to_matrix()@V((.48*span,0,0))
        end=pos+rot.to_matrix()@V((1.14*span,0,0))
        stitch('Lance',[bow,end],beam,.066)
        lamp('Condenser',bow+V((.34,-.44,.24)),flare,446,.4,bow)
    lamp('Polar crown',(-4,3,6),flare,3610,3.0)
    lamp('Reflected star',(2,-6,6),(1.,.772,.61),645,4.6)
    lamp('Glancing heat',(6,.14,-2.8),warm,830,2.6)
    lamp('Surface bounce',(-5,-6,-1.75),(.24,.46,.81),295,5.)
    composite()
    scene.render.filepath=str(folder/f'{i:02}.webp')
    bpy.ops.render.render(write_still=True)
    print('GALLERY',i,main,kind,scene.render.filepath,flush=True)
for key in ([int(v)for v in params[1:]] or list(range(1,len(shots)))):
    render(key)

