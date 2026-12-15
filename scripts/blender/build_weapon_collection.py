"""Original game-only weapon meshes and preview animations."""

import math
import sys
from pathlib import Path

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_arc_carbine import arc_carbine_materials, block, finish_mesh, node, shell
from equipment_asset import asset_root, cylinder, motion, output_directory, palette, pose, reset_scene, ring_surface, save_asset

RIFLES = {
    # Tail, forward extent, shroud length, receiver width, magazine profile, sight.
    "assault-rifle": (0.32, 0.63, 0.39, 0.093, "curved", "post"),
    "short-barrel-rifle": (0.25, 0.39, 0.28, 0.086, "curved", "hood"),
    "submachine-gun": (0.23, 0.29, 0.17, 0.082, "stick", "hood"),
    "light-machine-gun": (0.38, 0.70, 0.43, 0.121, "box", "post"),
    "bolt-action-rifle": (0.39, 0.76, 0.49, 0.076, "flush", "long"),
    "designated-marksman-rifle": (0.35, 0.67, 0.44, 0.101, "short", "medium"),
}
RIFLE_MARKS = {
    "assault-rifle": "LINE / 03", "short-barrel-rifle": "PATROL / 04", "submachine-gun": "CQC / 05",
    "light-machine-gun": "SUPPORT / 06", "bolt-action-rifle": "RANGE / 07", "designated-marksman-rifle": "WATCH / 08",
}
OPTIC_READY = {"assault-rifle", "short-barrel-rifle", "bolt-action-rifle", "designated-marksman-rifle"}


def stencil(parent, mat, text, location, size):
    font = bpy.data.curves.new(text, "FONT")
    font.body = text
    font.align_x = "CENTER"
    font.size = size
    obj = bpy.data.objects.new(f"Stencil {text}", font)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = location
    obj.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    obj.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")


def sling_tab(parent, mat, location, size=1):
    tab = node("Exterior sling tab", parent, location)
    for y in (-0.012, 0.012):
        block("Sling tab post", tab, mat, (0.004 * size, y * size, 0),
              (0.012 * size, 0.006 * size, 0.018 * size), 0.002)
    block("Sling tab bar", tab, mat, (0.011 * size, 0, 0.005 * size),
          (0.006 * size, 0.025 * size, 0.009 * size), 0.002)


def scuff(parent, mat, x, y, z, sign):
    for i, size in enumerate((0.014, 0.006, 0.010)):
        mark = block("Paint edge wear", parent, mat, (sign * x, y + 0.012 * i, z - 0.003 * i),
                     (0.0016, size, 0.0019), 0.0006)
        mark.rotation_euler.x = 0.31 * sign


