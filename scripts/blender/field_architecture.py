"""Original field buildings. Blender coordinates in metres, +Y faces the street."""
from math import atan2, cos, sin, pi, hypot, ceil
from random import Random
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2] / "art/environment"
PALETTE = {
    "lime": "e3cca4", "stone": "98998e", "chalk": "f3e5c4", "cement": "b9b4a4",
    "oak": "70442d", "dark": "392d26", "fir": "b77c48", "green": "355552",
    "slate": "334048", "zinc": "68777a", "oxide": "a54831", "red": "763e31",
    "hazard": "f7b745", "glass": "91bec6", "TeamTrim": "416c83", "light": "ffda84",
    "brick": "a55740", "grain": "986038", "tile": "b95435", "cast": "afa999",
}


def rgb(value):
    return tuple(((int(value[i:i+2], 16)/255 + .055)/1.055)**2.4 for i in (0, 2, 4))


def texture(key):
    # Tileable base colour images packed in both the editable source and GLB.
    rng = Random(87)
    n = 96
    img = bpy.data.images.new(key, width=n, height=n)
    data = []
    for j in range(n):
        for i in range(n):
            x, y = i/n, j/n
            base = rgb(PALETTE[key])
            f = rng.uniform(.87, 1.08)
            if key == "brick":
                row = j // 24
                u = (i + 24*(row % 2)) % 48
                v = j % 24
                f *= 1 + .21*sin(11*row + 3*((i+24*(row % 2))//48 % 2))
                if u < 2 or v < 2:
                    base = rgb("c3ac91")
                elif u == 2 or v == 2:
                    f *= .46
                elif v == 23:
                    f *= 1.33
            elif key == "tile":
                u, v = i % 48, j % 48
                f *= (.77 + .25*cos(2*pi*(u-9)/48)) * (.73 + .33*v/48)
                if v < 3 or u == 0:
                    f *= .38
                if v == 47:
                    f *= 1.4
            elif key == "grain":
                wave = 2*pi*y + .26*sin(2*pi*x) + .09*sin(6*pi*x+5*y)
                f *= .9 + .17*sin(16*wave) + .09*sin(37*wave)
                if j % 24 < 2:
                    f *= .35
            else:
                f *= .96 + .06*sin(12*pi*x)*cos(8*pi*y)
                if rng.random() < .035:
                    f *= .55
            data.extend([*(min(1, max(0, c*f)) ** (1/2.2) for c in base), 1])
    img.pixels[:] = data
    img.pack()
    return img


def start():
    global structure, details, materials, meshes
    bpy.ops.wm.read_factory_settings(use_empty=True)
    structure = collection("Structure")
    details = collection("Hardware")
    materials, meshes = {}, {}
    for key, value in PALETTE.items():
        m = bpy.data.materials.new(key)
        m.use_nodes = True
        shader = m.node_tree.nodes.get("Principled BSDF")
        color = (*rgb(value), .32 if key == "glass" else 1)
        shader.inputs["Base Color"].default_value = color
        m.diffuse_color = color
        if key in ("tile", "grain", "brick", "cast"):
            node = m.node_tree.nodes.new("ShaderNodeTexImage")
            node.image = texture(key)
            m.node_tree.links.new(node.outputs["Color"], shader.inputs["Base Color"])
        if key == "light":
            shader.inputs["Emission Color"].default_value = color
            shader.inputs["Emission Strength"].default_value = 2.4
        if key == "glass":
            shader.inputs["Alpha"].default_value = .35
            shader.inputs["Roughness"].default_value = .14
            m.surface_render_method = 'DITHERED'
        materials[key] = m


def collection(name):
    group = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(group)
    return group


def box(name, xyz, size, mat, parent=None, kind="wall", tilt=0, spin=0):
    # Detail meshes share unit geometry. Structural parts have applied dimensions.
    key = (mat, tuple(size) if parent is None else None)
    if key not in meshes:
        mesh = bpy.data.meshes.new(mat)
        a, b, c = (.5*d for d in (size if parent is None else (1, 1, 1)))
        mesh.from_pydata([(-a,-b,-c),(a,-b,-c),(a,b,-c),(-a,b,-c),
                          (-a,-b,c),(a,-b,c),(a,b,c),(-a,b,c)],
                         [], [(3,2,1,0),(4,5,6,7),(0,1,5,4),(2,3,7,6),(1,2,6,5),(3,0,4,7)])
        uv = mesh.uv_layers.new()
        for loop in mesh.loops:
            uv.data[loop.index].uv = [(0,0),(1,0),(1,1),(0,1)][loop.index % 4]
        mesh.materials.append(materials[mat])
        meshes[key] = mesh
    obj = bpy.data.objects.new(name, meshes[key])
    (structure if parent is None else details).objects.link(obj)
    obj.location = xyz
    obj.rotation_euler = (0, -tilt, spin)
    if parent is None:
        obj["kind"] = kind
        obj["integrity"] = 340 if kind == "support" else 190 if kind == "roof" else 220
    else:
        obj.scale = size
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_basis.inverted()
    return obj


def strip(parent, xyz, length, height, mat, side=False, pitch=.54):
    # Small, individually anchored courses follow local damage.
    count = ceil(length / pitch)
    for k in range(count):
        d = length*((k+.5)/count-.5)
        x, y, z = xyz
        box(mat, (x if side else x+d, y+d if side else y, z),
            (length/count, .018, height), mat, parent, spin=pi/2 if side else 0)


def stair(name, x, y, height=3, run=5.1, width=1.55):
    # Walkable continuous collider under the visible oak treads.
    angle = -atan2(height, run)
    ramp = box(name, (x+run/2+.08*sin(angle), y, height/2-.08*cos(angle)),
               (hypot(height, run), width, .16), "dark", kind="roof", tilt=angle)
    steps = round(height/.17)
    for i in range(steps):
        tx, tz = x + (i+.5)*run/steps, height*(1-(i+.5)/steps)
        box("tread", (tx, y, tz+.045), (run/steps+.015, width, .075), "grain", ramp)
        box("nosing", (tx+run/steps/2, y, tz+.015), (.032, width, .143), "fir", ramp)
    for j in range(6):
        t = (j+.5)/6
        box("stringer", (x+run*t, y-width/2, height*(1-t)-.06),
            (hypot(height, run)/6, .08, .23), "slate", ramp, tilt=angle)
    return ramp


def ladder(x, y, height):
    # Rear-mounted, facing game +Z. Exported anchors control both simulations.
    for sign, label in [(-1, "left"), (1, "right")]:
        rail = box("rail-"+label, (x+sign*.4, y, height/2), (.075, .08, height), "slate", kind="support")
        for h in (.28, height*.5, height-.24):
            box("bolt", (x+sign*.4, y+.105, h), (.11, .26, .075), "zinc", rail)
        for h in (.15, height-.15):
            box("caution", (x+sign*.4, y, h), (.081, .085, .2), "hazard", rail)
        count = round(height/.28)
        for i in range(count):
            box("rung", (x+sign*.2, y, height*(i+.55)/count), (.4, .061, .048), "zinc", rail)
    anchors = collection("Ladder Anchors")
    for label, h, offset in [("mount",0,-.42),("deck-edge",height,.16),("exit",height,.56)]:
        obj = bpy.data.objects.new(label, None)
        anchors.objects.link(obj)
        obj.location = (x, y+offset, h)
        obj.empty_display_size = .15


def roof(name, left, right, depth, base, rise):
    mid = (left+right)/2
    length = hypot((right-left)/2, rise)
    for sign, label in [(-1, "west"), (1, "east")]:
        angle = -sign*atan2(rise,(right-left)/2)
        x, z = mid+sign*(right-left)/4, base+rise/2
        panel = box(name+"-"+label, (x,0,z), (length,depth,.18), "red", kind="roof", tilt=angle)
        nx, ny = ceil(length/.66), ceil(depth/.64)
        for i in range(nx):
            t = length*((i+.5)/nx-.5)
            for j in range(ny):
                box("pantiles", (x+t*cos(angle)-.106*sin(angle), depth*((j+.5)/ny-.5), z+t*sin(angle)+.106*cos(angle)),
                    (length/nx+.012, depth/ny, .045), "tile", panel, tilt=angle)
            for side in (-1,1):
                box("fascia", (x+t*cos(angle),side*(depth/2+.022),z+t*sin(angle)-.045),
                    (length/nx,.07,.29), "dark", panel, tilt=angle)
        if sign == 1:
            for j in range(ny):
                box("ridge", (mid, depth*((j+.5)/ny-.5),base+rise+.108),
                    (.26,depth/ny-.008,.14), "oxide", panel)
        for side in (-1,1):
            # Stepped structural gable closes the ends below the pitched roof.
            for j in range(6):
                w = (right-left-.84)/12
                h = rise*(j+.5)/6
                box(f"{name}-{label}-gable-{side+1}-{j}",
                    (mid+sign*w*(5.5-j),side*(depth/2-.52),base+h/2-.06),
                    (w,.18,h+.12), "lime")


def save(slug):
    dest = ROOT / slug / (slug+".blend")
    dest.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.view_layer.update()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(dest), compress=True)


def facade(name, normal, at, floor, bays, finish="lime", shutters="green", side=False):
    """Bays are (start, end, opening). Doorways are clear from the floor."""
    def loc(u, v, h):
        return (at+normal*v,u,floor+h) if side else (u,at+normal*v,floor+h)

    def shape(w, d, h):
        return (d,w,h) if side else (w,d,h)

    for index, (lo, hi, opening) in enumerate(bays):
        prefix = f"{name}-{index}-"
        center, width = (lo+hi)/2, hi-lo

        def part(label, u, bottom, top, w, mat, kind="wall", d=.24):
            return box(prefix+label, loc(u,0,(bottom+top)/2), shape(w,d,top-bottom), mat, kind=kind)

        def trim(parent, label, u, v, h, w, d, height, mat):
            return box(label, loc(u,v,h), (w,d,height), mat, parent, spin=pi/2 if side else 0)

        door = opening == "door"
        if not door:
            foot = part("sill",center,0,.92,width,"red" if not floor else finish)
            if not floor:
                for h in (.24,.69):
                    strip(foot,loc(center,.129,h),width,.45,"brick",side)
                trim(foot,"plinth",center,.15,.086,width,.11,.17,"stone")
            elif finish == "oak":
                for h in (.24,.69):
                    strip(foot,loc(center,.129,h),width,.45,"grain",side)
            if opening == "window":
                trim(foot,"ledge",center,.157,.9,width,.23,.105,"chalk")
        lintel = part("head",center,2.32,2.78,width,"cement" if door else finish)
        if door:
            strip(lintel,loc(center,.128,2.55),width,.44,"cast",side)
            trim(lintel,"lamp-case",center,.23,2.49,.62,.22,.13,"slate")
            trim(lintel,"lamp",center,.25,2.414,.52,.19,.037,"light")
        if opening == "solid":
            solid = part("panel",center,.92,2.32,width,finish)
            if finish == "oak":
                for h in (1.15,1.62,2.09):
                    strip(solid,loc(center,.13,h),width,.47,"grain",side)
            continue
        clear = 1.65 if door else min(width-.36,1.52)
        margin = (width-clear)/2
        for sign, label in [(-1,"a"),(1,"b")]:
            u = center+sign*(clear+margin)/2
            jamb = part("post-"+label,u,0 if door else .92,2.32,margin,finish)
            edge = center+sign*(clear/2+.033)
            trim(jamb,"frame",edge,.014,1.16 if door else 1.62,.085,.31,2.32 if door else 1.4,"dark")
            if not door and margin > .36:
                span = min(.43,margin-.115)
                pos = center+sign*(clear/2+.107+span/2)
                trim(jamb,"shutter",pos,.16,1.62,span,.061,1.34,shutters)
                for h in (1.13,2.11):
                    trim(jamb,"strap",pos,.2,h,span,.034,.064,"slate")
                for i in range(3):
                    trim(jamb,"slat",pos+(i-1)*span*.27,.195,1.62,.013,.012,1.26,"dark")
        if not door:
            pane = part("glass",center,.92,2.32,clear,"glass","pane",.038)
            trim(pane,"sash",center,0,1.98,clear,.071,.047,"dark")
            trim(pane,"mullion",center,0,1.62,.043,.082,1.4,"dark")
            trim(lintel,"hood",center,.14,2.32,clear+.22,.22,.093,"dark")


def text_plate(parent, text, xyz, size, mat):
    curve = bpy.data.curves.new("lettering", "FONT")
    curve.body, curve.align_x, curve.align_y = text, "CENTER", "CENTER"
    curve.size, curve.extrude = size, .008
    obj = bpy.data.objects.new("sign", curve)
    details.objects.link(obj)
    obj.location = xyz
    obj.rotation_euler = (pi/2,0,pi)
    curve.materials.append(materials[mat])
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    letters = bpy.data.objects.new("letters",mesh)
    details.objects.link(letters)
    letters.matrix_world = obj.matrix_world
    letters.parent = parent
    letters.matrix_parent_inverse = parent.matrix_basis.inverted()
    bpy.data.objects.remove(obj,do_unlink=True)


def mast(parent, x, y, z):
    for sign in (-1,1):
        box("mast-leg", (x+sign*.22,y,z+1.79), (.075,.09,3.6), "slate",parent)
        for h in (1,2.5):
            box("beacon-band",(x+sign*.22,y,z+h),(.079,.096,.52),"oxide",parent)
    for i in range(7):
        box("lattice",(x,y,z+.25+.5*i),(.67,.054,.047),"zinc",parent,tilt=(-1)**i*.85)
    box("whip",(x,y,z+3.99),(.05,.05,1.2),"slate",parent)
    box("beacon",(x,y,z+4.62),(.1,.1,.15),"light",parent)
    for i in range(3):
        box("aerial",(x,y,z+3.34+i*.29),(1.6-.25*i,.052,.054),"zinc",parent)


def landing(x, width, rear, height=3):
    y = -rear-.79
    deck = box("gallery",(x,y,height-.11),(width,1.58,.22),"cement",kind="roof")
    for s in (-1,1):
        box("pier-"+str(s+1),(x+s*(width/2-.16),y-.56,(height-.22)/2),
            (.21,.21,height-.22),"stone",kind="support")
    box("gallery-rail",(x,y-.74,height+.5),(width,.085,.09),"slate",deck)
    for j in range(4):
        box("baluster",(x+(j/3-.5)*(width-.1),y-.74,height+.25),(.056,.05,.5),"slate",deck)
    return deck


def shell(width, depth, levels, front, rear, ends, upper="lime", shutter="green"):
    for level in range(levels):
        h = 3*level
        finish = upper if level else "lime"
        for sign, bays, label in [(1,front,"front"),(-1,rear,"rear")]:
            facade(f"{label}-{level}",sign,sign*(depth/2-.12),h,bays[level],finish,shutter)
            facade(f"{label}-side-{level}",sign,sign*(width/2-.12),h,ends[level],finish,shutter,True)
        box("deck-"+str(level),(0,0,h+2.89),(width,depth,.22),
            "oak" if level else "cement",kind="roof")
        for sign in (-1,1):
            box(f"beam-{level}-{sign+1}",(0,sign*(depth/2+.055),h+2.885),
                (width+.24,.11,.23),"dark",kind="support")
