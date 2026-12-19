"""Bake two physical occlusion distances onto each rigid quad corner.
Launched headlessly by build.mjs. Only the disposable factory scene is used.
"""
import bpy
import json
import numpy as np
import os
import sys
import time

HERE = sys.argv[sys.argv.index('--')+1]
with open(os.path.join(HERE, 'jobs.json'),encoding='utf-8') as source:
    JOBS = json.load(source)
CHANNELS = (14., 96.)
SAMPLES = 96
UNIT = 10.  # ten metres per scene unit during ray tracing


def surfaces(data, label):
    mesh = bpy.data.meshes.new(label)
    n = len(data)
    if n%4 or not np.isfinite(data).all():
        raise ValueError(label)
    mesh.vertices.add(n)
    mesh.vertices.foreach_set('co', data.reshape(-1))
    mesh.loops.add(n)
    mesh.loops.foreach_set('vertex_index', np.arange(n,dtype=np.int32))
    mesh.polygons.add(n//4)
    mesh.polygons.foreach_set('loop_start', np.arange(0,n,4,dtype=np.int32))
    mesh.update(calc_edges=True)
    assert tuple(mesh.polygons[-1].vertices)==tuple(range(n-4,n))
    return mesh


def shader():
    mat = bpy.data.materials.new('Sky visibility at two radii')
    if mat.node_tree is None:
        mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    channels = tree.nodes.new('ShaderNodeCombineXYZ')
    for i,r in enumerate(CHANNELS):
        n = tree.nodes.new('ShaderNodeAmbientOcclusion')
        n.samples = SAMPLES
        n.inputs['Distance'].default_value = r/UNIT
        tree.links.new(n.outputs['AO'], channels.inputs[i])
    emit = tree.nodes.new('ShaderNodeEmission')
    tree.links.new(channels.outputs[0],emit.inputs['Color'])
    out = tree.nodes.new('ShaderNodeOutputMaterial')
    tree.links.new(emit.outputs[0],out.inputs['Surface'])
    return mat


def bake(job):
    start = time.perf_counter()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    name = job['name']
    pts = np.fromfile(os.path.join(HERE,name+'.f32'),dtype='<f4').reshape((-1,3))
    assert len(pts)==job['vertices']
    mesh = surfaces(pts*np.float32(job['scale']/UNIT),name)
    obj = bpy.data.objects.new(name,mesh)
    scene = bpy.context.scene
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    mesh.materials.append(shader())
    sky = mesh.color_attributes.new(name='Sky',type='FLOAT_COLOR',domain='CORNER')
    mesh.color_attributes.active_color = sky
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 1
    scene.cycles.seed = 0
    scene.render.bake.target = 'VERTEX_COLORS'
    scene.world = bpy.data.worlds.new('Sky')
    result = bpy.ops.object.bake(type='EMIT')
    if 'FINISHED' not in result:
        raise RuntimeError(str(result))
    values = np.empty((len(pts),4),dtype=np.float32)
    sky.data.foreach_get('color',values.reshape(-1))
    ambient = values[:,:2]
    if not np.isfinite(ambient).all() or ambient.min() < -1e-5 or ambient.max() > 1.001:
        raise ValueError('Invalid visibility for '+name)
    # Preserve the nested cones after finite ray sampling.
    ambient[:,1] = np.minimum(ambient[:,0],ambient[:,1])
    np.rint(ambient*255.).astype('u1').tofile(os.path.join(HERE,name+'.rays'))
    print('Cycles',name,len(pts),'mean',ambient.mean(axis=0).round(4),
          'elapsed',round(time.perf_counter()-start,2),flush=True)


for entry in JOBS:
    bake(entry)

