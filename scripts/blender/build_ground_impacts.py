"""Original low-poly instanced impact meshes, with Z as the long axis."""
import bpy
from pathlib import Path
from random import Random

bpy.ops.wm.read_factory_settings(use_empty=True)
folder = Path(__file__).resolve().parents[2] / "art/effects"
folder.mkdir(parents=True, exist_ok=True)
rng = Random(42)
for name, width, depth in [("Puff", 1, .9), ("Chip", .67, .42),
                           ("Blade", .18, .055), ("Shard", .42, .075),
                           ("Spark", .06, .06)]:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2 if name == "Puff" else 1)
    obj = bpy.context.object
    obj.name = name
    for vertex in obj.data.vertices:
        v = vertex.co
        v *= rng.uniform(.86, 1.14) if name == "Puff" else rng.uniform(.72, 1.17)
        v.x *= width
        v.y *= depth
        if name == "Blade":
            v.x += .28 * v.z**2
    obj.location.x = len(bpy.data.objects) * 2.5
bpy.ops.wm.save_as_mainfile(filepath=str(folder / "ground-impact.blend"))
bpy.ops.export_scene.gltf(filepath=str(folder / "ground-impact.glb"), export_format="GLB")
