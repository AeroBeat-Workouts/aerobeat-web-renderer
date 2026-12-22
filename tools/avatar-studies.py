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
    'jab-body': (-.095,.14,.59,-.56,-1.05,-.20,.065,.17),
    'cross-body': (-.17,.17,.59,.47,.91,-.20,-.09,.82),
    'lead-load': (-.155,.035,.355,-.16,-.15,-.2,-.14,.08),
    'lead-arc': (-.055,.05,.295,-.39,-.55,-.16,-.055,.35),
    'lead-hook': (.135,.085,.27,-.72,-1.07,-.155,.08,.70),
    'lead-through': (.165,.06,.28,-.84,-1.24,-.16,.105,.83),
    'lead-body-hook': (.125,.08,.575,-.73,-1.06,-.22,.095,.73),
    'rear-body-hook': (-.17,.16,.575,.5,.79,-.23,-.1,.8),
    'lead-knee': (.41,-.39,.095,-.35,-.18,.12,.07,.28),
    'rear-knee': (-.41,.43,.095,.35,.18,.12,-.07,0),
    'lead-dip': (-.14,.04,.45,-.17,-.22,-.24,-.12,.19),
    'lead-upper': (.05,.085,.235,-.59,-1.02,-.09,.025,.05),
    'rear-dip': (.145,-.095,.45,-.49,-.77,-.22,.125,.05),
    'rear-upper': (-.145,.145,.245,.28,.53,-.08,-.05,.73),
    # Reference A: same cheek cover, change row through the legs.
    'block-high': (.035,-.04,.18,-.39,-.24,-.14,.025,.08),
    'block-mid': (.035,-.04,.43,-.39,-.24,-.14,.025,.08),
    'block-low': (.035,-.04,.68,-.39,-.24,-.14,.025,.08),
    'squat': (.035,-.04,.68,-.39,-.60,-.14,.025,.08),
    'weave-rear': (.25,-.09,.415,-.43,-.66,-.15,.085,.08),
    'weave-under': (.025,-.04,.57,-.39,-.60,-.14,0,.08),
    'weave-lead': (-.25,.04,.415,-.33,-.54,-.15,-.085,.08),
    'ready': (0,0,.18,0,0,-.08,0,0),
    'reach': (.18,0,.145,-.25,-.49,-.045,.08,0),
    'slice': (.035,.06,.245,.085,.19,-.14,-.035,.13),
    'low': (-.21,-.13,.51,.33,.58,-.79,-.18,.28),
    'rise': (-.125,0,.235,.19,.33,-.13,-.055,.13),
}
# Right and left targets, then each grip (outward roll, radial bend in degrees).
# Flexion stays neutral. The fitted saber follows the hand, never the reverse.
FLOW = {
    'ready': ((.68,.52,2.28),(-.68,.52,2.28),(46,-18),(46,-18)),
    'reach': ((1.02,.38,3.47),(-.39,.68,2.32),(65,-23),(52,-15)),
    'slice': ((.44,1.16,2.84),(-.88,.33,2.32),(44,-28),(65,-15)),
    'low': ((-.39,1.23,1.63),(-.96,.35,2.06),(-42,-30),(64,-18)),
    'rise': ((.16,.8,2.24),(-1.02,.44,3.19),(-12,-20),(62,-24)),
}

def grip_frame(axis, thumb):
    normal = axis.cross(thumb)
    if normal.length < .0001:
        raise ValueError('Undefined elbow plane')
    normal.normalize()
    return Matrix((axis,normal.cross(axis),normal)).transposed().to_quaternion()

def flow_grip(bind, start, mid, end, s, angles):
    # Neutral is thumb-up when the upper arm hangs and elbow bends forward.
    # Use the measured forearm axis: neither bind is exactly parallel to X.
    roll, bend, flex = (*angles, 0) if len(angles) == 2 else angles
    if not (-85 <= roll <= 85 and -35 <= bend <= 20 and -60 <= flex <= 70):
        raise ValueError(angles)
    neutral = grip_frame((end-mid).normalized(), start-mid)
    inverse = grip_frame(bind.normalized(), Y).inverted()
    rolled = neutral @ Quaternion(X,s*math.radians(roll))
    hand = rolled @ Quaternion(Z,math.radians(bend))
    if flex:
        # Flex toward the palm about the deviated thumb axis.
        hand = hand @ Quaternion(Y,s*math.radians(flex))
    return neutral @ inverse, rolled @ inverse, hand @ inverse

