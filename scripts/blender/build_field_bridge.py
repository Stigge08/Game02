"""Build the editable 24 m field bridge. Run assets:export after saving."""
from pathlib import Path
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
structure = bpy.data.collections.new("Structure")
scene.collection.children.link(structure)
details = bpy.data.collections.new("Hardware")
scene.collection.children.link(details)


def material(name, color):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (*color, 1)
    mat.diffuse_color = (*color, 1)
    return mat


timber = [material("oak", (.32, .18, .082)), material("cedar", (.25, .127, .06))]
steel = material("steel", (.09, .12, .13))
paint = material("ochre", (.89, .43, .04))


def box(name, xyz, size, mat, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz)
    part = bpy.context.object
    part.name = name
    part.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    part.data.materials.append(mat)
    for collection in list(part.users_collection):
        collection.objects.unlink(part)
    if parent is None:
        structure.objects.link(part)
        part["kind"] = "support"
        part["integrity"] = 450
    else:
        details.objects.link(part)
        part.parent = parent
        part.matrix_parent_inverse = parent.matrix_world.inverted()
    return part


# Top surface at world zero. Six modules keep local damage visible.
for i in range(6):
    y = -10 + 4 * i
    deck = box(f"deck-{i}", (0, y, -.18), (6, 4, .36), timber[i % 2])
    for j in range(8):
        box("joint", (0, y - 1.99 + j * .5, .002), (5.5, .025, .004), steel, deck)
    for side in (-1, 1):
        x = side * 2.87
        curb = box(f"curb-{'l' if side < 0 else 'r'}-{i}", (x, y, .125), (.26, 4, .25), steel)
        box("edge", (x, y, .255), (.15, 3.8, .01), paint, curb)
        box("girder", (side * 2.55, y, -.545), (.28, 4, .37), steel, deck)
        for end in (-1, 1):
            box("plate", (side * 2.55, y + end * 1.73, .006), (.23, .36, .012), steel, deck)

# Batch fittings per destructible module while keeping each module editable.
for part in structure.objects:
    if len(part.children) < 2:
        continue
    bpy.ops.object.select_all(action="DESELECT")
    for child in part.children:
        child.select_set(True)
    bpy.context.view_layer.objects.active = part.children[0]
    bpy.ops.object.join()
    bpy.context.object.name = "fittings-" + part.name

target = Path(__file__).resolve().parents[2] / "art/environment/field-bridge/field-bridge.blend"
target.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True)
