"""Shared authoring helpers for the original equipment preview assets."""

import math
import sys
from pathlib import Path

import bpy

sys.dont_write_bytecode = True
from build_arc_carbine import FPS, enable_toon_preview, finish_mesh, material, node


def output_directory():
    extra = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return Path(extra[0]).resolve() if extra else Path(__file__).resolve().parents[2] / "art" / "equipment"


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start = 0
    scene.frame_end = FPS
    return scene


def palette():
    return {
        "graphite": material("Matte charcoal", (0.046, 0.053, 0.054), 0.16),
        "olive": material("Dark olive", (0.070, 0.088, 0.048)),
        "cloth": material("Woven dark green", (0.044, 0.053, 0.037)),
        "rubber": material("Black rubber", (0.023, 0.027, 0.026)),
        "slate": material("Slate steel", (0.135, 0.151, 0.154), 0.24),
        "ink": material("Warm stencil", (0.54, 0.51, 0.38)),
        "team": material("Team panel", (0.079, 0.19, 0.33)),
    }


def asset_root(name):
    root = node(name)
    root["forward_axis"] = "Blender +Y / glTF -Z"
    return root


def ring_surface(name, parent, mat, rings, bevel=0.001):
    count = len(rings[0])
    vertices = [point for ring in rings for point in ring]
    faces = [tuple(reversed(range(count)))]
    for level in range(len(rings) - 1):
        offset = level * count
        faces.extend((offset + i, offset + (i + 1) % count,
                      offset + count + (i + 1) % count, offset + count + i) for i in range(count))
    faces.append(tuple(range(len(vertices) - count, len(vertices))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish_mesh(obj, parent, mat, bevel)


def cylinder(name, parent, mat, location, radius, depth, axis="z", sides=16, bevel=0.002):
    rotation = {"x": (0, math.pi / 2, 0), "y": (math.pi / 2, 0, 0), "z": (0, 0, 0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=depth,
                                        location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    return finish_mesh(obj, parent, mat, bevel)


def motion(obj, name, keys):
    """Author a named clip with Blender-space translate/rotate/scale transforms."""
    for frame, position, angles, scale in keys:
        obj.location = position
        obj.rotation_euler = tuple(map(math.radians, angles))
        obj.scale = scale
        for field in ("location", "rotation_euler", "scale"):
            obj.keyframe_insert(data_path=field, frame=frame)
    data = obj.animation_data
    action = data.action
    action.name = f"{name} / {obj.name}"
    track = data.nla_tracks.new()
    track.name = name
    track.strips.new(name, keys[0][0], action)
    track.mute = True
    data.action = None
    obj.location = keys[0][1]
    obj.rotation_euler = tuple(map(math.radians, keys[0][2]))
    obj.scale = keys[0][3]


def pose(frame, position=(0, 0, 0), angles=(0, 0, 0), scale=(1, 1, 1)):
    return frame, position, angles, scale


def save_asset(output, slug, materials, add_preview=None):
    folder = output / slug
    folder.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.frame_set(0)
    scene.render.engine = "BLENDER_EEVEE"
    bpy.ops.export_scene.gltf(
        filepath=str(folder / f"{slug}.glb"), export_format="GLB",
        export_animation_mode="NLA_TRACKS", export_extras=True,
        export_optimize_animation_keep_anim_object=True,
    )
    if add_preview:
        add_preview()
    enable_toon_preview(materials.values(), True)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_distance = 1.8
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / f"{slug}.blend"))
