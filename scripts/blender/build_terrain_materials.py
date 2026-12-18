"""Generate Game02's original, seamless terrain PBR material library.

Run:
  blender --background --python-exit-code 1 --python scripts/blender/build_terrain_materials.py
  blender --background --python-exit-code 1 --python scripts/blender/build_terrain_materials.py -- --resolution 2048

The script uses periodic value-noise fields (integer lattice frequencies) so the
exported maps tile cleanly in both UV directions. No external texture packs are used.
"""

import argparse
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np


MATERIALS = {
    "grass": {
        "label": "Temperate grass",
        "base": (0.205, 0.265, 0.105),
        "roughness": 0.91,
        "roughness_range": 0.07,
        "normal_strength": 5.2,
        "tile_size_m": 8.0,
    },
    "dirt": {
        "label": "Packed earth",
        "base": (0.285, 0.185, 0.105),
        "roughness": 0.96,
        "roughness_range": 0.035,
        "normal_strength": 7.0,
        "tile_size_m": 6.0,
    },
    "rock": {
        "label": "Weathered stone",
        "base": (0.285, 0.305, 0.30),
        "roughness": 0.84,
        "roughness_range": 0.11,
        "normal_strength": 11.0,
        "tile_size_m": 5.0,
    },
    "sand": {
        "label": "Dry sand",
        "base": (0.52, 0.405, 0.235),
        "roughness": 0.98,
        "roughness_range": 0.025,
        "normal_strength": 3.2,
        "tile_size_m": 7.0,
    },
    "snow": {
        "label": "Packed alpine snow",
        "base": (0.69, 0.735, 0.77),
        "roughness": 0.76,
        "roughness_range": 0.12,
        "normal_strength": 2.8,
        "tile_size_m": 9.0,
    },
}


def periodic_value_noise(size, cells, rng):
    """Bilinearly interpolated periodic lattice noise with seamless boundaries."""
    lattice = rng.random((cells, cells), dtype=np.float32)
    coordinate = np.arange(size, dtype=np.float32) * (cells / size)
    x = coordinate
    y = coordinate
    x0 = np.floor(x).astype(np.int32)
    y0 = np.floor(y).astype(np.int32)
    tx = x - x0
    ty = y - y0
    tx = tx * tx * (3.0 - 2.0 * tx)
    ty = ty * ty * (3.0 - 2.0 * ty)

    ix0 = x0 % cells
    ix1 = (ix0 + 1) % cells
    iy0 = y0 % cells
    iy1 = (iy0 + 1) % cells
    lower = lattice[np.ix_(iy0, ix0)] * (1.0 - tx)[None, :] + lattice[np.ix_(iy0, ix1)] * tx[None, :]
    upper = lattice[np.ix_(iy1, ix0)] * (1.0 - tx)[None, :] + lattice[np.ix_(iy1, ix1)] * tx[None, :]
    return lower * (1.0 - ty)[:, None] + upper * ty[:, None]


def make_fields(size, seed):
    rng = np.random.default_rng(seed)
    height = np.zeros((size, size), dtype=np.float32)
    total = 0.0
    for cells, amplitude in ((4, 0.38), (8, 0.25), (16, 0.17), (32, 0.12), (64, 0.08)):
        height += periodic_value_noise(size, cells, rng) * amplitude
        total += amplitude
    height /= total
    micro = periodic_value_noise(size, 128, rng)
    fine = periodic_value_noise(size, 256, rng)
    return height, micro, fine


def build_maps(material_id, settings, size, output_dir):
    seed = sum((index + 1) * ord(char) for index, char in enumerate(material_id))
    height, micro, fine = make_fields(size, seed)

    base = np.asarray(settings["base"], dtype=np.float32)
    broad = (height - 0.5) * 0.28
    grain = (micro - 0.5) * 0.12 + (fine - 0.5) * 0.035
    variation = 0.79 + broad + grain
    rgb = np.clip(variation[..., None] * base[None, None, :], 0.0, 1.0)

    roughness = np.clip(
        settings["roughness"] + (height - 0.5) * settings["roughness_range"]
        + (micro - 0.5) * settings["roughness_range"] * 0.24,
        0.04, 1.0,
    )

    # Central differences use wrapped neighbours, preserving the normal-map seam.
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * settings["normal_strength"]
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * settings["normal_strength"]
    nx = -dx
    ny = -dy
    nz = np.ones_like(height)
    length = np.sqrt(nx * nx + ny * ny + nz * nz)
    normal = np.stack((nx / length, ny / length, nz / length), axis=-1) * 0.5 + 0.5

    return {
        "baseColor": np.concatenate((rgb, np.ones((size, size, 1), dtype=np.float32)), axis=-1),
        "normal": np.concatenate((normal, np.ones((size, size, 1), dtype=np.float32)), axis=-1),
        "roughness": np.stack((roughness, roughness, roughness, np.ones_like(roughness)), axis=-1),
    }


