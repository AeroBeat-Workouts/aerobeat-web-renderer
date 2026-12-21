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
    moves = [
        [(-1,'guard'),(-.68,'guard'),(-.26,'jab-drive'),(0,'jab'),(.09,'jab'),(.39,'jab-drive'),(.86,'guard'),(1,'guard')],
        [(-1,'guard'),(-.75,'load'),(-.27,'drive'),(0,'cross'),(.14,'cross'),(.27,'cross'),(.78,'return'),(1,'guard')],
        [(-1,'guard'),(-.75,'load'),(-.27,'arc'),(0,'hook'),(.14,'through'),(.27,'hook'),(.78,'return'),(1,'guard')],
        [(-1,'guard'),(-.4,'lead-dip'),(0,'lead-upper'),(.13,'lead-upper'),(1,'guard')],
        [(-1,'guard'),(-.4,'rear-dip'),(0,'rear-upper'),(.13,'rear-upper'),(1,'guard')],
        [(-1,'guard'),(-.13,'squat'),(.13,'squat'),(1,'guard')],
        [(-1,'guard'),(-.4,'weave-rear'),(0,'weave-under'),(.4,'weave-lead'),(1,'guard')],
        [(-1,'guard'),(-.75,'lead-load'),(-.27,'lead-arc'),(0,'lead-hook'),(.14,'lead-through'),(.27,'lead-hook'),(.58,'lead-arc'),(1,'guard')],
        [(-1,'guard'),(-.36,'jab-drive'),(0,'jab-body'),(.09,'jab-body'),(.45,'jab-drive'),(1,'guard')],
        [(-1,'guard'),(-.75,'load'),(-.35,'drive'),(0,'cross-body'),(.14,'cross-body'),(.78,'return'),(1,'guard')],
        [(-1,'guard'),(-.75,'lead-load'),(-.35,'lead-arc'),(0,'lead-body-hook'),(.14,'lead-body-hook'),(.58,'lead-arc'),(1,'guard')],
        [(-1,'guard'),(-.75,'load'),(-.35,'arc'),(0,'rear-body-hook'),(.14,'rear-body-hook'),(.78,'return'),(1,'guard')],
        [(-1,'guard'),(0,'lead-knee'),(.13,'lead-knee'),(1,'guard')],
        [(-1,'guard'),(0,'rear-knee'),(.13,'rear-knee'),(1,'guard')],
        *[ [(-1,'guard'),(-.27,block),(.27,block),(1,'guard')]
           for block in ('block-high','block-mid','block-low') ],
    ]
    bar = 2 * len(moves) + 4
    scale = bones['Neck'].head_local.z / 2.88
    keys = {}
    for m in (1, -1):
        for name in sorted({key for move in moves for _,key in move}):
            _, q = poses.study(rig, True, name, m)
            keys[m,name] = q, poses.shift, poses.STUDIES[name][-1]
    for frame in range(bar * FPS):
        beat = frame * 2 / FPS
        switch = beat - (bar-2) if beat < bar else 2*bar - beat
        m = 1 if beat < bar else -1
        start_key, end_key = keys[1,'guard'], keys[-1,'guard']
        mix = ease((switch - .32) / 1.58)
        strike = int(beat % bar / 2) - 1
        active = 0 <= strike < len(moves)
        if active:
            phases = moves[strike]
            t = beat % bar - (3 + 2*strike)
            for (a,p),(b,r) in zip(phases,phases[1:]):
                if a <= t < b:
                    start_key, end_key = keys[m,p], keys[m,r]
                    mix = ease((t-a)/(b-a))
                    break
        left, origin, swivel = start_key
        right, dest, target = end_key
        q = {k: left[k].slerp(right[k], mix) for k in left}
        # Local joint arcs otherwise pull the covering glove away from the cheek.
        # The body hook's borrowed arc and return also have different cover depths.
        if active and (any(key == 'rear-body-hook' for _,key in phases) or
                       (p != r and (p.endswith(('-dip','-upper')) or r.endswith(('-dip','-upper'))))):
            cover = m if (r if p == 'guard' else p).startswith('lead-') else -m
            side = 'Right' if cover > 0 else 'Left'
            body = tuple(x+(y-x)*mix for x,y in zip(poses.STUDIES[p], poses.STUDIES[r]))
            _, guard = poses.study(rig, True, 'guard', m, (body, None))
            for joint in ('Shoulder','Arm','ArmTwist','Elbow','ForeArm','ForeArmTwist','Wrist','Hand'):
                q[side+joint] = guard[side+joint]
        swivel += (target-swivel)*mix
        weight = -ease(switch/.24) + 2*ease((switch-.80)/.40) - ease((switch-1.76)/.24)
        through = ease(switch/.5) * (1-ease((switch-1.5)/.5))
        sway = 0 if active else .068*sin(beat*2*pi)
        shift = origin.lerp(dest,mix) + scale*Vector((.16*weight, sway+.17*through, -.065*through))
        hip = bones['Hips'].matrix_local.to_quaternion()
        pelvis = hip @ q['Hips'] @ hip.inverted()
        pivot = bones['Hips'].head_local
        for side, s in reels.SIDES:
            a, b, c = [bones[side+k].head_local for k in ('UpLeg', 'Leg', 'Foot')]
            start = pivot + shift + pelvis @ (a-pivot)
            u = ease((switch-(.20 if s == 1 else 1.20))/.60)
            rear = 1-u if s>0 else u
            # The airborne leg follows the authored folded knee, not the floor.
            if active and ('rear-knee' if rear else 'lead-knee') in (p,r):
                continue
            turn = swivel*rear
            if active and any(key.startswith('lead-') and key.endswith(('load','arc','hook','through')) for key in (p,r)):
                # Guard pivots on the rear toe; lead hooks pivot on the front.
                turn = (1-mix)*start_key[2]*(rear if p=='guard' else 1-rear) + mix*target*(rear if r=='guard' else 1-rear)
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


