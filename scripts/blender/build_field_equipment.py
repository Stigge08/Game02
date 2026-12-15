"""Build original standalone field equipment and barrel art, not runtime assets."""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_arc_carbine import block, finish_mesh, material, node, shell
from equipment_asset import asset_root, cylinder, motion, output_directory, palette, pose, reset_scene, ring_surface, save_asset


ZERO = (0, 0, 0)
UNIT = (1, 1, 1)
HIDDEN = (0, 0, 0)
FRONT = ((-1, 0, 0), (0, 0, 1))
TOP = ((-1, 0, 0), (0, -1, 0))
STENCIL = {
    "0": "111 101 101 101 111", "1": "010 110 010 010 111",
    "2": "111 001 111 100 111", "3": "111 001 111 001 111",
    "4": "101 101 111 001 001", "A": "010 101 111 101 101",
    "B": "110 101 110 101 110", "C": "111 100 100 100 111",
    "D": "110 101 101 101 110", "E": "111 100 110 100 111",
    "F": "111 100 110 100 100", "H": "101 101 111 101 101",
    "K": "101 101 110 101 101", "L": "100 100 100 100 111",
    "M": "101 111 111 101 101", "O": "111 101 101 101 111",
    "P": "111 101 111 100 100", "R": "110 101 110 101 101",
    "S": "111 100 111 001 111", "T": "111 010 010 010 010",
    "U": "101 101 101 101 111", "V": "101 101 101 101 010",
    "X": "101 101 010 101 101", "Y": "101 101 010 010 010",
}


def new_asset(slug, origin):
    reset_scene()
    root = asset_root(slug.replace("-", "_"))
    root["origin"] = origin
    paints = palette()
    for key, name, rgb in (
        ("amber", "Ochre safety paint", (.63, .37, .075)),
        ("red", "Oxide red", (.38, .056, .035)),
        ("teal", "Muted glass", (.068, .27, .29)),
        ("signal", "Ready green", (.10, .45, .29)),
        ("ivory", "Warm ceramic", (.58, .58, .49)),
        ("soot", "Exposed char", (.028, .021, .017)),
        ("wood", "Smoked oak", (.24, .117, .048)),
        ("wood_dark", "Dark oak", (.17, .075, .029)),
        ("wood_light", "End grain", (.40, .211, .095)),
        ("stencil", "Faded warm lettering", (.295, .275, .196)),
        ("edge", "Dull exposed edge", (.185, .181, .155)),
        ("wood_wear", "Worn oak grain", (.30, .143, .063)),
        ("oxide", "Dark oxide wear", (.24, .061, .041)),
    ):
        paints[key] = material(name, rgb)
    return root, paints


def finish(output, slug, p, distance, center=ZERO):
    def preview():
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type == "VIEW_3D":
                    view = area.spaces.active.region_3d
                    view.view_location = center
                    view.view_rotation = Euler((math.radians(67), 0, math.radians(146))).to_quaternion()
                    view.view_distance = distance
                    area.spaces.active.overlay.show_overlays = False
    save_asset(output, slug, p, preview)
    # The shared save routine fixes distance at 1.8; retain editable framing for each size.
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_distance = distance
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)


def skin(name, parent, mat, verts, faces, bevel=.002):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish_mesh(obj, parent, mat, bevel)


def stamp(name, parent, mat, origin, plane, polygons):
    a, b = map(Vector, plane)
    origin = Vector(origin)
    verts, faces = [], []
    for poly in polygons:
        faces.append(tuple(range(len(verts), len(verts) + len(poly))))
        verts.extend(origin + a * x + b * y for x, y in poly)
    obj = skin(name, parent, mat, verts, faces, 0)
    relief = obj.modifiers.new("Paint relief", "SOLIDIFY")
    relief.thickness = .00055
    return obj


def legend(text, parent, mat, origin, plane, pitch):
    polygons = []
    for index, character in enumerate(text):
        x0 = (index * 4 - (4 * len(text) - 1) / 2) * pitch
        if character == " ":
            continue
        for row, pattern in enumerate(STENCIL[character].split()):
            start = None
            for col, cell in enumerate(pattern + "0"):
                if cell == "1" and start is None:
                    start = col
                elif cell == "0" and start is not None:
                    x, ex, y = x0 + start * pitch, x0 + (col - .12) * pitch, (2 - row) * pitch
                    polygons.append(((x, y), (ex, y), (ex, y + pitch * .86), (x, y + pitch * .86)))
                    start = None
    return stamp(f"Stencil {text}", parent, mat, origin, plane, polygons)


def scuff(name, parent, mat, origin, plane, size, angle=0):
    c, s = math.cos(angle), math.sin(angle)
    chips = (
        ((-.55, .08), (-.38, -.008), (.33, -.035), (.49, .006), (.11, .047), (-.22, .039)),
        ((-.31, -.13), (-.13, -.15), (.02, -.12), (-.18, -.101)),
        ((.19, .11), (.44, .092), (.52, .126), (.29, .137)),
    )
    polys = [[((c * x - s * y) * size, (s * x + c * y) * size) for x, y in chip] for chip in chips]
    return stamp(name, parent, mat, origin, plane, polys)


def link(name, parent, mat, a, b, width, depth, bevel=.004):
    a, b = Vector(a), Vector(b)
    delta = b - a
    obj = block(name, parent, mat, (a + b) * .5, (width, depth, delta.length), bevel)
    obj.rotation_euler = delta.to_track_quat("Z", "Y").to_euler()
    return obj


def pin(name, parent, mat, pos, r=.01, axis="z"):
    return cylinder(name, parent, mat, pos, r, r * .38, axis, 8, min(.0015, r * .12))


