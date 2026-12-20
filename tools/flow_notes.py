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


def pose(note,offset):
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
    return body, (target,support,angles,off) if side>0 else (support,target,off,angles)


if __name__ == '__main__':
    from pathlib import Path
    from importlib import import_module
    import sys
    sys.path.insert(0,str(Path.cwd()))
    poses = import_module('avatar-studies')
    bp = poses.bp
    out = Path('notes')
    out.mkdir(exist_ok=True)
    def stance(rig,boxing,key):
        transforms,delta = poses.study(rig,False,key,note[0],pose(note,offset))
        side = 'Right' if note[0]>0 else 'Left'
        joint = side+'Hand'
        hand = transforms[joint] @ rig.data.bones[joint].head_local + poses.shift
        scale = rig.data.bones['Neck'].head_local.z/2.88
        print(key,'hand',*(round(v/scale,4) for v in hand),file=bp.log,flush=True)
        return transforms,delta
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
            for pair_no,pair in enumerate(pairs()):
                for n,note in enumerate(pair):
                    for offset in (-1,0,1):
                        key = f'{style}-{pair_no:02}-{n}-{offset+1}'
                        transforms,delta = stance(rig,False,key)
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
                            if joint == ('Right' if note[0]>0 else 'Left')+'Hand':
                                grip = transforms[joint] @ rig.data.bones[joint].head_local + poses.shift
                                tip = max(points,key=lambda p:(p-grip).length_squared)
                                print(key,'tip',*tip,file=bp.log)
                        assert not trees[0].overlap(trees[1]),key
                        if '--check-only' not in sys.argv:
                            bp.render(str(out/key),layers,delta,512,('back',),False,6.1)
                            for obj in list(bp.bpy.context.scene.objects):
                                if obj.type in ('LIGHT','CAMERA'):
                                    bp.bpy.data.objects.remove(obj,do_unlink=True)
