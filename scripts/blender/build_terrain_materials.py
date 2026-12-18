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
        "height_scale_m": 0.11,
        "tile_size_m": 8.0,
    },
    "dirt": {
        "label": "Packed earth",
        "base": (0.285, 0.185, 0.105),
        "roughness": 0.96,
        "roughness_range": 0.035,
        "height_scale_m": 0.075,
        "tile_size_m": 6.0,
    },
    "rock": {
        "label": "Weathered stone",
        "base": (0.285, 0.305, 0.30),
        "roughness": 0.84,
        "roughness_range": 0.11,
        "height_scale_m": 0.16,
        "tile_size_m": 5.0,
    },
    "sand": {
        "label": "Dry sand",
        "base": (0.52, 0.405, 0.235),
        "roughness": 0.98,
        "roughness_range": 0.025,
        "height_scale_m": 0.045,
        "tile_size_m": 7.0,
    },
    "snow": {
        "label": "Packed alpine snow",
        "base": (0.69, 0.735, 0.77),
        "roughness": 0.76,
        "roughness_range": 0.12,
        "height_scale_m": 0.055,
        "tile_size_m": 9.0,
    },
}


def periodic_value_noise(size, cells_x, rng, cells_y=None):
    """Smooth periodic lattice noise; independent X/Y frequencies create directional grain."""
    cells_y = cells_x if cells_y is None else cells_y
    lattice = rng.random((cells_y, cells_x), dtype=np.float32)
    x = np.arange(size, dtype=np.float32) * (cells_x / size)
    y = np.arange(size, dtype=np.float32) * (cells_y / size)
    x0 = np.floor(x).astype(np.int32)
    y0 = np.floor(y).astype(np.int32)
    tx = x - x0
    ty = y - y0
    tx = tx * tx * (3.0 - 2.0 * tx)
    ty = ty * ty * (3.0 - 2.0 * ty)

    ix0 = x0 % cells_x
    ix1 = (ix0 + 1) % cells_x
    iy0 = y0 % cells_y
    iy1 = (iy0 + 1) % cells_y
    lower = lattice[np.ix_(iy0, ix0)] * (1.0 - tx)[None, :] + lattice[np.ix_(iy0, ix1)] * tx[None, :]
    upper = lattice[np.ix_(iy1, ix0)] * (1.0 - tx)[None, :] + lattice[np.ix_(iy1, ix1)] * tx[None, :]
    return lower * (1.0 - ty)[:, None] + upper * ty[:, None]


def periodic_cellular(size, cells, rng):
    """Return seamless nearest/second-nearest feature distances for natural clumps and chips."""
    jitter_x = rng.uniform(0.18, 0.82, (cells, cells)).astype(np.float32)
    jitter_y = rng.uniform(0.18, 0.82, (cells, cells)).astype(np.float32)
    px = np.arange(size, dtype=np.float32)[None, :] * (cells / size)
    py = np.arange(size, dtype=np.float32)[:, None] * (cells / size)
    ix = np.floor(px).astype(np.int32)
    iy = np.floor(py).astype(np.int32)
    nearest = np.full((size, size), np.inf, dtype=np.float32)
    second = np.full((size, size), np.inf, dtype=np.float32)

    for oy in (-1, 0, 1):
        for ox in (-1, 0, 1):
            cx = (ix + ox) % cells
            cy = (iy + oy) % cells
            # Sample each feature point using its actual wrapped 2D cell coordinate.
            # Indexing only row/column zero creates aligned offsets and visible grid artifacts.
            cell_jitter_x = jitter_x[cy, cx]
            cell_jitter_y = jitter_y[cy, cx]
            fx = ix + ox + cell_jitter_x
            fy = iy + oy + cell_jitter_y
            dx = np.mod(np.abs(px - fx), cells)
            dy = np.mod(np.abs(py - fy), cells)
            dx = np.minimum(dx, cells - dx)
            dy = np.minimum(dy, cells - dy)
            distance = np.sqrt(dx * dx + dy * dy)
            second = np.minimum(second, np.maximum(nearest, distance))
            nearest = np.minimum(nearest, distance)

    return nearest, second