def forward_idle(rig):
    # Keep both elbows bent despite the rigs' different reach.
    y = .63 if 'female' in rig.name else .53
    # Settle into a shallow squat with both soles planted.
    body = (0, 0, .24, 0, 0, -.08, 0, 0)
    return body, ((.46,y,2.32),(-.46,y,2.32),(0,-26),(0,-26),.14,.14)


R6_STILLS = ('r6-start', 'r6-windup', 'r6-strike', 'r6-through', 'r6-return')


def r6_still(rig, key, side=1):
    # side: right (+1), left (-1), or simultaneous outward (0).
    # Keep the fist center on the forearm line. The hand bones point away
    # from the hilt center in the bind pose, differently for each hand.
    if key == 'r6-return':
        return forward_idle(rig)
    i = R6_STILLS.index(key)
    female = 'female' in rig.name
    bend, flex = (-17.547, -12.915) if female else (-19.516, -9.563)
    off_angles = (-18.147, -16.055) if female else (-23.298, -13.644)
    # Each fist has its own bind offset, even for mirrored cuts.
    outward = 81 if female else 65
    def wrist(s, bend, flex):
        if side and s != side:
            return ((outward, outward, 28, -9)[i], bend, flex)
        return (-1, bend + (5, 2, -5, -10)[i], flex)
    right = wrist(1, bend, flex)
    left = wrist(-1, *off_angles)
    yaw = (.79, .42, .16, -.39)[i]
    hip = (.42, .15, .0688, -.21)[i]
    # Carry the head with the weight transfer, crossing center at contact.
    weight = (-.11, -.055, 0, .075)[i]
    # Let one shoulder lead above the other as the two blades cross.
    stagger = 0 if side else (-.35, -.28, -.17, 0)[i]
    body = (side*weight, 0, .09, side*hip, side*yaw, -.06, 0, 0, stagger)
    grips = list(forward_idle(rig)[1])
    grips[2:4] = right, left
    if side:
        j = int(side > 0)
        grips[j] = (-side*.61, (.21, .26, .35, .53)[i] + (.1 if female else 0), 2.30)
        grips[j+4] = .24
    return body, grips


def level_sweep(rig, key, start, upper, lower, s, paired):
    # Bearings clockwise from forward. Keep a soft elbow at full reach,
    # with the hilt leading the blade through the shoulder-height target.
    strike = 30 if 'female' in rig.name else 35
    heading, half_bend = {'r6-start': (-42, 48), 'r6-windup': (24, 26),
                          'r6-strike': (strike, 4.5),
                          'r6-through': (94, 15.5)}[key]
    lift = 0
    if paired and key == 'r6-start':
        # Elbows face forward (-49 + 48°). Stack the crossed forearms
        # right over left, then use the single cut on both sides.
        heading = -49
        lift = s*.24
    mid = start + Quaternion(X, lift) @ Quaternion(Z, -s*math.radians(heading + half_bend)) @ Y * upper
    end = mid + Quaternion(Z, -s*math.radians(heading - half_bend)) @ Y * lower
    return mid, end


def flow_weight(body, seconds, amount=1):
    # Load the left leg first. Sink on each loaded side, rise at center.
    sway = -math.sin(math.pi*seconds)
    pose = list(body)
    pose[0] += .14*sway*amount
    pose[2] += .045*sway*sway*amount
    pose[6] -= .035*sway*amount  # Counterbalance so the head travels less.
    return pose


def r6_key(rig, key, side=1):
    body, grips = r6_still(rig, key, side)
    return arm_key(rig, key, body, grips, side)


