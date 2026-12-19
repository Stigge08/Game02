import bpy
from math import sin, cos, tau
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
folder = Path(__file__).resolve().parents[2] / "art/effects"
folder.mkdir(parents=True, exist_ok=True)

def shell(name, rings, count):
    verts, faces = [], []
    for row, (radius, height) in enumerate(rings):
        for i in range(count):
            a = tau*i/count
            peak = (0.5 + 0.5*sin(9*a + sin(5*a)))**3
            r = radius*(1 + .055*sin(7*a) + .035*cos(11*a))
            verts.append((r*cos(a), r*sin(a), height*(.25+.75*peak)))
            if row:
                j = row*count+i
                k = row*count+(i+1)%count
                faces.append((j-count,k-count,k,j))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

shell("Crown", [(.42,0),(.57,.24),(.93,1)], 54)
shell("Foam", [(.83,0),(1,0)], 48)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1)
drop = bpy.context.object
drop.name = "Drop"
for v in drop.data.vertices:
    v.co.x *= .42
    v.co.y *= .42
bpy.ops.wm.save_as_mainfile(filepath=str(folder/"impact.blend"))
bpy.ops.export_scene.gltf(filepath=str(folder/"impact.glb"), export_format="GLB")
