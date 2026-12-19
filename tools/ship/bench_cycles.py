"""Shared turntable and tools for Starwake's Cycles machine portraits."""
import math as m
from pathlib import Path
import sys
import bpy
from mathutils import Vector

output = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.edit.use_global_undo = False
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 14
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 5
scene.render.resolution_percentage = 100
scene.render.resolution_x = scene.render.resolution_y = 384
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 94
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.world = bpy.data.worlds.new("Hangar")
scene.world.color = (.055, .08, .135)
scene.render.film_transparent = True

def mat(name, color, metal=.72, rough=.28, power=0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    socket = material.node_tree.nodes.get('Principled BSDF').inputs
    socket['Base Color'].default_value = (*color, 1.)
    socket['Metallic'].default_value = metal
    socket['Roughness'].default_value = rough
    if power:
        socket['Emission Color'].default_value = (*color, 1.)
        socket['Emission Strength'].default_value = power
    return material

carbon = mat('Black ceramic', (.034, .047, .068), .54)
steel = mat('Bead blasted steel', (.21,.27,.35))
silver = mat('Nickel', (.66,.74,.77),.86,.24)
brass = mat('Cupronickel', (.74,.34,.082))
orange = mat('Ochre', (.85,.22,.035), .43)
navy = mat('Midnight anodised', (.015,.12,.245))
green = mat('Oxide green', (.05,.42,.37))
white = mat('Porcelain', (.62,.65,.6),.26)
ice = mat('Cyan readout', (.025,.73,1.),.3,.14,4)
amber = mat('Amber indicator', (1.,.25,.035),.3,.14,4)
violet = mat('Pulse element', (.21,.1,1.),.24,.15,6)
Z=(0.,0.,0.)
X=(0.,m.pi/2,0.)
Y=(m.pi/2,0.,0.)
parts=[]

def build(color, bevel=0, smooth=False):
    obj = bpy.context.object
    obj.data.materials.append(color)
    if smooth:
        for face in obj.data.polygons:
            face.use_smooth = True
    if bevel:
        edge = obj.modifiers.new('Radiused edges','BEVEL')
        edge.width=bevel
        edge.segments=3
        edge.harden_normals=True
        normal = obj.modifiers.new('Panel normals','WEIGHTED_NORMAL')
        normal.keep_sharp=True
    parts.append(obj)
    return obj

def box(pos, dims, color, rot=Z, edge=.024):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos, rotation=rot)
    obj = bpy.context.object
    for vert in obj.data.vertices:
        for i, size in enumerate(dims):
            vert.co[i] *= size
    return build(color,min(edge,min(dims)*.25))

def rod(pos, radius, length, color, rot=Z, n=40):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=radius, depth=length, location=pos, rotation=rot)
    return build(color,min(.017,length/6,radius/5),n>10)

def rim(pos, radius, thickness, color, rot=Z):
    bpy.ops.mesh.primitive_torus_add(major_segments=64, minor_segments=10,major_radius=radius,minor_radius=thickness,location=pos,rotation=rot)
    return build(color,0,True)

def steps(n, start=0):
    for i in range(n):
        a=start+m.tau*i/n
        yield (a,m.cos(a),m.sin(a))

def strip(a, b, width, color):
    p,q = Vector(a),Vector(b)
    delta=q-p
    return box((p+q)*.5, (width,width,delta.length), color,delta.to_track_quat('Z','Y').to_euler())

def face(obj):
    obj.rotation_euler=(-obj.location).to_track_quat('-Z','Y').to_euler()

bpy.ops.object.camera_add()
cam=bpy.context.object
scene.camera=cam
cam.data.type='ORTHO'
for i,(pos,size,power,col) in enumerate([
    ((-2,-3,5),3,480,(1,.86,.73)),((1,3,2),2,580,(.48,.73,1)),
    ((4,-1,0),2,180,(.98,.73,.51)),((-4,-1,.4),2,230,(.85,.97,1)),
    ((1,0,-3),3,90,(.32,.51,.8))
]):
    bpy.ops.object.light_add(type="AREA", location=pos)
    light=bpy.context.object
    light.data.energy=power
    light.data.color=col
    light.data.shape='DISK'
    light.data.size=size
    face(light)

def render(slot, eye, scale):
    cam.location=eye
    face(cam)
    cam.data.ortho_scale=scale
    scene.render.filepath = str(output / f'{slot}.webp')
    bpy.ops.render.render(write_still=True)
    for part in parts:
        bpy.data.objects.remove(part,do_unlink=True)
    parts.clear()
