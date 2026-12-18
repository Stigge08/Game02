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


def make_grass(mat):
    """Build a low, airy tuft of distinct narrow blades (never a rounded cap)."""
    vertices, faces = [], []
    blade_count = 32
    for _ in range(blade_count):
        angle = random.random() * math.tau
        radius = random.uniform(0.025, 0.30)
        height = random.uniform(0.29, 0.58)
        lean = random.uniform(0.09, 0.24)
        width = random.uniform(0.008, 0.017)
        base_x, base_y = math.cos(angle) * radius, math.sin(angle) * radius
        side_x, side_y = -math.sin(angle), math.cos(angle)
        start = len(vertices)
        # A tapered, slightly curved blade with its own silhouette.
        for segment in range(5):
            t = segment / 4.0
            bend = lean * (t ** 1.65)
            center_x = base_x + math.cos(angle) * bend
            center_y = base_y + math.sin(angle) * bend
            half_width = width * (1.0 - t) ** 1.25
            z = height * t
            vertices.append((center_x - side_x * half_width, center_y - side_y * half_width, z))
            vertices.append((center_x + side_x * half_width, center_y + side_y * half_width, z))
        for segment in range(4):
            a = start + segment * 2
            faces.append((a, a + 1, a + 3, a + 2))
    mesh = bpy.data.meshes.new("Individual narrow grass blades")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    mesh.update()
    obj = bpy.data.objects.new("terrain-grass", mesh)
    bpy.context.collection.objects.link(obj)
    return obj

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


def make_rocks(materials):
    """Build rounded, subtly irregular boulders with naturally mottled grey faces."""
    objects = []
    for index in range(4):
        angle = random.random() * math.tau
        radius = random.uniform(0.0, 0.22)
        sx = random.uniform(0.15, 0.27)
        sy = random.uniform(0.14, 0.25)
        sz = random.uniform(0.12, 0.22)
        location = (math.cos(angle) * radius, math.sin(angle) * radius, sz * 0.78)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1, location=location)
        obj = bpy.context.object
        obj.name = "terrain-rock-piece"
        obj.scale = (sx, sy, sz)
        obj.rotation_euler = (random.uniform(-0.25, 0.25),
                              random.uniform(-0.25, 0.25),
                              random.random() * math.tau)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

        # Keep the silhouette rounded; only introduce restrained natural
        # undulation so the rocks do not look like perfect spheres or crystals.
        for vertex in obj.data.vertices:
            co = vertex.co
            variation = (
                math.sin(co.x * 17.0 + co.y * 8.0) *
                math.cos(co.y * 13.0 - co.z * 6.0) * 0.018
                + math.sin(co.z * 19.0 + co.x * 5.0) * 0.012
            )
            co *= 1.0 + variation

        obj.data.materials.clear()
        for stone_material in materials:
            obj.data.materials.append(stone_material)

        for polygon in obj.data.polygons:
            center = polygon.center
            mottling = (
                math.sin(center.x * 31.0 + center.y * 17.0) * 0.22
                + math.sin(center.y * 43.0 - center.z * 23.0) * 0.16
                + math.cos(center.z * 29.0 + center.x * 13.0) * 0.12
                + center.z * 0.10
            )
            tone = max(0.0, min(0.999, 0.48 + mottling))
            polygon.material_index = min(len(materials) - 1, int(tone * len(materials)))
            polygon.use_smooth = True
        obj.data.update()
        objects.append(obj)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    joined = bpy.context.object
    joined.name = "terrain-rock"
    joined.data.name = "Rounded mottled grey boulder cluster"
    return joined


