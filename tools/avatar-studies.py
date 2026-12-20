"""Static studies only. Run in Blender in the assembly 47157840 fitted workspace."""
from pathlib import Path
import sys
import math
sys.path.insert(0, str(Path('tools').resolve()))
import base_poses as bp
from author_reels import V, X, Y, Z, Quaternion, Matrix, SIDES, two_bone, align

# Pelvis shift, crouch, pelvis turn, chest turn, pitch, side lean, rear pivot.
# In Blender +Y is forward. A positive turn brings the right side forward.
STUDIES = {
    'guard': (.035,-.04,.265,-.39,-.60,-.14,.025,.08),
    'load': (.115,-.11,.32,-.48,-.74,-.16,.065,.05),
    'arc': (-.055,.055,.285,.14,-.04,-.16,-.04,.41),
    'hook': (-.16,.16,.265,.49,.78,-.155,-.09,.78),
    'through': (-.18,.17,.28,.60,1.04,-.16,-.095,.90),
    'drive': (-.07,.06,.27,.17,.08,-.17,-.04,.45),
    'cross': (-.165,.19,.255,.43,.87,-.22,-.07,.74),
    'return': (-.085,.08,.29,.015,.12,-.16,-.04,.4),
    'jab-drive': (-.035,.05,.265,-.47,-.81,-.17,-.02,.13),
    'jab': (-.095,.14,.26,-.56,-1.05,-.20,-.05,.17),
    'lead-dip': (-.14,.04,.45,-.17,-.22,-.24,-.12,.19),
    'lead-upper': (.05,.085,.235,-.59,-1.02,-.09,.025,.05),
    'rear-dip': (.145,-.095,.45,-.49,-.77,-.22,.125,.05),
    'rear-upper': (-.145,.145,.245,.28,.53,-.08,-.05,.73),
    'lead-high': (-.11,.035,.35,-.49,-.86,-.24,-.13,.09),
    'rear-high': (.09,-.015,.35,.03,.26,-.24,.13,.45),
    'lead-low': (-.14,.04,.43,-.49,-.78,-.19,-.22,.1),
    'rear-low': (.135,-.03,.43,.055,.26,-.19,.22,.5),
    'weave-rear': (.205,-.12,.315,-.56,-.87,-.16,.15,.05),
    'weave-under': (0,.05,.68,-.125,-.21,-.24,0,.35),
    'weave-lead': (-.205,.14,.315,.24,.44,-.16,-.15,.64),
    'ready': (0,0,.18,0,0,-.08,0,0),
    'reach': (.18,0,.145,-.25,-.49,-.045,.08,0),
    'slice': (.035,.06,.245,.085,.19,-.14,-.035,.13),
    'low': (-.205,-.095,.455,.35,.64,-.62,-.18,.29),
    'rise': (-.125,0,.235,.19,.33,-.13,-.055,.13),
}
# Right and left hand, followed by the directions of the two bats.
FLOW = {
    'ready': ((.68,.52,2.28),(-.68,.52,2.28),(.58,.68,.52),(-.58,.68,.52)),
    'reach': ((1.02,.38,3.47),(-.39,.68,2.32),(.65,.36,.8),(-.45,.83,-.38)),
    'slice': ((.44,1.16,2.84),(-.88,.33,2.32),(.16,1,.22),(-.77,.46,-.46)),
    'low': ((-.48,.99,1.95),(-1.04,-.05,2.48),(-.68,.58,-.65),(-.85,.13,.37)),
    'rise': ((.16,.8,2.24),(-1.02,.44,3.19),(.08,.73,-.54),(-.73,.41,.71)),
}

