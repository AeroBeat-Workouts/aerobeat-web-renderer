"""Static Flow note studies. Blender in the fitted assembly workspace."""
from math import sqrt

# Gameplay 097c69a, flow-collider-collision.js: targetCenterForPlacement,
# authoredDirectionCone and matchesAuthoredDirection. A dot has no direction.
D = 1/sqrt(2)
CUT = {'up':(0,1),'down':(0,-1),'left':(-1,0),'right':(1,0),
       'up-left':(-D,D),'up-right':(D,D),'down-left':(-D,-D),'down-right':(D,-D)}


def pairs():
    for first,second in [('up','down'),('right','left'),('up-right','down-left'),('up-left','down-right')]:
        for side in (1,-1):
            col = 2 if side == 1 else 1
            for row in (0,1,2):
                yield (side,row*4+col,first),(side,(2-row)*4+col,second)
    for row in (0,1,2):
        yield (1,row*4+2,None),(-1,row*4+1,None)


def outward(idle,offset,side):
    # Chest-level preparation, inner note, then the next column out.
    # Side zero drives both arms on the same beat.
    long_reach = idle[1][0][1] > .6
    prep = (.25,.70,5,80,0) if long_reach else (.25,.57,3,70,0)
    x,y,pole,roll,bend = (prep,(.43,1.14,-.2,85,-22),(1.29,1.14,-.7,85,-35))[offset+1]
    grips = list(idle[1])
    for i,s in enumerate((1,-1)):
        if side in (0,s):
            grips[i] = (s*x,y,2.61)
            grips[i+2] = (roll,bend)
            grips[i+4] = pole
    return (0,0,.22,0,0,-.1,0,0),tuple(grips)


