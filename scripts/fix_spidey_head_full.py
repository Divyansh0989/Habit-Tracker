import bpy
import bmesh
import shutil
from datetime import datetime
from mathutils import Vector
from pathlib import Path

# Pipeline knobs. Always rebuild from the uncut Blender source below.
NECK_CUT_FRACTION = 0.865
# Keep the split rings coincident so rotating the head cannot expose a notch.
# An inward scale opened a visible gap at the neck seam.
INWARD_TUCK_SCALE = 1.0
BOUNDARY_BAND = 0.010
HEAD_ROTATION_CLAMP = (0.32, 0.14)  # yaw, pitch in radians; mirrored in SpidermanCenterpiece3D.tsx

root = Path(__file__).resolve().parents[1]
models = root / "public" / "models"
source_glb = root / "scripts" / "assets" / "spiderman_uncut_source.glb"
glb_path = models / "spiderman.glb"
if not source_glb.exists():
    raise RuntimeError(f"Canonical full-character source not found: {source_glb}")
if glb_path.exists():
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    backup_path = models / f"spiderman.backup-{stamp}.glb"
    shutil.copy2(glb_path, backup_path)
    print(f"Backed up current GLB to {backup_path}")

# Always start from the separate, canonical uncut source, never the last output.
# This full-character source was reassembled once from the approved relaxed-pose
# model; the committed pipeline only cuts this source and never cuts its output.
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source_glb))
bpy.context.view_layer.update()
source_meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
if not source_meshes:
    raise RuntimeError("No uncut Spider-Man source meshes found in spiderman_uncut_source.glb")

# Capture materials that identify the red mask shell and both lens/outline
# pieces before baking and joining the source meshes.
source_material_names = {mat.name for obj in source_meshes for mat in obj.data.materials if mat}
mask_materials = {name for name in source_material_names if "Material001" in name}
lens_materials = {name for name in source_material_names if "Material004" in name or "Material005" in name}
if not mask_materials or len(lens_materials) < 2:
    raise RuntimeError("Could not identify mask and both eye/lens source materials")

all_world_vertices = [obj.matrix_world @ vertex.co for obj in source_meshes for vertex in obj.data.vertices]
min_z = min(point.z for point in all_world_vertices)
max_z = max(point.z for point in all_world_vertices)
height = max_z - min_z
if height <= 0:
    raise RuntimeError("Spider-Man source mesh has no measurable height")
neck_cut_z = min_z + height * NECK_CUT_FRACTION
selected_count = sum(1 for point in all_world_vertices if point.z >= neck_cut_z)
print(f"Source character Z bounds: {min_z:.6f} .. {max_z:.6f} (height {height:.6f})")
print(f"Neck cut: {NECK_CUT_FRACTION:.3f} -> z={neck_cut_z:.6f}; selected {selected_count}/{len(all_world_vertices)} vertices")

# Join all character meshes so the mask shell and lens meshes are split by the
# same spatial cut.
bpy.ops.object.select_all(action="DESELECT")
body = max(source_meshes, key=lambda obj: len(obj.data.vertices))
for obj in source_meshes:
    obj.select_set(True)
bpy.context.view_layer.objects.active = body
if len(source_meshes) > 1:
    bpy.ops.object.join()
body.name = "SpiderManBody"
body.data.name = "SpiderManCombinedMesh"
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

# Weld only coincident source vertices before cutting; this avoids duplicate
# points where the imported material pieces share the same neck surface.
weld = bmesh.new()
weld.from_mesh(body.data)
bmesh.ops.remove_doubles(weld, verts=list(weld.verts), dist=1e-6)
weld.to_mesh(body.data)
weld.free()
body.data.update()

before_ptrs = {obj.as_pointer() for obj in bpy.data.objects}
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="DESELECT")
bpy.context.tool_settings.mesh_select_mode = (True, False, False)
bm = bmesh.from_edit_mesh(body.data)
bm.verts.ensure_lookup_table()
world_to_body = body.matrix_world.inverted()
local_plane_co = world_to_body @ Vector((0, 0, neck_cut_z))
local_plane_no = body.matrix_world.to_3x3().transposed() @ Vector((0, 0, 1))
local_plane_no.normalize()
bmesh.ops.bisect_plane(
    bm,
    geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
    dist=1e-6,
    plane_co=local_plane_co,
    plane_no=local_plane_no,
    clear_inner=False,
    clear_outer=False,
    use_snap_center=False,
)
bm.verts.ensure_lookup_table()
bpy.context.tool_settings.mesh_select_mode = (False, False, True)
for face in bm.faces:
    face.select_set(False)
