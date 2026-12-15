"""Build five helmet and five class-fit armor previews across three armor profiles."""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_arc_carbine import block, finish_mesh, material, node
from equipment_asset import asset_root, cylinder, motion, output_directory, palette, pose, reset_scene, ring_surface, save_asset

CLASSES = {
    "assault": ("medium", (0.60, 0.28, 0.082), 1.00, -0.035, -0.053),
    "medic": ("light", (0.56, 0.027, 0.036), 1.01, 0.006, -0.021),
    "support": ("heavy", (0.51, 0.40, 0.12), 1.10, -0.052, -0.065),
    "engineer": ("medium", (0.70, 0.47, 0.089), 1.02, -0.030, -0.051),
    "recon": ("light", (0.25, 0.37, 0.30), 0.98, 0.004, -0.032),
}
HELMET_CROWN = {
    # Crown height, geometry drawn up behind the ears, and brow lift.
    "assault": (0.011, 0.000, 0.000),
    "medic": (0.019, 0.002, 0.006),
    "support": (0.014, -0.013, -0.005),
    "engineer": (0.028, -0.003, -0.007),
    "recon": (-0.006, 0.015, 0.011),
}


def helmet_surface(name, parent, mat, role, scale, side, rear):
    crown, ear_cut, brow = HELMET_CROWN[role]
    rings = []
    for amount, rx, ry, z in ((0, 0.124, 0.133, 0), (0.24, 0.129, 0.136, 0.051),
                              (0.64, 0.119, 0.126, 0.092), (0.88, 0.086, 0.090, 0.123),
                              (0.99, 0.036, 0.047, 0.137)):
        ring = []
        for i in range(24):
            angle = i * math.tau / 24
            forward = math.sin(angle)
            rim = (0.046 + brow) * max(0, forward) ** 2 + rear * max(0, -forward) ** 2 + (side + ear_cut) * abs(math.cos(angle)) ** 4
            ring.append((scale * rx * math.cos(angle), scale * ry * forward,
                         scale * (z + rim * (1 - amount) + crown * amount)))
        rings.append(ring)
    # Follow the outer dome back down at a smaller radius, leaving a hollow shell.
    inner = [[(x * 0.91, y * 0.91, z - 0.007) for x, y, z in ring] for ring in rings]
    vertices = [vertex for ring in rings + inner for vertex in ring]
    faces = [tuple(range(96, 120)), tuple(reversed(range(216, 240)))]
    for layer in (0, 120):
        for start in range(layer, layer + 96, 24):
            for i in range(24):
                j = (i + 1) % 24
                face = (start + i, start + j, start + 24 + j, start + 24 + i)
                faces.append(face if layer == 0 else tuple(reversed(face)))
    faces.extend((i, 120 + i, 120 + (i + 1) % 24, (i + 1) % 24) for i in range(24))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish_mesh(obj, parent, mat, 0.0016)


def medic_mark(parent, mats, location, yaw, size=1):
    patch = node("Medic cross patch", parent, location)
    patch.rotation_euler.z = yaw
    patch.scale = (size, size, size)
    block("Charcoal cross backing", patch, mats["rubber"], (0, 0, 0), (0.061, 0.012, 0.055), 0.006)
    block("Red cross upright", patch, mats["accent"], (0, 0.007, 0), (0.014, 0.004, 0.042), 0.002)
    block("Red cross arm left", patch, mats["accent"], (-0.014, 0.007, 0), (0.014, 0.004, 0.014), 0.001)
    block("Red cross arm right", patch, mats["accent"], (0.014, 0.007, 0), (0.014, 0.004, 0.014), 0.001)


