import bpy
import math
import os
import random
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUTPUT_DIR = os.path.join(ROOT, "art", "environment", "terrain-foliage")
BLEND_PATH = os.path.join(OUTPUT_DIR, "terrain-foliage.blend")
GLB_PATH = os.path.join(OUTPUT_DIR, "terrain-foliage.glb")
random.seed(240618)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.materials, bpy.data.meshes, bpy.data.collections):
        for item in list(datablocks):
            if item.users == 0:
                datablocks.remove(item)


def material(name, color, roughness=0.9):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    principled = mat.node_tree.nodes.get("Principled BSDF")
    principled.inputs["Base Color"].default_value = (*color, 1.0)
    principled.inputs["Roughness"].default_value = roughness
    return mat


def make_patch(kind):
    """Single draw per species, with dark roots and sunlit tips."""
    rng = random.Random(kind)
    points, faces, colours = [], [], []
    reed = kind == "reed"
    flower = kind == "flower"
    distant = kind == "tall-far"
    tall = kind == "tall" or distant
    count = 10 if distant else 44 if tall else 6 if flower else 12 if reed else 26
    for i in range(count):
        angle = rng.random() * math.tau
        outward = Vector((math.cos(angle), math.sin(angle), 0))
        side = Vector((-outward.y, outward.x, 0))
        base = outward * rng.uniform(.03, .32 if reed or flower else .52)
        height = rng.uniform(.7, 1.24) if reed else rng.uniform(.24, .52)
        lean = rng.uniform(.05, .13 if flower else .25)
        width = .009 if flower else rng.uniform(.016, .029)
        if tall:
            height = rng.uniform(1.13, 1.43)
            width = rng.uniform(.145, .205) if distant else rng.uniform(.034, .064)
            lean *= 1.45
        tone = rng.uniform(.76, 1.18)
        start = len(points)
        for t in (0, .55, 1):
            center = base + outward * lean * t*t + Vector((0, 0, height*t-.035))
            edge = side * width * (1-.89*t*t)
            points.extend((tuple(center-edge), tuple(center+edge)))
        for j in (start, start+2):
            faces.append((j,j+1,j+3,j+2))
            colours.append(tuple(v*tone for v in ((.043,.069,.023) if j==start else (.135,.186,.059))))
        if flower or (reed and i%3==0):
            tip = len(points)
            points.append(tuple(center))
            for k in range(6):
                a = math.tau*k/6
                r = .016 if reed else .048
                points.append(tuple(center + Vector((r*math.cos(a),r*math.sin(a),.16 if reed else .014))))
            for k in range(6):
                faces.append((tip,tip+1+k,tip+1+(k+1)%6))
                colours.append((.29,.135,.04) if reed else (.96,.69,.27) if i%2 else (.86,.83,.68))
    return coloured_mesh("terrain-"+kind, points, faces, colours)


def join_icos(name, pieces, mat):
    objects = []
    for location, scale, rotation in pieces:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1, location=location)
        obj = bpy.context.object
        obj.scale = scale
        obj.rotation_euler = rotation
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        objects.append(obj)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    joined = bpy.context.object
    joined.name = name
    joined.data.name = name + " mesh"
    joined.data.materials.clear()
    joined.data.materials.append(mat)
    return joined


