"""Build seamless terrain PBR atlases and an editable Blender material-library scene.

Run from the repository root:
  blender --background --python-exit-code 1 --python scripts/blender/build_terrain_materials.py

Outputs:
  art/environment/terrain-materials/terrain-material-library.blend
  public/terrain/materials/{albedo,normal,roughness}-atlas.png

The five atlas slices are ordered grass, dirt, rock, sand, snow. Each tile is
periodic in both axes so the game can repeat it without visible seams.
"""
import math
import os
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
SIZE = 256
MATERIALS = [
    ("grass", (0.25, 0.34, 0.16), 0.88, 0.62),
    ("dirt", (0.34, 0.22, 0.12), 0.94, 0.48),
    ("rock", (0.34, 0.35, 0.34), 0.78, 0.36),
    ("sand", (0.58, 0.47, 0.29), 0.9, 0.25),
    ("snow", (0.72, 0.77, 0.79), 0.72, 0.18),
]


def periodic_noise(x, y, frequency, seed):
    tau = math.tau
    phase = seed * 1.731
    return (
        math.sin(tau * frequency * x + phase)
        * math.cos(tau * frequency * y - phase * 0.73)
        + 0.5 * math.sin(tau * frequency * (x + y) + phase * 1.91)
        + 0.25 * math.cos(tau * frequency * (x - y) - phase * 1.37)
    ) / 1.75


def sample_height(x, y, seed, roughness):
    broad = periodic_noise(x, y, 2, seed) * 0.45
    medium = periodic_noise(x, y, 7, seed + 2) * 0.22
    fine = periodic_noise(x, y, 19, seed + 5) * 0.1
    grain = periodic_noise(x, y, 43, seed + 9) * 0.045
    return (broad + medium + fine + grain) * roughness


def make_tile(index, material):
    name, base, roughness, bump = material
    heights = [[sample_height(x / SIZE, y / SIZE, index + 1, bump)
                for x in range(SIZE)] for y in range(SIZE)]
    albedo, normal, rough = [], [], []
    for y in range(SIZE):
        for x in range(SIZE):
            h = heights[y][x]
            grain = periodic_noise(x / SIZE, y / SIZE, 67, index + 13)
            variation = 1.0 + h * 0.55 + grain * (0.035 if name != "snow" else 0.012)
            albedo.extend([max(0.0, min(1.0, c * variation)) for c in base] + [1.0])
            left = heights[y][(x - 1) % SIZE]
            right = heights[y][(x + 1) % SIZE]
            down = heights[(y - 1) % SIZE][x]
            up = heights[(y + 1) % SIZE][x]
            nx = (left - right) * 2.2
            ny = 1.0
            nz = (down - up) * 2.2
            length = math.sqrt(nx * nx + ny * ny + nz * nz)
            normal.extend([nx / length * 0.5 + 0.5, ny / length * 0.5 + 0.5,
                           nz / length * 0.5 + 0.5, 1.0])
            r = max(0.0, min(1.0, roughness + h * 0.08 + grain * 0.025))
            rough.extend([r, r, r, 1.0])
    return albedo, normal, rough


def save_atlas(name, tiles, output_dir):
    image = bpy.data.images.new(name, width=SIZE * len(tiles), height=SIZE, alpha=False)
    pixels = []
    for tile in tiles:
        pixels.extend(tile)
    image.pixels.foreach_set(pixels)
    image.filepath_raw = os.path.join(output_dir, name + ".png")
    image.file_format = "PNG"
    image.save()
    return image


def build_preview_material(name, index, albedo, normal, roughness_image):
    material = bpy.data.materials.new(name.title() + " | Terrain PBR")
    material.diffuse_color = (*MATERIALS[index][1], 1.0)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    uv = nodes.new("ShaderNodeTexCoord")
    scale = nodes.new("ShaderNodeVectorMath")
    scale.operation = "MULTIPLY"
    scale.inputs[1].default_value = (1.0 / len(MATERIALS), 1.0, 1.0)
    offset = nodes.new("ShaderNodeVectorMath")
    offset.operation = "ADD"
    offset.inputs[1].default_value = (index / len(MATERIALS), 0.0, 0.0)
    links.new(uv.outputs["UV"], scale.inputs[0])
    links.new(scale.outputs["Vector"], offset.inputs[0])

    def image_node(image, label):
        node = nodes.new("ShaderNodeTexImage")
        node.image = image
        node.label = label
        node.interpolation = "Linear"
        links.new(offset.outputs["Vector"], node.inputs["Vector"])
        return node

    color = image_node(albedo, "Generated seamless albedo atlas")
    normal_node = image_node(normal, "Generated tangent-space normal atlas")
    rough_node = image_node(roughness_image, "Generated roughness atlas")
    normal_map = nodes.new("ShaderNodeNormalMap")
    links.new(color.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(normal_node.outputs["Color"], normal_map.inputs["Color"])
    links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(rough_node.outputs["Color"], bsdf.inputs["Roughness"])
    return material


def main():
    art_dir = os.path.join(ROOT, "art/environment/terrain-materials")
    output_dir = os.path.join(ROOT, "public/terrain/materials")
    os.makedirs(art_dir, exist_ok=True)
    os.makedirs(output_dir, exist_ok=True)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in list(bpy.data.collections):
        if collection.name != "Collection":
            bpy.data.collections.remove(collection)

    tiles = [make_tile(index, material) for index, material in enumerate(MATERIALS)]
    albedo = save_atlas("albedo-atlas", [tile[0] for tile in tiles], output_dir)
    normal = save_atlas("normal-atlas", [tile[1] for tile in tiles], output_dir)
    roughness = save_atlas("roughness-atlas", [tile[2] for tile in tiles], output_dir)

    for index, (name, _base, _rough, _bump) in enumerate(MATERIALS):
        bpy.ops.mesh.primitive_plane_add(size=2, location=((index - 2) * 2.5, 0, 0))
        plane = bpy.context.object
        plane.name = "Preview_" + name
        plane.data.materials.append(build_preview_material(name, index, albedo, normal, roughness))
        plane["terrain_material_id"] = name
        plane["atlas_slice"] = index

    bpy.context.scene.render.engine = "BLENDER_EEVEE_NEXT"
    bpy.context.scene.render.resolution_x = 1280
    bpy.context.scene.render.resolution_y = 360
    bpy.context.scene.render.resolution_percentage = 100
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(art_dir, "terrain-material-library.blend"))
    print("Created five seamless terrain PBR tiles and the editable Blender material library.")


if __name__ == "__main__":
    main()
