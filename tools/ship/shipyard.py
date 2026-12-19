"""Evaluate a fleet scene and bake hard normals, paint, emissive lights and contact shadows."""
import math
import struct
from pathlib import Path

import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

from shipworks import AX,AZ,game,bvec,rgb,paint

def gallery(scene,length):
    target=V((-.1,0,.06))
    def put(obj,xyz):
        obj.location=bvec(xyz)
        obj.rotation_euler=(target-obj.location).to_track_quat("-Z","Y").to_euler()
        scene.collection.objects.link(obj)
    lens=bpy.data.cameras.new("Inspector")
    lens.lens=51
    scene.camera=bpy.data.objects.new("Orbital shipyard",lens)
    put(scene.camera,(13,5,9) if scene.name.endswith("Threshold") else (-10,7,12.6))
    for name,pos,power,tint,width in [
        ("Aureole",(1,7,-6),2350,(1,.78,.51),5.3),
        ("Nebula",(-5,3,4),519,(.48,.73,1),6),
        ("Port beam",(6,2,1),405,(.87,.95,1),3),
    ]:
        lamp=bpy.data.lights.new(name,"AREA");lamp.energy=power;lamp.size=width;lamp.color=tint
        put(bpy.data.objects.new(name,lamp),pos)
    scene.world=bpy.data.worlds.new("Midnight")
    scene.world.color=(.011,.016,.026)
    if scene.world.node_tree:
        background=scene.world.node_tree.nodes.get("Background")
        if background:
            background.inputs[0].default_value=(.013,.023,.043,1.)
            background.inputs[1].default_value=.35
    scene.unit_settings.system="METRIC"
    scene.render.engine="CYCLES";scene.cycles.samples=12
    scene.render.resolution_x,scene.render.resolution_y=1920,1080
    scene.render.resolution_percentage=100
    # Set lens and film shifts from perspective-projected vertices. Extents
    # of the long dorsal fins and the Warden's tall ring exceed its length.
    bpy.context.view_layer.update()
    inverse=scene.camera.matrix_world.inverted()
    u0,v0,u1,v1=math.inf,math.inf,-math.inf,-math.inf
    aft,fore=math.inf,-math.inf
    for obj in scene.objects:
        if obj.type!="MESH" or obj.hide_render:continue
        mat=inverse @ obj.matrix_world
        for vertex in obj.data.vertices:
            axis=(obj.matrix_world @ vertex.co).x
            aft,fore=min(aft,axis),max(fore,axis)
            x,y,z=mat @ vertex.co
            if z>=0:raise ValueError("Gallery camera behind geometry")
            u,v=x/-z,y/-z
            u0,u1=min(u,u0),max(u,u1)
            v0,v1=min(v,v0),max(v,v1)
    # Units are metadata only. Preserve the calibrated nozzle and
    # pivot frames, including antennae beyond the ten-unit design grid.
    if not fore>aft:raise ValueError("No measurable hull")
    scene.unit_settings.scale_length=length/(fore-aft)
    lens.sensor_fit="HORIZONTAL"
    scale=.862/max(u1-u0,(v1-v0)*scene.render.resolution_x/scene.render.resolution_y)
    lens.lens=lens.sensor_width*scale
    lens.shift_x=(u1+u0)*.5*scale
    lens.shift_y=(v1+v0)*.5*scale
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type!="VIEW_3D":continue
            view=area.spaces.active
            view.region_3d.view_distance=max(12.5,15.4*48/lens.lens)
            view.region_3d.view_location=target
            view.region_3d.view_rotation=scene.camera.rotation_euler.to_quaternion()
            view.overlay.show_overlays=False
            shade=view.shading
            shade.type="SOLID";shade.color_type="MATERIAL"
            shade.show_cavity=True;shade.cavity_type="BOTH";shade.background_type="VIEWPORT"
            shade.background_color=(.012,.017,.027)

def export(scene,path,emblem,low=False,parts=None):
    graph=bpy.context.evaluated_depsgraph_get()
    meshes=[];points=[];faces=[]
    for obj in sorted(scene.objects,key=lambda o:o.name):
        if obj.type!="MESH" or obj.hide_render:continue
        lit=obj.name.startswith("10 ")
        check=obj.evaluated_get(graph)
        mesh=check.data.copy()
        mesh.transform(check.matrix_world)
        if check.matrix_world.is_negative:mesh.flip_normals()
        mesh.update();mesh.calc_loop_triangles()
        palette=[paint(slot.material,lit) for slot in check.material_slots] or [paint(None,lit)]
        data=[game(v.co) for v in mesh.vertices]
        if any(abs(c)>5.748 for p in data for c in p):
            raise ValueError(f"{obj.name} exceeds ±5.748 local unit extent")
        if not lit:
            offset=len(points)
            points+=data
            faces.extend(tuple(offset+i for i in f.vertices) for f in mesh.loop_triangles)
        meshes.append((mesh,data,palette,lit,obj.name))
    if not points:raise ValueError("Empty scene")
    bvh=None if low else BVHTree.FromPolygons(points,faces,all_triangles=True)
    def ao(p,n):
        if low:return 1
        u=n.cross(AX if abs(n.z)>.90 else AZ).normalized()
        v=n.cross(u)
        start=p+n*.006
        value=0
        for j in range(7):
            t=math.tau*j/7+.221
            ray=n*.59+u*(.803*math.cos(t))+v*(.803*math.sin(t))
            hit=bvh.ray_cast(start,ray,.54)[3]
            if hit is not None:value+=1-hit/.54
        return max(.21,1-value*.116)**.50
    groups=[({},bytearray(),bytearray()) for _ in range(2)]
    tint=bytearray()
    for mesh,data,palette,lit,name in meshes:
        table,verts,indices=groups[int(lit)]
        first=len(indices)//4
        split=mesh.corner_normals
        for f in mesh.loop_triangles:
            if f.normal.length_squared<.5:continue
            col=palette[f.material_index]
            for i,corner in zip(f.vertices,f.loops):
                n=game(split[corner].vector)
                if n.length_squared<.5:n=game(f.normal)
                normal=tuple(round(v*127) for v in n)
                p=data[i]
                key=tuple(round(v*5700) for v in p)+normal+(col,)
                if key not in table:
                    table[key]=len(table)
                    shade=1 if lit else ao(p,n)
                    channels=tuple(round(v*shade) for v in rgb(col))
                    verts.extend(struct.pack("<hhhbbbBBB",*key[:6],*channels))
                    if not lit:tint.append(255 if col==emblem else 0)
                indices.extend(struct.pack("<I",table[key]))
        if parts is not None and name in parts:
            # Ranges name indices in this optical layer, never Blender vertices.
            # Identical corner normals may have merged in the indexed stream.
            parts[name]['light' if lit else 'steel']=[first,len(indices)//4-first]
        bpy.data.meshes.remove(mesh)
    sizes=[len(tint)]
    for table,verts,indices in groups:sizes.extend([len(table),len(indices)//4])
    out=Path(path).with_suffix(".tmp")
    with open(out,"wb") as f:
        f.write(struct.pack("<4s5I",b"SWF1",*sizes))
        f.write(tint+bytes(-len(tint)%4))
        for _,verts,indices in groups:f.write(verts);f.write(indices)
    out.replace(path)
    return (sizes[2]+sizes[4])//3