def save_image(name, pixels, size, path, color_space):
    image = bpy.data.images.new(name, width=size, height=size, alpha=False, float_buffer=False)
    image.colorspace_settings.name = color_space
    image.pixels.foreach_set(np.asarray(pixels, dtype=np.float32).ravel())
    image.filepath_raw = str(path)
    image.file_format = "PNG"
    image.save()
    image.pack()
    return image


def make_material(material_id, settings, images):
    material = bpy.data.materials.new(f"Terrain / {settings['label']}")
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    nodes.clear()

    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (620, 80)
    shader = nodes.new("ShaderNodeBsdfPrincipled")
    shader.location = (350, 80)
    shader.inputs["Metallic"].default_value = 0.0
    links.new(shader.outputs["BSDF"], output.inputs["Surface"])

    base = nodes.new("ShaderNodeTexImage")
    base.name = f"{material_id} / Base Colour"
    base.label = "Base colour · sRGB"
    base.image = images["baseColor"]
    base.location = (-500, 260)
    links.new(base.outputs["Color"], shader.inputs["Base Color"])

    rough = nodes.new("ShaderNodeTexImage")
    rough.name = f"{material_id} / Roughness"
    rough.label = "Roughness · Non-Color"
    rough.image = images["roughness"]
    rough.location = (-500, 20)
    links.new(rough.outputs["Color"], shader.inputs["Roughness"])

    normal = nodes.new("ShaderNodeTexImage")
    normal.name = f"{material_id} / Tangent Normal"
    normal.label = "Tangent normal · Non-Color"
    normal.image = images["normal"]
    normal.location = (-500, -220)
    normal.image.colorspace_settings.name = "Non-Color"

    normal_node = nodes.new("ShaderNodeNormalMap")
    normal_node.location = (80, -180)
    normal_node.inputs["Strength"].default_value = 1.0
    links.new(normal.outputs["Color"], normal_node.inputs["Color"])
    links.new(normal_node.outputs["Normal"], shader.inputs["Normal"])

    for texture_node in (base, rough, normal):
        texture_node.extension = "REPEAT"
        texture_node.interpolation = "Linear"
    material["terrain_material_id"] = material_id
    material["tile_size_m"] = settings["tile_size_m"]
    material["source"] = "Game02 original periodic procedural texture"
    return material


def add_preview_card(material, material_id, index):
    x = (index % 3) * 2.2 - 2.2
    y = 1.2 - (index // 3) * 2.2
    bpy.ops.mesh.primitive_plane_add(size=1.8, location=(x, y, 0))
    card = bpy.context.object
    card.name = f"Preview / {material_id}"
    card.data.materials.append(material)
    card["terrain_material_id"] = material_id
    return card


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=None)
    parser.add_argument("--resolution", type=int, default=1024)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if args.resolution < 256 or args.resolution > 4096 or args.resolution & (args.resolution - 1):
        raise SystemExit("Resolution must be a power of two between 256 and 4096.")

    root = Path(__file__).resolve().parents[2]
    output_dir = (args.output or root / "art" / "environment" / "terrain-materials").resolve()
    texture_dir = output_dir / "textures"
    texture_dir.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.unit_settings.system = "METRIC"
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100

    manifest = {
        "version": 1,
        "generator": "scripts/blender/build_terrain_materials.py",
        "textureResolution": args.resolution,
        "uvTiling": "repeat",
        "materials": [],
    }

    preview_collection = bpy.data.collections.new("Terrain Material Previews")
    scene.collection.children.link(preview_collection)

    for index, (material_id, settings) in enumerate(MATERIALS.items()):
        maps = build_maps(material_id, settings, args.resolution, texture_dir)
        images = {}
        paths = {}
        for map_name, pixels in maps.items():
            filename = f"{material_id}_{'albedo' if map_name == 'baseColor' else map_name}.png"
            image_path = texture_dir / filename
            color_space = "sRGB" if map_name == "baseColor" else "Non-Color"
            images[map_name] = save_image(
                f"{material_id}_{map_name}", pixels, args.resolution, image_path, color_space
            )
            paths[map_name] = image_path.relative_to(output_dir).as_posix()

        material = make_material(material_id, settings, images)
        card = add_preview_card(material, material_id, index)
        for collection in list(card.users_collection):
            collection.objects.unlink(card)
        preview_collection.objects.link(card)

        manifest["materials"].append({
            "id": material_id,
            "label": settings["label"],
            "tileSizeMeters": settings["tile_size_m"],
            "baseColor": paths["baseColor"],
            "normal": paths["normal"],
            "roughness": paths["roughness"],
            "baseColorSpace": "srgb",
            "dataMapColorSpace": "linear",
        })

    manifest_path = output_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    bpy.ops.object.select_all(action="DESELECT")
    for area in bpy.context.screen.areas if bpy.context.screen else []:
        if area.type == "VIEW_3D":
            area.spaces.active.shading.type = "MATERIAL"
            area.spaces.active.overlay.show_overlays = False

    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(output_dir / "terrain-material-library.blend"))
    print(f"Generated {len(MATERIALS)} terrain materials at {output_dir}")


if __name__ == "__main__":
    main()