def stamp_oval(rgb, height, roughness, cx, cy, rx, ry, angle, color, relief, rough_delta):
    """Stamp a soft-edged, irregular pebble/stone with seamless wrapping."""
    radius = int(math.ceil(max(rx, ry) * 1.8)) + 2
    offsets = np.arange(-radius, radius + 1, dtype=np.int32)
    ox, oy = np.meshgrid(offsets, offsets)
    ca, sa = math.cos(angle), math.sin(angle)
    dx = ox * ca + oy * sa
    dy = -ox * sa + oy * ca
    distance = np.sqrt((dx / max(rx, 1.0)) ** 2 + (dy / max(ry, 1.0)) ** 2)
    mask = np.clip((1.12 - distance) * 5.0, 0.0, 1.0)
    if not np.any(mask):
        return
    xs = (int(cx) + offsets) % rgb.shape[1]
    ys = (int(cy) + offsets) % rgb.shape[0]
    yy, xx = np.meshgrid(ys, xs, indexing="ij")
    # A directional highlight and darker rim make the stone read as a solid object.
    highlight = np.clip(0.5 + (dx * -0.45 + dy * -0.35) / max(rx, ry), 0.0, 1.0)
    shade = (0.72 + highlight * 0.34) * mask
    patch = rgb[yy, xx]
    target = np.asarray(color, dtype=np.float32)[None, None, :]
    rgb[yy, xx] = patch * (1.0 - mask[..., None] * 0.88) + target * shade[..., None] * 0.88
    height[yy, xx] += mask * relief
    roughness[yy, xx] = np.clip(roughness[yy, xx] + mask * rough_delta, 0.0, 1.0)


def stamp_blade(rgb, height, roughness, x0, y0, x1, y1, width, color, curve=0.0):
    """Stamp one tapered grass blade as a short curved-looking raised ribbon."""
    radius = int(math.ceil(math.hypot(x1 - x0, y1 - y0) * 0.5 + width * 2.5)) + 3
    cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
    offsets = np.arange(-radius, radius + 1, dtype=np.int32)
    ox, oy = np.meshgrid(offsets, offsets)
    px, py = cx + ox, cy + oy
    vx, vy = x1 - x0, y1 - y0
    length_sq = max(vx * vx + vy * vy, 1.0)
    t = np.clip(((px - x0) * vx + (py - y0) * vy) / length_sq, 0.0, 1.0)
    # Bend the blade around its own axis while keeping both endpoints anchored.
    # This adds a real curved silhouette without tessellating extra geometry.
    line_length = math.sqrt(length_sq)
    normal_x, normal_y = -vy / line_length, vx / line_length
    curve_offset = curve * np.sin(np.pi * t)
    closest_x = x0 + t * vx + normal_x * curve_offset
    closest_y = y0 + t * vy + normal_y * curve_offset
    distance = np.sqrt((px - closest_x) ** 2 + (py - closest_y) ** 2)
    taper = width * (0.18 + 0.82 * np.sin(np.pi * t) ** 0.65)
    mask = np.clip((taper - distance + 0.8), 0.0, 1.0)
    if not np.any(mask):
        return
    xs = (np.rint(px).astype(np.int32)) % rgb.shape[1]
    ys = (np.rint(py).astype(np.int32)) % rgb.shape[0]
    patch = rgb[ys, xs]
    alpha = mask[..., None] * 0.92
    rgb[ys, xs] = patch * (1.0 - alpha) + np.asarray(color, dtype=np.float32)[None, None, :] * alpha
    height[ys, xs] += mask * (0.004 + 0.010 * np.sin(np.pi * t))
    roughness[ys, xs] = np.clip(roughness[ys, xs] + mask * 0.06, 0.0, 1.0)