for face in bm.faces:
    face.select_set((body.matrix_world @ face.calc_center_median()).z >= neck_cut_z)
bm.select_flush_mode()
bmesh.update_edit_mesh(body.data)
if not any(vertex.select for vertex in bm.verts):
    raise RuntimeError("Neck cut did not select any head vertices")
bpy.ops.mesh.separate(type="SELECTED")
bpy.ops.object.mode_set(mode="OBJECT")
created = [obj for obj in bpy.data.objects if obj.as_pointer() not in before_ptrs]
if len(created) != 1 or created[0].type != "MESH":
    raise RuntimeError(f"Expected one separated head mesh, found {len(created)}")
head = created[0]
head.name = "SpideyHead"
head.data.name = "SpideyHeadMesh"

bpy.context.view_layer.update()
head_world = [head.matrix_world @ vertex.co for vertex in head.data.vertices]
center_x = (min(point.x for point in head_world) + max(point.x for point in head_world)) * 0.5
center_y = (min(point.y for point in head_world) + max(point.y for point in head_world)) * 0.5
boundary = [vertex for vertex in head.data.vertices if abs((head.matrix_world @ vertex.co).z - neck_cut_z) <= BOUNDARY_BAND]
if not boundary:
    raise RuntimeError(f"No SpideyHead boundary vertices within {BOUNDARY_BAND:.3f} of the neck cut")
world_to_local = head.matrix_world.inverted()
for vertex in boundary:
    world = head.matrix_world @ vertex.co
    world.x = center_x + (world.x - center_x) * INWARD_TUCK_SCALE
    world.y = center_y + (world.y - center_y) * INWARD_TUCK_SCALE
    vertex.co = world_to_local @ world
head.data.update()

bpy.context.scene.cursor.location = (center_x, center_y, neck_cut_z)
bpy.ops.object.select_all(action="DESELECT")
head.select_set(True)
bpy.context.view_layer.objects.active = head
bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

# Integrity checks: red-shell source material and both eye materials must be
# present on the separated head; body cannot retain upper-region vertices.
used_head_materials = {head.data.materials[poly.material_index].name for poly in head.data.polygons if poly.material_index < len(head.data.materials)}
assert head.name == "SpideyHead" and len(head.data.vertices) > 0, "SpideyHead missing or empty"
assert mask_materials.intersection(used_head_materials), "Red mask shell material was not carried into SpideyHead"
assert lens_materials.issubset(used_head_materials), f"Eye/lens materials missing from SpideyHead: {lens_materials - used_head_materials}"
body_world = [body.matrix_world @ vertex.co for vertex in body.data.vertices]
assert max(point.z for point in body_world) <= neck_cut_z + 1e-5, "Upper head vertices remain on SpiderManBody"
origin_target = Vector((center_x, center_y, neck_cut_z))
assert (head.matrix_world.translation - origin_target).length < 0.005, "SpideyHead origin is off the neck seam"
assert all(abs(value - 1.0) < 1e-5 for value in head.scale), f"Unexpected SpideyHead scale: {tuple(head.scale)}"
assert all(abs(value - 1.0) < 1e-5 for value in body.scale), f"Unexpected SpiderManBody scale: {tuple(body.scale)}"
head_boundary_points = [tuple(round(value, 5) for value in (head.matrix_world @ vertex.co)) for vertex in head.data.vertices if abs((head.matrix_world @ vertex.co).z - neck_cut_z) <= 1e-5]
body_boundary_points = [tuple(round(value, 5) for value in (body.matrix_world @ vertex.co)) for vertex in body.data.vertices if abs((body.matrix_world @ vertex.co).z - neck_cut_z) <= 1e-5]
assert len(head_boundary_points) == len(set(head_boundary_points)), "Duplicate head vertices found along the neck boundary"
assert len(body_boundary_points) == len(set(body_boundary_points)), "Duplicate body vertices found along the neck boundary"
assert set(head_boundary_points) == set(body_boundary_points), "Head/body neck rings do not meet cleanly"
print(f"Integrity OK: head verts={len(head.data.vertices)}, matching seam verts={len(head_boundary_points)}, materials={sorted(used_head_materials)}")
print(f"Origin=({center_x:.6f},{center_y:.6f},{neck_cut_z:.6f}); scales head/body={tuple(head.scale)}/{tuple(body.scale)}; rotation clamp={HEAD_ROTATION_CLAMP}")

bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
head.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.export_scene.gltf(
    filepath=str(glb_path),
    export_format="GLB",
    export_yup=True,
    export_apply=False,
    export_animations=False,
    use_selection=True,
)
print(f"Re-exported static model from uncut source to {glb_path}")
