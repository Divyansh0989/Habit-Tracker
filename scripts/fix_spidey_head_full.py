import bpy
import bmesh
from mathutils import Vector
from pathlib import Path

root = Path(__file__).resolve().parents[1]
glb_path = root / "public" / "models" / "spiderman.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(glb_path))
bpy.context.view_layer.update()

# The Icosphere is a separate scene element; preserve it without joining it
# into the character mesh. The imported character consists of the remaining meshes.
character_meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.name != "Icosphere"]
if not character_meshes:
    raise RuntimeError("No Spider-Man mesh objects were imported")

world_vertices = [obj.matrix_world @ vertex.co for obj in character_meshes for vertex in obj.data.vertices]
min_z = min(point.z for point in world_vertices)
max_z = max(point.z for point in world_vertices)
height = max_z - min_z
if height <= 0:
    raise RuntimeError("Spider-Man mesh has no measurable height")
neck_cut_z = min_z + height * 0.865
above_cut = sum(1 for point in world_vertices if point.z >= neck_cut_z)
print(f"Character bounds Z: {min_z:.6f} .. {max_z:.6f} (height {height:.6f})")
print(f"Neck cut at 86.5%: z={neck_cut_z:.6f}; selected vertices={above_cut}/{len(world_vertices)}")

# Join the character meshes so separate eye lenses, rims and mask-shell pieces
# are selected together as one head region.
bpy.ops.object.select_all(action="DESELECT")
body = max(character_meshes, key=lambda obj: len(obj.data.vertices))
for obj in character_meshes:
    obj.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
body.name = "SpiderManBody"
body.data.name = "SpiderManCombinedMesh"

before_ptrs = {obj.as_pointer() for obj in bpy.data.objects}
bpy.context.view_layer.objects.active = body
body.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="DESELECT")
bpy.context.tool_settings.mesh_select_mode = (True, False, False)
bm = bmesh.from_edit_mesh(body.data)
bm.verts.ensure_lookup_table()
for vertex in bm.verts:
    world_z = (body.matrix_world @ vertex.co).z
    vertex.select_set(world_z >= neck_cut_z)
bm.select_flush_mode()
bmesh.update_edit_mesh(body.data)
selected_count = sum(1 for vertex in bm.verts if vertex.select)
if selected_count == 0 or selected_count == len(bm.verts):
    raise RuntimeError(f"Invalid head selection: {selected_count}/{len(bm.verts)} vertices")
bpy.ops.mesh.separate(type="SELECTED")
bpy.ops.object.mode_set(mode="OBJECT")

created = [obj for obj in bpy.data.objects if obj.as_pointer() not in before_ptrs]
if len(created) != 1 or created[0].type != "MESH":
    raise RuntimeError(f"Expected one separated head mesh, found {len(created)}")
head = created[0]
head.name = "SpideyHead"
head.data.name = "SpideyHeadMesh"
body.name = "SpiderManBody"

bpy.context.view_layer.update()
head_points = [head.matrix_world @ vertex.co for vertex in head.data.vertices]
center_x = (min(point.x for point in head_points) + max(point.x for point in head_points)) * 0.5
center_y = (min(point.y for point in head_points) + max(point.y for point in head_points)) * 0.5
bpy.context.scene.cursor.location = (center_x, center_y, neck_cut_z)
bpy.ops.object.select_all(action="DESELECT")
head.select_set(True)
bpy.context.view_layer.objects.active = head
bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

print(f"Separated SpideyHead: {len(head.data.vertices)} vertices, origin at ({center_x:.6f}, {center_y:.6f}, {neck_cut_z:.6f})")
print(f"Remaining SpiderManBody: {len(body.data.vertices)} vertices")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=str(glb_path),
    export_format="GLB",
    export_yup=True,
    export_apply=False,
    export_animations=True,
)
print(f"Re-exported {glb_path}")
