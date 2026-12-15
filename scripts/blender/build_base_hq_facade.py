"""Export an original modular concrete and steel HQ facade for the brick renderer."""

import sys
from pathlib import Path

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_arc_carbine import block, material, node


def batch_materials(root):
    batches = {}
    for obj in root.children:
        batches.setdefault(obj.data.materials[0].name, []).append(obj)
    for name, objects in batches.items():
        if len(objects) > 1:
            bpy.ops.object.select_all(action="DESELECT")
            for obj in objects:
                obj.select_set(True)
            bpy.context.view_layer.objects.active = objects[0]
            bpy.ops.object.join()
        objects[0].name = f"{root.name} - {name}"


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    concrete = material("Board-formed concrete", (0.32, 0.30, 0.25), roughness=0.93)
    mottled = material("Concrete inset", (0.25, 0.24, 0.21), roughness=0.96)
    steel = material("Weathered steel", (0.085, 0.100, 0.106), metallic=0.46)
    bolt = material("Zinc fasteners", (0.27, 0.29, 0.28), metallic=0.7)
    tint = material("TeamTrim", (0.34, 0.34, 0.34), metallic=0.28)
    panel = node("PierPanel")
    block("Cast panel", panel, concrete, (0, 0.017, 0), (0.992, 0.034, 0.981), 0.014)
    for row in (-0.33, 0, 0.33):
        block("Formwork seam", panel, mottled, (0, 0.037, row), (0.90, 0.010, 0.009), 0.003)
    for x in (-0.37, 0.37):
        for z in (-0.37, 0.37):
            block("Recessed tie point", panel, steel, (x, 0.037, z), (0.046, 0.008, 0.038), 0.008)
            block("Tie plug", panel, bolt, (x, 0.045, z), (0.018, 0.010, 0.018), 0.005)

    frame = node("OpeningTrim")
    block("Galvanized channel", frame, steel, (0, 0.036, 0), (1, 0.072, 1), 0.017)
    block("Painted frame face", frame, tint, (0, 0.077, 0), (0.76, 0.019, 0.96), 0.012)
    for z in (-0.35, 0.35):
        block("Channel fixing", frame, bolt, (0, 0.09, z), (0.21, 0.014, 0.043), 0.009)

    batch_materials(panel)
    batch_materials(frame)
    out = Path(__file__).resolve().parents[2] / "art" / "environment" / "base-hq-facade"
    out.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "base-hq-facade.blend"))
    bpy.ops.export_scene.gltf(filepath=str(out / "base-hq-facade.glb"), export_format="GLB",
                             export_apply=True, export_materials="EXPORT")


if __name__ == "__main__":
    build()
