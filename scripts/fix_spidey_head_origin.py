import bpy
from mathutils import Vector
from pathlib import Path

root = Path(__file__).resolve().parents[1]
glb_path = root / "public" / "models" / "spiderman.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(glb_path))
head = bpy.data.objects.get("SpideyHead")
if head is None:
    raise RuntimeError("Could not find object named SpideyHead in the imported GLB")
if head.type != "MESH":
    raise RuntimeError(f"SpideyHead is {head.type}, expected MESH")

head.update_tag()
bpy.context.view_layer.update()
world_corners = [head.matrix_world @ Vector(corner) for corner in head.bound_box]
min_z = min(point.z for point in world_corners)
center_x = (min(point.x for point in world_corners) + max(point.x for point in world_corners)) * 0.5
center_y = (min(point.y for point in world_corners) + max(point.y for point in world_corners)) * 0.5

bpy.context.scene.cursor.location = (center_x, center_y, min_z)
bpy.ops.object.select_all(action="DESELECT")
head.select_set(True)
bpy.context.view_layer.objects.active = head
bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

print(f"SpideyHead pivot set to neck seam: x={center_x:.6f}, y={center_y:.6f}, z={min_z:.6f}")
print(f"SpideyHead applied scale: {tuple(round(value, 6) for value in head.scale)}")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=str(glb_path),
    export_format="GLB",
    export_yup=True,
    export_apply=True,
    export_animations=True,
)
print(f"Re-exported {glb_path}")
