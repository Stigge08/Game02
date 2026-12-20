"""Bake in-place field soldier actions from the untouched Blender bind scene."""
from math import sin, cos, pi, tau, sqrt, radians
from pathlib import Path
import bpy
from mathutils import Quaternion, Vector

out = Path(__file__).resolve().parents[2] / "art/characters/field-soldier"
bpy.ops.wm.open_mainfile(filepath=str(out/"field-soldier.blend"))
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start = 0
rig = bpy.data.objects["FieldSoldier"]
anim = rig.animation_data_create()
bones = rig.pose.bones
rest = {b.name:b.bone.matrix_local.to_quaternion() for b in bones}
sides = [(-1,"-left"), (1,"-right")]

def x(a): return Quaternion((1,0,0), radians(a))
def y(a): return Quaternion((0,1,0), radians(a))
def z(a): return Quaternion((0,0,1), radians(a))
def smooth(t):
    t = min(1,max(0,t))
    return t*t*(3-2*t)

# Stride per stance in metres, contact fraction, clearance, compression, arm drive.
gaits = {
    "Walk": (.705,.50,.092,.063,21),
    "Backpedal": (.36,.62,.086,.084,17),
    "Strafe": (.23,.60,.083,.093,12),
    "Run": (.54,.39,.245,.112,42),
    "Sprint": (.61,.32,.334,.125,57),
    "CrouchWalk": (.34,.64,.084,.269,14)
}

def path(t,keys):
    for (a,start),(b,end) in zip(keys,keys[1:]):
        if t <= b:
            return Vector(start).lerp(Vector(end),smooth((t-a)/(b-a)))
    return Vector(keys[-1][1])

def rung(p):
    # One cycle advances two nominal 28 cm rungs. Cancel root travel during contact.
    p %= 1
    u = max(0,(p-.58)/.42)
    return .56*(.29-p+smooth(u)), sin(pi*u)**2

def arm_pose(suffix,origin,target,s):
    upper,lower = ["%s-arm%s"%(part,suffix) for part in ("upper","lower")]
    a,b = bones[upper].length,bones[lower].length
    ray = target-origin
    n = ray.normalized()
    d = min(a+b-.003,max(.10,ray.length))
    pole = Vector((s*.78,-.45,-1))
    along = (a*a-b*b+d*d)/(2*d)
    elbow = n*along+(pole-n*pole.dot(n)).normalized()*sqrt(a*a-along*along)
    def aim(name,v):
        bone = bones[name].bone
        # Start the forearm facing forward so overhead reaches avoid a 180° flip.
        base = x(78) if name==lower else Quaternion()
        return (base @ (bone.tail_local-bone.head_local)).rotation_difference(v) @ base
    return aim(upper,elbow),aim(lower,n*d-elbow)

