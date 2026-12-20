"""Rebuild both skinned distance meshes from the editable soldier reference."""
from pathlib import Path
import bpy

out = Path(__file__).resolve().parents[2] / "art/characters/field-soldier"
for label, ratio in [("medium", .43), ("low", .14)]:
    bpy.ops.wm.open_mainfile(filepath=str(out/"field-soldier.blend"))
    rig = bpy.data.objects["FieldSoldier"]
    tree = rig.children[0].active_material.node_tree
    def shader(kind):
        return next(node for node in tree.nodes if node.type == kind)
    tree.links.new(shader("BSDF_PRINCIPLED").outputs[0],shader("OUTPUT_MATERIAL").inputs[0])
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    for obj in rig.children:
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        modifier = obj.modifiers.new("Distance simplification","DECIMATE")
        modifier.ratio = ratio
        modifier.use_collapse_triangulate = True
        obj.modifiers.move(len(obj.modifiers)-1,0)
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.ops.export_scene.gltf(filepath=str(out/f"field-soldier-{label}.glb"),export_format="GLB",
        use_selection=True,export_def_bones=False,export_leaf_bone=False,export_yup=True,
        export_skins=True,export_animations=False)
