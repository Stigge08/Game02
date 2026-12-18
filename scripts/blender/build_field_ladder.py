"""Create the first editable Field Ladder blockout. Edit the saved blend thereafter."""

from pathlib import Path

import bpy


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1
    structure = bpy.data.collections.new("Structure")
    scene.collection.children.link(structure)
    anchors = bpy.data.collections.new("Ladder Anchors")
    scene.collection.children.link(anchors)

    steel = bpy.data.materials.new("painted-steel")
    steel.use_nodes = True
    shader = steel.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (0.10, 0.13, 0.11, 1)
    shader.inputs["Metallic"].default_value = 0.35
    shader.inputs["Roughness"].default_value = 0.55

    def box(name, center, size):
        bpy.ops.mesh.primitive_cube_add(size=1, location=center)
        obj = bpy.context.object
        obj.name = name
        obj.scale = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        obj.data.materials.append(steel)
        return obj

    height = 2.5
    rails = []
    for name, x in (("rail-left", -0.40), ("rail-right", 0.40)):
        rail = box(name, (x, 0, height / 2), (0.075, 0.08, height))
        for collection in tuple(rail.users_collection):
            collection.objects.unlink(rail)
        structure.objects.link(rail)
        rail["kind"] = "support"
        rail["integrity"] = 90
        rails.append(rail)

    def detail(parent, obj):
        world = obj.matrix_world.copy()
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()
        obj.matrix_world = world

    for i in range(8):
        detail(rails[i % 2], box(f"rung-{i + 1}", (0, 0, 0.22 + 0.29 * i), (0.78, 0.065, 0.045)))
    for rail in rails:
        for name, z in (("lower", 0.32), ("upper", height - 0.19)):
            detail(rail, box(f"{rail.name}-{name}-bracket", (rail.location.x, 0.085, z), (0.10, 0.19, 0.08)))

    for name, location in (
        ("mount", (0, -0.42, 0)),
        ("deck-edge", (0, 0.16, height)),
        ("exit", (0, 0.56, height)),
    ):
        empty = bpy.data.objects.new(name, None)
        anchors.objects.link(empty)
        empty.location = location
        empty.empty_display_size = 0.15

    path = Path(__file__).resolve().parents[2] / "art/environment/field-ladder/field-ladder.blend"
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        raise FileExistsError(f"Edit the existing ladder in Blender instead: {path}")
    bpy.ops.wm.save_as_mainfile(filepath=str(path))


if __name__ == "__main__":
    build()
