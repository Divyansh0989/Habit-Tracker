"""Rebuild the Spider-Man GLB with the supplied Mixamo rig and animation clips.

Run inspection first with:
  blender --background --python scripts/merge_mixamo_spiderman.py -- --inspect
Run the guarded rebuild with:
  blender --background --python scripts/merge_mixamo_spiderman.py
"""
from pathlib import Path
import os
import shutil
import sys

import bpy

ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / "public/models/spiderman.glb"
BACKUP = ROOT / "public/models/spiderman.backup.glb"
MIXAMO = ROOT / "assets/mixamo"
TEMP_MODEL = ROOT / "public/models/spiderman.rebuild.tmp.glb"

CLIPS = [
    ("Breathing Idle.fbx", "BreathingIdle"),
    ("Looking Around.fbx", "LookingAround"),
    ("Fighting Idle.fbx", "FightingIdle"),
    ("Shrugging.fbx", "Shrugging"),
    ("Crouching.fbx", "Crouching"),
    ("Landing.fbx", "Landing"),
    ("Salute.fbx", "Salute"),
    ("Victory.fbx", "Victory"),
    ("Start Swinging.fbx", "StartSwinging"),
    ("Swinging.fbx", "Swinging"),
    ("Swing To Land.fbx", "SwingToLand"),
]


def ensure_backup():
    if not MODEL.is_file():
        raise RuntimeError(f"Current model not found: {MODEL}")
    if not BACKUP.exists():
        shutil.copy2(MODEL, BACKUP)
        print(f"[BACKUP] {MODEL} -> {BACKUP}", flush=True)
    if BACKUP.stat().st_size < 1024:
        raise RuntimeError(f"Backup looks invalid: {BACKUP}")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_gltf(path):
    bpy.ops.import_scene.gltf(filepath=str(path))


def import_fbx(path):
    bpy.ops.import_scene.fbx(filepath=str(path), automatic_bone_orientation=False)