def rifle_details(rig, mats, slug, width, end, tail):
    face = width * .50
    stencil(rig, mats["ink"], RIFLE_MARKS[slug], (face + .0067, -.033, .036), .011 if width >= .09 else .009)
    sling_tab(rig, mats["slate"], (width * .38, -tail + .051, .012))
    for sign in (-1, 1):
        scuff(rig, mats["slate"], face + .001, -.131, .053, sign)
        scuff(rig, mats["slate"], width * .427, end - .072, .065, sign)
        for i in range(5):
            block("Hand grip textured ribs", rig, mats["cloth"], (sign * width * .251, -.107 + i * .003, -.138 + i * .013),
                  (.004, .028, .0045), .0015)
        for i in range(4):
            block("Butt pad edge tread", rig, mats["cloth"], (sign * width * .423, -tail, -.025 + i * .016),
                  (.005, .020, .004), .0012)
    if slug == "assault-rifle":
        block("Reinforced lower handguard insert", rig, mats["rubber"], (0, .234, -.046), (.074, .161, .018), .006)
        for y in (.180, .208, .236, .264, .292):
            block("Handguard traction rib", rig, mats["graphite"], (0, y, -.055), (.077, .007, .007), .002)
    elif slug == "short-barrel-rifle":
        block("Compact stock adjustment cheek", rig, mats["graphite"], (0, -.195, .027), (.077, .110, .037), .006)
        block("Hand stop contour", rig, mats["graphite"], (0, .225, -.038), (.065, .030, .041), .008)
    elif slug == "submachine-gun":
        block("Short ribbed polymer shroud", rig, mats["cloth"], (0, .135, -.025), (.075, .082, .045), .007)
        for y in (.109, .129, .149, .169):
            block("Wraparound shroud rib", rig, mats["rubber"], (0, y, -.047), (.076, .008, .015), .003)
    elif slug == "light-machine-gun":
        for sign in (-1, 1):
            brace = block("Stowed bipod leg", rig, mats["graphite"], (sign * .050, .345, -.050),
                          (.018, .181, .021), .004)
            brace.rotation_euler.z = sign * .080
            block("Bipod rubber foot", rig, mats["rubber"], (sign * .057, .258, -.051), (.029, .028, .032), .005)
        block("Carry handle grip sleeve", rig, mats["rubber"], (0, .112, .124), (.056, .098, .022), .004)
    elif slug == "bolt-action-rifle":
        block("Stitched cheek pad", rig, mats["cloth"], (0, -.272, .067), (.080, .150, .020), .007)
        for sign in (-1, 1):
            block("Cheek pad seam", rig, mats["slate"], (sign * .038, -.269, .073), (.004, .120, .003), .001)
        block("Checkered grip insert", rig, mats["cloth"], (0, .265, -.040), (.071, .214, .021), .003)
    else:
        block("Adjustable raised cheek rest", rig, mats["graphite"], (0, -.247, .063), (.091, .164, .051), .007)
        for y in (-.299, -.217):
            cylinder("Cheek rest knob", rig, mats["slate"], (.048, y, .051), .010, .013, "x", 10)
        block("Wide fore-end grip panel", rig, mats["rubber"], (0, .263, -.041), (.083, .190, .021), .006)


def firearm_sockets(root, pose_node, support, front, sight, barrel=None):
    node("socket_primary_hand", pose_node, (0, -0.084, -0.081))
    front_node = barrel if barrel is not None else pose_node
    front_offset = barrel.location.z if barrel is not None else 0
    node("socket_support_hand", front_node, (0, support, -0.024 - front_offset))
    node("socket_muzzle", front_node, (0, front, 0.041 - front_offset))
    node("socket_aim", pose_node, sight)
    node("socket_world_grip", root, (0, -0.084, -0.081))


def firearm_cues(rig, heavy=False):
    motion(rig, "ready", [pose(0), pose(14, (0.001, 0, 0.003), (0.35, 0, 0)), pose(30)])
    motion(rig, "aim", [pose(0), pose(15, (-0.024, 0.013, 0.023))])
    motion(rig, "recoil", [pose(0), pose(3, (0, -0.029 if heavy else -0.018, 0.004),
                                               (6 if heavy else 4, 0, 0)), pose(13)])


