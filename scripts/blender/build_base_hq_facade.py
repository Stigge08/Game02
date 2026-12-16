"""Export the original Base Destruction building kit for the brick renderer."""

import random
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_arc_carbine import block, material, node


def batch_materials(root):
    batches = {}
    # Joining keeps the active object's modifiers, so bake each piece first.
    for obj in root.children:
        bpy.context.view_layer.objects.active = obj
        for modifier in list(obj.modifiers):
            if modifier.type == "BEVEL" and modifier.width == 0:
                obj.modifiers.remove(modifier)
            else:
                bpy.ops.object.modifier_apply(modifier=modifier.name)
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
    block("Cast panel", panel, concrete, (0, 0.017, 0), (0.992, 0.034, 0.981), 0)
    for row in (-0.33, 0, 0.33):
        block("Formwork seam", panel, mottled, (0, 0.037, row), (0.90, 0.010, 0.009), 0)
    for x in (-0.37, 0.37):
        for z in (-0.37, 0.37):
            block("Recessed tie point", panel, steel, (x, 0.037, z), (0.046, 0.008, 0.038), 0)

    frame = node("OpeningTrim")
    block("Galvanized channel", frame, steel, (0, 0.036, 0), (1, 0.072, 1), 0)
    block("Painted frame face", frame, tint, (0, 0.077, 0), (0.76, 0.019, 0.96), 0)
    for z in (-0.35, 0.35):
        block("Channel fixing", frame, bolt, (0, 0.09, z), (0.21, 0.014, 0.043), 0)

    colors = {
        "TowerPanel": ((0.19, 0.205, 0.20), (0.27, 0.28, 0.25), (0.095, 0.106, 0.104)),
        "AmmoPanel": ((0.20, 0.225, 0.15), (0.27, 0.29, 0.19), (0.12, 0.132, 0.09)),
        "MedicalPanel": ((0.51, 0.48, 0.38), (0.60, 0.56, 0.44), (0.31, 0.30, 0.25)),
        "OutpostPanel": ((0.33, 0.275, 0.21), (0.39, 0.32, 0.24), (0.195, 0.16, 0.12)),
    }
    templates = [panel, frame]
    for name, (base, highlight, shadow) in colors.items():
        root = node(name)
        templates.append(root)
        face = material(f"{name} face", base)
        edge = material(f"{name} edges", highlight)
        dark = material(f"{name} weathering", shadow)
        block("Cladding back", root, dark, (0, 0.008, 0), (0.988, 0.016, 0.988), 0)
        if name == "TowerPanel":
            block("Galvanized sheet", root, face, (0, 0.017, 0), (0.97, 0.019, 0.975), 0)
            for x in (-0.36, -0.12, 0.12, 0.36):
                block("Pressed vertical rib", root, edge, (x, 0.028, 0), (0.042, 0.016, 0.975), 0)
        elif name == "AmmoPanel":
            for z in (-0.33, 0, 0.33):
                block("Overlapping steel slat", root, face, (0, 0.019, z), (0.976, 0.026, 0.319), 0)
                block("Folded lip", root, edge, (0, 0.032, z + 0.135), (0.95, 0.008, 0.018), 0)
        elif name == "MedicalPanel":
            block("Painted infill", root, face, (0, 0.017, 0), (0.94, 0.019, 0.95), 0)
            for x in (-0.45, 0.45):
                block("Enamel edge cap", root, edge, (x, 0.031, 0), (0.054, 0.016, 0.95), 0)
            block("Low repair seam", root, dark, (0, 0.032, -0.24), (0.87, 0.009, 0.018), 0)
        else:
            for row, z in enumerate((-0.32, 0, 0.32)):
                lengths = (0.42, 0.54) if row % 2 == 0 else (0.62, 0.34)
                x = -0.486
                for length in lengths:
                    block("Field-cast masonry", root, face if row != 1 else edge,
                          (x + length / 2, 0.019, z), (length, 0.025, 0.298), 0)
                    x += length + 0.012

    fascia = node("DeckFascia")
    templates.append(fascia)
    block("Bent steel edge", fascia, steel, (0, 0.016, 0), (0.997, 0.033, 0.97), 0)
    block("Fold highlight", fascia, bolt, (0, 0.035, 0.33), (0.985, 0.011, 0.08), 0)
    for x in (-0.35, 0.35):
        block("Rivet head", fascia, bolt, (x, 0.035, -0.22), (0.055, 0.013, 0.075), 0)

    vent = node("Louver")
    templates.append(vent)
    block("Vent surround", vent, steel, (0, 0.035, 0), (0.95, 0.045, 0.86), 0.012)
    for z in (-0.27, -0.09, 0.09, 0.27):
        block("Louver blade", vent, bolt, (0, 0.064, z), (0.81, 0.016, 0.072), 0.005)

    work_light = node("WorkLight")
    templates.append(work_light)
    glass = material("Warm work-light lens", (0.83, 0.60, 0.29), roughness=0.47)
    block("Bulkhead housing", work_light, steel, (0, 0.042, 0), (0.88, 0.07, 0.44), 0.022)
    block("Amber lens", work_light, glass, (0, 0.083, 0), (0.69, 0.026, 0.28), 0.012)
    for x in (-0.23, 0, 0.23):
        block("Guard bar", work_light, steel, (x, 0.100, 0), (0.032, 0.015, 0.36), 0)

    service_box = node("ServiceBox")
    templates.append(service_box)
    block("Junction box", service_box, steel, (-0.10, 0.04, 0.03), (0.53, 0.075, 0.58), 0.02)
    block("Access plate", service_box, bolt, (-0.10, 0.085, 0.03), (0.43, 0.017, 0.47), 0.01)
    for x in (-0.25, 0.05):
        block("Cable conduit", service_box, steel, (x, 0.029, -0.36), (0.075, 0.034, 0.27), 0.006)

    roof_panel = node("StandingSeam")
    templates.append(roof_panel)
    roof_metal = material("Oxidized roof zinc", (0.24, 0.27, 0.23), metallic=0.25)
    block("Roof sheet", roof_panel, roof_metal, (0, 0.007, 0), (0.995, 0.014, 0.993), 0)
    for x in (-0.38, 0.38):
        block("Standing seam", roof_panel, steel, (x, 0.018, 0), (0.035, 0.025, 0.995), 0)

    ladder = node("LadderSection")
    templates.append(ladder)
    for x in (-0.43, 0.43):
        block("Worn ladder rail", ladder, steel, (x, 0.1, 0), (0.085, 0.05, 1), 0)
        block("Ladder bracket", ladder, bolt, (x, 0.049, 0.08), (0.11, 0.10, 0.085), 0)
    block("Non-slip rung", ladder, bolt, (0, 0.117, 0.08), (0.86, 0.039, 0.071), 0)

    dish = node("RadarReflector")
    templates.append(dish)
    rings = 20
    vertices = [(0, 0.03, 0.85)]
    for radius in (0.46, 0.92):
        for i in range(rings):
            angle = i * 2 * pi / rings
            z = radius * sin(angle)
            vertices.append((radius * cos(angle), 0.03 + 0.38 * radius ** 2 - 0.32 * z, 0.85 + z))
    faces = [(0, 1 + (i + 1) % rings, 1 + i) for i in range(rings)]
    faces += [(1 + i, 1 + (i + 1) % rings, 1 + rings + (i + 1) % rings, 1 + rings + i) for i in range(rings)]
    mesh = bpy.data.meshes.new("Spun radar reflector")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    reflector = bpy.data.objects.new("Spun radar reflector", mesh)
    bpy.context.collection.objects.link(reflector)
    reflector.parent = dish
    reflector.data.materials.append(bolt)
    reflector.modifiers.new("Sheet thickness", "SOLIDIFY").thickness = 0.025
    block("Radar pedestal neck", dish, steel, (0, 0.02, 0.24), (0.16, 0.21, 0.48), 0.016)
    block("Feed support", dish, steel, (0, 0.29, 0.55), (0.057, 0.57, 0.074), 0.01)
    block("Feed housing", dish, steel, (0, 0.56, 0.62), (0.14, 0.18, 0.13), 0.023)

    latch = node("DoorLatch")
    templates.append(latch)
    block("Scuffed lock plate", latch, steel, (0, 0.018, 0), (0.32, 0.036, 0.74), 0.016)
    block("Pull lever", latch, bolt, (0.12, 0.072, 0.11), (0.48, 0.033, 0.10), 0.014)
    block("Lever spindle", latch, steel, (0, 0.046, 0.11), (0.07, 0.07, 0.07), 0.011)

    broken_pane = node("BrokenPane")
    templates.append(broken_pane)
    glass_remnant = material("Broken safety glass", (0.36, 0.56, 0.52), roughness=0.25)
    mesh = bpy.data.meshes.new("Cracked pane edge")
    mesh.from_pydata([(-0.49, 0.025, 0.49), (0.47, 0.025, 0.49), (0.17, 0.025, 0.15),
                      (-0.08, 0.025, 0.21), (-0.27, 0.025, -0.40), (-0.49, 0.025, -0.48)],
                     [], [(0, 5, 4, 3), (0, 3, 2, 1)])
    mesh.update()
    pane = bpy.data.objects.new("Jagged safety glass caught in frame", mesh)
    bpy.context.collection.objects.link(pane)
    pane.parent = broken_pane
    pane.data.materials.append(glass_remnant)

    marker = material("Depot stencil", (0.72, 0.67, 0.47), roughness=0.88)
    for name in ("AmmoMarker", "MedicalMarker"):
        root = node(name)
        templates.append(root)
        block("Utility identifier plate", root, steel, (0, 0.035, 0), (0.96, 0.045, 0.78), 0.014)
        if name == "AmmoMarker":
            for x in (-0.25, 0, 0.25):
                block("Cartridge stencil", root, marker, (x, 0.061, 0), (0.12, 0.008, 0.43), 0)
                block("Cartridge neck", root, marker, (x, 0.061, 0.24), (0.07, 0.008, 0.07), 0)
        else:
            block("Clinic kit stencil", root, marker, (0, 0.061, -0.06), (0.53, 0.008, 0.35), 0.024)
            block("Clinic kit handle", root, marker, (0, 0.061, 0.17), (0.25, 0.008, 0.11), 0.015)
            block("Clinic kit band", root, steel, (0, 0.067, -0.06), (0.53, 0.008, 0.06), 0)

    weather = node("Runoff")
    templates.append(weather)
    rust = material("Runoff and exposed aggregate", (0.14, 0.095, 0.061), roughness=0.98)
    rng = random.Random(21)
    for _ in range(5):
        x = rng.uniform(-0.4, 0.4)
        h = rng.uniform(0.08, 0.35)
        block("Dry runoff trace", weather, rust, (x, 0.039, 0.44 - h / 2),
              (rng.uniform(0.013, 0.036), 0.004, h), 0)

    for template in templates:
        batch_materials(template)
    out = Path(__file__).resolve().parents[2] / "art" / "environment" / "base-hq-facade"
    out.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "base-hq-facade.blend"))
    bpy.ops.export_scene.gltf(filepath=str(out / "base-hq-facade.glb"), export_format="GLB",
                             export_apply=True, export_materials="EXPORT")


if __name__ == "__main__":
    build()