def make_rocks(mat):
    """Build exactly three grounded, rounded grey boulders as one instancing prototype.

    The stones remain separate mesh islands, with a large rear anchor stone and
    two smaller foreground stones. A single restrained grey material keeps the
    cluster reading as natural rock; vertex colours add broad, low-contrast
    mineral variation without pale crystal-like patches.
    """
    rock_specs = [
        # location, dimensions, rotation, silhouette seed
        ((0.00, 0.075, 0.00), (0.32, 0.255, 0.225), (0.10, -0.08, 0.24), 17),
        ((-0.235, -0.145, 0.00), (0.225, 0.195, 0.165), (-0.08, 0.13, -0.38), 31),
        ((0.245, -0.125, 0.00), (0.205, 0.185, 0.155), (0.12, 0.06, 0.52), 53),
    ]
    stones = []
    for location, dimensions, rotation, seed in rock_specs:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=location)
        obj = bpy.context.object
        obj.name = "terrain-rock-piece"
        obj.scale = dimensions
        obj.rotation_euler = rotation
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

        # Broad, asymmetric weathering keeps each boulder rounded but avoids
        # the perfect-sphere and sharp-crystal silhouettes.
        for vertex in obj.data.vertices:
            co = vertex.co
            direction = co.normalized()
            broad = (
                math.sin(direction.x * 4.7 + seed) *
                math.cos(direction.y * 3.8 - seed * 0.13) * 0.045
                + math.sin(direction.z * 5.2 + direction.x * 2.1 + seed) * 0.028
            )
            fine = (
                math.sin(direction.x * 11.0 + direction.y * 7.0 + seed) *
                math.cos(direction.z * 9.0 - direction.y * 5.0) * 0.012
            )
            co *= 1.0 + broad + fine
            # A naturally settled, slightly flattened foot instead of a
            # pointed bottom or a perfectly spherical contact patch.
            if co.z < -dimensions[2] * 0.62:
                floor = -dimensions[2] * 0.62
                co.z = floor + (co.z - floor) * 0.24
        obj.data.update()
        stones.append(obj)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in stones:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = stones[0]
    bpy.ops.object.join()
    joined = bpy.context.object
    joined.name = "terrain-rock"
    joined.data.name = "Three separate weathered grey boulders"
    joined.data.materials.clear()
    joined.data.materials.append(mat)

    # Export one neutral stone material plus a point-domain colour layer.
    # This survives GLB export and is retained by the runtime toon material.
    colors = joined.data.color_attributes.get("Color")
    if colors:
        joined.data.color_attributes.remove(colors)
    colors = joined.data.color_attributes.new(
        name="Color", type="FLOAT_COLOR", domain="POINT"
    )
    for vertex, color in zip(joined.data.vertices, colors.data):
        co = vertex.co
        variation = (
            math.sin(co.x * 7.1 + co.y * 3.7) * 0.075
            + math.cos(co.y * 8.3 - co.z * 4.2) * 0.055
            + math.sin(co.z * 10.1 + co.x * 2.9) * 0.035
        )
        shade = max(0.70, min(0.94, 0.81 + variation * 0.55))
        color.color = (
            shade,
            min(1.0, shade * 1.015),
            min(1.0, shade * 1.035),
            1.0,
        )

    for polygon in joined.data.polygons:
        polygon.use_smooth = True
    joined.data.update()
    return joined