def inspect():
    clear_scene()
    import_gltf(BACKUP)
    print("[SOURCE GLB OBJECTS]", flush=True)
    for obj in bpy.context.scene.objects:
        mats = [slot.material.name if slot.material else None for slot in getattr(obj, "material_slots", [])]
        print(f"  {obj.name!r}: {obj.type}, scale={tuple(round(x, 5) for x in obj.scale)}, materials={mats}", flush=True)
        if obj.type == "MESH":
            mesh = obj.data
            images = []
            for slot in obj.material_slots:
                mat = slot.material
                if mat and mat.use_nodes:
                    images.extend(node.image.name for node in mat.node_tree.nodes if node.type == "TEX_IMAGE" and node.image)
            print(f"    verts={len(mesh.vertices)} polys={len(mesh.polygons)} images={sorted(set(images))}", flush=True)

    for filename, clip_name in CLIPS:
        path = MIXAMO / filename
        if not path.is_file():
            raise RuntimeError(f"Missing FBX: {path}")
        clear_scene()
        before = set(bpy.data.actions)
        import_fbx(path)
        actions = [action for action in bpy.data.actions if action not in before]
        armatures = [obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"]
        meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
        print(f"[FBX {filename}]", flush=True)
        print(f"  meshes={[obj.name for obj in meshes]}", flush=True)
        print(f"  armatures={[obj.name for obj in armatures]}", flush=True)
        print(f"  actions={[action.name for action in actions]}", flush=True)
        if armatures:
            print(f"  bones={[bone.name for bone in armatures[0].data.bones]}", flush=True)
            if armatures[0].animation_data and armatures[0].animation_data.action:
                print(f"  active={armatures[0].animation_data.action.name!r}", flush=True)
        if meshes:
            for mesh_obj in meshes:
                print(f"  {mesh_obj.name!r} mats={[slot.material.name if slot.material else None for slot in mesh_obj.material_slots]}", flush=True)


def inspect_output():
    clear_scene()
    import_gltf(MODEL)
    for obj in bpy.context.scene.objects:
        parent = obj.parent.name if obj.parent else None
        print(f"[OUTPUT OBJECT] {obj.name!r} type={obj.type} parent={parent!r} loc={tuple(round(x, 4) for x in obj.location)} scale={tuple(round(x, 4) for x in obj.scale)} dims={tuple(round(x, 4) for x in obj.dimensions)} visible={obj.visible_get()}", flush=True)
        if obj.type == "MESH":
            print(f"  verts={len(obj.data.vertices)} uv_layers={len(obj.data.uv_layers)} mats={[slot.material.name if slot.material else None for slot in obj.material_slots]}", flush=True)
            for slot in obj.material_slots:
                mat = slot.material
                if not mat or not mat.use_nodes:
                    continue
                for node in mat.node_tree.nodes:
                    if node.type == "TEX_IMAGE" and node.image:
                        destinations = []
                        for link in mat.node_tree.links:
                            if link.from_node == node:
                                destinations.append(f"{link.to_node.name}.{link.to_socket.name}")
                        print(f"    image={node.image.name!r} packed={bool(node.image.packed_file)} to={destinations}", flush=True)
        if obj.type == "ARMATURE" and obj.animation_data:
            names = [strip.action.name for track in obj.animation_data.nla_tracks for strip in track.strips if strip.action]
            print(f"  animation_clips={names}", flush=True)


if "--inspect" in sys.argv:
    ensure_backup()
    inspect()
    raise SystemExit(0)
if "--inspect-output" in sys.argv:
    inspect_output()
    raise SystemExit(0)

def import_fbx_clip(path, base_armature=None, clip_name=None):
    before_objects = set(bpy.data.objects)
    before_actions = set(bpy.data.actions)
    import_fbx(path)
    imported_objects = set(bpy.data.objects) - before_objects
    new_actions = [action for action in bpy.data.actions if action not in before_actions]
    imported_armatures = [obj for obj in imported_objects if obj.type == "ARMATURE"]
    imported_meshes = [obj for obj in imported_objects if obj.type == "MESH"]
    action = next((obj.animation_data.action for obj in imported_armatures
                   if obj.animation_data and obj.animation_data.action), None)
    if action is None and len(new_actions) == 1:
        action = new_actions[0]
    if action is None:
        raise RuntimeError(f"Could not find one imported animation action in {path.name}: {[a.name for a in new_actions]}")
    action.name = clip_name or action.name
    if base_armature is not None:
        track = base_armature.animation_data.nla_tracks.new()
        track.name = clip_name or action.name
        start = max(1, int(action.frame_range[0]))
        strip = track.strips.new(clip_name or action.name, start, action)
        strip.blend_type = 'REPLACE'
        strip.extrapolation = 'NOTHING'
        track.mute = False
        action.use_fake_user = True
    imported_data = [getattr(obj, "data", None) for obj in imported_objects]
    for obj in imported_objects:
        bpy.data.objects.remove(obj, do_unlink=True)
    for data in imported_data:
        if data is not None and getattr(data, "users", 1) == 0:
            if isinstance(data, bpy.types.Mesh):
                bpy.data.meshes.remove(data)
            elif isinstance(data, bpy.types.Armature):
                bpy.data.armatures.remove(data)
    return action


def export_options(filepath):
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    supported = {prop.identifier for prop in props}
    options = {
        "filepath": str(filepath),
        "export_format": "GLB",
        "export_animations": True,
        "export_nla_strips": True,
        "export_skins": True,
        "export_yup": True,
    }
    if "export_apply" in supported:
        options["export_apply"] = True
    if "export_animation_mode" in supported:
        mode_prop = next(prop for prop in props if prop.identifier == "export_animation_mode")
        choices = {item.identifier for item in mode_prop.enum_items}
        if "NLA_TRACKS" in choices:
            options["export_animation_mode"] = "NLA_TRACKS"
    if "export_force_sampling" in supported:
        options["export_force_sampling"] = True
    if "export_cameras" in supported:
        options["export_cameras"] = False
    if "export_lights" in supported:
        options["export_lights"] = False
    return {key: value for key, value in options.items() if key in supported}


def rebuild():
    ensure_backup()
    if TEMP_MODEL.exists():
        TEMP_MODEL.unlink()
    clear_scene()
    import_gltf(BACKUP)
    source_objects = list(bpy.context.scene.objects)
    source_meshes = [obj for obj in source_objects if obj.type == "MESH"]
    source_materials = []
    for obj in source_meshes:
        for slot in obj.material_slots:
            if slot.material and slot.material not in source_materials:
                source_materials.append(slot.material)
    if not source_meshes or not source_materials:
        raise RuntimeError("Backup GLB did not provide a textured mesh/material; refusing to replace the live model.")
    if len(source_meshes) != 1:
        print(f"[INFO] Backup has {len(source_meshes)} mesh object(s); applying its material slots to the FBX character.", flush=True)
    print(f"[MATERIALS] {[material.name for material in source_materials]}", flush=True)
    for material in source_materials:
        material.use_fake_user = True
        if material.use_nodes:
            for node in material.node_tree.nodes:
                image = getattr(node, "image", None)
                if image and image.source == 'FILE' and not image.packed_file:
                    try:
                        image.pack()
                    except RuntimeError:
                        pass

    base_path = MIXAMO / CLIPS[0][0]
    before_objects = set(bpy.data.objects)
    before_actions = set(bpy.data.actions)
    import_fbx(base_path)
    imported_base_objects = set(bpy.data.objects) - before_objects
    base_armatures = [obj for obj in imported_base_objects if obj.type == "ARMATURE"]
    base_meshes = [obj for obj in imported_base_objects if obj.type == "MESH"]
    if len(base_armatures) != 1 or not base_meshes:
        raise RuntimeError(f"Expected one base Mixamo armature and mesh(es), got {len(base_armatures)} armature(s), {len(base_meshes)} mesh(es).")
    armature = base_armatures[0]
    base_action = armature.animation_data.action if armature.animation_data else None
    if base_action is None:
        actions = [action for action in bpy.data.actions if action not in before_actions]
        if len(actions) != 1:
            raise RuntimeError(f"Expected one Breathing Idle action, got {[action.name for action in actions]}.")
        base_action = actions[0]
    base_action.name = "BreathingIdle"

    # The inspected GLB contains one material with the embedded suit and lens textures.
    # The supplied Mixamo mesh has no FBX material slots, so every face uses that UV-mapped material.
    for mesh_obj in base_meshes:
        if not mesh_obj.data.uv_layers:
            raise RuntimeError(f"Mixamo mesh {mesh_obj.name!r} has no UV layer; original textures cannot be safely applied.")
        mesh_obj.data.materials.clear()
        for material in source_materials:
            mesh_obj.data.materials.append(material)
        for polygon in mesh_obj.data.polygons:
            polygon.material_index = 0
        mesh_obj.parent = armature
        mesh_obj.matrix_parent_inverse = armature.matrix_world.inverted()

    # Drop the old static GLB objects only after their original material references are on the rigged mesh.
    for obj in source_objects:
        bpy.data.objects.remove(obj, do_unlink=True)
    base_track = armature.animation_data.nla_tracks.new()
    base_track.name = "BreathingIdle"
    base_start = max(1, int(base_action.frame_range[0]))
    base_track.strips.new("BreathingIdle", base_start, base_action)
    base_track.mute = False
    armature.animation_data.action = None
    base_action.use_fake_user = True
    print(f"[BASE] armature={armature.name!r}, mesh={[obj.name for obj in base_meshes]}, action=BreathingIdle", flush=True)

    for filename, clip_name in CLIPS[1:]:
        path = MIXAMO / filename
        if not path.is_file():
            raise RuntimeError(f"Missing FBX: {path}")
        action = import_fbx_clip(path, armature, clip_name)
        print(f"[CLIP] {action.name}", flush=True)

    armature.animation_data.action = None
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = max(int(strip.frame_end) for track in armature.animation_data.nla_tracks for strip in track.strips)
    bpy.ops.object.select_all(action='DESELECT')
    armature.select_set(True)
    for mesh_obj in base_meshes:
        mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = armature
    bpy.ops.export_scene.gltf(**export_options(TEMP_MODEL))
    if not TEMP_MODEL.is_file() or TEMP_MODEL.stat().st_size < 1024:
        raise RuntimeError("glTF export did not produce a valid temporary GLB; original model is unchanged.")

    clear_scene()
    import_gltf(TEMP_MODEL)
    exported_armatures = [obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"]
    exported_meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    exported_tracks = []
    for obj in exported_armatures:
        if obj.animation_data:
            exported_tracks.extend(strip.action.name for track in obj.animation_data.nla_tracks for strip in track.strips if strip.action)
    print(f"[VERIFY] meshes={len(exported_meshes)}, armatures={len(exported_armatures)}, animation strips={exported_tracks}", flush=True)
    if len(exported_meshes) < 1 or len(exported_armatures) != 1:
        raise RuntimeError("Re-import validation did not find one armature and its mesh; original model is unchanged.")
    if len(exported_tracks) != len(CLIPS):
        raise RuntimeError(f"Expected {len(CLIPS)} exported animation clips, found {len(exported_tracks)}; original model is unchanged.")
    if not any(obj.material_slots and any(slot.material for slot in obj.material_slots) for obj in exported_meshes):
        raise RuntimeError("Re-imported mesh has no material slots; original model is unchanged.")

    os.replace(TEMP_MODEL, MODEL)
    print(f"[SUCCESS] Rebuilt rigged model with {len(exported_tracks)} animation clips: {MODEL}", flush=True)


rebuild()