def helmet_role_details(lid, mats, role, scale):
    if role == "assault":
        block("Cloth-covered brow", lid, mats["cloth"], (0, 0.117, 0.073), (0.192, 0.051, 0.037), 0.013)
        block("Square equipment bracket", lid, mats["graphite"], (0, 0.148, 0.085), (0.066, 0.020, 0.037), 0.005)
        block("Bracket inset", lid, mats["slate"], (0, 0.159, 0.086), (0.043, 0.006, 0.018), 0.003)
        for sign in (-1, 1):
            strap = block("Goggle strap", lid, mats["cloth"], (0.115 * sign, -0.059, 0.078),
                          (0.019, 0.114, 0.023), 0.006)
            strap.rotation_euler.z = -sign * 0.32
    elif role == "medic":
        trim = material("Dust grey rescue shell trim", (0.23, 0.245, 0.213))
        mats["rescue_trim"] = trim
        block("Rescue brow trim", lid, trim, (0, 0.121, 0.079), (0.185, 0.039, 0.029), 0.012)
        medic_mark(lid, mats, (0, 0.145, 0.095), 0)
        medic_mark(lid, mats, (0, -0.138, 0.081), math.pi, 0.83)
        for sign in (-1, 1):
            medic_mark(lid, mats, (sign * 0.128, 0.026, 0.078), -sign * math.pi / 2, 0.83)
    elif role == "support":
        block("Reinforced brow", lid, mats["graphite"], (0, 0.127, 0.051), (0.235, 0.054, 0.043), 0.010)
        block("Rear neck guard", lid, mats["graphite"], (0, -0.139, -0.040), (0.193, 0.041, 0.065), 0.012)
        for sign in (-1, 1):
            plate = block("Faceted cheek guard", lid, mats["olive"], (sign * 0.125, 0.018, -0.044),
                          (0.044, 0.095, 0.081), 0.014)
            plate.rotation_euler.z = sign * 0.28
            for z in (-0.061, -0.044, -0.027):
                block("Pressed cheek rib", lid, mats["slate"], (sign * 0.145, 0.020, z),
                      (0.006, 0.048, 0.005), 0.002)
    elif role == "engineer":
        visor = node("Raised workshop visor assembly", lid, (0, 0.111, 0.119))
        visor.rotation_euler.x = math.radians(24)
        block("Raised workshop visor", visor, mats["graphite"], (0, 0, 0), (0.230, 0.064, 0.052), 0.012)
        block("Visor amber edge", visor, mats["accent"], (0, 0.032, 0.006), (0.167, 0.010, 0.027), 0.005)
        for sign in (-1, 1):
            cylinder("Visor hinge", lid, mats["graphite"], (sign * 0.125, 0.077, 0.073), 0.027, 0.016, "x")
            cylinder("Hinge cap", lid, mats["slate"], (sign * 0.135, 0.077, 0.073), 0.014, 0.005, "x")
        block("Work light housing", lid, mats["graphite"], (-0.133, 0.061, 0.090), (0.034, 0.066, 0.037), 0.006)
        block("Frosted work light lens", lid, mats["ink"], (-0.133, 0.095, 0.090), (0.025, 0.006, 0.025), 0.003)
    else:
        block("Low-profile fabric crown band", lid, mats["cloth"], (0, -0.007, 0.128), (0.093, 0.144, 0.021), 0.008)
        block("Folded observation bracket", lid, mats["graphite"], (0.061, 0.092, 0.104), (0.041, 0.089, 0.022), 0.006)
        cylinder("Observation bracket hinge", lid, mats["slate"], (0.061, 0.133, 0.105), 0.010, 0.043, "x")
        for sign in (-1, 1):
            block("Triangular fabric pull", lid, mats["cloth"], (sign * 0.102, -0.071, 0.089), (0.028, 0.074, 0.010), 0.004)
    for sign in (-1, 1):
        x = sign * scale * 0.119
        for idx in range(3):
            nick = block("Scuffed rail edge", lid, mats["slate"], (x + sign * .011, -.073 + idx * .007, .019 + idx * .005),
                         (.0025, .012 - idx * .002, .0024), .0008)
            nick.rotation_euler.x = sign * 0.28


