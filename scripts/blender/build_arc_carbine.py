"""Build the original Arc Carbine game-art prototype in Blender."""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


FPS = 60


def material(name, color, metallic=0.0, roughness=0.68):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    return mat


def enable_toon_preview(materials, enabled):
    for mat in materials:
        nodes = mat.node_tree.nodes
        links = mat.node_tree.links
        output = nodes.get("Material Output")
        if not enabled:
            links.new(nodes.get("Principled BSDF").outputs["BSDF"], output.inputs["Surface"])
            continue
        diffuse = nodes.new("ShaderNodeBsdfDiffuse")
        rgb = nodes.new("ShaderNodeShaderToRGB")
        ramp = nodes.new("ShaderNodeValToRGB")
        emission = nodes.new("ShaderNodeEmission")
        diffuse.location, rgb.location, ramp.location, emission.location = (
            (-800, 240), (-600, 240), (-430, 240), (-145, 240)
        )
        diffuse.inputs["Color"].default_value = (1, 1, 1, 1)
        ramp.color_ramp.interpolation = "CONSTANT"
        bands = ramp.color_ramp.elements
        bands[0].position, bands[1].position = 0.0, 0.46
        bands.new(0.76)
        for band, level in zip(bands, (0.50, 0.94, 1.32)):
            band.color = (*(min(1.0, channel * level) for channel in mat.diffuse_color[:3]), 1)
        links.new(diffuse.outputs["BSDF"], rgb.inputs["Shader"])
        links.new(rgb.outputs["Color"], ramp.inputs["Fac"])
        links.new(ramp.outputs["Color"], emission.inputs["Color"])
        links.new(emission.outputs["Emission"], output.inputs["Surface"])


def node(name, parent=None, location=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = location
    obj.empty_display_size = 0.022
    return obj


def finish_mesh(obj, parent, mat, radius):
    obj.parent = parent
    obj.data.materials.append(mat)
    bevel = obj.modifiers.new("Edge highlights", "BEVEL")
    bevel.width = radius
    bevel.segments = 2
    normals = obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    normals.keep_sharp = True
    return obj


def block(name, parent, mat, location, size, radius=0.004):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(obj, parent, mat, radius)


def inset_pin(name, parent, mat, location, radius):
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=radius, depth=0.003,
                                        location=location, rotation=(0, math.pi / 2, 0))
    obj = bpy.context.object
    obj.name = name
    return finish_mesh(obj, parent, mat, 0.0007)


