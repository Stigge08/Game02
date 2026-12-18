"""Export an editable building to a whole GLB and shared structural definitions."""

import json
import re
import tempfile
from math import atan2, isclose
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


def fail(obj, message):
    raise ValueError(f"{obj.name}: {message}")


def rounded(values):
    return [round(float(value), 6) or 0 for value in values]


def srgb_hex(color):
    channels = [max(0, min(1, float(channel))) for channel in color[:3]]
    rgb = [round(255 * (12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055)) for v in channels]
    return "".join(f"{channel:02x}" for channel in rgb)


def component(obj, slug, colors):
    kind = obj.get("kind")
    if kind not in ("support", "wall", "roof", "pane"):
        fail(obj, "set kind to support, wall, roof or pane")
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", obj.name):
        fail(obj, "use a unique lowercase, hyphenated structural ID")
    if obj.type != "MESH" or obj.parent or obj.modifiers or not obj.data.polygons:
        fail(obj, "structure must be an unparented cuboid mesh without modifiers")
    vertices = {tuple(rounded(vertex.co)) for vertex in obj.data.vertices}
    planes = [sorted({vertex[axis] for vertex in vertices}) for axis in range(3)]
    if len(vertices) != 8 or any(len(axis) != 2 for axis in planes) or len(obj.data.polygons) != 6:
        fail(obj, "structure must be a solid cuboid; model extra detail as child meshes")
    basis = obj.matrix_world.to_3x3()
    axes = [column.normalized() for column in basis.col]
    if (basis.determinant() <= 0 or (axes[1] - Vector((0, 1, 0))).length > 1e-5
            or any(abs(axes[a].dot(axes[b])) > 1e-5 for a, b in ((0, 1), (0, 2), (1, 2)))):
        fail(obj, "only positive cuboid scales and pitch around Blender Y are supported")
    center = obj.matrix_world @ Vector([(lo + hi) / 2 for lo, hi in planes])
    size = [(hi - lo) * basis.col[i].length for i, (lo, hi) in enumerate(planes)]
    roll = round(atan2(axes[0].z, axes[0].x), 7)
    if min(rounded(size)) <= 0:
        fail(obj, "structural dimensions must be positive after export rounding")
    if len(obj.data.materials) != 1 or not obj.data.materials[0]:
        fail(obj, "assign one material to the cuboid")
    data = {"id": obj.name, "kind": kind, "position": rounded((center.x, center.z, -center.y)),
            "size": rounded((size[0], size[2], size[1])), "anchored": False}
    if roll:
        data["roll"] = roll
    fields = json.dumps(data)[:-1]
    if kind == "pane":
        return f'{fields}, "materialId": WINDOW_GLASS_MATERIAL_ID, "maxIntegrity": WINDOW_PANE_INTEGRITY}}'

    mat = obj.data.materials[0]
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", mat.name):
        fail(obj, "use a lowercase, hyphenated structural material name")
    material_id = f"material-{slug}-{mat.name}"
    shader = next((node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None) if mat.node_tree else None
    if not shader or shader.inputs["Base Color"].is_linked:
        fail(obj, "use a Principled material with a solid Base Color on structural cuboids")
    colors[material_id] = srgb_hex(shader.inputs["Base Color"].default_value)
    integrity = obj.get("integrity")
    if type(integrity) is not int or not 1 <= integrity <= 32767:
        fail(obj, "set integrity to a positive integer no greater than 32767")
    return f'{fields}, "materialId": "{material_id}", "maxIntegrity": {integrity}}}'


def export_glb(path, parts):
    original_parts = []
    original_inverses = []
    try:
        for part in parts:
            scale = part.scale.copy()
            if tuple(scale) == (1, 1, 1):
                continue
            original_parts.append((part, part.data, scale))
            scale_matrix = Matrix.Diagonal((*scale, 1))
            part.data = part.data.copy()
            part.data.transform(scale_matrix)
            part.scale = (1, 1, 1)
            # glTF cannot preserve the shear from undoing a pitched parent's nonuniform scale.
            for child in part.children:
                inverse = child.matrix_parent_inverse.copy()
                original_inverses.append((child, inverse))
                child.matrix_parent_inverse = scale_matrix @ inverse
        bpy.context.view_layer.update()
        return bpy.ops.export_scene.gltf(
            filepath=str(path), export_format="GLB", use_selection=True,
            export_apply=True, export_animations=False,
        )
    finally:
        for child, inverse in original_inverses:
            child.matrix_parent_inverse = inverse
        for part, data, scale in original_parts:
            baked = part.data
            part.data = data
            part.scale = scale
            if baked != data:
                bpy.data.meshes.remove(baked)
        bpy.context.view_layer.update()


def ladder_anchors(scene):
    collection = scene.collection.children.get("Ladder Anchors")
    if collection is None:
        return []
    points = {}
    for name in ("mount", "deck-edge", "exit"):
        obj = collection.objects.get(name)
        if obj is None or obj.type != "EMPTY":
            raise ValueError(f"Ladder Anchors needs a {name} empty")
        x, y, z = obj.matrix_world.translation
        points[name] = rounded((x, z, -y))
    mount, edge, exit = points.values()
    if not (mount[0] == edge[0] == exit[0] and mount[1] < edge[1] == exit[1]
            and exit[2] < edge[2] < mount[2]):
        raise ValueError("Ladder anchors must share local X, with aligned deck heights and mount outward along game +Z")
    return [f"export const ladderAnchors = {json.dumps(points)} as const;", ""]


def export():
    source = Path(bpy.data.filepath)
    if not bpy.data.filepath or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", source.stem):
        raise ValueError("save your building as a lowercase, hyphenated .blend file first")
    if not isclose(bpy.context.scene.unit_settings.scale_length, 1):
        raise ValueError("use one Blender unit per metre")
    structure = bpy.context.scene.collection.children.get("Structure")
    if not structure or not structure.all_objects:
        raise ValueError("create a top-level Structure collection with the building's structural cuboids")
    bpy.context.view_layer.update()
    parts = sorted(structure.all_objects, key=lambda obj: obj.name)
    colors = {}
    rows = [component(obj, source.stem, colors) for obj in parts]
    mesh_objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    for obj in mesh_objects:
        if obj not in parts and obj.parent not in parts:
            fail(obj, "parent nonstructural detail meshes directly to their supporting cuboid")
        if not obj.visible_get():
            fail(obj, "unhide the building mesh before export")

    imports = ("WINDOW_GLASS_MATERIAL_ID, WINDOW_PANE_INTEGRITY, "
               if any(obj.get("kind") == "pane" for obj in parts) else "")
    code = [
        "// Generated by export_destructible_building.py. Edit the .blend source instead.",
        f'import {{ {imports}type StructuralComponent }} from "../../../shared/structures.js";',
        "",
        "export const components: readonly StructuralComponent[] = [",
        *(f"  {row}," for row in rows),
        "];",
        "",
        "export const colors: Readonly<Record<string, number>> = {",
        *(f'  "{key}": 0x{value},' for key, value in sorted(colors.items())),
        "};",
        "",
        *ladder_anchors(bpy.context.scene),
    ]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in mesh_objects:
        obj.select_set(True)
    with tempfile.TemporaryDirectory(dir=source.parent) as output:
        glb = Path(output) / source.with_suffix(".glb").name
        manifest = Path(output) / f"{source.stem}.structure.ts"
        result = export_glb(glb, parts)
        if "FINISHED" not in result or not glb.is_file():
            raise RuntimeError(f"GLB export failed for {source}")
        manifest.write_text("\n".join(code), encoding="utf-8")
        glb.replace(source.parent / glb.name)
        manifest.replace(source.parent / manifest.name)
    print(f"Exported {source.stem}: {len(parts)} structural components, {len(mesh_objects) - len(parts)} details")


if __name__ == "__main__":
    export()
