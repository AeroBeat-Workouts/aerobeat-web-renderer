"""Run in Blender with assembly 47157840 meshy-review-fixes-001/tools and preview GLBs in fitted/."""
import json
import struct
import sys
from importlib import import_module
from math import pi, sin
from pathlib import Path
import bpy
from mathutils import Quaternion, Vector, Matrix

sys.path.insert(0, str(Path('tools').resolve()))
import base_poses as bp
import author_reels as reels
from jab_proof import ease
from reel_timeline import reel_frames

FPS = 30
TO_GLTF = Matrix.Rotation(-pi / 2, 3, 'X').to_quaternion()


def boxing(rig):
    # Two beats per strike and two for the planted switch at 120 BPM.
    bones = rig.data.bones
    sys.path.insert(0, str(Path.cwd()))
    poses = import_module('avatar-studies')
    strikes = [('drive', 'cross', 'cross'), ('arc', 'hook', 'through')]
    bar = 2 * len(strikes) + 4
    scale = bones['Neck'].head_local.z / 2.88
    keys = {}
    for m in (1, -1):
        for name in ('guard','load','drive','cross','arc','hook','through','return'):
            _, q = poses.study(rig, True, name, m)
            keys[m,name] = q, poses.shift, poses.STUDIES[name][-1]
    for frame in range(bar * FPS):
        beat = frame * 2 / FPS
        switch = beat - (bar-2) if beat < bar else 2*bar - beat
        m = 1 if beat < bar else -1
        start_key, end_key = keys[1,'guard'], keys[-1,'guard']
        mix = ease((switch - .32) / 1.58)
        strike = int(beat % bar / 2) - 1
        if 0 <= strike < len(strikes):
            drive, hit, finish = strikes[strike]
            t = beat % bar - (3 + 2*strike)
            phases = [(-1,'guard'),(-.75,'load'),(-.27,drive),(0,hit),(.14,finish),(.27,hit),(.78,'return'),(1,'guard')]
            for (a,p),(b,r) in zip(phases,phases[1:]):
                if a <= t < b:
                    start_key, end_key = keys[m,p], keys[m,r]
                    mix = ease((t-a)/(b-a))
                    break
        left, origin, swivel = start_key
        right, dest, target = end_key
        q = {k: left[k].slerp(right[k], mix) for k in left}
        swivel += (target-swivel)*mix
        weight = -ease(switch/.24) + 2*ease((switch-.80)/.40) - ease((switch-1.76)/.24)
        through = ease(switch/.5) * (1-ease((switch-1.5)/.5))
        sway = 0 if 0 <= strike < len(strikes) else .068*sin(beat*2*pi)
        shift = origin.lerp(dest,mix) + scale*Vector((.16*weight, sway+.17*through, -.065*through))
        hip = bones['Hips'].matrix_local.to_quaternion()
        pelvis = hip @ q['Hips'] @ hip.inverted()
        pivot = bones['Hips'].head_local
        for side, s in reels.SIDES:
            a, b, c = [bones[side+k].head_local for k in ('UpLeg', 'Leg', 'Foot')]
            start = pivot + shift + pelvis @ (a-pivot)
            u = ease((switch-(.20 if s == 1 else 1.20))/.60)
            rear = 1-u if s>0 else u
            turn = swivel*rear
            angle = -s*(.12+.48*rear)
            flat = Quaternion(reels.Z,angle+s*turn)
            foot = flat @ Quaternion(reels.X,-.65*turn)
            toe = bones[side+'ToeBase'].head_local-c
            ball = scale*Vector((s*.48, .46*(1-2*rear), .135*sin(pi*u))) + reels.Z*c.z + Quaternion(reels.Z,angle) @ toe
            goal = ball - foot @ toe
            mid, end = reels.two_bone(a,b,c,start,goal,flat @ reels.Y + reels.X*s*.12)
            assert (goal-end).length < .0001, (frame,side,(goal-end).length)
            parent = pelvis
            for k, rotation in [('UpLeg', reels.align(b-a, mid-start)), ('Leg', reels.align(c-b, end-mid)), ('Foot', foot), ('ToeBase', flat)]:
                base = bones[side+k].matrix_local.to_quaternion()
                q[side+k] = (base.inverted() @ parent.inverted() @ rotation @ base).normalized()
                parent = rotation
        for bone in rig.pose.bones:
            bone.rotation_quaternion = q[bone.name]
        bpy.context.view_layer.update()
        yield shift


def flow(rig, body):
    reels.bpy = bpy
    data = dict(rig=rig, body=body, root=rig, garments=[], props={})
    for _, _, args in reel_frames('flow', FPS):
        reels.pose_reel(data, *args)
        yield rig.location.copy()


def export(style, mode):
    layers, _ = bp.load(style, 'boxing', ('base', 1))
    body = layers['boxing']
    rig = body.find_armature()
    raw = Path(f'fitted/ghost-{style}-boxing-meshy-001.glb').read_bytes()
    nodes = json.loads(raw[20:20+struct.unpack_from('<I', raw, 12)[0]])['nodes']
    # Blender can reorient imported bone axes. Apply each world-space delta
    # to the original glTF bind orientation before returning to local space.
    rest = {}
    for bone in rig.data.bones:
        i = next(i for i, n in enumerate(nodes) if n['name'] == bone.name)
        x, y, z, w = nodes[i].get('rotation', (0, 0, 0, 1))
        parent = rest[bone.parent.name][1] if bone.parent else Quaternion()
        rest[bone.name] = i, parent @ Quaternion((w, x, y, z)), bone.matrix_local.to_quaternion().inverted()
    frames = []
    previous = {}
    for shift in boxing(rig) if mode == 'boxing' else flow(rig, body):
        world, rotations = {}, {}
        for bone in rig.pose.bones:
            i, bind, inverse = rest[bone.name]
            delta = bone.matrix.to_quaternion() @ inverse
            if mode == 'flow' and bone.name.endswith('ForeArmTwist'):
                # Split the continuous arm-to-hand arc, not the independently
                # shortest arc each frame. Keep the authored hand world pose.
                side = bone.name.removesuffix('ForeArmTwist')
                lower, hand = (rig.pose.bones[k].matrix.to_quaternion() @ rest[k][2]
                               for k in (side+'ForeArm', side+'Hand'))
                arc = lower.inverted() @ hand
                if arc.dot(previous.get(side, Quaternion())) < 0:
                    arc.negate()
                previous[side] = arc
                delta = lower @ Quaternion(arc.axis, arc.angle * .52)
            world[bone.name] = TO_GLTF @ delta @ TO_GLTF.inverted() @ bind
            parent = world[bone.parent.name] if bone.parent else Quaternion()
            w, x, y, z = (parent.inverted() @ world[bone.name]).normalized()
            rotations[i] = [round(v, 6) for v in (x, y, z, w)]
        frames.append(dict(rotations=rotations, rootTranslation=[round(v, 6) for v in TO_GLTF @ shift]))
    Path(f'motion-{style}-{mode}.json').write_text(json.dumps(frames, separators=(',', ':')))
    print(style, mode, len(frames))


with open('export.log', 'w') as bp.log:
    for style in ('male', 'female'):
        for mode in ('boxing', 'flow'):
            export(style, mode)