def arm_key(rig, key, body, grips, side=1):
    body = (*body, 0)[:9]
    tr, _ = study(rig, False, key, sample=(body, grips), side=side)
    planes = {}
    for prefix, s in SIDES:
        arm = tr[prefix+'Arm'] @ rig.data.bones[prefix+'Arm'].head_local
        # Use the forearm segment before the offset wrist joint rotates.
        elbow, wrist = (tr[prefix+'ForeArm'] @ rig.data.bones[prefix+n].head_local
                        for n in ('ForeArm', 'Hand'))
        axis = (wrist-elbow).normalized()
        planes[s] = grip_frame(axis, arm-elbow), axis.angle(elbow-arm)
    return body, grips, planes


def idle_sample(rig, ready, seconds):
    # Keep the same shoulder-relative arm plane across the swing boundary.
    body, grips, planes = ready
    sample = flow_weight(body, seconds), grips
    return study(rig, False, 'forward-idle', sample=sample, sweep=planes)


def flow_idle(rig, fps=30):
    ready = r6_key(rig, 'r6-return')
    for frame_index in range(2*fps):
        yield idle_sample(rig, ready, frame_index/fps)


# Prepared to through, in 60 Hz ticks. Hard charts often put the next
# same-hand hit 250 ms away. Reserve more of that gap on denser runs.
R6_CUT_TICKS = {'Easy': 20, 'Normal': 17, 'Hard': 15, 'Expert': 13, 'Expert+': 11}


def r6_motion(rig, difficulty='Easy', fps=30, side=1):
    # Use the approved 30 Hz curve as the clock. Align contact at 28/30 s
    # for comparison; pad both ends with idle rather than stretching recovery.
    cut = R6_CUT_TICKS[difficulty]
    keys = ('r6-return', *R6_STILLS)
    times = (0, 22, 26, 28, 32, 54)
    poses = [r6_key(rig, key, side) for key in keys]
    yield from flow_curve(rig, fps, cut, poses, times, (0,0,.65,1.4,0,0), paired=not side)


def flow_sequence(rig, fps=30):
    from flow_notes import pairs, DOUBLES
    singles = list(pairs())
    tiers = tuple(R6_CUT_TICKS)
    for i, tier in enumerate(tiers):
        for side in (1, -1, 0):
            yield from r6_motion(rig, tier, fps, side)
        for beats in singles[i::len(tiers)]:
            # The middle outward stroke already uses the full two-column arc.
            remaining = tuple(b for b in beats if b not in ((1,6,'right'),(-1,5,'left')))
            yield from note_motion(rig, remaining, tier, fps)
        for double in DOUBLES[2*i:2*i+2]:
            if double != ((1,6,'right'),(-1,5,'left')):
                yield from note_motion(rig, (double,), tier, fps)


def note_motion(rig, beats, difficulty, fps=30):
    from flow_notes import pose, double_pose
    ready = r6_key(rig, 'r6-return')
    cut = R6_CUT_TICKS[difficulty]
    poses = [ready]
    times = [0]
    speeds = [0]
    # Keep the second preparation connected to the first follow-through.
    for index, beat in enumerate(beats):
        contact = 28 + index*24*20/cut
        for offset in (-1,0,1):
            if isinstance(beat[0], tuple):
                body, grips = double_pose(beat, offset)
            else:
                body, grips = pose(beat, offset)
                body = tuple(v*beat[0] if j in (0,3,4,6) else v for j,v in enumerate(body))
            if 'female' not in rig.name:
                # Compensate the two fitted fist offsets as in the level cut.
                grips = (*grips[:2], (*grips[2], -18), (*grips[3], -13.644), *grips[4:])
            poses.append(arm_key(rig, 'note', body, grips))
            times.append(contact+5*offset)
            speeds.append(1.45 if offset == 0 else 0)
    poses.append(ready)
    times.append(times[-1]+22)
    speeds.append(0)
    yield from flow_curve(rig, fps, cut, poses, times, speeds, seconds_total=4 if len(beats)>1 else 2)