def flow(rig):
    sys.path.insert(0, str(Path.cwd()))
    poses = import_module('avatar-studies')
    ready = poses.FLOW['ready']
    for label, _, args in reel_frames('flow', FPS):
        _, _, (dx,dz), side, _, weight, phase, double = args
        lateral = dx*(2*phase-1)
        height = dz*(2*phase-1)
        low = max(0,-height)
        turn = 0 if double else -side*lateral-.38*height
        push = 4*phase*(1-phase)
        dot = dx == dz == 0
        body = (-.19*turn,.06*push-.12*low,.225+.285*low-.08*max(0,height),
                .36*turn,.64*turn,-.14-.65*low,-.18*turn,.28*max(0,turn))
        def blend(start,finish):
            return tuple(a+(b-a)*weight for a,b in zip(start,finish))
        grips = list(ready)
        for i,s in enumerate((1,-1)):
            if not double and s != side:
                target = (s*(.68+.28*max(0,s*lateral)),.47,2.28-.22*low)
                angles = (54,-16)
            else:
                across = lateral*side
                width = .53 + (.27 if double else .78)*across
                if across>0:
                    width = .53+.49*across
                depth = .75+.41*push+.48*low-.37*max(0,height)
                target = (s*width,depth,2.76+.71*max(0,height)-1.13*low)
                angles = (38+30*max(0,across)+75*min(0,across),-23-7*low)
                if double:
                    # Keep parallel lanes through the high load. A narrow load
                    # points both tips across the centre before the downswing.
                    target = (s*(.88+.22*across),depth,target[2])
                    angles = (62+10*across,-24)
                if dot:
                    target,angles = (s*.49,.61+.59*push,2.44+.22*push),(42,-22)
            grips[i] = blend(ready[i],target)
            grips[2+i] = blend(ready[2+i],angles)
        sample = blend(poses.STUDIES['ready'],body), grips
        _, rotations = poses.study(rig,False,label,side,sample)
        for bone in rig.pose.bones:
            bone.rotation_mode = 'QUATERNION'
            bone.rotation_quaternion = rotations[bone.name]
        bpy.context.view_layer.update()
        yield poses.shift


def verify_grips(rig, rest, frames):
    # Recompose the rounded glTF samples, not the requested angle parameters.
    from math import degrees, atan2
    poses = import_module('avatar-studies')
    heads = {b.name:b.head_local for b in rig.data.bones}
    checks = []
    for frame in frames:
        world, delta = {}, {}
        for bone in rig.data.bones:
            i, bind, _ = rest[bone.name]
            x,y,z,w = frame['rotations'][i]
            parent = world[bone.parent.name] if bone.parent else Quaternion()
            q = world[bone.name] = parent @ Quaternion((w,x,y,z)).normalized()
            delta[bone.name] = TO_GLTF.inverted() @ q @ bind.inverted() @ TO_GLTF
        for side,s in poses.SIDES:
            a,b,c = (heads[side+k] for k in ('Arm','ForeArm','Hand'))
            axis = (delta[side+'ForeArm'] @ (c-b)).normalized()
            neutral = poses.grip_frame(axis,delta[side+'Arm'] @ (a-b))
            bind = poses.grip_frame((c-b).normalized(),poses.Y)
            rolled = delta[side+'ForeArmTwist'] @ bind
            thumb = neutral.inverted() @ rolled @ poses.Y
            roll = s*degrees(atan2(thumb.z,thumb.y))
            wrist = rolled.inverted() @ delta[side+'Hand'] @ bind
            forward = wrist @ poses.X
            bend = degrees(atan2(forward.y,forward.x))
            flex = s*degrees(atan2(-forward.z, (forward.x**2+forward.y**2)**.5))
            # Flexion leaves the deviated thumb in the XY plane. Reject extra spin.
            assert (rolled @ poses.X-axis).length < .0001
            thumb = wrist @ poses.Y
            assert abs(thumb.z) < .0001 and thumb.y > 0
            assert -85 <= roll <= 85 and -35 <= bend <= 20 and -60 <= flex <= 70, (roll,bend,flex)
            checks.append((roll,bend,flex))
    print('Grip checks',len(checks),'ranges',[(min(v),max(v)) for v in zip(*checks)])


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
    for shift in boxing(rig) if mode == 'boxing' else flow(rig):
        world, rotations = {}, {}
        for bone in rig.pose.bones:
            i, bind, inverse = rest[bone.name]
            delta = bone.matrix.to_quaternion() @ inverse
            world[bone.name] = TO_GLTF @ delta @ TO_GLTF.inverted() @ bind
            parent = world[bone.parent.name] if bone.parent else Quaternion()
            w, x, y, z = (parent.inverted() @ world[bone.name]).normalized()
            rotations[i] = [round(v, 6) for v in (x, y, z, w)]
        frames.append(dict(rotations=rotations, rootTranslation=[round(v, 6) for v in TO_GLTF @ shift]))
    if mode == 'flow':
        verify_grips(rig, rest, frames)
    Path(f'motion-{style}-{mode}.json').write_text(json.dumps(frames, separators=(',', ':')))
    print(style, mode, len(frames))


with open('export.log', 'w') as bp.log:
    for style in ('male', 'female'):
        for mode in ('boxing', 'flow'):
            export(style, mode)
