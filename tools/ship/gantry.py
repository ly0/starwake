"""Bake the sky terminal's contact shadows and machined edges in Blender 5.2.

blender --background --factory-startup --python tools/ship/gantry.py
To retain an editable full-scale assembly, append -- path/to/terminal.blend.
The shared frame (Node required on PATH) is in metres, X along the passage.
"""

import math
import struct
import subprocess
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


root = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.name = 'Meridian | orbital winch'

# Read the very same triangulation as the server collider. No loss from
# stringifying decimals and no scene-wide axis correction in the shader.
source = """
import { headhouseFrame, liftRadius } from './web/skyliftframe.js'
const { points, colors, finish, blocks } = headhouseFrame()
process.stdout.write([points.length/3, liftRadius].join(' ')+'\\n')
for(const [name,index] of blocks)process.stdout.write(index+' '+name+'\\n')
process.stdout.write('\\n')
for(const v of [points,colors,finish])process.stdout.write(Buffer.from(v.buffer))
"""
header, data = subprocess.check_output(
    ['node', '--input-type=module', '-e', source], cwd=root
).split(b'\n\n', 1)
spec, *batches = header.decode('ascii').splitlines()
count, scale = map(int, spec.split())
assert len(data) == count * 23 and count % 3 == 0
batches = [s.split(' ', 1) for s in batches]
batches.append([str(count // 3), 'End'])
coords = [tuple(k*scale for k in v) for v in struct.iter_unpack('<fff', data[:count*12])]
rgb = list(struct.iter_unpack('BBB', data[count*12:count*15]))
finish = list(struct.iter_unpack('<ff', data[count*15:]))
faces = [(i, i+1, i+2) for i in range(0, count, 3)]
tree = BVHTree.FromPolygons(coords, faces, all_triangles=True)
up = Vector((0, 1, 0))
samples = 24
rays = []
for i in range(samples):
    u = (i+.5) / samples
    a = i * 2.399963229728653
    rays.append(Vector((math.sqrt(u)*math.cos(a), math.sqrt(1-u), math.sqrt(u)*math.sin(a))))


def facet(ids):
    a, b, c = (Vector(coords[j]) for j in ids)
    n = (b-a).cross(c-a).normalized()
    assert n.length > .99
    return n, (a+b+c)/3


def mill_edges():
    # A triangle's bit i denotes the edge opposite its ith vertex. Omit
    # triangulation diagonals and nearly flat joins between drum courses.
    masks = [7] * len(faces)
    edges = {}
    for j, ids in enumerate(faces):
        n, _ = facet(ids)
        for k in range(3):
            a, b = [coords[ids[(k+d) % 3]] for d in (1, 2)]
            key = (finish[ids[0]], a, b)
            twin = edges.pop((key[0], b, a), None)
            if twin:
                ii, kk, old = twin
                if n.dot(old) > .961:
                    masks[j] &= ~(1 << k)
                    masks[ii] &= ~(1 << kk)
            else:
                edges[key] = j, k, n
    return masks


def bake():
    masks = mill_edges()
    cached = {}
    out = bytearray(struct.pack('<4sI', b'WIN1', count))
    for j, ids in enumerate(faces):
        n, mid = facet(ids)
        normal = tuple(round(v*4096) for v in n)
        rot = up.rotation_difference(n)
        for i in ids:
            key = coords[i], normal
            if key not in cached:
                p = Vector(coords[i])
                inset = mid-p
                origin = p + inset*min(.038, 6/max(.1, inset.length)) + n*1.8
                exposure = 0
                for ray in rays:
                    d = tree.ray_cast(origin, rot @ ray, 2330.)[3]
                    if d is not None:
                        exposure += 1 / (1+d/462)**1.26
                sky = max(0, 1-exposure/samples)
                cached[key] = min(255, round(255*(.167+.833*sky**1.57)))
            out.extend((cached[key], masks[j]))
    print('Winch shadows', count, len(cached), sum(i != 7 for i in masks), len(out))
    return out

stock = {}


def steel(tint, mode):
    key = tint, mode
    if key not in stock:
        c = tuple(pow(v/255., 2.2) for v in tint)+(1.,)
        mat = bpy.data.materials.new('Finish %d | %02x%02x%02x' % (mode, *tint))
        mat.use_nodes = True
        mat.diffuse_color = c
        node = mat.node_tree.nodes.get('Principled BSDF')
        node.inputs['Base Color'].default_value = c
        node.inputs['Metallic'].default_value = .31 if mode == 1 else .62
        node.inputs['Roughness'].default_value = .434
        if mode == 2:
            node.inputs['Emission Color'].default_value = c
            node.inputs['Emission Strength'].default_value = 3.25
        stock[key] = mat
    return stock[key]


def assemble():
    # Weld only within an individual casing, retaining thin clearance
    # gaps and allowing each bearing race to be selected in edit mode.
    for (start, name), (end, _) in zip(batches, batches[1:]):
        rows = faces[int(start):int(end)]
        verts, polys, slots, paint = {}, [], {}, []
        for face in rows:
            i = face[0]
            mat = steel(rgb[i], int(finish[i][0]))
            paint.append(slots.setdefault(mat, len(slots)))
            polys.append(tuple(verts.setdefault((coords[j], finish[j]), len(verts)) for j in face))
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([k[0] for k in verts], [], polys)
        for mat in slots:
            mesh.materials.append(mat)
        mesh.polygons.foreach_set('material_index', paint)
        mesh.update()
        part = bpy.data.objects.new(name, mesh)
        part.rotation_euler.x = math.pi/2
        scene.collection.objects.link(part)

    # Model and default camera are both in metres. Preserve the complete
    # silhouette, including the longest aerials, when opening the scene.
    eye = Vector((26110., -19670., 16090.))
    look = Vector((0., 0., 1760.))
    camera = bpy.data.cameras.new('Arrival from the transfer sphere')
    camera.lens = 35
    camera.clip_start = 3
    camera.clip_end = 150000
    ob = bpy.data.objects.new(camera.name, camera)
    scene.collection.objects.link(ob)
    scene.camera = ob
    ob.location = eye
    ob.rotation_euler = (look-eye).to_track_quat('-Z', 'Y').to_euler()
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            v = area.spaces.active
            v.clip_start = 1
            v.clip_end = 150000
            v.overlay.show_overlays = False
            v.shading.color_type = 'MATERIAL'
            v.shading.show_cavity = True
            v.region_3d.view_rotation = ob.rotation_euler.to_quaternion()
            v.region_3d.view_location = look
            v.region_3d.view_distance = 34210
    scene.world = bpy.data.worlds.new('Earthshine')
    scene.world.color = (.079, .11, .15)
    for name, color, power, x in (
            ('Primary', (1., .801, .586), 4.7, 1.13),
            ('Reflection', (.411, .638, 1.), 1.66, -2.154)):
        key = bpy.data.lights.new(name, type='SUN')
        key.color = color
        key.energy = power
        key.angle = .021
        light = bpy.data.objects.new(name, key)
        scene.collection.objects.link(light)
        light.rotation_euler = (x, .61, .227)


if __name__ == '__main__':
    (root / 'web/media/skyshade.bin').write_bytes(bake())
    if '--' in sys.argv:
        assemble()
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index('--')+1]).resolve()))