def scope_ring(name, parent, mat, center, axis, depth, outer, inner):
    sides = 24
    vertices = [(radius * math.cos(angle), y, axis + radius * math.sin(angle))
                for radius, y in ((outer, center + depth / 2), (outer, center - depth / 2),
                                  (inner, center - depth / 2), (inner, center + depth / 2))
                for angle in (math.tau * i / sides for i in range(sides))]
    faces = [(row * sides + i, row * sides + (i + 1) % sides,
              ((row + 1) % 4) * sides + (i + 1) % sides, ((row + 1) % 4) * sides + i)
             for row in range(4) for i in range(sides)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    finish_mesh(obj, parent, mat, .001)


def sighting(parent, mats, kind):
    if kind in ("long", "medium"):
        length = 0.30 if kind == "long" else 0.20
        axis = 0.137 if kind == "long" else 0.125
        for y in (-0.028, 0.070):
            block("Optic saddle", parent, mats["graphite"], (0, y, 0.092), (0.062, 0.037, 0.047), 0.006)
        if kind == "long":
            scope_ring("Open optic tube", parent, mats["graphite"], 0.030, axis, length, 0.026, 0.019)
        else:
            cylinder("Optic tube", parent, mats["graphite"], (0, 0.030, axis), 0.026, length, "y")
        for sign, radius in ((-1, 0.031), (1, 0.036)):
            end = 0.030 + sign * length / 2
            if kind == "long":
                scope_ring("Open optic bell", parent, mats["slate"], end, axis, 0.040, radius, radius * 0.70)
                scope_ring("Tinted lens rim", parent, mats["optic"], end + sign * 0.012, axis, 0.006,
                           radius * 0.74, radius * 0.64)
            else:
                cylinder("Optic end bell", parent, mats["slate"], (0, end, axis), radius, 0.040, "y")
                cylinder("Tinted optic glass", parent, mats["team"], (0, end + sign * 0.020, axis),
                         radius * 0.68, 0.002, "y")
        cylinder("Turret cap", parent, mats["rubber"], (0, 0.032, axis + 0.026), 0.016, 0.020)
        return axis
    for y in (-0.084, 0.161):
        block("Sight base", parent, mats["graphite"], (0, y, 0.088), (0.047, 0.037, 0.021), 0.003)
        if kind == "hood":
            cylinder("Hood silhouette", parent, mats["slate"], (0, y, 0.107), 0.014, 0.017, "y")
        else:
            for side in (-1, 1):
                block("Sight blade ear", parent, mats["slate"], (side * 0.012, y, 0.106),
                      (0.005, 0.014, 0.023), 0.001)
        block("Sight insert", parent, mats["ink"], (0, y - 0.010, 0.106), (0.006, 0.004, 0.005), 0.001)
    return 0.106


def trim(parent, mats, width, end, front):
    for sign in (-1, 1):
        x = sign * width * 0.40
        for i in range(5):
            block("Inset shroud vent", parent, mats["rubber"], (x, 0.196 + (end - 0.20) * i / 5, 0.051),
                  (0.007, 0.026, 0.012), 0.002)
        for y in (-0.099, 0.070, end - 0.025):
            cylinder("Recessed panel fastener", parent, mats["slate"], (sign * width / 2, y, 0.043),
                     0.0045, 0.003, "x", 10)
    cylinder("Dark display tube", parent, mats["graphite"], (0, (end + front) / 2, 0.041),
             0.015, front - end, "y")
    cylinder("Front collar", parent, mats["slate"], (0, front - 0.030, 0.041), 0.024, 0.057, "y")
    cylinder("Recessed black cap", parent, mats["rubber"], (0, front - 0.001, 0.041), 0.018, 0.002, "y", 12)


def magazine_shape(mag, mats, style):
    if style == "box":
        block("Side feed box", mag, mats["olive"], (-0.049, 0.104, -0.109), (0.148, 0.176, 0.119), 0.014)
        block("Box closure", mag, mats["graphite"], (-0.053, 0.104, -0.052), (0.155, 0.181, 0.026), 0.006)
        for y in (0.045, 0.077, 0.108, 0.139, 0.167):
            block("Pressed box rib", mag, mats["slate"], (-0.124, y, -0.103), (0.011, 0.006, 0.065), 0.003)
        return (-0.110, 0.107, -0.127)
    lows = {"curved": -0.205, "stick": -0.235, "short": -0.147, "flush": -0.090}
    low = lows[style]
    shift = 0.032 if style == "curved" else 0.009
    shell("Detachable feed silhouette", mag, mats["graphite"], 0.055 if style != "stick" else 0.040,
          [(0.007, -0.045), (0.071, -0.045), (0.070 + shift, low + 0.009),
           (0.063 + shift, low), (0.008 + shift, low), (0.005, -0.078)])
    block("Basepad", mag, mats["rubber"], (0, 0.039 + shift, low), (0.059, 0.073, 0.015), 0.003)
    if style != "flush":
        for sign in (-1, 1):
            for y in (0.025 + shift / 2, 0.051 + shift / 2):
                block("Pressed feed rib", mag, mats["slate"],
                      (sign * (0.028 if style != "stick" else 0.020), y, (low - 0.055) / 2),
                      (0.004, 0.006, (-0.073 - low) * 0.73), 0.001)
    return (-0.021, 0.039 + shift, low + 0.016)


def reload_rifle(rig, magazine, action, style, has_cycle):
    to_mag = (-0.018, -0.027, -0.038)
    magazine_out = (-0.032, -0.022, -0.104 if style == "box" else -0.12)
    for name in ("reload", "reload_empty"):
        if name == "reload_empty" and not has_cycle:
            continue
        end = 69 if name == "reload_empty" else 52
        motion(rig, name, [pose(0), pose(12, to_mag, (-8, 0, 8)), pose(37, to_mag, (-9, 0, 8)), pose(end)])
        motion(magazine, name, [pose(0), pose(12), pose(23, magazine_out, (-12, 0, 5)),
                                 pose(29, magazine_out, (-6, 0, -3)), pose(40), pose(end)])
        if name == "reload_empty":
            motion(action, name, [pose(0), pose(43), pose(49, (0, -0.043, 0), (0, 24, 0)),
                                  pose(55, (0, -0.043, 0)), pose(62), pose(end)])


def build_rifle(output, slug, specs):
    reset_scene()
    if slug == "bolt-action-rifle":
        arc = arc_carbine_materials()
        mats = {**arc, "slate": arc["alloy"], "rubber": arc["dark"], "cloth": arc["olive"],
                "ink": arc["marking"], "team": arc["marking"]}
    else:
        mats = palette()
    tail, front, end, width, mag_style, optic = specs
    root = asset_root(slug)
    rig = node("weapon_pose", root)
    action = node("visual_action", rig)
    mag = node("magazine", rig)
    shell("Armored receiver", rig, mats["graphite"], width,
          [(-0.175, -0.051), (-0.112, -0.066), (0.128, -0.049),
           (0.155, 0.060), (0.116, 0.078), (-0.167, 0.071)])
    stock_low = -0.086 if slug != "bolt-action-rifle" else -0.116
    shell("Stock silhouette", rig, mats["olive"], width * 0.78,
          [(-tail, stock_low), (-0.211, stock_low + 0.012), (-0.131, -0.046),
           (-0.131, 0.043), (-tail + 0.015, 0.043), (-tail, 0.023)])
    block("Rubber shoulder pad", rig, mats["rubber"], (0, -tail, stock_low / 2 + 0.020),
          (width * 0.84, 0.024, 0.047 - stock_low), 0.009)
    shell("Fore-end", rig, mats["olive"], width * 0.85,
          [(0.105, -0.047), (end - 0.033, -0.034), (end, -0.017),
           (end, 0.060), (end - 0.027, 0.074), (0.103, 0.071)])
    shell("Sculpted hand grip", rig, mats["rubber"], width * 0.50,
          [(-0.138, -0.159), (-0.073, -0.162), (-0.043, -0.059),
           (-0.091, -0.049), (-0.114, -0.064)])
    block("Thick lower grip bridge", rig, mats["graphite"], (0, -0.004, -0.086),
          (width * 0.38, 0.088, 0.017), 0.006)
    block("Closed side detail panel", rig, mats["slate"], (width / 2, -0.036, 0.041),
          (0.012, 0.117, 0.033), 0.004)
    block("Moving detail tab", action, mats["rubber"], (width / 2 + 0.010, 0.004, 0.039),
          (0.027, 0.023, 0.014), 0.003)
    if slug == "submachine-gun":
        for side in (-1, 1):
            block("Compact cheek strut", rig, mats["graphite"], (side * 0.038, -0.194, 0.022),
                  (0.009, 0.110, 0.011), 0.002)
    if mag_style == "box":
        block("Carry handle bridge", rig, mats["graphite"], (0, 0.112, 0.120), (0.050, 0.134, 0.017), 0.005)
        block("Carry handle heel", rig, mats["graphite"], (0, 0.166, 0.103), (0.044, 0.021, 0.050), 0.005)
    if slug == "bolt-action-rifle":
        cylinder("Side lift knob", action, mats["slate"], (width / 2 + 0.030, -0.061, 0.022),
                 0.013, 0.037, "x")
        block("Raised cheek wedge", rig, mats["cloth"], (0, -0.270, 0.051), (0.072, 0.140, 0.032), 0.006)
        motion(action, "cycle", [pose(0), pose(9, angles=(0, 30, 0)), pose(18, (0, -0.066, 0), (0, 30, 0)),
                                 pose(26, (0, -0.066, 0), (0, 20, 0)), pose(40)])
    if slug in OPTIC_READY:
        block("Optic rail", rig, mats["graphite"], (0, 0.023, 0.084), (0.062, 0.116, 0.014), 0.002)
        node("socket_optic_mount", rig, (0, 0.023, 0.091))
        axis = sighting(node("factory_sight", rig), mats, optic)
    else:
        axis = sighting(rig, mats, optic)
    trim(rig, mats, width, end, front)
    mark = block("Category panel", rig, mats["team"], (-width / 2, -0.052, 0.019), (0.006, 0.074, 0.024), 0.002)
    mark["category"] = slug
    rifle_details(rig, mats, slug, width, end, tail)
    node("socket_magazine_hand", mag, magazine_shape(mag, mats, mag_style))
    node("socket_action_hand", action, (width / 2 + 0.024, -0.012, 0.027))
    firearm_sockets(root, rig, end * 0.74, front, (0, -.14 if optic == "long" else front / 2, axis))
    firearm_cues(rig, mag_style == "box")
    reload_rifle(rig, mag, action, mag_style, has_cycle=True)
    save_asset(output, slug, mats)


def launcher_sight(rig, moving, mats, rocket, front):
    x, height, rear, fore = 0, .106, -.092, front * .78
    sight = rig
    if rocket:
        x, height, rear, fore = -.200, .122, -.184, -.056
        rail_center = (rear + fore) / 2
        block("Left optic rail", rig, mats["graphite"], (x, rail_center, .083), (.047, .167, .010), .002)
        for y in (rear, fore):
            arm = block("Offset sight bracket", rig, mats["slate"], (-.125, y, .064), (.153, .014, .011), .002)
            arm.rotation_euler.y = math.radians(14)
        node("socket_optic_mount", rig, (x, rear, .088))
        sight = node("factory_sight", rig)
    for y in (rear, fore):
        front_on_barrel = not rocket and y == fore
        parent = node("front_sight", moving) if front_on_barrel else sight
        local_height = height - moving.location.z if front_on_barrel else height
        block("Stamped iron sight foot", parent, mats["graphite"], (x, y, local_height - .019), (.061, .041, .027), .004)
        for sign in (-1, 1):
            block("Open iron sight ear", parent, mats["slate"], (x + sign * .021, y, local_height + .003),
                  (.009, .019, .027), .003)
            cylinder("Sight hinge head", parent, mats["rubber"], (x + sign * .031, y, local_height - .016), .008, .007, "x")
        block("Flat iron sight post", parent, mats["graphite"], (x, y, local_height), (.007, .012, .020), .002)
    return (x, rear if rocket else (front + .004) / 2, height)


def launcher_reload(rig, moving, mats, radius, rocket):
    cylinder("Recessed loading port", moving, mats["rubber"], (0, -.002, 0), radius * .82, .006, "y", 20)
    carrier = node("rocket_reload_carrier", rig)
    if rocket:
        round_model = node("rocket_round", carrier)
        ring_surface("Round silhouette", round_model, mats["olive"], [
            [(r * math.cos(i * math.tau / 16), y, -r * math.sin(i * math.tau / 16)) for i in range(16)]
            for r, y in ((.036, -.115), (.044, -.092), (.043, .049), (.030, .087), (.008, .119))
        ])
        cylinder("Round identification band", round_model, mats["ink"], (0, .036, 0), .044, .017, "y")
        cylinder("Round tail cap", round_model, mats["graphite"], (0, -.100, 0), .044, .025, "y")
    node("socket_reload_hand", carrier, (-.022, -.035, -.029))
    opened = (0, .146 if rocket else .119, .037)
    angle = -36
    tilt = math.radians(angle)

    def along_port(distance):
        return (0, opened[1] + distance * math.cos(tilt), opened[2] + distance * math.sin(tilt))

    offscreen = (-.27, -.12, -.175)
    motion(carrier, "reload", [
        pose(0, offscreen, (-10, 0, -40)), pose(19, offscreen, (-10, 0, -40)),
        pose(25, (-.17, -.011, .053), (-18, 0, -25)), pose(32, along_port(-.145), (angle, 0, 0)),
        pose(44, along_port(.117), (angle, 0, 0)), pose(57, along_port(.117), (angle, 0, 0)),
    ])
    seat = (0, 0, .041)
    motion(moving, "reload", [
        pose(0, seat), pose(11, seat), pose(24, opened, (angle, 0, 0)),
        pose(44, opened, (angle, 0, 0)), pose(54, seat), pose(57, seat),
    ])


def build_launcher(output, kind):
    reset_scene()
    mats = palette()
    root = asset_root(kind)
    rig = node("weapon_pose", root)
    rocket = kind == "rocket-launcher"
    front, radius = (0.53, 0.080) if rocket else (0.39, 0.058)
    moving = node("reload_visual", rig, (0, 0.0, 0.041))
    cylinder("Matte steel tube", moving, mats["olive" if rocket else "graphite"], (0, front / 2, 0), radius, front, "y", 24)
    cylinder("Machined front lip", moving, mats["slate"], (0, front - .014, 0), radius + .006, .028, "y", 24)
    cylinder("Dark recessed face", moving, mats["rubber"], (0, front + .001, 0), radius * .82, .004, "y", 24)
    if rocket:
        rear = -.545
        cylinder("Matched rear tube", rig, mats["olive"], (0, rear / 2, .041), radius, -rear, "y", 24)
        cylinder("Pressed rear sleeve", rig, mats["graphite"], (0, rear + .048, .041), radius + .012, .095, "y", 20)
        cylinder("Rear black inset", rig, mats["rubber"], (0, rear, .041), radius * .88, .005, "y")
        for y in (-.283, -.251, -.110, -.078):
            cylinder("Cloth wrap seam", rig, mats["cloth"], (0, y, .041), radius + .006, .017, "y", 20)
        block("Woven shoulder saddle", rig, mats["cloth"], (0, -.194, -.050), (.111, .239, .041), .013)
        node("socket_shoulder", rig, (0, -.194, -.0705))
        for y in (-.260, -.142):
            block("Shoulder saddle cross strap", rig, mats["rubber"], (0, y, -.065), (.118, .025, .019), .005)
        cylinder("Forward retention band", moving, mats["graphite"], (0, .206, 0), radius + .009, .038, "y", 20)
        cylinder("Faded inspection stripe", moving, mats["ink"], (0, .412, 0), radius + .0015, .012, "y", 24, .0005)
        sling_tab(moving, mats["slate"], (radius, .207, .012), 1.2)
        stencil(moving, mats["ink"], "FIELD / RW-02", (radius + .002, .316, .008), .013)
    else:
        shell("Conventional shoulder stock", rig, mats["olive"], .084,
              [(-.244, -.086), (-.169, -.070), (-.061, -.037), (-.030, -.015),
               (-.037, .059), (-.103, .049), (-.244, .035)])
        block("Rubber butt pad", rig, mats["rubber"], (0, -.248, -.021), (.092, .027, .130), .009)
        block("Stock cheek inset", rig, mats["cloth"], (0, -.172, .043), (.080, .113, .024), .006)
        block("Break-action receiver silhouette", rig, mats["slate"], (0, -.033, .022), (.107, .120, .094), .011)
        cylinder("Plain breech collar", moving, mats["slate"], (0, .031, 0), radius + .009, .057, "y", 20)
        block("Ribbed polymer fore-end", moving, mats["olive"], (0, .154, -.055), (.110, .175, .058), .013)
        for y in (.088, .112, .136, .16, .184, .208, .232):
            block("Fore-end traction rib", moving, mats["rubber"], (0, y, -.075), (.113, .009, .023), .004)
        cylinder("Receiver side pin cap", rig, mats["graphite"], (.055, -.001, .011), .015, .009, "x")
        sling_tab(rig, mats["slate"], (.040, -.205, -.043))
        stencil(moving, mats["ink"], "FIELD / GL-01", (radius + .001, .272, .007), .011)
    shell("Lower hand grip", rig, mats["rubber"], 0.053,
          [(-0.127, -0.156), (-0.065, -0.151), (-0.043, -0.015), (-0.102, -0.003)])
    if rocket:
        block("Molded underside hand rest", rig, mats["rubber"], (0, .139, -.043), (.109, .174, .042), .011)
    block("Lower bridge silhouette", rig, mats["graphite"], (0, -.021, -.088), (.049, .072, .018), .004)
    block("Rounded front of grip guard", rig, mats["graphite"], (0, .014, -.059), (.046, .016, .065), .006)
    for sign in (-1, 1):
        scuff(moving, mats["slate"], radius + .001, front - .089, .014, sign)
        scuff(rig, mats["slate"], .041 if not rocket else radius + .001, -.245, .038, sign)
    firearm_sockets(root, rig, 0.16, front + 0.004, launcher_sight(rig, moving, mats, rocket, front),
                    None if rocket else moving)
    firearm_cues(rig, True)
    motion(rig, "reload", [pose(0), pose(15, (-0.04, -0.02, -0.04), (-9, 0, 9)), pose(39, angles=(-8, 0, 8)), pose(57)])
    launcher_reload(rig, moving, mats, radius, rocket)
    save_asset(output, kind, mats)


def build_grenade(output):
    reset_scene()
    mats = palette()
    root = asset_root("hand-grenade")
    rig = node("item_pose", root)
    ring_surface("Rounded stylized body", rig, mats["olive"], [
        [(r * math.cos(i * math.tau / 12), r * math.sin(i * math.tau / 12), z) for i in range(12)]
        for r, z in ((0.024, -0.058), (0.044, -0.045), (0.047, -0.014),
                     (0.044, 0.029), (0.028, 0.050), (0.019, 0.053))
    ], 0.0018)
    for z in (-0.033, -0.009, 0.015):
        cylinder("Raised cast band", rig, mats["graphite"], (0, 0, z), 0.047, 0.006, sides=12)
    for angle in (30, 90, 150, 210, 270, 330):
        row = node("Pressed grip panel", rig)
        row.rotation_euler.z = math.radians(angle)
        for z in (-.020, .004):
            block("Rounded cast grip pad", row, mats["olive"], (.045, 0, z), (.009, .016, .017), .003)
    block("Dark top cap", rig, mats["graphite"], (0, 0, 0.056), (0.045, 0.036, 0.017), 0.006)
    block("Recognition stripe", rig, mats["ink"], (0, 0.044, 0.026), (0.028, 0.007, 0.011), 0.002)
    handle = block("Outer silhouette tab", rig, mats["slate"], (0.026, 0, 0.031), (0.016, 0.021, 0.063), 0.005)
    handle.rotation_euler.y = math.radians(-18)
    cylinder("Small external fastener", rig, mats["graphite"], (.035, 0, .051), .006, .004, "x", 10)
    stencil(rig, mats["ink"], "08", (.049, 0, -.002), .009)
    node("socket_primary_hand", rig, (0, -0.021, 0))
    node("socket_release", rig, (0, 0, 0.019))
    motion(rig, "draw", [pose(0, (0.07, -0.046, -0.14), (-19, 8, 14)), pose(18)])
    motion(rig, "deploy", [pose(0), pose(14, (0.10, -0.15, 0.04), (-43, 17, -15)),
                            pose(22, (0.02, 0.21, 0.16), (39, -18, 12)), pose(34, (0, 0.42, 0.23), (89, -35, 30))])
    rig.location = (0, 0, 0)
    rig.rotation_euler = (0, 0, 0)
    save_asset(output, "hand-grenade", mats)


if __name__ == "__main__":
    output = output_directory()
    extra = sys.argv[sys.argv.index("--") + 2:] if "--" in sys.argv else []
    launchers = ("grenade-launcher", "rocket-launcher")
    if any(slug not in RIFLES and slug not in (*launchers, "hand-grenade") for slug in extra):
        raise ValueError(f"Unknown weapon export: {extra}")
    for slug, specs in RIFLES.items():
        if not extra or slug in extra:
            build_rifle(output, slug, specs)
    for slug in launchers:
        if not extra or slug in extra:
            build_launcher(output, slug)
    if not extra or "hand-grenade" in extra:
        build_grenade(output)