def flow_curve(rig, fps, cut, poses, times, speeds, paired=False, seconds_total=2):
    for frame_index in range(seconds_total*fps):
        t = 28 + (frame_index*30 - 28*fps)*20/(fps*cut)
        seconds = frame_index/fps
        if t < 0 or t >= times[-1]:
            yield idle_sample(rig, poses[0], seconds)
            continue
        i = next(j for j in range(len(times)-1) if t < times[j+1])
        u = (t-times[i])/(times[i+1]-times[i])
        # Ease into and out of the cut without stopping at contact.
        start_speed, end_speed = speeds[i:i+2]
        w = u*u*(3-2*u) + u*(1-u)*((1-u)*start_speed-u*end_speed)
        a, g, initial = poses[i]
        b, h, final = poses[i+1]
        def mix(x, y):
            return tuple(v+(z-v)*w for v,z in zip(x,y))
        grips = [mix(g[j],h[j]) for j in (0,1)]
        grips.extend(mix((*g[j],0)[:3], (*h[j],0)[:3]) for j in (2,3))
        grips.extend(mix(g[4:], h[4:]))
        planes = {}
        for s, (q, angle) in initial.items():
            r, target = final[s]
            # Thread the right tip above the left during preparation;
            # both arms arrive together before the cut starts.
            progress = w
            if paired and i == 0:
                progress = 1-(1-w)**2 if s > 0 else w*w*(2-w)
                j = 2 + int(s < 0)
                roll, bend, flex = grips[j]
                grips[j] = (roll + (60 if s > 0 else -45)*4*w*(1-w), bend, flex)
            planes[s] = q.slerp(r,progress), angle+(target-angle)*progress
        body = list(mix(a,b))
        if i == 0:
            # Load the core just before the arm finishes preparing.
            v = min(1, t/(times[1]-3))
            for j in (0,3,4):
                body[j] = a[j]+(b[j]-a[j])*v*v*(3-2*v)
        # Fade the ongoing idle out before preparation and back after through.
        fade = max(0, 1-min(t, times[-1]-t)/18)
        body = flow_weight(body, seconds, fade*fade*(3-2*fade))
        yield study(rig, False, 'r6-motion', sample=(body,grips), sweep=planes)