def shell(name, parent, mat, width, outline, radius=0.005):
    """Extrude a side silhouette around the centerline."""
    count = len(outline)
    vertices = [(x, y, z) for x in (-width / 2, width / 2) for y, z in outline]
    faces = [tuple(reversed(range(count))), tuple(range(count, 2 * count))]
    faces += [(i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish_mesh(obj, parent, mat, radius)


def label(parent, ink):
    font = bpy.data.curves.new("Arc lettering", "FONT")
    font.body = "ARC / 01"
    font.size = 0.011
    obj = bpy.data.objects.new("Model marking", font)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = (0.0523, -0.080, 0.040)
    obj.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    obj.data.materials.append(ink)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")


def animate(obj, clip, keys):
    for frame, translation, pitch in keys:
        obj.location = translation
        obj.rotation_euler.x = math.radians(pitch)
        obj.keyframe_insert(data_path="location", frame=frame - 1)
        obj.keyframe_insert(data_path="rotation_euler", frame=frame - 1)
    data = obj.animation_data
    action = data.action
    action.name = f"{clip} / {obj.name}"
    track = data.nla_tracks.new()
    track.name = clip
    track.strips.new(clip, keys[0][0] - 1, action)
    track.mute = True
    data.action = None
    obj.location = keys[0][1]
    obj.rotation_euler.x = math.radians(keys[0][2])


def arc_carbine_materials():
    return {
        "graphite": material("Charcoal polymer", (0.042, 0.045, 0.044)),
        "alloy": material("Matte slate metal", (0.12, 0.135, 0.135), 0.28),
        "olive": material("Muted olive furniture", (0.27, 0.28, 0.17)),
        "dark": material("Recesses and interior", (0.016, 0.018, 0.017)),
        "marking": material("Muted identification ink", (0.33, 0.33, 0.29)),
        "optic": material("Smoky lens tint", (0.10, 0.14, 0.12), 0.28, 0.31),
    }


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start = 0
    scene.frame_end = 81
    scene.tool_settings.use_keyframe_insert_auto = False
    scene.unit_settings.system = "METRIC"

    graphite, alloy, olive, dark, marking, optic = arc_carbine_materials().values()

    root = node("arc-carbine")
    root["forward_axis"] = "Blender +Y / glTF -Z"
    root["asset_stage"] = "preview"
    rig = node("weapon_pose", root)
    shell("Receiver", rig, graphite,
          0.104, [(-0.21, 0.034), (-0.145, 0.006), (0.122, 0.006), (0.146, 0.026),
                  (0.146, 0.072), (-0.191, 0.072)])
    shell("Upper receiver", rig, alloy,
          0.094, [(-0.194, 0.066), (0.146, 0.066), (0.146, 0.093),
                  (0.13, 0.104), (-0.170, 0.104)])
    block("Recessed receiver seam", rig, dark, (0, 0.150, 0.062), (0.076, 0.026, 0.063), 0.003)
    shell("Magazine well shoulder", rig, alloy, 0.081,
          [(0.007, -0.012), (0.100, -0.012), (0.112, 0.004), (0.110, 0.022), (0.007, 0.022)])
    shell("Stock body", rig, olive,
          0.070, [(-0.35, -0.025), (-0.305, -0.028), (-0.218, 0.041), (-0.203, 0.077),
                  (-0.239, 0.093), (-0.347, 0.088)])
    block("Stock cheek rest", rig, graphite, (0, -0.283, 0.092), (0.074, 0.138, 0.018))
    block("Stock pad", rig, graphite, (0, -0.352, 0.030), (0.066, 0.024, 0.114), 0.009)
    for row in range(5):
        block(f"Stock pad rib {row}", rig, dark, (0, -0.365, -0.005 + row * 0.017),
              (0.055, 0.006, 0.008), 0.002)
    shell("Control grip", rig, graphite,
          0.047, [(-0.166, -0.111), (-0.113, -0.116), (-0.071, 0.012), (-0.124, 0.022)])
    block("Trigger guard lip", rig, alloy, (0, -0.053, -0.035), (0.029, 0.077, 0.013))
    block("Trigger guard front", rig, alloy, (0, -0.017, -0.011), (0.029, 0.014, 0.051))
    block("Control paddle", rig, dark, (0, -0.070, -0.019), (0.017, 0.012, 0.030))
    for side in (-1, 1):
        for row in range(4):
            block(f"Grip texture {side}.{row}", rig, dark,
                  (side * 0.023, -0.107 - row * 0.007, -0.029 - row * 0.020),
                  (0.005, 0.029, 0.010), 0.002)
        inset_pin(f"Rear receiver pin {side}", rig, dark, (side * 0.052, -0.122, 0.052), 0.006)
        inset_pin(f"Front receiver pin {side}", rig, dark, (side * 0.052, 0.116, 0.043), 0.005)

    shell("Low-profile handguard", rig, olive,
          0.098, [(0.157, 0.018), (0.342, 0.018), (0.365, 0.034), (0.365, 0.087),
                  (0.349, 0.102), (0.157, 0.102)])
    block("Top rail base", rig, graphite, (0, 0.105, 0.106), (0.047, 0.487, 0.013), 0.002)
    for tooth in range(15):
        block(f"Top rail tooth {tooth:02}", rig, graphite, (0, -0.120 + tooth * 0.031, 0.116),
              (0.059, 0.021, 0.009), 0.002)
    block("Front profile", rig, alloy, (0, 0.376, 0.064), (0.036, 0.063, 0.036), 0.007)
    block("Front cap", rig, graphite, (0, 0.401, 0.064), (0.040, 0.018, 0.040), 0.006)
    block("Front shadow", rig, dark, (0, 0.411, 0.064), (0.022, 0.003, 0.022), 0.004)
    for side in (-1, 1):
        for groove in range(4):
            block(f"Handguard inset {side}.{groove}", rig, graphite,
                  (side * 0.049, 0.2 + groove * 0.041, 0.071), (0.004, 0.026, 0.013), 0.002)
    block("Optic mount", rig, graphite, (0, -0.003, 0.128), (0.068, 0.096, 0.018))
    for side in (-1, 1):
        block(f"Optic housing {side}", rig, graphite, (side * 0.026, 0.010, 0.157), (0.011, 0.050, 0.045))
        block(f"Lens edge {side}", rig, optic, (side * 0.019, 0.021, 0.158), (0.004, 0.009, 0.026), 0.002)
        inset_pin(f"Optic clamp detail {side}", rig, alloy, (side * 0.034, -0.009, 0.131), 0.005)
    block("Optic hood", rig, graphite, (0, 0.010, 0.181), (0.061, 0.050, 0.012))
    label(rig, marking)

    seated = (0, 0.066, 0.014)
    magazine = node("magazine", rig, seated)
    shell("Curved magazine body", magazine, graphite, 0.058,
          [(-0.044, 0.010), (-0.037, -0.108), (-0.014, -0.161), (0.055, -0.150),
           (0.034, -0.110), (0.033, 0.010)], 0.007)
    block("Magazine floor plate", magazine, alloy, (0, 0.019, -0.152), (0.067, 0.075, 0.015))
    for side in (-1, 1):
        block(f"Magazine side panel {side}", magazine, olive, (side * 0.030, 0.001, -0.078),
              (0.005, 0.036, 0.071), 0.002)

    block("Action recess", rig, dark, (0.053, 0.075, 0.058), (0.004, 0.130, 0.020), 0.003)
    action_panel = node("action_panel", rig)
    block("Inset action panel", action_panel, alloy, (0.0555, 0.094, 0.058), (0.0034, 0.062, 0.013), 0.002)
    node("socket_muzzle", rig, (0, 0.414, 0.064))
    node("socket_aim", rig, (0, 0.010, 0.157))
    node("socket_primary_hand", rig, (0, -0.105, -0.065))
    node("socket_support_hand", rig, (0, 0.275, 0.006))
    node("socket_magazine_hand", magazine, (0, 0.015, -0.109))

    rest = (0, 0, 0)
    animate(rig, "fire", [(1, rest, 0), (3, (0, -0.022, 0.006), 3), (8, rest, 0)])
    animate(rig, "empty", [(1, rest, 0), (4, (0, -0.007, 0), 0.9), (12, rest, 0)])
    animate(action_panel, "empty", [(1, rest, 0), (4, (0, -0.048, 0), 0), (12, (0, -0.048, 0), 0)])
    animate(rig, "reload", [(1, rest, 0), (18, (0.025, -0.02, -0.035), -12),
                            (56, (0.025, -0.02, -0.035), -12), (82, rest, 0)])
    clear_of_well = (seated[0], seated[1], -0.048)
    animate(magazine, "reload", [(1, seated, 0), (18, seated, 0), (22, clear_of_well, 0),
                                 (31, (0.035, 0.066, -0.31), -13), (43, (0, 0.066, -0.31), 0),
                                 (52, clear_of_well, 0), (56, seated, 0), (82, seated, 0)])
    animate(rig, "aim", [(1, rest, 0), (13, (-0.045, 0.020, 0.035), 0)])
    scene.frame_set(0)
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    bpy.context.view_layer.objects.active = root
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                view = area.spaces.active
                view.region_3d.view_rotation = Vector((1.5, 0.75, 0.52)).to_track_quat("Z", "Y")
                view.region_3d.view_distance = 1.05
                view.shading.type = "MATERIAL"
                view.overlay.show_overlays = False


if __name__ == "__main__":
    root_dir = Path(__file__).resolve().parents[2]
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = Path(args[0]).resolve() if args else root_dir / "art" / "equipment" / "arc-carbine"
    out.mkdir(parents=True, exist_ok=True)
    build()
    enable_toon_preview(bpy.data.materials, True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "arc-carbine.blend"))
    enable_toon_preview(bpy.data.materials, False)
    for obj in bpy.context.scene.objects:
        if obj.animation_data:
            for track in obj.animation_data.nla_tracks:
                track.mute = False
    bpy.ops.export_scene.gltf(
        filepath=str(out / "arc-carbine.glb"), export_format="GLB",
        export_animation_mode="NLA_TRACKS", export_apply=True, export_materials="EXPORT",
    )