def study(rig, boxing, key, stance=1):
    global shift
    bones = rig.data.bones
    rest = {b.name:b.head_local for b in bones}
    scale = rest['Neck'].z / 2.88
    x,y,dip,hip,yaw,pitch,tilt,pivot = STUDIES[key]
    x,hip,yaw,tilt = (v*stance for v in (x,hip,yaw,tilt))
    shift = V((x,y,-dip))*scale
    transforms, turns = {}, {}
    def turn(name,q):
        parent = bones[name].parent
        origin = transforms[parent.name] @ rest[name] if parent else rest[name]
        transforms[name] = Matrix.Translation(origin) @ q.to_matrix().to_4x4() @ Matrix.Translation(-rest[name])
        turns[name] = q
    turn('Root',Quaternion())
    turn('Hips',Quaternion(Z,hip))
    for joint,f in zip(('Spine','Spine1','Spine2'),(.25,.65,1)):
        turn(joint,Quaternion(Y,tilt) @ Quaternion(X,pitch) @ Quaternion(Z,hip+(yaw-hip)*f))
    turn('Neck',Quaternion(X,-.19 if boxing else -.06))
    turn('Head',Quaternion(Z,.08*yaw) @ Quaternion(X,-.18 if boxing else -.055))
    for prefix,s in SIDES:
        a,b,c,toe = [rest[prefix+k] for k in ('UpLeg','Leg','Foot','ToeBase')]
        rear = s == stance
        angle = stance*(-.60 if rear else .12) if boxing else -s*.25
        base = Quaternion(Z,angle)
        swivel = pivot if rear else 0
        flat = Quaternion(Z,angle+stance*swivel)
        foot = flat @ Quaternion(X,-.65*swivel)
        # Keep the ball of the foot still while the heel turns and lifts.
        anchor = V((s*(.48 if boxing else .61),-.46*s*stance if boxing else 0,0))*scale + Z*c.z
        ankle = anchor + base @ (toe-c) - foot @ (toe-c) - shift
        start = transforms['Hips'] @ a
        mid,end = two_bone(a,b,c,start,ankle,flat @ Y + X*s*.12)
        print(key,prefix,'foot error',round((end-ankle).length,5),file=bp.log,flush=True)
        turn(prefix+'UpLeg',align(b-a,mid-start))
        turn(prefix+'Leg',align(c-b,end-mid))
        turn(prefix+'Foot',foot)
        turn(prefix+'ToeBase',flat)
        a,b,c = [rest[prefix+k] for k in ('Arm','ForeArm','Hand')]
        attacking = boxing and rear and key in ('arc','hook','through','drive','cross')
        working = key.startswith('rear-' if rear else 'lead-')
        jab = not rear and key.startswith('jab')
        raised = attacking or jab or (working and key.endswith('-high'))
        drop = -.075 if raised else (.185 if boxing else .04)
        turn(prefix+'Shoulder',Quaternion(Z,yaw+s*.21) @ Quaternion(Y,s*drop))
        start = transforms[prefix+'Shoulder'] @ a
        pole = V((s*.06,-.21,-1)) if boxing else V((s*.46,-.42,-1))
        if not boxing:
            target = V(FLOW[key][int(s<0)])*scale
        elif attacking and key not in ('drive','cross'):
            # A rigid right angle in the shoulder plane, rotating across the target.
            sweep = stance*{'arc':-.66,'hook':-.32,'through':.16}[key]
            mid = start + (Quaternion(Z,sweep) @ Y)*(b-a).length
            end = mid - stance*(Quaternion(Z,sweep) @ X)*(c-b).length
            target = None
        elif attacking or jab:
            direction = (V((s*.13,1.85,3.03))*scale-start).normalized()
            reach = .81 if key in ('drive','jab-drive') else .985
            target = start + direction*reach*((b-a).length+(c-b).length)
        else:
            head = transforms['Head'] @ rest['Head']
            forward = .48 if not rear and key in ('guard','load') else .26
            target = head + V((s*.365,forward,-.09))*scale
            if working and key.endswith('-dip'):
                target = head + V((s*.39,.44,-.44))*scale
            elif working and key.endswith('-upper'):
                target = head + V((s*.16,.88,.035))*scale
                pole = V((s*.18,.08,-1))
            elif working and key.endswith('-high'):
                target = head + V((s*.38,.02,.18))*scale
                pole = V((s*.25,1,.04))
            elif working and key.endswith('-low'):
                target = head + V((s*.32,.35,-.35))*scale
                pole = V((s*.08,-.16,-1))
            if key=='weave-lead':
                target.y += .05*scale
            if key=='return' and rear:
                target.y += .27*scale
        if target is not None:
            mid,end = two_bone(a,b,c,start,target,pole)
        upper,lower = align(b-a,mid-start),align(c-b,end-mid)
        axis = (end-mid).normalized()
        if boxing:
            roll = 2.75 if 'female' in rig.name else 2.52
            hand = Quaternion(axis,s*(roll-(.9 if attacking or jab else 0))) @ lower
            lower = Quaternion(axis,s*.85) @ lower
        else:
            trail = V(FLOW[key][2+int(s<0)]).normalized()
            forward = s*(axis-trail*trail.dot(axis)).normalized()
            hand = Matrix((forward,trail,forward.cross(trail))).transposed().to_quaternion()
        for name,q in [('Arm',upper),('ArmTwist',upper),('Elbow',upper.slerp(lower,.5)),
                       ('ForeArm',lower),('ForeArmTwist',lower.slerp(hand,.52)),('Wrist',hand),('Hand',hand)]:
            turn(prefix+name,q)
        if s>0:
            print(key,'elbow',round(math.degrees((start-mid).angle(end-mid)),1),file=bp.log)
    delta = {}
    for b in bones:
        q = b.matrix_local.to_quaternion()
        parent = turns[b.parent.name] if b.parent else Quaternion()
        delta[b.name] = (q.inverted() @ parent.inverted() @ turns[b.name] @ q).normalized()
    return transforms,delta

if __name__ == '__main__':
    bp.stance = study
    Path('studies').mkdir(exist_ok=True)
    with open('studies/check.log','w') as bp.log:
        for style in ('male','female'):
            for key in sys.argv[sys.argv.index('--')+1:] or STUDIES:
                mode = 'flow' if key in FLOW else 'boxing'
                layers,delta = bp.load(style,mode,key)
                roots = set()
                for obj in layers.values():
                    while obj.parent:
                        obj = obj.parent
                    roots.add(obj)
                for root in roots:
                    root.location += shift
                bp.bpy.context.view_layer.update()
                label = 'studies/'+style+'-'+key
                views = ('front','side','top') if mode=='boxing' else ('front','quarter')
                bp.render(label,layers,delta,560,views,False,3.85 if mode=='boxing' else 6.35)
