"""Build the original Sidekick game-art prototype and its presentation clips."""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_arc_carbine import FPS, animate, block, enable_toon_preview, inset_pin, material, node, shell


def slide_marking(slide, ink):
    font = bpy.data.curves.new("Sidekick lettering", "FONT")
    font.body = "SIDEKICK / 02"
    font.size = 0.008
    marking = bpy.data.objects.new("Sidekick slide marking", font)
    bpy.context.collection.objects.link(marking)
    marking.parent = slide
    marking.location = (0.028, 0.027, 0.023)
    marking.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    marking.data.materials.append(ink)
    bpy.ops.object.select_all(action="DESELECT")
    marking.select_set(True)
    bpy.context.view_layer.objects.active = marking
    bpy.ops.object.convert(target="MESH")


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start = 0
    scene.frame_end = 43
    scene.tool_settings.use_keyframe_insert_auto = False

    graphite = material("Matte charcoal slide", (0.049, 0.056, 0.058), 0.16)
    frame_color = material("Dark olive polymer", (0.060, 0.073, 0.049))
    rubber = material("Grip texture", (0.031, 0.036, 0.028))
    recess = material("Deep charcoal recess", (0.012, 0.015, 0.014))
    slate = material("Slate detail", (0.106, 0.119, 0.117), 0.25)
    ink = material("Muted identification ink", (0.23, 0.241, 0.20))
    sight_dot = material("Off-white sight insert", (0.77, 0.76, 0.62))

    root = node("sidekick")
    root["forward_axis"] = "Blender +Y / glTF -Z"
    root["asset_stage"] = "preview"
    rig = node("weapon_pose", root)
    slide = node("slide", rig)
    magazine = node("magazine", rig)
    shell("Polymer frame", rig, frame_color, 0.049,
          [(-0.125, -0.035), (-0.106, -0.043), (0.102, -0.039), (0.145, -0.029),
           (0.145, 0.002), (-0.125, 0.002)])
    shell("Rounded grip", rig, frame_color, 0.050,
          [(-0.166, -0.161), (-0.092, -0.161), (-0.052, -0.038), (-0.066, -0.020),
           (-0.122, -0.021), (-0.137, -0.055)], 0.007)
    block("Trigger guard front", rig, frame_color, (0, 0.028, -0.052), (0.035, 0.019, 0.055), 0.008)
    block("Trigger guard bottom", rig, frame_color, (0, -0.017, -0.075), (0.035, 0.098, 0.017), 0.007)
    trigger = block("Trigger silhouette", rig, recess, (0, -0.016, -0.052), (0.018, 0.012, 0.037), 0.004)
    trigger.rotation_euler.x = -0.25
    for side in (-1, 1):
        shell(f"Grip panel {side}", rig, rubber, 0.003,
              [(-0.151, -0.147), (-0.101, -0.145), (-0.073, -0.061), (-0.125, -0.064)],
              0.001).location.x = side * 0.025
        for row in range(7):
            for column in range(3):
                block(f"Grip texture {side}.{row}.{column}", rig, frame_color,
                      (side * 0.027, -0.141 + row * 0.004 + column * 0.010, -0.134 + row * 0.009),
                      (0.0015, 0.005, 0.004), 0.0007)
        block(f"Frame seam {side}", rig, recess, (side * 0.0246, 0.017, -0.012),
              (0.002, 0.18, 0.005), 0.001)
        block(f"Frame control {side}", rig, graphite, (side * 0.026, -0.057, -0.019),
              (0.007, 0.024, 0.009), 0.002)
        inset_pin(f"Frame pin {side}", rig, slate, (side * 0.0255, -0.082, -0.023), 0.004)
        inset_pin(f"Trigger pin {side}", rig, graphite, (side * 0.0255, -0.013, -0.024), 0.003)
        for rib in range(3):
            block(f"Underframe rib {side}.{rib}", rig, recess,
                  (side * 0.0248, 0.071 + rib * 0.019, -0.027), (0.003, 0.007, 0.010), 0.001)

    shell("Squared slide", slide, graphite, 0.053,
          [(-0.132, 0.003), (0.151, 0.003), (0.157, 0.013), (0.157, 0.042),
           (0.143, 0.054), (-0.120, 0.054), (-0.132, 0.044)])
    block("Muzzle shadow", slide, recess, (0, 0.157, 0.028), (0.021, 0.002, 0.019), 0.003)
    block("Top recess", slide, recess, (0.009, -0.012, 0.054), (0.027, 0.069, 0.002), 0.001)
    block("Side recess", slide, recess, (0.0265, -0.008, 0.041), (0.002, 0.065, 0.018), 0.001)
    block("Recess highlight", slide, slate, (0.0275, -0.009, 0.033), (0.001, 0.056, 0.003), 0.0005)
    for side in (-1, 1):
        block(f"Slide shoulder seam {side}", slide, graphite, (side * 0.0265, 0.011, 0.048),
              (0.002, 0.219, 0.004), 0.001)
        for tooth in range(6):
            bar = block(f"Slide serration {side}.{tooth}", slide, recess,
                        (side * 0.0265, -0.111 + tooth * 0.010, 0.028), (0.002, 0.003, 0.034), 0.001)
            bar.rotation_euler.x = -0.20
        for tooth in range(4):
            bar = block(f"Front slide serration {side}.{tooth}", slide, recess,
                        (side * 0.0265, 0.090 + tooth * 0.010, 0.026), (0.002, 0.003, 0.026), 0.001)
            bar.rotation_euler.x = -0.20
        block(f"Rear sight ear {side}", slide, recess,
              (side * 0.013, -0.109, 0.060), (0.012, 0.016, 0.014), 0.002)
        block(f"Rear sight accent {side}", slide, ink, (side * 0.012, -0.117, 0.060),
              (0.004, 0.001, 0.003), 0.0005)
    slide_marking(slide, ink)
    block("Front iron sight", slide, recess, (0, 0.128, 0.060), (0.011, 0.013, 0.014), 0.002)
    block("Front sight dot", slide, sight_dot, (0, 0.121, 0.061), (0.005, 0.002, 0.005), 0.001)
    block("Exposed slide detail", rig, slate, (0, 0.133, 0.022), (0.023, 0.041, 0.024), 0.004)
    block("Magazine body", magazine, slate, (0, -0.115, -0.114), (0.033, 0.050, 0.087), 0.003)
    block("Magazine baseplate", magazine, rubber, (0, -0.130, -0.164), (0.054, 0.076, 0.012), 0.003)
    for rib in range(3):
        block(f"Baseplate rib {rib}", magazine, graphite, (0, -0.148 + rib * 0.014, -0.170),
              (0.042, 0.005, 0.003), 0.001)

    node("socket_primary_hand", rig, (0, -0.106, -0.088))
    node("socket_support_hand", rig, (-0.023, -0.072, -0.102))
    node("socket_magazine_hand", magazine, (-0.023, -0.123, -0.158))
    node("socket_slide_hand", slide, (-0.030, -0.080, 0.042))
    node("socket_aim", rig, (0, 0.128, 0.062))
    node("socket_muzzle", rig, (0, 0.158, 0.028))

    rest = (0, 0, 0)
    open_slide = (0, -0.038, 0)
    recoil = (0, -0.015, 0.003)
    for clip, end_slide in (("fire", rest), ("fire_last", open_slide)):
        animate(rig, clip, [(1, rest, 0), (3, recoil, 7), (9, rest, 0)])
        animate(slide, clip, [(1, rest, 0), (3, open_slide, 0), (9, end_slide, 0)])
    animate(rig, "empty", [(1, rest, 0), (4, (0, -0.004, 0), 1), (10, rest, 0)])
    animate(slide, "empty", [(1, open_slide, 0), (10, open_slide, 0)])
    animate(rig, "aim", [(1, rest, 0), (12, (-0.023, 0.013, 0.024), 0)])

    lowered = (0.012, -0.021, -0.031)
    clear = (0, 0, -0.109)
    for clip, end in (("reload", 31), ("reload_empty", 44)):
        animate(rig, clip, [(1, rest, 0), (8, lowered, -13), (25, lowered, -13),
                            (end, rest, 0)])
        animate(magazine, clip, [(1, rest, 0), (8, rest, 0), (13, clear, 0),
                                 (16, (0.021, 0.018, -0.175), -12), (21, clear, 0),
                                 (25, rest, 0), (end, rest, 0)])
        if clip == "reload_empty":
            animate(slide, clip, [(1, open_slide, 0), (34, open_slide, 0),
                                 (36, (0, -0.047, 0), 0), (39, rest, 0), (end, rest, 0)])
        else:
            animate(slide, clip, [(1, rest, 0), (end, rest, 0)])

    # Keep the editable scene in the neutral display pose; individual NLA tracks can be previewed.
    for obj in (rig, slide, magazine):
        obj.location = rest
        obj.rotation_euler.x = 0
    scene.frame_set(0)
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    bpy.context.view_layer.objects.active = root
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                view = area.spaces.active
                view.region_3d.view_rotation = Vector((1.5, 0.75, 0.52)).to_track_quat("Z", "Y")
                view.region_3d.view_distance = 0.62
                view.region_3d.view_location = (0, 0, -0.05)
                view.shading.type = "MATERIAL"
                view.overlay.show_overlays = False


if __name__ == "__main__":
    root_dir = Path(__file__).resolve().parents[2]
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = Path(args[0]).resolve() if args else root_dir / "art" / "equipment" / "sidekick"
    out.mkdir(parents=True, exist_ok=True)
    build()
    enable_toon_preview(bpy.data.materials, True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "sidekick.blend"))
    enable_toon_preview(bpy.data.materials, False)
    for obj in bpy.context.scene.objects:
        if obj.animation_data:
            for track in obj.animation_data.nla_tracks:
                track.mute = False
    bpy.ops.export_scene.gltf(
        filepath=str(out / "sidekick.glb"), export_format="GLB",
        export_animation_mode="NLA_TRACKS", export_apply=True, export_materials="EXPORT",
        export_optimize_animation_keep_anim_object=True,
    )