def fit_proxy(kind):
    collection = bpy.data.collections.new("Rig fit reference (editor only)")
    bpy.context.scene.collection.children.link(collection)
    if kind == "helmet":
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.11, segments=24, ring_count=12)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1)
        bpy.context.object.dimensions = (0.38, 0.22, 0.40)
    proxy = bpy.context.object
    proxy.name = "Game02 head fit" if kind == "helmet" else "Game02 chest fit"
    proxy.display_type = "WIRE"
    proxy.hide_render = True
    for old in list(proxy.users_collection):
        old.objects.unlink(proxy)
    collection.objects.link(proxy)


def build_helmet(output, role, scale, side, rear, accent_color):
    reset_scene()
    mats = palette()
    mats["accent"] = material(f"{role.title()} identification", accent_color)
    slug = f"helmet-{role}"
    root = asset_root(slug)
    root["head_proxy_radius"] = 0.11
    node("socket_head", root)
    lid = node("helmet_detachable", root)
    node("socket_debris_origin", lid, (0, 0, 0.05))
    if role == "medic":
        mats["rescue_shell"] = material("Grey-green rescue shell", (0.133, 0.148, 0.125))
    helmet_surface("Hollow faceted shell", lid, mats.get("rescue_shell", mats["olive"]), role, scale, side, rear)
    for sign in (-1, 1):
        x = sign * scale
        block("Side mounting rail", lid, mats["graphite"], (x * 0.122, -0.026, 0.025),
              (0.015, 0.114 if role not in ("medic", "recon") else 0.077, 0.026), 0.005)
        for y in (-0.062, -0.031, 0.0):
            cylinder("Rail fastener", lid, mats["slate"], (x * 0.131, y, 0.024), 0.003, 0.002, "x", 8)
        block(f"Team panel {'left' if sign < 0 else 'right'}", lid, mats["team"], (x * 0.125, -0.023, 0.058),
              (0.006, 0.049, 0.022), 0.003)
        if role in ("assault", "support"):
            block("Ear guard", lid, mats["graphite"], (x * 0.108, -0.035, -0.022),
                  (0.038, 0.092, 0.068 if role == "support" else 0.041), 0.012)
        if role == "recon":
            block("Inset earpiece", lid, mats["rubber"], (x * 0.103, 0.003, -0.013), (0.024, 0.046, 0.050), 0.007)
    block("Role insert", lid, mats["accent"], (0, 0.128 * scale, 0.073), (0.057, 0.016, 0.025), 0.004)
    block("Rear retention housing", lid, mats["graphite"], (0, -0.128 * scale, 0.009), (0.085, 0.027, 0.049), 0.008)
    helmet_role_details(lid, mats, role, scale)
    motion(lid, "knock_off", [pose(0), pose(7, (0.079, -0.036, 0.145), (26, -20, 17)),
                              pose(24, (0.34, -0.14, 0.33), (105, -85, 49)),
                              pose(58, (0.62, -0.29, -0.44), (205, -135, 95))])
    save_asset(output, slug, mats, lambda: fit_proxy("helmet"))


def plate(name, root, mat, width, height, y, thickness):
    outline = [(-0.74, -1), (0.74, -1), (1, -0.72), (1, 0.52),
               (0.66, 1), (-0.66, 1), (-1, 0.52), (-1, -0.72)]
    return ring_surface(name, root, mat, [
        [(x * width * flare / 2, y + depth, z * height * flare / 2) for x, z in reversed(outline)]
        for depth, flare in ((-thickness / 2, 0.94), (0, 1), (thickness / 2, 0.90))
    ], 0.003)


def fitted_shoulder_strap(root, mat, x, end_height):
    rings = []
    for depth, height in ((-0.134, end_height), (-0.086, 0.167), (0, 0.177),
                          (0.086, 0.165), (0.138, end_height)):
        rings.append([(x + dx, depth, height + dz) for dx, dz in
                      ((-0.0295, -0.013), (-0.0295, 0.013), (0.0295, 0.013), (0.0295, -0.013))])
    return ring_surface("Padded shoulder strap", root, mat, rings, 0.004)