def study(rig, boxing, key, stance=1, sample=None, sweep=None, side=1):
    global shift
    bones = rig.data.bones
    rest = {b.name:b.head_local for b in bones}
    scale = rest['Neck'].z / 2.88
    if key == 'forward-idle' and sample is None:
        sample = forward_idle(rig)
    if key in R6_STILLS and sample is None:
        sample = r6_still(rig, key)
    body, grips = sample or (STUDIES[key], FLOW.get(key))
    x,y,dip,hip,yaw,pitch,tilt,pivot,*extra = body
    stagger = extra[0] if extra else 0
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
        lead_pivot = key in ('lead-load','lead-arc','lead-hook','lead-through','lead-body-hook')
        swivel = pivot if rear != lead_pivot else 0
        flat = Quaternion(Z,angle+s*swivel)
        foot = flat @ Quaternion(X,-.65*swivel)
        # Keep the ball of the foot still while the heel turns and lifts.
        anchor = V((s*(.48 if boxing else .61),-.46*s*stance if boxing else 0,0))*scale + Z*c.z
        ankle = anchor + base @ (toe-c) - foot @ (toe-c) - shift
        start = transforms['Hips'] @ a
        if key == ('rear-knee' if rear else 'lead-knee'):
            # Lift the knee pad, not the shoe. Fold the shin and point the toes.
            mid = start + V((s*.23,1,.48)).normalized()*(b-a).length
            end = mid + V((0,-.43,-1)).normalized()*(c-b).length
            foot = flat = Quaternion(X,-1.02)
            print(key,prefix,'knee height above hip',round((mid-start).z/scale,3),file=bp.log)
        else:
            mid,end = two_bone(a,b,c,start,ankle,flat @ Y + X*s*.12)
            print(key,prefix,'foot error',round((end-ankle).length,5),file=bp.log,flush=True)
        turn(prefix+'UpLeg',align(b-a,mid-start))
        turn(prefix+'Leg',align(c-b,end-mid))
        turn(prefix+'Foot',foot)
        turn(prefix+'ToeBase',flat)
        a,b,c = [rest[prefix+k] for k in ('Arm','ForeArm','Hand')]
        hooking = boxing and ((rear and key in ('arc','hook','through','rear-body-hook')) or
                              (not rear and lead_pivot and key != 'lead-load'))
        attacking = hooking or (boxing and rear and key in ('drive','cross','cross-body'))
        working = key.startswith('rear-' if rear else 'lead-')
        jab = not rear and key.startswith('jab')
        raised = attacking or jab
        drop = -.075 if raised else (.185 if boxing else .04)
        reach = .21
        if key.startswith('block-'):
            drop, reach = .24, .55
        turn(prefix+'Shoulder',Quaternion(Z,yaw+s*reach) @ Quaternion(Y,s*drop+stagger))
        start = transforms[prefix+'Shoulder'] @ a
        pole = V((s*.06,-.21,-1)) if boxing else V((s*.46,-.42,-1))
        if sweep is not None:
            plane, angle = sweep[s]
            mid = start + plane @ Quaternion(Z,-angle) @ X * (b-a).length
            end = mid + plane @ X * (c-b).length
            target = None
        elif side in (0, s) and key in R6_STILLS[:-1]:
            mid,end = level_sweep(rig, key, start, (b-a).length, (c-b).length, s, side == 0)
            target = None
        elif not boxing:
            target = V(grips[int(s<0)])*scale
            if len(grips) > 4:
                pole.x = s*grips[4+int(s<0)]
        elif hooking:
            # Keep the elbow behind the fist; bend the knees for body shots.
            hook_angle = s*{'arc':-.66,'hook':-.32,'through':.16}[key.split('-')[-1]]
            plane = Quaternion(Z,hook_angle) @ Quaternion(X,-.28 if 'body' in key else 0)
            mid = start + (plane @ Y)*(b-a).length
            end = mid - s*(plane @ X)*(c-b).length
            target = None
        elif attacking or jab:
            height = 2.68 if key.endswith('-body') else 3.03
            direction = (V((s*.13,1.85,height))*scale-start).normalized()
            reach = .81 if key in ('drive','jab-drive') else .985
            target = start + direction*reach*((b-a).length+(c-b).length)
        else:
            head = transforms['Head'] @ rest['Head']
            keep_guard = key in ('guard','load','squat') or key.startswith(('lead-','rear-','weave-'))
            forward = .48 if not rear and keep_guard else .26
            if key.endswith('-knee') and rear:
                forward = .37
            target = head + V((s*.365,forward,-.09))*scale
            if working and key.endswith('-dip'):
                target = head + V((s*.34,.39,-.42))*scale
            elif working and key.endswith('-upper'):
                target = head + V((s*.13,.48,-.05))*scale
                pole = V((s*.06,.15,-1))
            elif key.startswith('block-'):
                target = head + V((s*.137,.41 if rear else .46,-.17))*scale
                pole = V((-s*.18,.05,-1))
            if key=='return':
                # Ease the covering glove back toward guard before the last beat fraction.
                target.y += (.27 if rear else .15)*scale
        if target is not None:
            mid,end = two_bone(a,b,c,start,target,pole)
        upper,lower = align(b-a,mid-start),align(c-b,end-mid)
        axis = (end-mid).normalized()
        if boxing:
            roll = 2.75 if 'female' in rig.name else 2.52
            hand = Quaternion(axis,s*(roll-(.9 if attacking or jab else 0))) @ lower
            lower = Quaternion(axis,s*.85) @ lower
            twist = lower.slerp(hand,.52)
        else:
            lower,twist,hand = flow_grip(c-b,start,mid,end,s,grips[2+int(s<0)])
        for name,q in [('Arm',upper),('ArmTwist',upper),('Elbow',upper.slerp(lower,.5)),
                       ('ForeArm',lower),('ForeArmTwist',twist),('Wrist',hand),('Hand',hand)]:
            turn(prefix+name,q)
        if s>0 or hooking:
            print(key,prefix,'elbow',round(math.degrees((start-mid).angle(end-mid)),1),file=bp.log)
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
                mode = 'flow' if key in FLOW or key in R6_STILLS or key == 'forward-idle' else 'boxing'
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