def add_physical_surface_details(material_id, rgb, height, roughness, rng, grass_coverage=None):
    """Paint actual blade and stone silhouettes into the seamless texture maps."""
    size = rgb.shape[0]
    if material_id == "grass":
        # Place blade fans on the turf crowns rather than scattering them over bare soil.
        if grass_coverage is not None:
            crown_y, crown_x = np.nonzero(grass_coverage > 0.45)
        else:
            crown_y = crown_x = None
        # Distinct, less repetitive fans: fewer crowns carry more of the visible blade detail.
        for _ in range(420):
            if crown_x is not None and crown_x.size:
                candidate = int(rng.integers(0, crown_x.size))
                cx, cy = int(crown_x[candidate]), int(crown_y[candidate])
            else:
                cx = int(rng.integers(0, size))
                cy = int(rng.integers(0, size))
            count = int(rng.integers(4, 9))
            for _blade in range(count):
                angle = float(rng.uniform(-math.pi, math.pi))
                length = float(rng.uniform(size * 0.015, size * 0.039))
                direction_change = float(rng.uniform(-0.48, 0.48))
                x1 = cx + math.cos(angle + direction_change) * length
                y1 = cy + math.sin(angle + direction_change) * length
                curve = float(rng.uniform(-0.18, 0.18) * length)
                width = float(rng.uniform(1.4, 2.8))
                palette = (
                    (0.105, 0.185, 0.052),
                    (0.135, 0.235, 0.065),
                    (0.165, 0.275, 0.078),
                    (0.195, 0.265, 0.074),
                    (0.215, 0.225, 0.072),
                )
                color = np.asarray(palette[int(rng.integers(0, len(palette)))], dtype=np.float32)
                shade = float(rng.uniform(0.88, 1.14))
                stamp_blade(rgb, height, roughness, cx, cy, x1, y1, width,
                            np.clip(color * shade, 0.0, 1.0), curve=curve)
    elif material_id in ("dirt", "rock"):
        # Individually shaded stones with varied size, orientation and mineral colour.
        count = 520 if material_id == "dirt" else 760
        for _ in range(count):
            cx = int(rng.integers(0, size))
            cy = int(rng.integers(0, size))
            scale = float(rng.uniform(2.5, 9.5) if material_id == "dirt" else rng.uniform(4.0, 14.0))
            rx = scale * float(rng.uniform(0.8, 1.8))
            ry = scale * float(rng.uniform(0.45, 1.0))
            if material_id == "dirt":
                palette = ((0.30, 0.25, 0.18), (0.39, 0.32, 0.23), (0.22, 0.20, 0.16), (0.46, 0.37, 0.26))
                relief = float(rng.uniform(0.012, 0.028))
            else:
                palette = ((0.30, 0.32, 0.32), (0.39, 0.40, 0.39), (0.22, 0.24, 0.25), (0.48, 0.47, 0.43))
                relief = float(rng.uniform(0.025, 0.055))
            color = palette[int(rng.integers(0, len(palette)))]
            stamp_oval(rgb, height, roughness, cx, cy, rx, ry,
                       float(rng.uniform(-math.pi, math.pi)), color, relief,
                       float(rng.uniform(-0.05, 0.08)))