def build_armor(output, role, profile, accent_color):
    reset_scene()
    mats = palette()
    mats["accent"] = material(f"{role.title()} identification", accent_color)
    mats["thread"] = material("Worn green stitching", (0.126, 0.146, 0.100))
    slug = f"armor-{role}-{profile}"
    root = asset_root(slug)
    root["armor_profile"] = profile
    node("socket_chest", root)
    node("socket_front_panel", root, (0, 0.17, 0.08))
    node("socket_back_panel", root, (0, -0.16, 0.04))
    width, height, depth = {"light": (0.275, 0.277, 0.038), "medium": (0.326, 0.332, 0.052),
                            "heavy": (0.358, 0.369, 0.072)}[profile]
    fitted = role in ("recon", "support")
    front_fill, rear_fill = (0.027, 0.024) if fitted else (0, 0)
    plate("Front shaped plate carrier", root, mats["olive"], width, height,
          0.124 + (depth - front_fill) / 2, depth + front_fill)
    plate("Rear shaped plate carrier", root, mats["graphite"], width * 0.96, height,
          -0.119 - (depth - rear_fill) / 2, depth + rear_fill)
    front = 0.124 + depth
    for sign in (-1, 1):
        x = sign * width * 0.36
        end_height = height * 0.44
        if fitted:
            fitted_shoulder_strap(root, mats["cloth"], x, end_height)
        else:
            block("Padded shoulder strap", root, mats["cloth"], (x, 0, 0.191), (0.059, 0.271, 0.033), 0.008)
        block("Shoulder buckle", root, mats["slate"], (x, 0.121, end_height + 0.013 if fitted else 0.165),
              (0.042, 0.029, 0.035), 0.005)
        band_x = 0.148 if fitted else 0.197
        band_width = 0.025 if profile == "light" else 0.04
        block("Side cummerbund", root, mats["rubber"], (sign * band_x, 0, -0.079),
              (band_width, 0.242, 0.082), 0.006)
        block("Side closure tab", root, mats["olive"], (sign * width / 2, 0.103, -0.075),
              (0.086, 0.063, 0.075), 0.009)
        for offset in (-0.017, 0.017):
            block("Shoulder seam", root, mats["thread"], (x + offset, 0 if fitted else -0.014, 0.190 if fitted else 0.207),
                  (0.003, 0.030 if fitted else 0.181, 0.002), 0.001)
        for y in (-0.069, -0.037, -0.005, 0.027):
            edge_x = sign * (band_x + band_width / 2)
            seam = block("Cummerbund stitch", root, mats["thread"], (edge_x, y, -0.057),
                         (0.003, 0.014, 0.004), 0.001)
            seam.rotation_euler.x = sign * 0.18
    for i in range(3):
        block("Carrier webbing stitch", root, mats["cloth"], (0, front + 0.002, 0.025 + i * 0.023),
              (width * 0.80, 0.009, 0.011), 0.002)
    block("Team panel front", root, mats["team"], (-width * 0.21, front + 0.007, 0.113),
          (0.071, 0.014, 0.034), 0.003)
    block("Team panel rear", root, mats["team"], (0, -0.125 - depth, 0.112), (0.107, 0.011, 0.031), 0.003)
    block("Class stripe", root, mats["accent"], (width * 0.23, front + 0.006, 0.109),
          (0.057, 0.011, 0.029), 0.003)
    load = {
        "assault": [(-0.086, 0.047, 0.122), (-0.025, 0.047, 0.122), (0.048, 0.047, 0.122)],
        "medic": [(-0.054, 0.106, 0.110), (0.072, 0.073, 0.085)],
        "support": [(-0.086, 0.131, 0.118), (0.061, 0.124, 0.118)],
        "engineer": [(-0.075, 0.098, 0.095), (0.062, 0.082, 0.125)],
        "recon": [(-0.079, 0.065, 0.087), (0.012, 0.067, 0.085), (0.09, 0.039, 0.112)],
    }[role]
    for i, (x, pouch_width, pouch_height) in enumerate(load):
        block(f"Role pouch {i + 1}", root, mats["cloth"], (x, front + 0.024, -0.067),
              (pouch_width, 0.054, pouch_height), 0.008)
        block(f"Pouch flap {i + 1}", root, mats["olive"], (x, front + 0.033, -0.069 + pouch_height / 2),
              (pouch_width * 1.02, 0.059, 0.023), 0.005)
        block(f"Pouch pull {i + 1}", root, mats["accent"], (x, front + 0.066, -0.077 + pouch_height / 2),
              (0.013, 0.007, 0.025), 0.002)
        for sign in (-1, 1):
            block("Pouch stitched seam", root, mats["thread"],
                  (x + sign * pouch_width * 0.36, front + 0.051, -0.074),
                  (0.002, 0.003, pouch_height * 0.71), 0.001)
        block("Pouch flap edge stitching", root, mats["thread"],
              (x, front + 0.063, -0.075 + pouch_height / 2), (pouch_width * 0.82, 0.002, 0.003), 0.001)
    if profile == "heavy":
        block("Segmented lower panel", root, mats["graphite"], (0, 0.155, -0.190), (0.275, 0.054, 0.081), 0.012)
        for x in (-0.093, 0, 0.093):
            block("Lower panel raised tile", root, mats["olive"], (x, 0.185, -0.189), (0.081, 0.017, 0.067), 0.008)
    if role == "medic":
        medic_mark(root, mats, (-0.054, front + 0.053, -0.068), 0, 0.73)
    elif role == "engineer":
        for y in (-0.053, 0.0, 0.053):
            block("Utility loop tab", root, mats["accent"], (0.208, y, -0.128), (0.013, 0.021, 0.030), 0.003)
    elif role == "recon":
        block("Low-profile rear radio pouch", root, mats["cloth"], (0.092, -0.178, 0.017), (0.061, 0.053, 0.144), 0.009)
        block("Flat antenna keeper", root, mats["rubber"], (0.091, -0.204, 0.057), (0.024, 0.012, 0.153), 0.004)
    elif role == "assault":
        for x in (-0.106, -0.054, 0.060, 0.112):
            block("Rear webbing ladder", root, mats["cloth"], (x, -0.179, -0.040), (0.017, 0.013, 0.165), 0.003)
    save_asset(output, slug, mats, lambda: fit_proxy("armor"))


