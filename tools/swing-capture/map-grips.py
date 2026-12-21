"""Blender reference scene only. No pose generation or game asset changes."""
import json
import sys
from importlib import import_module
from math import pi
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path.cwd()))
poses = import_module('avatar-studies')
bp = poses.bp
bp.stance = poses.study
axes = Matrix.Rotation(pi/2, 4, 'X')  # XR right, up, back -> Blender right, forward, up


def reference(name):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.empty_display_type = 'ARROWS'
    obj.empty_display_size = .08
    obj.rotation_mode = 'QUATERNION'
    return obj


def hand_mesh(body, ready, side, sign, style):
    # Use the approved closed grip and its actual prop center, in bind space.
    bind = ready[side+'Hand'].inverted()
    center = Vector((1.339 if sign>0 else -1.335, 0, 2.728))
    if style == 'female':
        center += Vector((.089 if sign>0 else -.082, .099, -.047))
    wrist = body.find_armature().data.bones[side+'Hand'].head_local
    # Measured center of the Touch Plus handle in its glTF grip frame.
    offset = Vector((sign*.010, -.004, .0015))
    turn = Matrix.Rotation(sign*pi/2, 3, 'Y')
    points = [bind @ p for p in bp.vertices(body)]
    selected = {i for i,p in enumerate(points) if sign*(p.x-wrist.x)>-.018 and (p-center).length < .37}
    indices = {i:j for j,i in enumerate(sorted(selected))}
    verts = [offset + turn @ ((points[i]-center)*.5) for i in indices]
    faces = [[indices[i] for i in f.vertices] for f in body.data.polygons if all(i in selected for i in f.vertices)]
    assert faces, side
    mesh = bpy.data.meshes.new(side+' grip')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(side+' hand', mesh)
    bpy.context.collection.objects.link(obj)
    obj.color = (.2,.55,.9,1) if sign<0 else (1,.55,.16,1)
    return obj


def track(obj, frames, key):
    last = None
    for f in frames:
        p = f[key]
        if not p or p.get('emulatedPosition'):
            raise ValueError(f"Tracking lost: {key} at {f['t']} ms; retake instead of interpolating gaps")
        x,y,z,w = p['quaternion']
        q = Quaternion((w,x,y,z))
        if abs(q.magnitude-1) > .001:
            raise ValueError('Invalid rotation')
        obj.location = axes.to_3x3() @ Vector(p['position'])
        rot = axes.to_quaternion() @ q @ axes.to_quaternion().inverted()
        if last is not None and last.dot(rot)<0:
            rot.negate()
        obj.rotation_quaternion = last = rot
        frame = 1+(f['t']-frames[0]['t'])*.12
        for prop in ('location','rotation_quaternion'):
            obj.keyframe_insert(data_path=prop,frame=frame)
    for curve in obj.animation_data.action.fcurves:
        for point in curve.keyframe_points:
            point.interpolation = 'LINEAR'


def build(path, style, profile_dir, output):
    take = json.loads(Path(path).read_text())
    if take['version'] not in (1,2) or (take['hand'],take['cell'],take['direction'],take['controllers'],take['space']) != ('right',6,'right','gripSpace','local-floor'):
        raise ValueError('Expected a local-floor R6 right swing')
    frames = take['frames']
    if len(frames)<2 or any(b['t']<=a['t'] for a,b in zip(frames,frames[1:])):
        raise ValueError('Missing or unordered samples')
    with open('grip-map.log','w') as bp.log:
        layers,_ = bp.load(style,'flow','ready')
        body = layers['meshy-001']
        ready,_ = poses.study(body.find_armature(),False,'ready')
        originals = list(bpy.context.scene.objects)
        hands = {side:hand_mesh(body,ready,side,s,style) for side,s in poses.SIDES}
    for obj in originals:
        bpy.data.objects.remove(obj,do_unlink=True)
    track(reference('Head'),frames,'head')
    for side,hand in hands.items():
        key = side.lower()
        grip = reference(side+' grip')
        hand.parent = grip
        before = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(Path(profile_dir,key+'.glb').resolve()))
        for obj in set(bpy.context.scene.objects)-before:
            if obj.parent is None:
                obj.parent = grip
        track(grip,frames,key)
    scene = bpy.context.scene
    scene.render.fps = 120
    scene.frame_end = round(1+(frames[-1]['t']-frames[0]['t'])*.12)
    scene.frame_set(1)
    scene.display.shading.color_type = 'OBJECT'
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(output).resolve()))


build(*sys.argv[sys.argv.index('--')+1:])