def pose(t, gait=None, side=0, crouch=0, air=0, turn=0, pivot=0, idle=False, action=None):
    stride,contact,lift,drop,drive = gaits.get(gait,(0,.6,0,.048,0))
    if pivot:
        blend = smooth(t)
        stride,contact,lift,drop,drive = [v+(w-v)*blend for v,w in zip(gaits[gait],gaits["Strafe"])]
    phase = tau*(t-contact/2)
    walk = (1-smooth(t) if pivot else 1) if gait=="Walk" else 0
    if gait == "CrouchWalk": crouch = 1
    fast = gait in ("Run","Sprint")
    breath = sin(tau*t) if idle else 0
    shift = (.022 if fast else .036)*cos(phase) if gait else .017*breath
    shift += walk*(.028*cos(phase+.23)-shift)
    if turn: shift = .044*turn*sin(tau*t)
    if not gait: drop += .22*crouch
    if gait: drop -= (-.036 if fast else .018)*cos(2*phase)
    # Compress just after heel contact, then rise over the supporting leg.
    drop += walk*(.063-.027*cos(2*phase-.36)-drop)
    offset = Vector((shift,-.086*crouch,-drop+.005*breath))
    twist = (9 if fast else 5)*sin(phase) if gait else breath*2
    twist += walk*(9*sin(phase+.12)-twist)
    yaw = turn*90*smooth((t-.1)/.8)
    lean = 6+19*crouch+7*air+breath
    if fast: lean += 16 if gait=="Sprint" else 9
    if gait=="Backpedal": lean -= 5
    climb = action == "Climb"
    weight = 1
    if action == "Raise": weight = smooth(t)
    kick = smooth(t/.22)*(1-smooth((t-.22)/.78)) if action=="Fire" else 0
    reload = sin(pi*t)**2 if action=="Reload" else 0
    strike = path(t,[(0,(0,0)),(.28,(-18,-4)),(.49,(27,12)),(.63,(22,9)),(1,(0,0))]) if action=="Melee" else (0,0)
    if climb:
        shift = .038*cos(tau*(t-.29))
        offset = Vector((shift,-.04,-.23+.01*cos(2*tau*t)))
        twist = 6*sin(tau*t)
        lean = 12
    elif action:
        twist = weight*(-14+strike[0]+7*reload)
        lean += weight*(7-4*kick+strike[1])
        offset.z -= weight*(.026+.012*reload)
        offset.y += .035*strike[1]/12
    pivot_angle = side*90*smooth(t) if pivot else 0
    world = {"root":Quaternion()}
    def rotate(name,q):
        b = bones[name]
        parent = world[b.parent.name]
        world[name] = q
        b.rotation_mode = 'QUATERNION'
        local = rest[name].inverted() @ parent.inverted() @ q @ rest[name]
        local.make_compatible(b.rotation_quaternion)
        b.rotation_quaternion = local
        b.keyframe_insert("rotation_quaternion",group=name)

    pelvis = z(yaw-twist) @ y(-shift*75) @ x(-lean*.15)
    bones["pelvis"].location = rest["pelvis"].inverted() @ offset
    bones["pelvis"].keyframe_insert("location",group="pelvis")
    rotate("pelvis",pelvis)
    for name,w in [("spine01",.45),("spine02",.75),("chest",1)]:
        rotate(name,z(yaw+twist*(2*w-1)+turn*12*sin(pi*t)*w) @ x(-lean*w) @ y(shift*60*w))
    rotate("neck",z(yaw+turn*18*sin(pi*t)) @ x(-lean*.65))
    rotate("head",z(yaw+turn*25*sin(pi*t)+3*breath) @ x(-lean*.24))
    for s,suffix in sides:
        p = (t + (.5 if s<0 else 0))%1
        u = max(0,(p-contact)/(1-contact))
        # Smooth swing returns the boot to the constant-speed stance trajectory.
        travel = stride*(.5+(smooth(u)-p)/contact)
        arch = sin(pi*u)**2 if gait else 0
        if fast: travel -= .135*sin(tau*u)*sin(pi*u)
        if gait=="Backpedal": travel *= -1
        dx,dy = 0,travel
        if gait=="Strafe" or pivot:
            angle = pivot_angle if pivot else 90*side
            dx,dy = travel*sin(radians(angle)),travel*cos(radians(angle))
        pivot_time = min(1,max(0,(t-(0 if s==-turn else .5))*2))
        foot_yaw = turn*90*smooth(pivot_time)
        height = lift*arch + .084*sin(pi*pivot_time)**2*abs(turn)
        if fast: height += .052*sin(pi*u)**.98
        # Roll around the heel at touchdown and the ball of the foot at push-off.
        heel = smooth(1-p/.12)+smooth((p-.83)/.17)
        push = smooth((p-.34)/.17)*(1-smooth((p-.51)/.24))
        roll = walk*(10*heel-24*push)
        height += walk*(.013*heel+.059*push)
        dy += walk*(.038*push-.013*heel)
        dx -= walk*s*(.029+.014*arch)
        ankle = z(foot_yaw) @ Vector((.137*s+dx,dy+s*.14*air,.09+height+air*(.14-.065*s)))
        if climb:
            level,release = rung(p)
            ankle = Vector((.158*s,.175-.115*release,.09+level))
        # Solve the knee in the forward plane, preserving the bind lengths.
        thigh,shin = "upper-leg"+suffix,"lower-leg"+suffix
        hip = Vector((0,0,.84))+offset+pelvis @ Vector((s*.095,0,0))
        ray = ankle-hip
        n = ray.normalized()
        a,b = bones[thigh].length,bones[shin].length
        d = min(ray.length,a+b-.001)
        pole = z(.5*(foot_yaw+yaw)) @ Vector((.12*s,1,0))
        along = (a*a-b*b+d*d)/(2*d)
        knee = hip+n*along+(pole-n*pole.dot(n)).normalized()*sqrt(a*a-along*along)
        for name,vec in [(thigh,knee-hip),(shin,hip+n*d-knee)]:
            bind = bones[name].bone
            base = z((yaw+foot_yaw)*.5)
            rotate(name,(base @ (bind.tail_local-bind.head_local)).rotation_difference(vec) @ base)
        pitch = -(59 if fast else 20)*arch*(1.3-u)*(1-.55*walk)-air*(22-10*s)+roll
        rotate("foot"+suffix,z(foot_yaw) @ x(pitch))
        rotate("toe"+suffix,z(foot_yaw) @ x(pitch*.8+walk*push*13))
        swing = s*drive*sin(phase)*(1 if gait!="Backpedal" else -1)
        rotate("clavicle"+suffix,world["chest"] @ z(-s*3))
        swing += s*air*24
        shoulder = z(yaw) @ x(swing-7-10*crouch-18*air) @ y(s*(23-16*air))
        lag = walk*s*6*cos(phase)
        elbow = z(yaw) @ x(swing*.79-lag+(69 if fast else 19)+34*crouch+14*air) @ y(s*30)
        hand = elbow @ x(-9)
        if action:
            origin = Vector((0,0,.84))+offset
            for name in ("spine01","spine02","chest","clavicle"+suffix,"upper-arm"+suffix):
                bone = bones[name].bone
                origin += world[bone.parent.name] @ (bone.head_local-bone.parent.head_local)
            grip = (.092,.353,1.316) if s>0 else (.022,.584,1.385)
            target = Vector(grip)
            wrist = x(18 if s>0 else 81) @ y(s*32)
            if climb:
                level,release = rung(p+.5)
                target = Vector((s*.235,.284-.10*release,1.39+level))
                wrist = x(132) @ y(s*30)
            elif action=="Reload":
                if s<0:
                    target = path(t,[(0,grip),(.17,(.03,.39,1.24)),(.31,(-.10,.33,1.04)),
                        (.45,(-.18,.225,1.12)),(.61,(.02,.395,1.145)),(.68,(.02,.395,1.26)),
                        (.79,(.01,.36,1.37)),(.85,(.01,.27,1.36)),(1,grip)])
                    wrist = x(81+46*reload) @ y(-32)
                else: target += Vector((.068,-.024,-.115))*reload
            elif action=="SwitchWeapon":
                if s>0:
                    target = path(t,[(0,grip),(.3,(.19,.28,1.03)),(.48,(.25,.04,.82)),
                        (.67,(.224,.17,1.02)),(1,(.105,.58,1.39))])
                else:
                    target = path(t,[(0,grip),(.34,(-.12,.29,1.05)),(.66,(-.09,.32,1.25)),(1,(.041,.56,1.364))])
            elif action=="Melee":
                target = path(t,[(0,grip),(.28,(s*.186,.265,1.28)),
                    (.49,(.07+s*.135,.72,1.422)),(.63,(.07+s*.135,.643,1.38)),(1,grip)])
            else:
                target += Vector((0,-.045*kick,(.032 if s>0 else .072)*kick+.005*breath))
                wrist = x(9*kick) @ wrist
            upper,lower = arm_pose(suffix,origin,target,s)
            shoulder,elbow,hand = [start.slerp(end,weight) for start,end in
                                   [(shoulder,upper),(elbow,lower),(hand,wrist)]]
        rotate("upper-arm"+suffix,shoulder)
        rotate("lower-arm"+suffix,elbow)
        rotate("hand"+suffix,hand)
        for finger in ("index","middle","ring","little"):
            for i,angle in enumerate((28,40,24),1):
                name = finger+"0"+str(i)+suffix
                rotate(name,world[bones[name].parent.name] @ y(s*angle))