def build_lineup(output):
    scene = reset_scene()
    scene.render.engine = "BLENDER_EEVEE"
    for index, (role, (profile, *_)) in enumerate(CLASSES.items()):
        class_root = node(role.title())
        class_root.location.x = (index - 2) * 0.53
        for slug, height in ((f"helmet-{role}", 0.34), (f"armor-{role}-{profile}", 0)):
            path = output / slug / f"{slug}.blend"
            with bpy.data.libraries.load(str(path)) as (source, imported):
                imported.objects = [name for name in source.objects if not name.startswith("Game02 ")]
            asset = next(obj for obj in imported.objects if obj.name == slug)
            for obj in imported.objects:
                scene.collection.objects.link(obj)
            asset.parent = class_root
            asset.location.z = height
        text = bpy.data.curves.new(f"{role.title()} label", "FONT")
        text.body = f"{role.upper()} / {profile.upper()}"
        text.align_x = "CENTER"
        text.size = 0.039
        label = bpy.data.objects.new(text.name, text)
        scene.collection.objects.link(label)
        label.parent = class_root
        label.location = (0, 0.18, -0.29)
        label.rotation_euler = (math.pi / 2, 0, math.pi)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                region = area.spaces.active.region_3d
                region.view_location = (0, 0, 0.10)
                region.view_rotation = Vector((0.05, 1, 0.20)).to_track_quat("Z", "Y")
                region.view_distance = 3.2
                region.view_perspective = "ORTHO"
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "soldier-protection-lineup.blend"))


if __name__ == "__main__":
    output = output_directory()
    extra = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    armor_roles = extra[1:]
    if set(armor_roles) - CLASSES.keys():
        raise ValueError(f"Unknown armor roles: {armor_roles}")
    for role, (profile, accent, scale, side, rear) in CLASSES.items():
        if not armor_roles:
            build_helmet(output, role, scale, side, rear, accent)
        if not armor_roles or role in armor_roles:
            build_armor(output, role, profile, accent)
    build_lineup(output)