def build_maps(material_id, settings, size, output_dir):
    """Build distinctive, seamless terrain maps with readable material-scale features."""
    seed = sum((index + 1) * ord(char) for index, char in enumerate(material_id))
    rng = np.random.default_rng(seed)
    noise = lambda x, y=None: periodic_value_noise(size, x, rng, y)
    macro = noise(5)
    mottling = noise(13)
    medium = noise(31)
    fine = noise(150)
    grain = noise(320)
    elongated = noise(210, 38)
    elongated_fine = noise(360, 72)
    nearest, second = periodic_cellular(size, 22, rng)
    cell_edge = np.clip((second - nearest) * 2.8, 0.0, 1.0)
    cell_core = np.clip((0.52 - nearest) * 2.4, 0.0, 1.0)
    yy = np.arange(size, dtype=np.float32)[:, None] / size
    base = np.asarray(settings["base"], dtype=np.float32)

    if material_id == "grass":
        # Temperate field grass: separated turf crowns, exposed thatch/soil and
        # broad, irregular coverage. Distances are in cellular feature-space;
        # at an 8 m tile this produces clumps roughly 10-20 cm across.
        tuft_nearest, _ = periodic_cellular(size, 38, rng)
        tuft_radius = np.clip((0.46 - tuft_nearest) / 0.31, 0.0, 1.0)
        tuft_coverage = tuft_radius * tuft_radius * (3.0 - 2.0 * tuft_radius)

        # Broad density fields break up the evenly spaced cellular crowns into
        # irregular patches. Sparse zones retain low turf and thatch rather than
        # becoming uniformly black gaps.
        patch_field = macro * 0.68 + mottling * 0.32
        patch_density = np.clip((patch_field - 0.34) / 0.42, 0.0, 1.0)
        patch_density = patch_density * patch_density * (3.0 - 2.0 * patch_density)
        tuft_coverage *= 0.30 + patch_density * 0.70
        tuft_coverage *= np.clip(0.88 + medium * 0.16, 0.76, 1.0)

        # Fine directional leaf rhythm is deliberately subtle; individual blades
        # are also stamped below so the albedo does not depend on noise alone.
        warp = (mottling - 0.5) * 0.11 + (macro - 0.5) * 0.055
        blade_phase = yy * 118.0 + warp * 7.0 + (elongated - 0.5) * 0.32
        blade_rhythm = np.power(
            np.clip((np.sin(2.0 * math.pi * blade_phase) + 1.0) * 0.5, 0.0, 1.0),
            9.0,
        )
        broad_leaf = np.power(
            np.clip((np.sin(2.0 * math.pi * (yy * 46.0 + warp * 2.5)) + 1.0) * 0.5, 0.0, 1.0),
            4.0,
        )
        exposed_thatch = 1.0 - tuft_coverage
        dry_fleck = np.clip((grain - 0.70) * 3.2, 0.0, 1.0) * exposed_thatch

        soil_tone = np.stack((
            0.142 + mottling * 0.026,
            0.112 + macro * 0.022,
            0.066 + fine * 0.016,
        ), axis=-1)
        turf_variation = 0.78 + macro * 0.28 + medium * 0.16 + blade_rhythm * 0.12
        turf_tone = np.stack((
            0.128 * turf_variation,
            0.208 * turf_variation,
            0.067 * turf_variation,
        ), axis=-1)
        dry_tone = np.asarray((0.205, 0.165, 0.075), dtype=np.float32)
        grass_albedo = (
            soil_tone * exposed_thatch[..., None] * (1.0 - dry_fleck[..., None] * 0.42)
            + turf_tone * tuft_coverage[..., None]
            + dry_tone[None, None, :] * dry_fleck[..., None] * 0.42
        )
        # A brighter crown and darker perimeter give each tuft a readable shape.
        crown = np.clip((0.22 - tuft_nearest) / 0.22, 0.0, 1.0)
        crown_light = np.stack((1.04 + crown * 0.10, 1.06 + crown * 0.10, 0.92 + crown * 0.05), axis=-1)
        grass_albedo = np.clip(grass_albedo * crown_light, 0.0, 1.0)

        height = ((macro - 0.5) * 0.040 + (mottling - 0.5) * 0.018
                  + tuft_coverage * 0.030 + blade_rhythm * 0.010
                  + broad_leaf * 0.008 + (grain - 0.5) * 0.004)
        variation = 0.84 + macro * 0.22 + mottling * 0.14
        tint = np.ones((size, size, 3), dtype=np.float32)
        rough_detail = tuft_coverage * 0.12 + blade_rhythm * 0.08 + dry_fleck * 0.10
        profile = "v4-irregular-turf-patches-curved-blades-and-warmer-thatch"
    elif material_id == "dirt":
        # Raised irregular clods with darker seams and individually readable embedded grit.
        clods = np.clip((0.64 - nearest) * 2.2, 0.0, 1.0)
        seams = 1.0 - cell_edge
        grit = np.clip((grain - 0.66) * 3.0, 0.0, 1.0)
        height = ((macro - 0.5) * 0.045 + (mottling - 0.5) * 0.035
                  + clods * 0.035 - seams * 0.012 + grit * 0.012
                  + (fine - 0.5) * 0.010)
        variation = 0.70 + macro * 0.28 + mottling * 0.32 + clods * 0.40
        variation += grit * 0.25 - seams * 0.16 + (fine - 0.5) * 0.20
        tint = np.stack((1.0 + clods * 0.10, 0.88 + mottling * 0.18, 0.72 + grit * 0.22), axis=-1)
        rough_detail = clods * 0.12 + grit * 0.10
        profile = "v2-larger-earth-clods-pebbles-and-compacted-seams"
    elif material_id == "rock":
        # Broken stratified plates, branching-looking fracture edges and chipped faces.
        warp = (mottling - 0.5) * 0.10 + (macro - 0.5) * 0.045
        strata_wave = np.sin(2.0 * math.pi * (yy * 17.0 + warp * 3.0))
        strata = np.power(np.clip((strata_wave + 1.0) * 0.5, 0.0, 1.0), 7.0)
        fractures = np.clip((0.105 - np.abs(cell_edge - 0.42)) * 11.0, 0.0, 1.0)
        chips = np.clip((grain - 0.72) * 3.2, 0.0, 1.0)
        height = ((macro - 0.5) * 0.055 + strata * 0.035
                  - fractures * 0.025 + (medium - 0.5) * 0.022 + chips * 0.012)
        variation = 0.72 + macro * 0.26 + mottling * 0.24 + strata * 0.34
        variation -= fractures * 0.28
        variation += (fine - 0.5) * 0.24 + chips * 0.18
        tint = np.stack((0.78 + strata * 0.30, 0.82 + mottling * 0.24, 0.78 + macro * 0.28), axis=-1)
        rough_detail = fractures * 0.20 + chips * 0.12
        profile = "v2-larger-broken-rock-plates-strata-fractures-and-chipped-mineral-faces"
    elif material_id == "sand":
        # Clearly legible wind ripples with smaller secondary ridges and granular flecks.
        warp = (macro - 0.5) * 0.12 + (mottling - 0.5) * 0.045
        phase = yy * 31.0 + warp * 3.0
        ridges = np.sin(2.0 * math.pi * phase)
        sharp_ridges = np.power(np.clip((ridges + 1.0) * 0.5, 0.0, 1.0), 5.0)
        secondary = np.sin(2.0 * math.pi * (yy * 83.0 + warp * 7.0))
        grains = np.clip((grain - 0.58) * 2.8, 0.0, 1.0)
        height = ((macro - 0.5) * 0.030 + ridges * 0.020
                  + secondary * 0.005 + grains * 0.006)
        variation = 0.76 + macro * 0.20 + mottling * 0.18
        variation += sharp_ridges * 0.22 + secondary * 0.08 + grains * 0.18
        tint = np.stack((1.0 + sharp_ridges * 0.06, 0.92 + macro * 0.12, 0.72 + sharp_ridges * 0.24), axis=-1)
        rough_detail = sharp_ridges * 0.06 + grains * 0.10
        profile = "v2-wind-shaped-sand-ridges-secondary-ripples-and-visible-grains"
    else:
        # Broad wind-packed drifts, sharp compressed ridges and scattered ice crystals.
        warp = (mottling - 0.5) * 0.085 + (macro - 0.5) * 0.035
        drift = np.sin(2.0 * math.pi * (yy * 19.0 + warp * 3.0))
        compressed = np.power(np.clip((drift + 1.0) * 0.5, 0.0, 1.0), 8.0)
        crystals = np.clip((grain - 0.76) * 4.2, 0.0, 1.0)
        facets = np.clip((cell_edge - 0.25) * 2.0, 0.0, 1.0)
        height = ((macro - 0.5) * 0.035 + drift * 0.016
                  + compressed * 0.012 + crystals * 0.006 - facets * 0.004)
        variation = 0.84 + macro * 0.18 + mottling * 0.12
        variation += compressed * 0.15 + crystals * 0.18 + facets * 0.08
        tint = np.stack((0.92 + crystals * 0.10, 0.96 + compressed * 0.06, 1.0 + facets * 0.05), axis=-1)
        rough_detail = compressed * 0.10 + crystals * 0.12
        profile = "v2-wind-sculpted-snow-drifts-compression-ridges-and-ice-crystals"

    if material_id == "grass":
        rgb = np.clip(grass_albedo * variation[..., None], 0.0, 1.0)
    else:
        rgb = np.clip(base[None, None, :] * variation[..., None] * tint, 0.0, 1.0)
    roughness = np.clip(settings["roughness"] + (macro - 0.5) * settings["roughness_range"]
                        + rough_detail, 0.12, 1.0)

    # Add recognizable physical silhouettes after broad colour variation, before normals.
    # All stamps wrap at texture edges so the exported maps remain tileable.
    add_physical_surface_details(
        material_id,
        rgb,
        height,
        roughness,
        rng,
        grass_coverage=tuft_coverage if material_id == "grass" else None,
    )

    # Wrapped central differences preserve seamless tangent-space normal boundaries.
    dx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    dy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    slope_scale = size * settings["height_scale_m"] / (2.0 * settings["tile_size_m"])
    nx = -dx * slope_scale
    ny = -dy * slope_scale
    nz = np.ones_like(height)
    length = np.sqrt(nx * nx + ny * ny + nz * nz)
    normal = np.stack((nx / length, ny / length, nz / length), axis=-1) * 0.5 + 0.5

    return {
        "baseColor": np.concatenate((rgb, np.ones((size, size, 1), dtype=np.float32)), axis=-1),
        "normal": np.concatenate((normal, np.ones((size, size, 1), dtype=np.float32)), axis=-1),
        "roughness": np.stack((roughness, roughness, roughness, np.ones_like(roughness)), axis=-1),
    }, profile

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
    """Show both a flat tiling swatch and a lit curved close-up for normal detail."""
    x = (index % 3) * 3.0 - 3.0
    y = 1.8 - (index // 3) * 3.0

    bpy.ops.mesh.primitive_plane_add(size=1.45, location=(x - 0.72, y, 0))
    card = bpy.context.object
    card.name = f"Preview Tile / {material_id}"
    card.data.materials.append(material)
    card["terrain_material_id"] = material_id

    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=96, ring_count=48, radius=0.72, location=(x + 0.82, y, 0.12)
    )
    sphere = bpy.context.object
    sphere.name = f"Preview Relief / {material_id}"
    sphere.data.materials.append(material)
    for polygon in sphere.data.polygons:
        polygon.use_smooth = True
    sphere["terrain_material_id"] = material_id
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
        maps, profile = build_maps(material_id, settings, args.resolution, texture_dir)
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
            "detailProfile": profile,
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
