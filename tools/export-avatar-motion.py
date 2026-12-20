"""Run in Blender with assembly 47157840 meshy-review-fixes-001/tools and preview GLBs in fitted/."""
import json
import struct
import sys
from math import pi, sin, cos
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
    strikes = ('', 'cross-', 'hook-')
    bar = 2 * len(strikes) + 4
    poses = {(m, move, p): bp.stance(rig, True, (move+p if p != 'base' else p, m))
             for m in (1, -1) for move in strikes for p in bp.JAB}
    for frame in range(bar * FPS):
        beat = frame * 2 / FPS
        switch = beat - (bar-2) if beat < bar else 2*bar - beat
        left, right = (poses[m, '', 'base'][1] for m in (1, -1))
        upper = ease((switch - .32) / 1.58)
        q = {k: left[k].slerp(right[k], upper) for k in left}
        q['Hips'] = left['Hips'].slerp(right['Hips'], ease((switch - .12) / 1.65))
        m = 1 if beat < bar else -1
        strike = max(0, min(len(strikes)-1, int(beat % bar / 2) - 1))
        move = strikes[strike]
        t = beat % bar - (3 + 2*strike)
        keys = [(-.60, 'base'), (-.29, 'windup'), (0, 'contact'), (.11, 'follow'), (.37, 'recovery'), (.58, 'base')]
        for (a, p), (b, r) in zip(keys, keys[1:]):
            if a <= t <= b:
                q = {k: poses[m, move, p][1][k].slerp(poses[m, move, r][1][k], ease((t-a)/(b-a))) for k in q}
                break
        weight = -ease(switch/.24) + 2*ease((switch-.80)/.40) - ease((switch-1.76)/.24)
        through = ease(switch/.5) * (1-ease((switch-1.5)/.5))
        shift = Vector((.125*weight, .068*sin(beat*2*pi)+.17*through, -.045-.026*cos(beat*2*pi)-.065*through))
        hip = bones['Hips'].matrix_local.to_quaternion()
        pelvis = hip @ q['Hips'] @ hip.inverted()
        pivot = bones['Hips'].head_local
        for side, s in reels.SIDES:
            a, b, c = [bones[side+k].head_local for k in ('UpLeg', 'Leg', 'Foot')]
            start = pivot + shift + pelvis @ (a-pivot)
            u = ease((switch-(.20 if s == 1 else 1.20))/.60)
            old, new = [poses[i, '', 'base'][0][side+'Foot'] for i in (1, -1)]
            goal = (old @ c).lerp(new @ c, u) + Vector((0, 0, .135*sin(pi*u)))
            mid, end = reels.two_bone(a, b, c, start, goal, Vector((s*.44, 1, 0)))
            assert (goal-end).length < .0001
            foot = old.to_quaternion().slerp(new.to_quaternion(), u)
            parent = pelvis
            for k, rotation in [('UpLeg', reels.align(b-a, mid-start)), ('Leg', reels.align(c-b, end-mid)), ('Foot', foot), ('ToeBase', foot)]:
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
