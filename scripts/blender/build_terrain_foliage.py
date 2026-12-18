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
        height = random.uniform(0.20, 0.43)
        lean = random.uniform(0.08, 0.22)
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


def make_rocks(mat):
    pieces = []
    for _ in range(4):
        angle = random.random() * math.tau
        radius = random.uniform(0.0, 0.24)
        sx = random.uniform(0.12, 0.28)
        sy = random.uniform(0.11, 0.25)
        sz = random.uniform(0.09, 0.23)
        pieces.append(((math.cos(angle) * radius, math.sin(angle) * radius, sz * 0.82),
                       (sx, sy, sz), (random.random(), random.random(), random.random() * math.tau)))
    return join_icos("terrain-rock", pieces, mat)


def make_bush(mat):
    pieces = []
    # A compact, irregular shrub silhouette with low branches and clustered leaves.
    for index in range(9):
        angle = index * math.tau / 9 + random.uniform(-0.2, 0.2)
        radius = random.uniform(0.08, 0.34)
        height = random.uniform(0.42, 0.9)
        scale = random.uniform(0.19, 0.31)
        pieces.append(((math.cos(angle) * radius, math.sin(angle) * radius, height),
                       (scale, scale * random.uniform(0.75, 1.15), scale * random.uniform(0.75, 1.25)),
                       (random.random(), random.random(), angle)))
    pieces.append(((0, 0, 0.48), (0.13, 0.13, 0.52), (0, 0, 0)))
    return join_icos("terrain-bush", pieces, mat)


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
    rock_mat = material("Stone · weathered grey", (0.34, 0.36, 0.34))
    bush_mat = material("Shrub · olive green", (0.12, 0.25, 0.055))
    objects = [make_grass(grass_mat), make_rocks(rock_mat), make_bush(bush_mat)]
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