def bake(name,frames,sample):
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    anim.action = action
    for frame in range(frames+1):
        scene.frame_set(frame)
        sample(frame/frames)

bake("Idle",120,lambda t:pose(t,idle=True))
for gait,frames in [("Walk",30),("Backpedal",32),("Run",22),("Sprint",18),("CrouchWalk",36)]:
    bake(gait,frames,lambda t:pose(t,gait))
for side,label in [(-1,"Left"),(1,"Right")]:
    bake("Strafe"+label,30,lambda t:pose(t,"Strafe",side))
    bake("Turn"+label,24,lambda t:pose(t,turn=-side))
    bake("WalkTo"+label,30,lambda t:pose(t,"Walk",side,pivot=True))
bake("Crouch",90,lambda t:pose(t,crouch=1,idle=True))
bake("Lower",16,lambda t:pose(t,crouch=smooth(t)))
bake("Rise",19,lambda t:pose(t,crouch=1-smooth(t)))
bake("Jump",17,lambda t:pose(t,crouch=.64*sin(pi*min(1,t*1.7))**2,air=smooth((t-.45)/.55)))
bake("Fall",24,lambda t:pose(t,air=1+.09*sin(tau*t)))
bake("Land",21,lambda t:pose(t,air=1-smooth(t*4),crouch=.82*sin(pi*t**.68)**2))

for name,frames in [("Raise",12),("Aim",90),("Fire",9),("Reload",66),("SwitchWeapon",33),("Melee",24)]:
    bake(name,frames,lambda t:pose(t,action=name,idle=name=="Aim"))
bake("ClimbUp",42,lambda t:pose(t,action="Climb"))
bake("ClimbDown",48,lambda t:pose(1-t,action="Climb"))

anim.action = bpy.data.actions["Idle"]
scene.frame_end = 120
scene.frame_set(0)
bpy.ops.wm.save_as_mainfile(filepath=str(out/"field-soldier-motion.blend"),compress=True)
anim.action = None
for bone in bones: bone.matrix_basis.identity()
bpy.ops.object.select_all(action='DESELECT')
for obj in [rig,*rig.children]: obj.select_set(True)
tree = rig.children[0].active_material.node_tree
def shader(kind):
    return next(node for node in tree.nodes if node.type==kind)
tree.links.new(shader("BSDF_PRINCIPLED").outputs[0],shader("OUTPUT_MATERIAL").inputs[0])
bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=str(out/"field-soldier-motion.glb"),export_format='GLB',
    use_selection=True,export_def_bones=False,export_leaf_bone=False,export_yup=True,
    export_skins=True,export_animations=True,export_animation_mode="ACTIONS",
    export_frame_range=False,export_force_sampling=True,export_reset_pose_bones=True)