def make_bush(materials):
    """Build a dense, rounded, multi-tone leafy shrub with only subtle inner twigs."""
    vertices, faces, face_materials = [], [], []

    def add_twig(start, end, radius_start, radius_end, material_index=0, sides=6):
        direction = Vector(end) - Vector(start)
        if direction.length < 1e-5:
            return
        axis = direction.normalized()
        reference = Vector((0, 0, 1)) if abs(axis.z) < 0.88 else Vector((1, 0, 0))
        side = axis.cross(reference).normalized()
        other = axis.cross(side).normalized()
        first = len(vertices)
        for point, radius in ((Vector(start), radius_start), (Vector(end), radius_end)):
            for segment in range(sides):
                angle = math.tau * segment / sides
                offset = side * math.cos(angle) * radius + other * math.sin(angle) * radius
                vertices.append(tuple(point + offset))
        for segment in range(sides):
            a = first + segment
            b = first + (segment + 1) % sides
            faces.append((a, b, b + sides, a + sides))
            face_materials.append(material_index)

    def add_leaf(center, direction, length, width, material_index):
        axis = Vector(direction).normalized()
        reference = Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((1, 0, 0))
        side = axis.cross(reference).normalized()
        normal = axis.cross(side).normalized()
        middle = Vector(center)
        base = middle - axis * (length * 0.48)
        tip = middle + axis * (length * 0.52)
        left = middle - side * (width * 0.5)
        right = middle + side * (width * 0.5)
        ridge = middle + normal * (width * 0.18)
        underside = middle - normal * (width * 0.12)
        first = len(vertices)
        vertices.extend((tuple(base), tuple(tip), tuple(left), tuple(right), tuple(ridge), tuple(underside)))
        leaf_faces = (
            (first, first + 2, first + 4),
            (first + 2, first + 1, first + 4),
            (first + 1, first + 3, first + 4),
            (first + 3, first, first + 4),
            (first + 2, first, first + 5),
            (first + 1, first + 2, first + 5),
            (first + 3, first + 1, first + 5),
            (first, first + 3, first + 5),
        )
        faces.extend(leaf_faces)
        face_materials.extend([material_index] * len(leaf_faces))

    # A compact framework of stems sits inside the foliage instead of defining
    # the silhouette. This keeps the plant grounded without the sparse twiggy look.
    for index in range(10):
        angle = index * math.tau / 10 + random.uniform(-0.16, 0.16)
        outward = Vector((math.cos(angle), math.sin(angle), 0))
        base = Vector((random.uniform(-0.025, 0.025), random.uniform(-0.025, 0.025), 0.035))
        mid = base + outward * random.uniform(0.19, 0.27) + Vector((0, 0, random.uniform(0.24, 0.34)))
        tip = base + outward * random.uniform(0.34, 0.43) + Vector((0, 0, random.uniform(0.43, 0.56)))
        add_twig(base, mid, 0.018, 0.011)
        add_twig(mid, tip, 0.011, 0.0045)
        if index % 2 == 0:
            branch = mid + outward * 0.12 + Vector((0, 0, 0.10))
            add_twig(mid, branch, 0.007, 0.0035)

    # Build a rounded ellipsoidal crown from overlapping, individually faceted
    # leaves. A few inner leaves close the gaps so it reads as a shrub, not a
    # collection of separate leaf sprays.
    crown_center = Vector((0.0, 0.0, 0.47))
    crown_radii = Vector((0.47, 0.43, 0.37))
    leaf_palette_weights = (31, 31, 22, 11, 5)  # deep green through olive/bronze
    leaf_count = 260
    for index in range(leaf_count):
        vertical = random.uniform(-0.88, 1.0)
        angle = random.random() * math.tau
        horizontal = math.sqrt(max(0.0, 1.0 - vertical * vertical))
        direction = Vector((horizontal * math.cos(angle), horizontal * math.sin(angle), vertical))
        shell = random.uniform(0.66, 1.02)
        center = crown_center + Vector((
            direction.x * crown_radii.x * shell,
            direction.y * crown_radii.y * shell,
            direction.z * crown_radii.z * shell,
        ))
        # Leaves point generally outward and upward, but retain enough
        # orientation variation to avoid a uniform ball or a flower-like rosette.
        leaf_direction = direction * random.uniform(0.45, 0.85) + Vector((
            random.uniform(-0.28, 0.28),
            random.uniform(-0.28, 0.28),
            random.uniform(0.12, 0.48),
        ))
        material_index = random.choices(range(1, 6), weights=leaf_palette_weights, k=1)[0]
        add_leaf(
            center,
            leaf_direction,
            random.uniform(0.105, 0.165),
            random.uniform(0.060, 0.092),
            material_index,
        )

    mesh = bpy.data.meshes.new("Rounded dense shrub foliage")
    mesh.from_pydata(vertices, [], faces)
    for mat in materials:
        mesh.materials.append(mat)
    mesh.update()
    for polygon, material_index in zip(mesh.polygons, face_materials):
        polygon.material_index = material_index
        polygon.use_smooth = False
    obj = bpy.data.objects.new("terrain-bush", mesh)
    bpy.context.collection.objects.link(obj)
    return obj

def make_palm():
    rng = random.Random(7731)
    points, faces, colours = [], [], []
    for level in range(17):
        t = level / 16
        z = 6*t-.3
        radius = .14 + .14*(1-t)**5 + .022*(level%2)
        for i in range(8):
            a = math.tau*i/8
            points.append((.83*t*t+radius*math.cos(a),radius*math.sin(a),z))
            if level:
                v = level*8+i
                w = level*8+(i+1)%8
                faces.append((v-8,w-8,w,v))
                colours.append((.16,.104,.062) if level%2 else (.098,.063,.038))
    for i in range(19):
        a = i*2.4
        axis = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-axis.y,axis.x,0))
        length = rng.uniform(2.1,3.1)
        lift = 1.65-i*.17
        for j in range(12):
            t = j/11
            spine = Vector((.83,0,5.7+lift*t+3.4*t*(1-t)))+axis*length*t
            k = len(points)
            points.append(tuple(spine))
            if j:
                for sign in (-1,1):
                    width = .46*math.sin(math.pi*(t-.04))**.6
                    tip = spine+side*width*sign+axis*.22-Vector((0,0,width*.64))
                    v = len(points)
                    points.extend([tuple(tip),tuple(tip-axis*.17)])
                    faces.append((previous,k,v,v+1))
                    colours.append((.045,.109+.035*t,.041) if i<15 else (.149,.129,.048))
            previous = k
    return coloured_mesh("terrain-palm", points, faces, colours)