def pose(note,offset,idle=None):
    side,cell,direction = note
    # Athlete-right is +X, up is +Z. Map the grid onto the fitted reach.
    # Dots use a short outward stroke, not a required direction.
    dx,dz = CUT[direction] if direction else (side*.72,-.42)
    x = (cell%4-1.5)*.86 + .42*offset*dx
    z = 2.39 + (1-cell//4)*.56 + .42*offset*dz
    height = (z-2.39)/.98
    low = max(0,-height)
    across = side*dx*offset
    turn = -.66*across-.36*height
    shift = -.185*turn
    dip = .25+.28*low-.095*max(0,height)
    body = (shift,.055-.15*low,dip,.37*turn,.64*turn,-.13-.55*low,-.15*turn,.25*max(0,turn))
    target = (x-side*shift,1.14-.10*abs(offset)-.12*abs(height),z+dip)
    support = (-side*(.73+.16*max(0,turn)),.45,2.28-.17*low)
    vertical_roll = 18*max(0,height-.2) if dx == 0 else 0
    angles = (39+29*across-17*low+vertical_roll,-22-6*low)
    off = (53,-16)
    pole = .46
    if direction and dx and not dz:
        # Bring the elbow in as the forearm rolls. Keep the tip outside the
        # hand even on the return cut; reversing the grip would cross blades.
        pole = -.16-.28*height-(.09-.12*height)*across
        angles = (80-8*low,-22)
    elif direction and dx and cell < 4:
        angles = (82 if side*dx*dz > 0 else -18,-22)
        if side*dx*dz > 0:
            pole -= .16*across
    if idle:
        if note in ((1,6,'right'),(-1,5,'left')):
            return outward(idle,offset,side)
        grips = list(idle[1])
        i = int(side<0)
        grips[i],grips[i+2],grips[i+4] = target,angles,pole
        if direction is None and cell >= 8 and offset == -1:
            # Leave space for the low dot wind-up beside the opposite hilt.
            grips[1-i] = (-side*.62,*grips[1-i][1:])
        return body,tuple(grips)
    return body, ((target,support,angles,off,pole,.46) if side>0 else
                  (support,target,off,angles,.46,pole))


# Each beat contains two simultaneous notes, right then left.
DOUBLES = (
    ((1,2,'up'),(-1,1,'up')), ((1,10,'down'),(-1,9,'down')),
    ((1,6,'right'),(-1,5,'left')), ((1,6,'left'),(-1,5,'right')),
    ((1,2,'right'),(-1,1,'right')), ((1,10,'left'),(-1,9,'left')),
    ((1,2,'up-right'),(-1,1,'up-left')), ((1,10,'down-left'),(-1,9,'down-right')),
    ((1,2,'up-right'),(-1,9,'down-left')), ((1,10,'down'),(-1,1,'up')),
)


def double_pose(notes,offset):
    # Adjacent horizontal lanes leave only .02 between hands at full travel.
    if CUT[notes[0][2]][0]:
        offset *= .36 if notes[0][2] in ('left','right') else .51
    r,(right,_,roll_r,_,pole_r,_) = pose(notes[0],offset)
    l,(_,left,_,roll_l,_,pole_l) = pose(notes[1],offset)
    if notes[0][2] in ('left','right'):
        pole_r = -.16-.28*(right[2]-r[2]-2.39)/.98-.18*offset*CUT[notes[0][2]][0]
        pole_l = -.16-.28*(left[2]-l[2]-2.39)/.98+.18*offset*CUT[notes[1][2]][0]
    if notes[0][2] == 'up-right':
        pole_r = .46-.29*offset
        if notes[1][2] == 'up-left':
            pole_l = pole_r
    if notes[0][2] == 'down' and notes[1][2] == 'up':
        roll_l = (roll_l[0]+18*offset,roll_l[1])
    # A low inward finish otherwise sends both tips through the midline.
    if notes[0][2] == 'down-left' and notes[1][2] == 'down-right':
        roll_r = roll_l = (55-20*offset,-25)
    # Share the legs and pitch, compensating each wrist for its own dip.
    y,dip,pitch = ((r[i]+l[i])/2 for i in (1,2,5))
    return (0,y,dip,0,0,pitch,0,0), ((right[0]+r[0],right[1],right[2]-r[2]+dip),
                                      (left[0]-l[0],left[1],left[2]-l[2]+dip),
                                      roll_r,roll_l,pole_r,pole_l)


if __name__ == '__main__':
    from pathlib import Path
    from importlib import import_module
    import sys
    sys.path.insert(0,str(Path.cwd()))
    poses = import_module('avatar-studies')
    bp = poses.bp
    doubles = '--doubles' in sys.argv
    horizontal = '--horizontal' in sys.argv
    out = Path('horizontal' if horizontal else 'doubles' if doubles else 'singles')
    out.mkdir(exist_ok=True)
    from mathutils import Matrix
    from mathutils.bvhtree import BVHTree
    bp.stance = poses.study
    with open(out/'checks.log','w') as bp.log:
        for style in ('male','female'):
            # Fit once in ready, then move the same fitted hand and rigid prop.
            layers,_ = bp.load(style,'flow','ready')
            rig = layers['meshy-001'].find_armature()
            ready,_ = poses.study(rig,False,'ready')
            gear = {}
            roots = {}
            for name,obj in layers.items():
                if 'saber' in name:
                    joint = name.split('-')[0].title()+'Hand'
                    gear[joint] = obj,ready[joint].inverted() @ obj.matrix_world
                else:
                    while obj.parent:
                        obj = obj.parent
                    roots[obj] = obj.location.copy()
            scale = rig.data.bones['Neck'].head_local.z/2.88
            idle = poses.forward_idle(rig)
            beats = ((1,-1,0),) if horizontal else (DOUBLES,) if doubles else pairs()
            for pair_no,pair in enumerate(beats):
                for n,beat in enumerate(pair):
                    side = (beat or 1) if horizontal else 1 if doubles else beat[0]
                    for offset in (-1,0,1,-2) if not doubles else (-1,0,1):
                        key = f'{style}-{pair_no:02}-{n}-{offset+1}'
                        if offset == -2:
                            if n or pair_no:
                                continue
                            key,sample = style+'-idle',idle
                        elif horizontal:
                            sample = outward(idle,offset,beat)
                        else:
                            sample = double_pose(beat,offset) if doubles else pose(beat,offset,idle)
                        transforms,delta = poses.study(rig,False,key,side,sample)
                        for obj in layers.values():
                            arm = obj.find_armature()
                            if arm:
                                for bone in arm.pose.bones:
                                    bone.rotation_quaternion = delta[bone.name]
                        for root,origin in roots.items():
                            root.location = origin + poses.shift
                        for joint,(obj,bind) in gear.items():
                            obj.matrix_world = Matrix.Translation(poses.shift) @ transforms[joint] @ bind
                        bp.bpy.context.view_layer.update()
                        trees = []
                        for joint,(obj,_) in gear.items():
                            points = bp.vertices(obj)
                            trees.append(BVHTree.FromPolygons(points,[p.vertices[:] for p in obj.data.polygons]))
                            if doubles or joint == ('RightHand' if side>0 else 'LeftHand'):
                                label = f'{key}-{joint}' if doubles else key
                                grip = transforms[joint] @ rig.data.bones[joint].head_local + poses.shift
                                tip = max(points,key=lambda p:(p-grip).length_squared)
                                print(label,'hand',*(round(v/scale,4) for v in grip),file=bp.log)
                                print(label,'tip',*tip,file=bp.log)
                        assert not trees[0].overlap(trees[1]),key
                        if '--check-only' not in sys.argv:
                            views = ('back','front','side','quarter')
                            bp.render(str(out/key),layers,delta,512,views,False,6.1)
                            for obj in list(bp.bpy.context.scene.objects):
                                if obj.type in ('LIGHT','CAMERA'):
                                    bp.bpy.data.objects.remove(obj,do_unlink=True)