def make_bush(mat):
    """Build an airy, branching shrub with visible twigs and distinct pointed leaves."""
    vertices, faces = [], []

    def add_twig(start, end, radius_start, radius_end, sides=5):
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

    def add_leaf(center, direction, length, width):
        axis = Vector(direction).normalized()
        reference = Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((1, 0, 0))
        side = axis.cross(reference).normalized()
        normal = axis.cross(side).normalized()
        middle = Vector(center)
        base = middle - axis * (length * 0.5)
        tip = middle + axis * (length * 0.5)
        left = middle - side * (width * 0.5)
        right = middle + side * (width * 0.5)
        ridge = middle + normal * (width * 0.16)
        underside = middle - normal * (width * 0.10)
        first = len(vertices)
        vertices.extend((tuple(base), tuple(tip), tuple(left), tuple(right), tuple(ridge), tuple(underside)))
        faces.extend(((first, first + 2, first + 4), (first + 2, first + 1, first + 4),
                      (first + 1, first + 3, first + 4), (first + 3, first, first + 4),
                      (first + 2, first, first + 5), (first + 1, first + 2, first + 5),
                      (first + 3, first + 1, first + 5), (first, first + 3, first + 5)))

    # A handful of woody stems fan outward from the base rather than forming a
    # single upright trunk with a rounded crown.
    for index in range(7):
        angle = index * math.tau / 7 + random.uniform(-0.18, 0.18)
        outward = Vector((math.cos(angle), math.sin(angle), 0))
        base = Vector((0, 0, random.uniform(0.025, 0.10)))
        fork = base + outward * random.uniform(0.20, 0.32) + Vector((0, 0, random.uniform(0.22, 0.38)))
        tip = base + outward * random.uniform(0.43, 0.62) + Vector((0, 0, random.uniform(0.35, 0.67)))
        add_twig(base, fork, 0.022, 0.013)
        add_twig(fork, tip, 0.013, 0.005)

        # Secondary twigs break up the outline and carry separated leaflets.
        for branch_index in range(2):
            t = random.uniform(0.42, 0.82)
            branch_start = base.lerp(tip, t)
            branch_direction = (outward * random.uniform(0.12, 0.22)
                                + Vector((random.uniform(-0.10, 0.10),
                                          random.uniform(-0.10, 0.10),
                                          random.uniform(0.08, 0.20))))
            branch_end = branch_start + branch_direction
            add_twig(branch_start, branch_end, 0.008, 0.0035)

            for _ in range(3):
                leaf_direction = (outward * random.uniform(0.25, 0.75)
                                  + Vector((random.uniform(-0.65, 0.65),
                                            random.uniform(-0.65, 0.65),
                                            random.uniform(-0.15, 0.65))))
                leaf_center = branch_start.lerp(branch_end, random.uniform(0.35, 1.15))
                leaf_center += Vector((random.uniform(-0.035, 0.035),
                                       random.uniform(-0.035, 0.035),
                                       random.uniform(-0.025, 0.045)))
                add_leaf(leaf_center, leaf_direction,
                         random.uniform(0.13, 0.21), random.uniform(0.045, 0.075))

        # A few leaves near each main tip, with gaps between them.
        for _ in range(3):
            leaf_direction = outward * random.uniform(0.25, 0.8) + Vector((
                random.uniform(-0.45, 0.45), random.uniform(-0.45, 0.45),
                random.uniform(-0.1, 0.7)))
            leaf_center = tip + Vector((random.uniform(-0.09, 0.09),
                                        random.uniform(-0.09, 0.09),
                                        random.uniform(-0.07, 0.08)))
            add_leaf(leaf_center, leaf_direction,
                     random.uniform(0.14, 0.22), random.uniform(0.05, 0.08))

    mesh = bpy.data.meshes.new("Branching shrub with individual leaves")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    mesh.update()
    obj = bpy.data.objects.new("terrain-bush", mesh)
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
    grass_mat = material("Grass · shaded meadow", (0.12, 0.25, 0.055))
    rock_materials = [
        material("Stone · deep charcoal", (0.20, 0.22, 0.24), 0.94),
        material("Stone · dark slate", (0.29, 0.31, 0.33), 0.92),
        material("Stone · weathered grey", (0.40, 0.42, 0.44), 0.90),
        material("Stone · pale mineral grey", (0.52, 0.54, 0.56), 0.88),
        material("Stone · soft highlights", (0.62, 0.64, 0.66), 0.86),
    ]
    bush_mat = material("Shrub · olive green", (0.12, 0.25, 0.055))
    objects = [make_grass(grass_mat), make_rocks(rock_materials), make_bush(bush_mat)]
    for obj in objects:
        place_origin_at_ground(obj)
        obj.select_set(False)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
    )
    print("Saved editable terrain foliage source:", BLEND_PATH)
    print("Exported runtime terrain foliage:", GLB_PATH)


if __name__ == "__main__":
    main()