def make_tree(pine):
    # Tapered boles and irregular overlapping crowns, baked to one vertex-coloured mesh.
    rng = random.Random(340 if pine else 792)
    points, faces, colours = [], [], []

    def section(x, y, z, rings, colour, sides=9):
        start = len(points)
        for layer, (height, radius) in enumerate(rings):
            for i in range(sides):
                angle = math.tau * (i + layer * 0.21) / sides
                r = radius * rng.uniform(.82, 1.15)
                points.append((x + math.cos(angle)*r, y + math.sin(angle)*r,
                               z + height + rng.uniform(-.12, .12)*radius))
                if layer:
                    a = start + (layer-1)*sides + i
                    b = start + (layer-1)*sides + (i+1) % sides
                    faces.append((a, b, b+sides, a+sides))
                    colours.append(tuple(v * rng.uniform(.82, 1.13) for v in colour))
        faces.append(tuple(reversed(range(start, start+sides))))
        colours.append(colour)
        faces.append(tuple(range(len(points)-sides, len(points))))
        colours.append(colour)

    section(0, 0, 0, [(-.35,.27), (.55,.16), (4.7,.07)], (.16,.082,.038))
    if pine:
        for i in range(6):
            w = 1.63 - i*.181
            section(0, 0, 1.6+i*.77, [(0,w*.65),(.25,w),(1.2,w*.56),(2,.03)],
                    (.024+i*.006,.061+i*.012,.039+i*.005))
    else:
        for i in range(7):
            a = math.tau*i/6
            r = 1.15 if i < 6 else 0
            section(math.cos(a)*r, math.sin(a)*r, rng.uniform(2.6,3.35) if r else 4,
                    [(0,.46),(.48,1.25),(1.46,1.41),(rng.uniform(1.9,2.7),.52)], (.049+i*.009,.103+i*.013,.034))
    name = "terrain-pine" if pine else "terrain-broadleaf"
    return coloured_mesh(name, points, faces, colours)


def coloured_mesh(name, points, faces, colours):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.materials.append(material(name, (1,1,1)))
    attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    for face, color in zip(mesh.polygons, colours):
        for loop in face.loop_indices:
            attr.data[loop].color = (*color, 1)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def place_origin_at_ground(obj):
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    obj.location = (0, 0, 0)


def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    clear_scene()
    # Preserve the original seeded rock and shrub shapes.
    for _ in range(32 * 5):
        random.random()
    rock_mat = material("Stone · weathered medium grey", (0.28, 0.29, 0.30), 0.96)
    bush_materials = [
        material("Shrub · dark woody stems", (0.19, 0.13, 0.075)),
        material("Shrub leaf · deep forest", (0.075, 0.16, 0.045)),
        material("Shrub leaf · natural green", (0.13, 0.25, 0.065)),
        material("Shrub leaf · olive", (0.27, 0.31, 0.095)),
        material("Shrub leaf · sunlit yellow green", (0.39, 0.40, 0.13)),
        material("Shrub leaf · muted bronze", (0.34, 0.23, 0.095)),
    ]
    objects = [make_patch(kind) for kind in ("grass", "tall", "tall-far", "reed", "flower")]
    objects.extend([make_palm(), make_rocks(rock_mat), make_bush(bush_materials), make_tree(True), make_tree(False)])
    for obj in objects:
        place_origin_at_ground(obj)
        obj.select_set(False)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        export_vertex_color="NAME", export_vertex_color_name="Color",
        export_all_vertex_colors=False,
        use_selection=True,
        export_apply=True,
        export_yup=True,
    )
    print("Saved editable terrain foliage source:", BLEND_PATH)
    print("Exported runtime terrain foliage:", GLB_PATH)


if __name__ == "__main__":
    main()