def band(name, parent, mat, location, rr, inner, length, axis="z", sides=16, sides_used=None):
    """Open, closed-wall collar or split metal band."""
    pieces = sides if sides_used is None else sides_used
    points = []
    for i in range(pieces if pieces == sides else pieces + 1):
        t = i * math.tau / sides
        for r, h in ((rr, -length / 2), (rr, length / 2), (inner, length / 2), (inner, -length / 2)):
            u, v = r * math.cos(t), r * math.sin(t)
            point = (u, v, h) if axis == "z" else (u, -h, v)
            points.append(tuple(a + b for a, b in zip(point, location)))
    faces = []
    for i in range(pieces):
        a = i * 4
        b = ((i + 1) % (len(points) // 4)) * 4
        for j in range(4):
            k = (j + 1) % 4
            faces.append((a + j, b + j, b + k, a + k))
    if pieces != sides:
        faces.extend(((0, 1, 2, 3), tuple(range(len(points) - 1, len(points) - 5, -1))))
    return skin(name, parent, mat, points, faces)


def clip(obj, name, keys, rest=pose(0)):
    motion(obj, name, keys)
    _, obj.location, angles, obj.scale = rest
    obj.rotation_euler = tuple(map(math.radians, angles))


def draw(obj):
    clip(obj, "draw", [
        pose(0, (.035, -.08, -.15), (-32, 0, -14)),
        pose(15, (0, .009, .017), (5, 0, 3)), pose(23),
    ])


def deploy(obj):
    clip(obj, "deploy", [
        pose(0), pose(8, (0, -.046, .038), (18, 0, 0)),
        pose(20, (0, .23, .046), (-15, 0, 0)), pose(28, (0, .37, -.075), (0, 0, 8)),
    ])


def swap_state(intact, damaged, name="damage", hidden_scale=HIDDEN):
    clip(intact, name, [pose(0), pose(11), pose(12, scale=hidden_scale), pose(24, scale=hidden_scale)])
    clip(damaged, name, [pose(0, scale=hidden_scale), pose(11, scale=hidden_scale), pose(12), pose(24)],
         rest=pose(0, scale=hidden_scale))


def turret(output, role):
    artillery = role == "artillery"
    slug = "compact-artillery" if artillery else f"sentry-{role}"
    root, p = new_asset(slug, "ground center" if artillery else "body center; feet at -0.5 m")
    base = node("chassis", root)
    floor = 0 if artillery else -.5
    height = .72 if artillery else .4
    prefix = "artillery" if artillery else "sentry"
    yaw = node(f"{prefix}_traverse", root, (0, 0, height))
    pitch = node(f"{prefix}_elevation", yaw)
    kick = node(f"{prefix}_recoil", pitch)
    angle = 37.25 if artillery else 0
    accent = p[{"light": "teal", "heavy": "red"}.get(role, "amber")]
    color = p["slate"] if role == "light" else p["olive"]
    if role == "light":
        cylinder("Tripod vertical spine", base, p["graphite"], (0, 0, -.031), .10, .59, sides=8)
        legs = [(0, 0, i * 120) for i in range(3)]
    elif role == "heavy":
        for r, z, h in ((.402, -.453, .093), (.32, -.357, .099), (.285, -.15, .34)):
            cylinder("Octagonal pedestal armor", base, color if h > .1 else p["graphite"], (0, 0, z), r, h, sides=8)
        cylinder("Raised pedestal journal", base, p["graphite"], (0, 0, .155), .21, .29)
        legs = [(0, 0, i * 90 + 45) for i in range(4)]
    else:
        cylinder("Pedestal body", base, color, (0, 0, floor + .355), .232 if artillery else .19, .40, sides=10)
        legs = [(-.29, 0, 0), (.29, 0, 0)]
    shoulder = .215 if artillery or role == "heavy" else (.16 if role == "light" else .19)
    cylinder("Traverse bearing", base, p["slate"], (0, 0, height - .086), shoulder, .082, sides=12)
    band("Dark bearing seam", base, p["rubber"], (0, 0, height - .048), shoulder * 1.01, shoulder * .93, .013)
    for index, (x, y, turn) in enumerate(legs, 1):
        radial = role in ("light", "heavy")
        outer = .244 if role == "heavy" else 0
        theta = math.radians(turn)
        pivot = (x - outer * math.sin(theta), y + outer * math.cos(theta), floor + (.155 if radial else .13))
        swivel = node(f"support_{index:02}", base, pivot)
        if radial:
            extension = .33 if role == "light" else .198
            link("Folding outrigger spine", swivel, p["slate"], (0, .015, 0), (0, extension, -.104), .074, .059)
            block("Ground shoe", swivel, p["graphite"], (0, extension, -.111), (.112, .135, .083), .014)
            block("Shoe stencil", swivel, accent, (0, extension + .013, -.066), (.070, .045, .008))
            for side in (-1, 1):
                block("Pressed foot shoulder", swivel, p["slate"], (side * .045, extension - .011, -.073),
                      (.012, .074, .019), .004)
            scuff("Toe edge rub", swivel, p["edge"], (.015, extension + .05, -.068), TOP, .064, -.12)
            stowed = (103, 0, turn)
        else:
            block("Long traction skid", swivel, p["graphite"], (0, 0, -.068), (.18, .79 if artillery else .72, .12), .027)
            link("Offset chassis brace", swivel, color, (0, 0, -.023), (-math.copysign(.13, x), 0, .22), .114, .18, .015)
            for toe in (-1, 1):
                block("Skid end cap", swivel, p["rubber"], (0, toe * .29, -.081), (.19, .105, .083), .018)
                block("Skid top marking", swivel, accent, (0, toe * .29, -.035), (.094, .058, .009))
                for side in (-1, 1):
                    block("Recessed skid tread", swivel, p["slate"], (side * .067, toe * .298, -.036),
                          (.013, .060, .008), .003)
                scuff("Skid lip rub", swivel, p["edge"], (.039, toe * .324, -.039), TOP, .056, .45 * toe)
            stowed = (0, math.copysign(57, x), turn)
        pin("Hinge cap", swivel, p["graphite"], (0, 0, .031), .035)
        opened = (0, 0, turn)
        clip(swivel, "unfold", [pose(0, pivot, stowed), pose(8, pivot, stowed), pose(35, pivot, opened),
                                pose(44, pivot, opened)], rest=pose(0, pivot, opened))
    for x in (-1, 1):
        block("Pivot cheek", yaw, p["graphite"], (x * shoulder, -.018, -.064), (.085, .232, .229), .018)
        pin("Elevation bearing", yaw, p["slate"], (x * (shoulder + .048), 0, 0), .061, "x")
        pin("Bearing keeper", yaw, accent, (x * (shoulder + .061), 0, 0), .024, "x")
    w, length, depth, end, outer, inner, recoil = {
        "light": (.242, .31, .155, .425, .055, .029, .041),
        "standard": (.339, .44, .184, .615, .080, .043, .063),
        "heavy": (.455, .49, .245, .83, .123, .064, .11),
        "artillery": (.442, .402, .25, .80, .128, .087, .13),
    }[role]
    h = depth / 2
    shell("Angular receiver casing", kick, color, w, [
        (-length * .55, -h * .72), (-length * .61, h * .49), (-length * .49, h),
        (length * .26, h), (length * .47, h * .43), (length * .43, -h * .81),
        (length * .18, -h), (-length * .43, -h),
    ], .01)
    start = length * .31
    tube = outer * (.95 if artillery else .72)
    cylinder("Dark receiver throat", kick, p["graphite"], (0, start + .027, 0), outer * 1.06, .105, "y", 10)
    band("Recessed presentation sleeve", kick, p["slate"], (0, (end + start) / 2 - .018, 0),
         tube, inner * .97, end - start - .036, "y", 14)
    band("Beveled forward collar", kick, p["graphite"], (0, end - .039, 0), outer, inner, .078, "y", 12)
    band("Forward collar trim", kick, p["slate"], (0, end - .006, 0), outer * .985, inner * 1.03, .012, "y", 12)
    cylinder("Dark sleeve interior", kick, p["rubber"], (0, end - .127, 0), inner * 1.004, .008, "y", 14)
    node("muzzle_socket", kick, (0, end, 0))
    block("Optic housing", kick, p["graphite"], (.052, .028, h + .028), (.089, .129, .056), .012)
    block("Recessed optic glass", kick, p["teal"], (.052, .096, h + .029), (.060, .013, .028))
    for side in (-1, 1):
        for i in range(4):
            block("Receiver cooling rung", kick, p["graphite"],
                  (side * w * .452, -.117 + i * .027, h * .96), (.036, .012, .012))
    side = 1 if role == "light" else -1
    pack_parent = yaw if artillery else kick
    pack_x = side * (.37 if artillery else w / 2 + .038)
    pack_z = -.122 if artillery else -.036
    block("Side utility cassette", pack_parent, p["graphite"], (pack_x, -.059, pack_z),
          (.126 if artillery or role != "light" else .092, .30 if artillery else .20, h * 1.75), .017)
    for i in range(3):
        block("Cassette status tile", pack_parent, accent, (pack_x + side * (.065 if role != "light" else .048),
              -.109 + i * .048, pack_z + .014), (.008, .033, .031))
    for y in (-.122, .007):
        pin("Cassette cap fastener", pack_parent, p["slate"], (pack_x, y, pack_z + h * .88 + .001), .011)
    block("Cassette soft carry strap", pack_parent, p["cloth"], (pack_x, -.059, pack_z + h * .88 + .007),
          (.042, .097, .019), .008)
    intact = node("panel_intact", kick)
    damaged = node("panel_damaged", kick)
    other_side = -side
    x = other_side * (w / 2 + .008)
    cheek_plane = ((0, other_side, 0), (0, 0, 1))
    block("Clean replaceable side panel", intact, p["graphite"], (x, -.054, -.018), (.026, .243, h * 1.28), .013)
    for i in range(3):
        mark = block("Paint index bar", intact, accent, (x + other_side * .016, -.087 + i * .026, 0),
                     (.009, .012, .054))
        mark.rotation_euler.x = -.35
    for y in (-.14, .048):
        for state in (intact, damaged):
            pin("Armored panel retained fastener", state, p["edge"], (x + other_side * .020, y, -.022), .009, "x")
    code = {"light": "LT 01", "standard": "ST 02", "heavy": "HV 03", "artillery": "CA 04"}[role]
    legend(code, intact, p["stencil"], (x + other_side * .015, -.050, -.045), cheek_plane, .0057)
    scuff("Original rub on cheek plate", intact, p["edge"], (x + other_side * .015, .048, .017), cheek_plane, .038, .25)
    block("Blackened exposed recess", damaged, p["soot"], (x, -.074, -.006), (.026, .163, h * 1.25), .007)
    for i, tilt in enumerate((-.30, .38, -.43)):
        edge = block("Bent broken plate fragment", damaged, p["slate" if i == 1 else "graphite"],
                     (x + other_side * .014, -.145 + i * .089, h * (.31 if i == 1 else -.46)),
                     (.036, .092, h * .82), .006)
        edge.rotation_euler = (tilt, other_side * (.28 + i * .13), -.25)
        if i == 2:
            legend(code[:2], edge, p["stencil"], (other_side * .019, 0, 0), cheek_plane, .0053)
    for i in range(2):
        link("Visible split edge", damaged, p["rubber"], (x + other_side * .027, -.09 + i * .067, -.026),
             (x + other_side * .040, -.065 + i * .071, h * .42), .008, .010, .001)
    rear = -length * .61
    block("Rear inspection plate", kick, p["graphite"], (0, rear, h * .47), (w * .67, .019, .042), .007)
    legend(code, kick, p["stencil"], (0, rear - .011, h * .46), ((1, 0, 0), (0, 0, 1)), .006)
    if role == "light":
        link("Slim spine grab loop", base, p["rubber"], (.106, -.043, -.186), (.106, -.043, -.028), .027, .031, .009)
    elif role == "standard":
        for side in (-1, 1):
            block("Stamped body stiffener", base, color, (side * .158, -.141, -.123), (.034, .065, .226), .009)
    elif role == "heavy":
        for side in (-1, 1):
            block("Heavy pedestal corner armor", base, p["graphite"], (side * .153, .22, -.180), (.120, .075, .217), .016)
            scuff("Raised pedestal abrasion", base, p["edge"], (side * .153, .259, -.14), FRONT, .083, side * .7)
    else:
        for x_side in (-.134, .134):
            block("Fabric-lined carry recess border", base, p["graphite"], (x_side, -.161, .367), (.105, .039, .066), .012)
            block("Carry recess", base, p["rubber"], (x_side, -.182, .369), (.066, .008, .028), .007)
    block("Ready light bezel", yaw, p["rubber"], (0, .131, -.091), (.104, .028, .049))
    block("Ready light", yaw, p["signal"], (0, .150, -.091), (.069, .012, .022))
    clip(yaw, "traverse", [pose(f, (0, 0, height), (0, 0, a)) for f, a in
                           ((0, 0), (15, -45), (39, 45), (55, 0))], rest=pose(0, (0, 0, height)))
    clip(pitch, "elevation", [pose(f, angles=(a, 0, 0)) for f, a in
                              ((0, angle), (19, 62 if artillery else 34), (40, angle))],
         rest=pose(0, angles=(angle, 0, 0)))
    if artillery:
        clip(pitch, "unfold", [pose(0, angles=(7, 0, 0)), pose(17, angles=(7, 0, 0)),
                                pose(44, angles=(angle, 0, 0))], rest=pose(0, angles=(angle, 0, 0)))
    clip(kick, "recoil", [pose(0), pose(3, (0, -recoil, 0)), pose(8, (0, -recoil * .25, 0)),
                          pose(21 if artillery or role == "heavy" else 15)])
    swap_state(intact, damaged)
    finish(output, slug, p, 2.4, (0, 0, .35 if artillery else .065))


def charge(output, proximity):
    slug = "proximity-charge" if proximity else "breach-charge"
    root, p = new_asset(slug, "body center; adhesive surface faces -Y")
    body = node("tool_pose", root)
    block("Adhesive backing pad", body, p["rubber"], (0, -.048, 0), (.275, .022, .174), .015)
    block("Rounded olive housing", body, p["olive"], (0, 0, 0), (.242, .093, .146), .013)
    block("Recessed face plate", body, p["graphite"], (0, .049, 0), (.198, .024, .106), .008)
    for side in (-1, 1):
        block("Overmold protective ear", body, p["slate"], (side * .108, .011, 0), (.034, .109, .147), .008)
        for z in (-.053, .053):
            pin("Ear captive screw", body, p["ink"], (side * .109, .068, z), .008, "y")
        for z in (-.029, 0, .029):
            block("Overmold grip notch", body, p["rubber"], (side * .125, -.017, z), (.007, .045, .013), .003)
        scuff("Protective ear abrasion", body, p["edge"], (side * .111, .067, .015 * side), FRONT, .045, 1.31)
    for i in range(3):
        stripe = block("Face warning stripe", body, p["amber"], (-.077 + i * .022, .064, -.028), (.009, .009, .036))
        stripe.rotation_euler.y = -.37
    indicator = node("status_indicator", body, (-.05, .068, .028))
    block("Status inset", indicator, p["rubber"], ZERO, (.068, .022, .032))
    block("Amber status window", indicator, p["amber"], (-.013, .013, 0), (.026, .008, .012))
    block("Second status window", indicator, p["teal" if proximity else "red"], (.014, .013, 0), (.010, .008, .012))
    if proximity:
        cylinder("Optical block shoulder", body, p["slate"], (.044, .068, 0), .046, .030, "y", 10)
        band("Recessed sensor frame", body, p["graphite"], (.044, .09, 0), .041, .030, .018, "y")
        cylinder("Sensor lens", body, p["teal"], (.044, .091, 0), .028, .008, "y")
        block("Lens highlight", body, p["signal"], (.034, .096, .007), (.019, .003, .005))
        for x in (.013, .075):
            block("Optic brow corner", body, p["graphite"], (x, .078, .041), (.027, .030, .018), .006)
    else:
        block("Sealed red face module", body, p["red"], (.045, .073, .000), (.074, .032, .077), .009)
        block("Recessed ochre tile", body, p["amber"], (.045, .091, .009), (.037, .008, .033), .004)
        for z in (-.027, .036):
            block("Protective face rail", body, p["graphite"], (.045, .092, z), (.082, .016, .011))
            block("Module rail end shoe", body, p["slate"], (.081, .092, z), (.013, .017, .015), .004)
    legend("PX" if proximity else "BC", body, p["stencil"], (-.053, .063, -.001), FRONT, .0048)
    node("placement_socket", body, (0, -.06, 0))
    draw(body)
    deploy(body)
    finish(output, slug, p, .64)


def detonator(output):
    slug = "breach-detonator"
    root, p = new_asset(slug, "housing center")
    body = node("tool_pose", root)
    shell("Remote enclosure", body, p["olive"], .174, [
        (-.158, -.046), (-.144, -.075), (.098, -.071), (.149, -.025),
        (.14, .050), (.111, .071), (-.126, .072), (-.158, .040),
    ], .013)
    block("Rubber handgrip", body, p["rubber"], (0, -.072, -.117), (.117, .108, .155), .021).rotation_euler.x = -.22
    for i in range(4):
        block("Grip rib", body, p["graphite"], (0, -.125 + i * .007, -.079 - .019 * i), (.099, .016, .011))
    block("Red inset control well", body, p["red"], (0, .006, .077), (.113, .102, .034), .012)
    button_pos = (0, .011, .105)
    button = node("thumb_button", body, button_pos)
    block("Ochre thumb cap", button, p["amber"], ZERO, (.071, .059, .037), .009)
    for x in (-.068, .068):
        block("Button guard rail", body, p["graphite"], (x, .003, .087), (.022, .16, .055), .013)
        for y in (-.102, .108):
            pin("Guard captive screw", body, p["slate"], (x, y, .112), .011)
    block("Window gasket", body, p["rubber"], (0, .102, .066), (.105, .036, .017))
    for i in range(3):
        block("Indicator inset", body, p["teal" if i == 0 else "slate"], (-.032 + i * .032, .104, .077), (.018, .013, .004))
    for side in (-1, 1):
        x = side * .084
        plane = ((0, side, 0), (0, 0, 1))
        block("Side enclosure seam", body, p["rubber"], (x, -.014, -.028), (.009, .24, .011), .003)
        block("Remote identification inset", body, p["graphite"], (x, -.065, .018), (.013, .116, .065), .010)
        legend("RC", body, p["stencil"], (side * .092, -.080, .019), plane, .008)
        scuff("Remote case abrasion", body, p["edge"], (side * .091, .065, -.011), plane, .063, .36)
    for x in (-.019, 0, .019):
        block("Molded thumb texture", button, p["ink"], (x, .005, .020), (.007, .022, .004), .001)
    node("grip_socket", body, (0, -.074, -.116))
    draw(body)
    clip(button, "use", [pose(0, button_pos), pose(7, (0, .011, .087)), pose(13, (0, .011, .087)),
                         pose(22, button_pos)], rest=pose(0, button_pos))
    finish(output, slug, p, .72)


def pack_pieces(parent, p, medical, upgraded, animated=False):
    size = (.477, .317, .27)
    block("Soft shell" if medical else "Crate body", parent, p["ivory" if medical else "olive"], ZERO, size,
          .032 if medical else .013)
    pivot = (0, -.137, .083)
    lid = node("lid_hinge", parent, pivot)
    block("Padded marked top" if medical else "Stamped lid", lid, p["ivory" if medical else "olive"],
          (0, .135, .04), (.461, .306, .054), .021)
    block("Dark perimeter seal", parent, p["rubber"], (0, 0, .087), (.483, .322, .018), .008)
    block("Sealed interior tray", parent, p["graphite"], (0, 0, .100), (.428, .273, .033), .013)
    if medical:
        block("Top red cross horizontal", lid, p["red"], (0, .134, .071), (.203, .052, .009))
        block("Top red cross vertical", lid, p["red"], (0, .134, .072), (.051, .19, .009))
        for i in range(3):
            block("Sealed dressing packet", parent, p["ivory"], ((i - 1) * .117, .025, .121), (.10, .135, .023), .009)
        for x in (-.201, .201):
            block("Bound seam piping", lid, p["cloth"], (x, .138, .065), (.009, .235, .009), .004)
            for i in range(5):
                block("Visible reinforced seam stitch", lid, p["stencil"], (x, .052 + i * .041, .070),
                      (.011, .012, .003), .001)
    else:
        for x in (-.152, .152):
            block("Stamped lid batten", lid, p["graphite"], (x, .13, .067), (.049, .271, .017))
        for x in (-.050, 0, .050):
            block("Ochre top stencil", lid, p["amber"], (x, .132, .070), (.023, .112, .007))
            pin("Ochre top stencil tip", lid, p["amber"], (x, .197, .071), .017)
        for i in range(3):
            block("Sealed magazine compartment", parent, p["slate"], ((i - 1) * .126, 0, .118), (.105, .224, .018))
        for x in (-.151, .151):
            for y in (.043, .219):
                pin("Flush lid batten rivet", lid, p["edge"], (x, y, .077), .009)
        scuff("Lid handling scrape", lid, p["edge"], (-.105, .223, .069), TOP, .070, 1.2)
    code = ("MED " if medical else "SUP ") + ("3" if upgraded else "1")
    block("Lid ID patch", lid, p["cloth" if medical else "graphite"], (0, .038, .068),
          (.132, .029, .008), .006)
    legend(code, lid, p["stencil"], (0, .045, .073), TOP, .0049)
    if medical:
        scuff("Worn patch edge", lid, p["oxide"], (.092, .139, .077), TOP, .047, .54)
    for x in (-1, 1):
        for y in (-1, 1):
            block("Overmold lower corner shoe", parent, p["graphite"], (x * .212, y * .135, -.105),
                  (.067, .066, .068), .015)
        for y in (-1, 1):
            block("Reinforced carry web" if medical else "Recessed crate batten", parent, p["slate" if medical else "graphite"],
                  (x * .169, y * .160, -.009), (.038, .017, .192), .007)
        block("Latch keeper", parent, p["graphite"], (x * .122, .165, .071), (.061, .016, .054), .005)
        block("Recessed front latch", parent, p["slate" if medical else "amber" if upgraded else "ink"],
              (x * .122, .175, .058), (.049, .012, .048), .004)
    for x in (-.056, .056):
        block("Handle mounting block", parent, p["slate"], (x, .172, -.061), (.026, .026, .028))
    block("Folded carry handle", parent, p["rubber"], (0, .188, -.067), (.125, .022, .022), .007)
    if upgraded:
        for x in (-.243, .243):
            block("Upgraded external end brace", parent, p["graphite"], (x, 0, -.006), (.025, .235, .204), .014)
            for z in (-.048, .01, .068):
                block("Upgraded end-cap index bar", parent, p["red" if medical else "amber"],
                      (x * 1.055, 0, z), (.009, .09, .018))
            block("Upgraded side grip bridge", parent, p["cloth" if medical else "rubber"],
                  (x * 1.064, 0, -.078), (.020, .123, .026), .011)
    for x in (-.214, .214):
        scuff("Worn lower corner", parent, p["edge"], (x, .169, -.104), FRONT, .041, math.copysign(.8, x))
    for i in range(5):
        block("Carry handle grip texture", parent, p["graphite"], (-.04 + .02 * i, .199, -.067),
              (.008, .004, .016), .001)
    tile = "signal" if medical else "amber"
    for i in range(3 if upgraded else 1):
        block(f"stock_indicator_{i + 1:02}", parent, p[tile], ((i - (1 if upgraded else 0)) * .055, .169, -.012),
              (.036, .009, .016))
    if animated:
        clip(lid, "use", [pose(0, pivot), pose(17, pivot, (61, 0, 0)), pose(29, pivot, (61, 0, 0)),
                          pose(45, pivot)], rest=pose(0, pivot))


def pack(output, medical, upgraded):
    slug = ("medical-pack" if medical else "ammo-crate") + ("-upgraded" if upgraded else "-standard")
    root, p = new_asset(slug, "case center; carry handle faces +Y")
    body = node("tool_pose", root)
    pack_pieces(body, p, medical, upgraded, True)
    node("grip_socket", body, (0, .188, -.067))
    draw(body)
    deploy(body)
    finish(output, slug, p, 1.0)


def binoculars(output):
    slug = "binoculars"
    root, p = new_asset(slug, "optical bridge center")
    body = node("tool_pose", root)
    block("Olive central bridge", body, p["olive"], (0, -.018, .004), (.202, .093, .070), .016)
    wheel = node("focus_wheel", body, (0, -.021, .050))
    pin("Knurled focus knob", wheel, p["graphite"], ZERO, .041, "x")
    for i in range(12):
        a = math.tau * i / 12
        rung = block("Focus crown tooth", wheel, p["slate"], (0, .039 * math.sin(a), .039 * math.cos(a)), (.023, .008, .010))
        rung.rotation_euler.x = -a
    for side in (-1, 1):
        x = side * .105
        lens_tube = node("Left optic" if side < 0 else "Right optic", body, (x, 0, 0))
        rings = [
            [(r * math.cos(i * math.tau / 14), y, r * math.sin(i * math.tau / 14))
             for i in reversed(range(14))]
            for r, y in ((.055, -.103), (.063, -.065), (.067, .035), (.079, .091), (.080, .131))
        ]
        ring_surface("Tapered armored optical tube", lens_tube, p["olive"], rings)
        for y, r in ((-.10, .063), (.126, .086)):
            band("Recessed eyecup" if y < 0 else "Objective bezel", lens_tube, p["rubber"], (0, y, 0), r, r * .78, .034, "y")
            cylinder("Inset coated lens", lens_tube, p["teal"], (0, y + (.002 if y < 0 else .003), 0), r * .81, .007, "y")
            block("Subtle lens glint", lens_tube, p["signal"], (-.017, y + (-.003 if y < 0 else .008), .016),
                  (.023, .003, .006))
        block("Textured thumb rest", lens_tube, p["rubber"], (side * .051, -.005, .006), (.041, .125, .083), .015)
        for i in range(4):
            block("Molded thumb rib", lens_tube, p["graphite"], (side * .072, -.047 + i * .026, .011), (.009, .009, .059))
        loop_x = side * .067
        for y in (-.061, -.020):
            block("Lanyard eyelet foot", lens_tube, p["graphite"], (loop_x, y, .041), (.021, .021, .019), .005)
        link("Lanyard eyelet bridge", lens_tube, p["slate"], (loop_x, -.061, .054), (loop_x, -.020, .054),
             .013, .012, .003)
        block("Focus index notch", lens_tube, p["stencil"], (0, -.105, .064), (.014, .016, .006), .002)
        scuff("Objective bezel rim rub", lens_tube, p["edge"], (side * .063, .144, .047), FRONT, .025, -side * .65)
        node("left_grip_socket" if side < 0 else "right_grip_socket", lens_tube, (side * .077, -.018, 0))
    block("Optical bridge badge", body, p["graphite"], (0, .025, .026), (.083, .020, .038), .008)
    legend("OBS", body, p["stencil"], (0, .037, .025), FRONT, .0058)
    draw(body)
    clip(body, "use", [pose(0), pose(14, (0, -.044, .052), (3, 0, 0)),
                       pose(27, (0, -.044, .052), (3, 0, 0)), pose(43)])
    clip(wheel, "use", [pose(f, (0, -.021, .050), (a, 0, 0)) for f, a in ((0, 0), (13, 0), (27, 55), (43, 55))],
         rest=pose(0, (0, -.021, .050)))
    finish(output, slug, p, .68)


def repair_tool(output):
    slug = "powered-repair-tool"
    root, p = new_asset(slug, "power housing center")
    body = node("tool_pose", root)
    shell("Ochre impact-resistant shell", body, p["amber"], .16, [
        (-.161, -.061), (-.138, -.084), (.105, -.075), (.165, -.045),
        (.156, .066), (.114, .087), (-.122, .085), (-.164, .051),
    ], .012)
    block("Dark front gear housing", body, p["graphite"], (0, .182, .026), (.126, .151, .099), .013)
    block("Green output gauge", body, p["rubber"], (0, .022, .087), (.083, .121, .016), .008)
    for i in range(5):
        block("Gauge segment", body, p["signal"], (0, -.016 + i * .019, .096), (.058, .009, .004))
    link("Rear lower structural handle", body, p["slate"], (0, -.066, -.056), (0, -.098, -.250), .091, .124, .015)
    link("Soft grip", body, p["rubber"], (0, -.074, -.114), (0, -.096, -.243), .094, .119, .017)
    block("Detachable power shoe", body, p["graphite"], (0, -.105, -.247), (.134, .152, .054), .009)
    block("Power shoe ochre key", body, p["amber"], (0, -.028, -.247), (.078, .013, .026))
    for side in (-1, 1):
        for i in range(4):
            block("Shroud vent gill", body, p["graphite"], (side * .082, -.072 + i * .032, .022), (.010, .013, .058))
        pin("Shroud mounting screw", body, p["slate"], (side * .086, .091, .03), .011, "x")
        plane = ((0, side, 0), (0, 0, 1))
        block("Isolation seam between shroud halves", body, p["graphite"], (side * .080, -.008, -.037),
              (.007, .239, .011), .003)
        legend("RPR", body, p["graphite"], (side * .083, -.074, -.014), plane, .007)
        scuff("Shroud rim abrasion", body, p["edge"], (side * .083, .098, -.052), plane, .061, side * .38)
        for i in range(4):
            block("Coarse grip chevron", body, p["graphite"], (side * .047, -.075 - i * .007, -.135 - .023 * i),
                  (.009, .083, .012), .002).rotation_euler.x = side * .21
    for x in (-.046, .046):
        block("Power shoe corner bumper", body, p["rubber"], (x, -.042, -.247), (.024, .031, .047), .006)
    piston = node("piston", body)
    for x in (-.063, .063):
        block("Output guide arm", piston, p["slate"], (x, .273, .025), (.034, .178, .056), .010)
        block("Ceramic contact jaw", piston, p["graphite"], (x, .365, .025), (.044, .052, .077), .009)
        block("Contact face accent", piston, p["teal"], (x, .392, .026), (.028, .008, .043))
    node("contact_socket", piston, (0, .394, .025))
    node("grip_socket", body, (0, -.086, -.175))
    draw(body)
    clip(piston, "use", [pose(f, (0, d, 0)) for f, d in
                         ((0, 0), (6, .028), (12, -.014), (18, .027), (24, -.014), (30, .021), (36, 0))])
    finish(output, slug, p, 1.0)


def locker(output):
    slug = "supply-locker"
    root, p = new_asset(slug, "ground center")
    block("Olive cabinet", root, p["olive"], (0, 0, .553), (.91, .682, 1.045), .032)
    block("Raised plinth", root, p["graphite"], (0, 0, .065), (.938, .710, .130), .024)
    block("Overhanging top", root, p["graphite"], (0, 0, 1.089), (.94, .72, .062), .018)
    for side in (-1, 1):
        x = side * .415
        block("Side jamb", root, p["graphite"], (x, .338, .55), (.072, .057, .903), .011)
        for i in range(3):
            block("Jamb amber stripe", root, p["amber"], (x, .371, .45 + i * .08), (.027, .011, .04))
            block("Side cabinet stamping", root, p["graphite"], (side * .463, -.020, .29 + i * .178), (.014, .424, .058), .007)
        block("Recessed door field", root, p["graphite"], (side * .192, .352, .567), (.365, .025, .824), .012)
        block("Recessed door pull", root, p["slate"], (side * .056, .378, .589), (.032, .039, .135), .007)
        for i in range(4):
            block("Door cooling slot", root, p["rubber"], (side * .225, .368, .236 + i * .042), (.168, .011, .015))
        for z in (.229, .848):
            block("External door hinge leaf", root, p["olive"], (side * .358, .374, z), (.108, .037, .059), .009)
            for x_fastener in (.326, .390):
                pin("Door hinge capped fastener", root, p["edge"], (side * x_fastener, .395, z), .009, "y")
        scuff("Door edge handling scrape", root, p["edge"], (side * .104, .367, .55), FRONT, .110, side * .76)
        scuff("Cabinet plinth abrasion", root, p["edge"], (side * .287, .356, .074), FRONT, .14, side * .17)
    for i in range(3):
        x = .161 + i * .065
        block("Cabinet ammo stencil", root, p["amber"], (x, .371, .685), (.032, .011, .131))
        pin("Cabinet stencil cap", root, p["amber"], (x, .371, .765), .024, "y")
    block("Recessed cabinet service plaque", root, p["olive"], (-.209, .367, .781), (.252, .020, .099), .013)
    legend("SUPPLY", root, p["stencil"], (-.209, .378, .775), FRONT, .0085)
    tray = node("top_supply_pack", root, (0, -.026, 1.251))
    pack_pieces(tray, p, False, False)
    node("interaction_socket", root, (0, .385, .91))
    finish(output, slug, p, 2.65, (0, 0, .69))


def barrel_wall(name, state, p, wooden, damaged):
    # Each panel has thickness; the steel drum keeps an unbroken rim even when dented.
    segment_count = 16
    burned = damaged and not wooden
    for i in range(segment_count):
        front = i in (2, 3, 4, 5, 6)
        angles = [(i + gap) * math.tau / segment_count for gap in ((.023, .977) if wooden else (0, 1))]
        top = .49
        if damaged and wooden:
            if front:
                top = (.24, .11, -.02, .19, .37)[i - 2]
            else:
                top -= .038 + (.018 * (i % 3))
        bottom = -.49
        levels = (bottom, bottom * .39, bottom * .14, top) if wooden else (bottom, bottom * .39, -.064, .032, .238, top)
        vertices = []
        for j, height in enumerate(levels):
            for k, angle in enumerate(angles):
                z = height + (0.023 * (1 if i % 2 else -1) if wooden and damaged and j == 3 and k else 0)
                base_radius = .372 + .028 * (1 - (z * 2) ** 2)
                if burned:
                    indent = (0, .012, .075, .085, .035, 0)[j] * max(0, math.sin(angle)) ** 6
                else:
                    indent = .07 * (1 - abs(i - 4) / 3) if damaged and front and j > 1 else 0
                radius = base_radius - indent + (.015 * (i % 3) if wooden and damaged and j == 3 else 0)
                vertices.extend((
                    (radius * math.cos(angle), radius * math.sin(angle), z),
                    ((radius - .034) * math.cos(angle), (radius - .034) * math.sin(angle), z),
                ))
        rim = (len(levels) - 1) * 4
        faces = [(0, 2, 3, 1), (rim, rim + 1, rim + 3, rim + 2)]
        for j in range(len(levels) - 1):
            a = j * 4
            faces.extend(((a, a + 2, a + 6, a + 4), (a + 3, a + 1, a + 5, a + 7),
                          (a + 1, a, a + 4, a + 5), (a + 2, a + 3, a + 7, a + 6)))
        paint = ("wood", "wood_dark", "wood", "wood_light")[i % 4] if wooden else "drum_paint"
        panel = skin(f"{name}_{i + 1:02}", state, p[paint], vertices, faces, .002 if wooden else .0007)
        if burned:
            panel.data.materials.append(p["drum_warning"])
            panel.data.polygons[2 + 2 * 4].material_index = 1
            if front:
                panel.data.materials.append(p["drum_heat"])
                for row in ((3, 4) if i in (3, 4, 5) else (4,)):
                    panel.data.polygons[2 + row * 4].material_index = 2
        # Stage matching wear on the same surviving lower faces of both meshes.
        if i in (0, 3, 5, 6, 9, 12, 14):
            theta = (angles[0] + angles[1]) / 2
            normal = Vector((math.cos(theta), math.sin(theta), 0))
            tangent = (-normal.y, normal.x, 0)
            z = -.252 if wooden else -.216
            fraction = (z - levels[0]) / (levels[1] - levels[0])
            bottom_mid = (Vector(vertices[0]) + Vector(vertices[2])) * .5
            upper_mid = (Vector(vertices[4]) + Vector(vertices[6])) * .5
            anchor = bottom_mid.lerp(upper_mid, fraction) + normal * .003
            if i == 3:
                legend("OAK" if wooden else "FUEL", state, p["wood_dark" if wooden else "stencil"],
                       anchor, (tangent, (0, 0, 1)), .008)
            else:
                scuff("Matching stave grain" if wooden else "Matching chipped paint", state,
                      p["wood_wear" if wooden else "drum_steel"], anchor, (tangent, (0, 0, 1)),
                      .079 if wooden else .092, 1.48 if wooden else .35 * (-1 if i % 2 else 1))


def barrel(output, wooden):
    slug = "barrel-wooden" if wooden else "barrel-explosive"
    root, p = new_asset(slug, "body center; break faces +Y" if wooden else "body center; dent faces +Y")
    if not wooden:
        p["drum_paint"] = material("Satin oxide-red steel", (.35, .065, .049), .32, .36)
        p["drum_steel"] = material("Rolled bare steel", (.43, .47, .49), .65, .29)
        p["drum_heat"] = material("Heat-darkened steel", (.135, .068, .046), .42, .47)
        p["drum_warning"] = material("Scorched ochre stripe", (.43, .23, .046), .25, .48)
    intact = node("state_intact", root)
    damaged = node("state_damaged", root)
    for state, broken in ((intact, False), (damaged, True)):
        barrel_wall(("broken_stave" if broken else "intact_stave") if wooden else
                    ("dented_drum_panel" if broken else "drum_panel"), state, p, wooden, broken)
        cylinder("Recessed bottom", state, p["wood_dark" if wooden else "drum_steel"], (0, 0, -.466), .35, .033)
        z_values = (-.432, -.317, .317, .432) if wooden else (-.430, -.300, -.013, .298, .434)
        for i, z in enumerate(z_values):
            r = .382 + .027 * (1 - (2 * z) ** 2)
            if not wooden and broken and i in (2, 3):
                continue
            mat = p["graphite"] if wooden else p["amber" if i == 2 else "drum_steel"]
            if wooden and broken and z > -.25:
                hoop = band("Split hoop", state, mat, (0, 0, z - .046), r, r - .023,
                            .035, sides_used=11)
                hoop.rotation_euler.z = math.tau * 7 / 16
                hoop.rotation_euler.y = .076
            else:
                band("Rolled safety band" if mat == p["amber"] else "Dark hoop" if wooden else "Rolled steel hoop", state,
                     mat, (0, 0, z), r, r - .026, .096 if mat == p["amber"] else .039)
        if wooden and broken:
            torn = node("splintered_lid", state, (0, -.064, .38))
            torn.rotation_euler.x = -.20
            points = [(-.31, .06), (-.26, -.21), (-.12, -.29), (.092, -.29), (.27, -.19), (.31, .02),
                      (.156, -.038), (.084, .048), (-.050, -.029), (-.151, .075)]
            ring_surface("Jagged partial lid", torn, p["wood_dark"],
                         [[(x, y, z) for x, y in points] for z in (-.014, .014)], .004)
            pin("Retained lid fitting", torn, p["wood_light"], (.148, -.102, .017), .041)
            scuff("Broken lid wear", torn, p["wood_wear"], (-.122, -.127, .016), TOP, .103, .31)
            for i, x in enumerate((-.198, -.08, .104, .225)):
                a = (x, .17 + .026 * (i % 2), .11 + i * .022)
                b = (x * 1.37, .35 + .024 * (i % 2), .20 + i * .037)
                link("Pale exposed splinter", state, p["wood_light"], a, b, .034, .018)
        else:
            lid_name = "Recessed round lid" if wooden else "Sealed scorched lid" if broken else "Sealed steel lid"
            lid_paint = p["wood"] if wooden else p["drum_heat" if broken else "drum_paint"]
            cylinder(lid_name, state, lid_paint, (0, 0, .466), .368, .037, sides=16 if wooden else 32)
            if wooden:
                for x in (-.206, -.104, 0, .104, .206):
                    length = 2 * math.sqrt(.35 ** 2 - x ** 2)
                    block("Lid board groove", state, p["wood_dark"], (x, 0, .487), (.009, length, .004))
            band("Lid rim", state, p["graphite" if wooden else "drum_steel"], (0, 0, .482), .381, .355, .023)
            pin("Raised bung plug", state, p["wood_light" if wooden else "drum_steel"], (.148, .04, .499), .058)
            pin("Inset bung face", state, p["wood_dark" if wooden else "graphite"], (.148, .04, .510), .036)
            for x, y in ((-.132, -.105), (-.055, .185), (.226, -.041)):
                scuff("Lid handling wear", state, p["wood_wear" if wooden else "oxide"],
                      (x, y, .487), TOP, .10 if wooden else .14, .78 if wooden else -.24)
        if wooden:
            for i in range(12):
                a = math.tau * i / 12
                for h in (-.318, .317):
                    if not broken or h < 0 or math.sin(a) < .25:
                        pin("Dark hoop rivet", state, p["slate"], (.405 * math.cos(a), .405 * math.sin(a), h), .012)
        elif not broken:
            # Paint dash geometry is visible without textures.
            for i in range(5):
                x = (i - 2) * .076
                y = math.sqrt(.406 ** 2 - x * x)
                dash = block("Dark safety stencil", state, p["graphite"], (x, y, -.015), (.032, .012, .075))
                dash.rotation_euler = (0, .47, -math.asin(x / .406))
    # A zero-scale parent collapses its exported child transforms in Blender's glTF exporter.
    swap_state(intact, damaged, hidden_scale=HIDDEN if wooden else (0.001, 0.001, 0.001))
    finish(output, slug, p, 2.0)


if __name__ == "__main__":
    output = output_directory()
    for role in ("light", "standard", "heavy", "artillery"):
        turret(output, role)
    for proximity in (False, True):
        charge(output, proximity)
    detonator(output)
    for medical in (True, False):
        for upgraded in (False, True):
            pack(output, medical, upgraded)
    binoculars(output)
    repair_tool(output)
    locker(output)
    for wooden in (True, False):
        barrel(output, wooden)
