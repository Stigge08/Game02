"""Blender 5.3. Run from repository root with -b -t 4 -P scripts/blender/build_field_soldier.py."""
import bpy
import math
import sys
from math import sin, cos, pi, tau
from mathutils import Vector, Quaternion
from pathlib import Path
from collections import defaultdict

out = Path(__file__).resolve().parents[2] / "art/characters/field-soldier"
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
bpy.context.preferences.filepaths.save_version = 0

# metres, Blender forward +Y, up +Z. One shared bind space for all wearables.
arm = bpy.data.armatures.new("Field skeleton")
rig = bpy.data.objects.new("FieldSoldier", arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
rig.show_in_front = True
arm.display_type = 'STICK'
bpy.ops.object.mode_set(mode='EDIT')
def bone(name, a, b, parent=None):
    e = arm.edit_bones.new(name)
    e.head, e.tail = a, b
    if parent:
        e.parent = arm.edit_bones[parent]
        e.use_connect = (Vector(a)-e.parent.tail).length < .00001
    return name

bone("root",(0,0,0),(0,0,.15))
core = ["pelvis","spine01","spine02","chest","neck","head"]
levels = [.84,1,1.105,1.23,1.45,1.54,1.73]
for i, name in enumerate(core):
    bone(name,(0,0,levels[i]),(0,0,levels[i+1]),core[i-1] if i else 'root')

def socket(name, point, parent, axis=(0,0,.045)):
    key = bone("socket_"+name,point,Vector(point)+Vector(axis),parent)
    arm.edit_bones[key].align_roll(Vector((0,-1,0)))

socket("helmet",(0,0,1.61),"head")
socket("armor",(0,0,1.27),"chest")
socket("pack",(0,-.157,1.29),"chest")
socket("belt",(0,.13,1.0),"pelvis")
socket("sling",(.13,-.17,1.38),"chest")
sides = [(-1,'left'),(1,'right')]
arms, legs, fingers = {}, {}, {}
for s, side in sides:
    def pair(name): return name+'-'+side
    a = arms[s] = [(.201*s,0,1.412),(.363*s,-.022,1.166),(.496*s,.035,.94),(.54*s,.055,.864)]
    p = bone(pair("clavicle"),(.026*s,0,1.407),a[0],"chest")
    for i,n in enumerate(["upper-arm","lower-arm","hand"]):
        p = bone(pair(n),a[i],a[i+1],p)
    socket("weapon-"+side,(s*.506,.055,.869),p)
    for j,n in enumerate(["index","middle","ring","little","thumb"]):
        if j == 4:
            chain = [(s*.495,.06,.915),(s*.483,.087,.895),(s*.485,.105,.873),(s*.499,.111,.858)]
        else:
            y = .087-j*.021
            h = [.079,.085,.078,.064][j]
            chain = [(s*(.533+.002*j),y,.872),(s*.548,y,.872-h*.44),
                     (s*.545,y,.872-h*.78),(s*.531,y,.872-h)]
        parent = p
        for k in range(3):
            parent = bone(pair(n+'0'+str(k+1)),chain[k],chain[k+1],parent)
            fingers[parent] = chain[k:k+2]
    l = legs[s] = [(s*.095,0,.84),(s*.117,.022,.453),(s*.137,0,.09),(s*.137,.117,.037),(s*.137,.203,.033)]
    p = "pelvis"
    for i,n in enumerate(["upper-leg","lower-leg","foot","toe"]):
        p = bone(pair(n),l[i],l[i+1],p)
    socket("thigh-"+side,(s*.199,0,.694),pair("upper-leg"))
bpy.ops.object.mode_set(mode='OBJECT')
groups = {name:arm.collections.new(name) for name in ['Body','Fingers','Attachments']}
for b in arm.bones:
    group = 'Attachments' if b.name.startswith('socket_') else 'Fingers' if b.name in fingers else 'Body'
    groups[group].assign(b)
    if b.name.startswith("socket_") or b.name=="root":
        b.use_deform = False

# Each named section becomes one independently replaceable skinned mesh.
parts = defaultdict(lambda: [[],[],[],[]])
section = "Fatigues"
def blend(a,b,t):
    t = min(1,max(0,t))
    t = t*t*(3-2*t)
    return {k:v for k,v in [(a,1-t),(b,t)] if v>0}

def spine(v):
    for i,z in enumerate(levels[1:-1]):
        d = [.058,.075,.09,.04,.035][i]
        if v.z < z+d: return blend(core[i],core[i+1],(v.z-z+d)/(2*d))
    return 'head'

def emit(verts,faces,col,w):
    vs,fs,cs,ws = parts[section]
    offset = len(vs)
    for v in verts:
        v = Vector(v)
        vs.append(v)
        weights = w(v) if callable(w) else w
        ws.append({weights:1} if isinstance(weights,str) else weights)
    for i,f in enumerate(faces):
        fs.append(tuple(offset+x for x in f))
        cs.append(col if isinstance(col,str) else col[i])

def loopmesh(rings,col,w):
    n = len(rings[0])
    faces = [list(range(n-1,-1,-1))]
    colors = [col if isinstance(col,str) else col[0]]
    for i in range(len(rings)-1):
        for j in range(n):
            k = (j+1)%n
            faces.append((i*n+j,i*n+k,(i+1)*n+k,(i+1)*n+j))
            colors.append(col if isinstance(col,str) else col[i])
    faces.append(list(range((len(rings)-1)*n,len(rings)*n)))
    colors.append(colors[-1])
    emit(sum(rings,[]),faces,colors,w)

def power(t,p): return math.copysign(abs(t)**p,t)

def loft(rows,c,w,x=0,n=16,p=.8,fold=0):
    rings = []
    for i,row in enumerate(rows):
        z,rx,ry = row[:3]
        y = row[3] if len(row)>3 else 0
        cx = row[4] if len(row)>4 else x
        ring = []
        for j in range(n):
            t = j*tau/n
            twist = fold*sin(2*t+i*.82) if 0<i<len(rows)-1 else 0
            ring.append((cx+rx*power(cos(t),p),y+ry*power(sin(t),p),z+twist))
        rings.append(ring)
    loopmesh(rings,c,w)

def tube(a,b,rows,c,w,n=10):
    a,b = Vector(a),Vector(b)
    axis = (b-a).normalized()
    u = axis.cross(Vector((0,1,0)) if abs(axis.y)<.95 else Vector((1,0,0))).normalized()
    v = axis.cross(u)
    rings = []
    for row in rows:
        t,r = row[:2]
        d = row[2] if len(row)>2 else r
        rings.append([a.lerp(b,t)+u*r*cos(j*tau/n)+v*d*sin(j*tau/n) for j in range(n)])
    loopmesh(rings,c,w)

def cord(a,b,r,c,w,n=6):
    tube(a,b,[(0,r),(1,r)],c,w,n)

def box(center,size,c,w,bevel=.004,angle=0,tilt=0):
    x,y,z = [d*.5 for d in size]
    r = min(bevel,x*.7,y*.7,z*.7)
    q = Quaternion((0,1,0),angle) @ Quaternion((1,0,0),tilt)
    rings = []
    for h,k in [(-z,r*.6),(-z+r,0),(z-r,0),(z,r*.6)]:
        a,b = x-k,y-k
        rings.append([Vector(center)+q@Vector((i,j,h)) for i,j in
                      [(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r),(-a+r,-b),(a-r,-b)]])
    loopmesh(rings,c,w)

# Palette in sRGB. Dark rubber and seams, dusty ripstop, bleached canvas.
ink='202425'; black='14191C'; rubber='303538'; alloy='818885'; edge='b3ae92'
cloth='666E5A'; crease='485144'; light='838974'; field='505B51'; web='484C39'
plate='373E36'; trim='77775B'; sand='AA936C'; leather='584638'; rust='C86536'
skin='B57A58'; flush='9B614B'; warm='CB9068'; beard='49382F'; hair='2C2926'
loft([(.828,.124,.091),(.884,.172,.12),(.938,.171,.124),(.991,.158,.107),
      (1.014,.158,.108),(1.04,.159,.116),(1.055,.15,.106),(1.09,.162,.109),
      (1.16,.159,.102),(1.25,.182,.118),(1.33,.202,.125),(1.395,.218,.113),
      (1.43,.203,.099),(1.456,.154,.083),(1.479,.084,.073)],cloth,spine,n=20,fold=.006)
loft([(1.414,.076,.073),(1.5,.064,.066),(1.566,.071,.071)],skin,spine)
loft([(1.417,.102,.098),(1.46,.1,.092),(1.47,.094,.084),(1.488,.087,.082),(1.504,.09,.081)],
     [crease,web,field,crease], 'chest',fold=.005)
for s,side in sides:
    u,f,h = [n+'-'+side for n in ('upper-arm','lower-arm','hand')]
    a,b,d,e = map(Vector,arms[s])
    def arm_weight(v):
        if v.z > 1.33: return blend(u,'clavicle-'+side,(.228-abs(v.x))/.085)
        if v.z > 1.02: return blend(f,u,(v.z-1.11)/.114)
        return blend(h,f,(v.z-.913)/.052)
    tube(a,b,[(-.2,.032),(-.11,.064),(.04,.082,.09),(.24,.086,.084),(.59,.072,.076),
              (.63,.068),(.7,.075),(.83,.062),(.88,.07),(.97,.062),(1.045,.055)],cloth,arm_weight,14)
    tube(b,d,[(-.1,.053),(.03,.065),(.14,.059),(.21,.068),(.37,.065),(.61,.054),
              (.71,.056),(.76,.048),(.85,.055),(.92,.045),(1,.043)],cloth,arm_weight,14)
    tube(b,d,[(.88,.051),(.91,.052),(1,.043)],crease,f)
    tube(a,b,[(.26,.088),(.29,.089),(.36,.086),(.38,.083)], [crease,light,crease],u,14)
    box((s*.348,.003,1.296),(.032,.118,.128),field,u,.011,-s*.55)
    box((s*.361,.005,1.304),(.027,.087,.083),plate,u,.004,-s*.55)
    for y in [-.016,.016]:
        cord((s*.378,y,1.301),(s*.365,0,1.324),.004,sand,u)
    box((s*.37,-.068,1.159),(.084,.034,.1),field,arm_weight,.012,-s*.55)
    # Gloves with separate phalanges and a reinforced knuckle panel.
    section='Gloves'
    tube(d,e,[(-.08,.036,.039),(.38,.034,.047),(.87,.026,.045),(1.11,.017,.041)],rubber,h)
    box((s*.544,.048,.892),(.019,.076,.043),ink,h,.005,-s*.51)
    for name,(start,end) in fingers.items():
        if not name.endswith(side): continue
        r = .0128 if 'thumb' in name else .0108
        tube(start,end,[(-.16,r*.75),(0,r),(.78,r*.94),(1.1,r*.72)],ink if '02-' in name else rubber,name,8)
    if s<0:
        tube(b,d,[(.837,.056),(.927,.054)],ink,f)
        box((-.515,.03,.976),(.028,.046,.048),black,f,.007,.5)
        box((-.529,.031,.981),(.01,.033,.031),'587577',f,.003,.5)
    section='Fatigues'
    thigh,shin,foot,toe = [k+'-'+side for k in ('upper-leg','lower-leg','foot','toe')]
    def leg(v):
        if v.z>.68: return blend(thigh,'pelvis',(v.z-.794)/.143)
        return blend(shin,thigh,(v.z-.378)/.156)
    loft([(.18,.062,.07,0,s*.134),(.214,.073,.079,0,s*.133),(.226,.082,.08),
          (.243,.071,.071),(.269,.079,.081),(.296,.07,.073),(.343,.076,.085),
          (.382,.069,.077,.006),(.4,.072,.077,.01),(.43,.066,.071,.024),
          (.466,.075,.078,.024),(.493,.073,.076,.02),(.508,.083,.086,.02),
          (.52,.074,.08,.019),(.56,.085,.092,.017),(.67,.091,.102,.008),
          (.767,.095,.109,0,s*.099),(.838,.092,.107,0,s*.091),(.92,.078,.098,0,s*.085)],
         field,leg,x=.117*s,n=14,fold=.008)
    for z in [.352,.535]:
        loft([(z-.015,.079 if z<.4 else .085,.087 if z<.4 else .094,.008 if z<.4 else .015),
              (z+.015,.078 if z<.4 else .087,.087 if z<.4 else .095,.008 if z<.4 else .015)],web,leg,s*.117)
    box((s*.19,.003,.665),(.068,.162,.178),crease,thigh,.016)
    box((s*.221,.003,.667),(.025,.146,.159),cloth,thigh,.009)
    box((s*.227,.003,.726),(.027,.158,.051),light,thigh,.007)
    for y in [-.042,.042]: box((s*.242,y,.707),(.006,.019,.036),web,thigh)
    box((s*.124,.069,.66),(.116,.08,.161),field,thigh,.019,-s*.076)
    box((s*.124,.106,.717),(.116,.017,.041),cloth,thigh,.006)
    cord((s*.078,.114,.702),(s*.169,.114,.702),.0025,crease,thigh)
    box((s*.117,.093,.45),(.141,.051,.157),web,leg,.022)
    box((s*.117,.111,.451),(.116,.046,.128),rubber,leg,.021)
    for z in [.423,.449,.475]:
        box((s*.117,.136,z),(.078,.008,.01),ink,leg)
    section='Boots'
    def boot(v): return blend(foot,toe,(v.y-.098)/.059)
    x = s*.137
    loft([(0,.057,.137,.061),(.013,.065,.146,.061),(.033,.065,.146,.061),
          (.04,.063,.145,.061),(.048,.064,.142,.061)], [ink,black,leather,ink],boot,x,p=.56)
    loft([(.044,.062,.141,.061),(.068,.061,.14,.061),(.086,.059,.128,.052),
          (.119,.057,.092,.024),(.15,.059,.071,0),(.19,.064,.076),(.218,.063,.078)],
         [rubber,leather,leather,leather,rubber,ink],boot,x,p=.67)
    for j in range(5):
        z=.097+j*.019
        y=[.131,.111,.094,.08,.076][j]
        for k in [-1,1]:
            cord((x+k*.031,y,z),(x-k*.031,y-.01,z+.014),.0035,trim,foot)
        box((x,y-.012,z),(.091,.018,.02),ink,foot)
    for j in range(6):
        box((x,.124-j*.032,.012),(.136,.019,.022),ink,boot)
    section='Fatigues'

section="Harness"
loft([(.967,.173,.131),(.978,.179,.133),(1.016,.172,.127),(1.025,.165,.117)],
     [leather,ink,leather],'pelvis',p=.69)
box((0,.135,.994),(.079,.022,.046),alloy,'pelvis')
box((0,.147,.994),(.053,.01,.03),black,'pelvis')
for s,side in sides:
    box((s*.069,.134,.997),(.025,.015,.062),web,'pelvis')
    for j in range(2):
        box((s*.177,.041-j*.098,.971),(.067,.087,.119),web,'pelvis',.013)
        box((s*.197,.041-j*.098,1.008),(.043,.093,.043),trim,'pelvis',.007)
    box((s*.132,-.105,.99),(.103,.087,.112),leather,'pelvis',.014)
    box((s*.137,-.147,1.012),(.093,.027,.039),web,'pelvis')

section='PlateCarrier'
loft([(1.07,.154,.124),(1.11,.175,.136),(1.26,.196,.146),
      (1.355,.188,.139),(1.41,.148,.125),(1.435,.12,.112)],plate,'chest',p=.59)
for s,side in sides:
    for j in range(3):
        box((s*.182,0,1.133+j*.039),(.04,.186,.024),web,'chest')
    for a,b in [((s*.118,.12,1.381),(s*.126,.07,1.456)),
                ((s*.126,.07,1.456),(s*.128,-.06,1.455)),
                ((s*.128,-.06,1.455),(s*.122,-.126,1.348))]:
        tube(a,b,[(0,.034,.018),(1,.034,.018)],trim,'chest',8)
    box((s*.127,.13,1.393),(.068,.036,.051),ink,'chest',.006)
    box((s*.127,.149,1.393),(.043,.01,.027),web,'chest')
    box((s*.13,.156,1.393),(.027,.005,.006),alloy,'chest')
box((0,.135,1.283),(.291,.039,.249),web,'chest',.016)
box((0,.158,1.35),(.22,.012,.069),plate,'chest')
for i in range(-3,4):
    box((i*.038,.159,1.289),(.034,.009,.019),trim,'chest')
for i in range(-2,3):
    x=i*.059
    box((x,.163,1.186),(.056,.055,.161),ink,'chest',.006)
    box((x,.181,1.164),(.058,.058,.132),web if i%2 else trim,'chest',.008)
    box((x,.209,1.166),(.047,.006,.117),cloth if i%2 else web,'chest')
    for z in [1.13,1.171,1.209]:
        box((x,.215,z),(.054,.01,.014),trim,'chest')
    cord((x,.214,1.222),(x,.185,1.27),.004,ink,'chest')
    box((x,.198,1.243),(.021,.017,.026),leather,'chest')
for s in [-1,1]:
    box((s*.069,.166,1.347),(.058,.006,.033),rust if s==1 else trim,'chest')
for j in range(3):
    box((.048+j*.018,.17,1.347),(.006,.004,.032),sand,'chest',.001,.22)
# Field radio, cable, padded back plate and drag handle.
box((-.156,.133,1.304),(.059,.069,.134),rubber,'chest',.007)
for j in range(5):
    box((-.156,.169,1.31+j*.008),(.042,.006,.004),black,'chest')
cord((-.175,.124,1.35),(-.19,.103,1.538),.004,black,'chest')
box((0,-.139,1.252),(.287,.047,.294),web,'chest',.018)
for i in range(5):
    for j in range(-2,3):
        box((j*.049,-.166,1.139+i*.045),(.045,.012,.023),trim,'chest')
box((0,-.148,1.389),(.162,.047,.024),ink,'chest')
for s in [-1,1]: box((s*.071,-.149,1.37),(.027,.052,.044),trim,'chest')

# Facial planes: broad temples, recessed orbits, flared zygoma, angled jaw.
section='Face'
loft([(1.501,.027,.032,.048),(1.508,.046,.049,.036),(1.526,.064,.068,.018),
      (1.549,.068,.081,.008),(1.57,.072,.089,.001),(1.597,.079,.094,.001),
      (1.617,.078,.09,-.003),(1.631,.076,.096,-.003),(1.65,.079,.101,-.004),
      (1.689,.08,.099,-.005),(1.721,.063,.081,-.008),(1.742,.028,.044,-.008)],
     [beard,beard,flush,skin,skin,skin,flush,skin,skin,skin,skin],'head',n=24,p=.81)
def face(poly,c):
    # front-facing inset polygon
    if (Vector(poly[1])-Vector(poly[0])).cross(Vector(poly[2])-Vector(poly[0])).y<0:
        poly=poly[::-1]
    emit(poly,[tuple(range(len(poly)))],c,'head')
for s,side in sides:
    loft([(1.557,.007,.012),(1.57,.013,.017),(1.598,.016,.02),(1.619,.009,.014)],
         flush,'head',.079*s,n=10)
    # beard line and sideburns
    def patch(points,col):
        q = [(s*x,y,z) for x,y,z in points]
        if s<0: q.reverse()
        face(q,col)
    patch([(0,.089,1.51),(.04,.079,1.515),(.066,.053,1.534),(.076,.03,1.584),
           (.056,.068,1.56),(.035,.087,1.543),(0,.094,1.53)],beard)
    # Tapered orbital shadow, small almond lids, subdued sclera and dark iris.
    patch([(.012,.094,1.615),(.023,.096,1.627),(.049,.084,1.629),(.063,.07,1.615),
           (.048,.086,1.601),(.024,.094,1.602)],'905C45')
    patch([(.016,.099,1.609),(.024,.098,1.615),(.037,.095,1.616),
           (.051,.088,1.613),(.039,.095,1.604),(.025,.099,1.605)],'49332C')
    patch([(.019,.1,1.609),(.026,.0995,1.612),(.039,.0955,1.613),
           (.047,.091,1.611),(.038,.096,1.606),(.026,.1,1.607)],'B7A58A')
    patch([(.027,.101,1.613),(.036,.098,1.613),(.036,.098,1.608),
           (.033,.1,1.606),(.029,.101,1.607)],'29221C')
    patch([(.009,.099,1.624),(.019,.101,1.63),(.043,.095,1.634),
           (.058,.084,1.626),(.04,.097,1.628),(.016,.101,1.621)],beard)
    patch([(.023,.097,1.601),(.04,.094,1.6),(.053,.085,1.605),(.041,.094,1.597)],flush)
    patch([(.058,.078,1.59),(.043,.093,1.583),(.04,.092,1.578),(.06,.074,1.586)],'A46C50')
    patch([(.002,.098,1.552),(.011,.1,1.56),(.029,.092,1.552),(.04,.085,1.54)],beard)
    cord((s*.018,.1,1.563),(s*.034,.09,1.546),.0014,flush,'head')
    cord((s*.051,.089,1.603),(s*.06,.081,1.599),.0013,flush,'head')
loft([(1.561,.011,.013,.095),(1.568,.019,.018,.098),(1.577,.014,.021,.1),
      (1.6,.01,.013,.095),(1.628,.009,.008,.088)],[flush,warm,skin,skin],'head',n=10)
for s in [-1,1]:
    box((s*.01,.112,1.568),(.008,.004,.003),beard,'head',.001)
cord((-.029,.094,1.541),(0,.1,1.543),.002,hair,'head')
cord((0,.1,1.543),(.03,.094,1.54),.002,hair,'head')
box((0,.096,1.538),(.038,.007,.005),'995943','head')
cord((.036,.099,1.64),(.043,.097,1.62),.0011,'D29973','head')
loft([(1.655,.083,.103,-.006),(1.687,.084,.107,-.006),(1.724,.071,.091,-.008),
      (1.745,.042,.063,-.012),(1.751,.016,.024,-.012)],hair,'head',n=20)

# Chin stubble, whiskers and short-cropped temples.
for s in [-1,1]:
    for j in range(5):
        x=.008+j*.006
        cord((s*x,.089-j*.0011,1.517+j*.001),(s*(x+.002),.091-j*.0011,1.524+j*.001),.0008,'614534','head',4)
    cord((s*.072,.046,1.568),(s*.07,.047,1.662),.009,hair,'head')
section='PlateCarrier'
for i in [-2,-1,0,1,2]:
    for x in [-.021,.021]:
        cord((i*.059+x,.213,1.112),(i*.059+x,.213,1.226),.0012,trim,'chest',4)
for s in [-1,1]:
    # Binding around upper plate and a pair of steel shoulder keepers.
    cord((s*.105,.157,1.4),(s*.036,.157,1.4),.0025,trim,'chest')
    cord((s*.117,.143,1.414),(s*.126,.1,1.459),.004,plate,'chest')
    for j in range(3):
        cord((s*.161,.102,1.122+j*.04),(s*.19,.085,1.122+j*.04),.005,web,'chest')
box((0,.168,1.349),(.062,.009,.034),ink,'chest')
for i in [-1,0,1]:
    box((i*.014,.175,1.349),(.007,.006,.02),sand,'chest',.001,-.28)
section='Fatigues'
for s,side in sides:
    thigh,shin,foot=['{}-{}'.format(n,side) for n in ('upper-leg','lower-leg','foot')]
    for j in [-1,1]:
        for z in [.417,.449,.481]:
            box((s*.117+j*.042,.134,z),(.006,.006,.009),trim,
                lambda v: blend(shin,thigh,(v.z-.378)/.156),.001)
        cord((s*.124+j*.046,.109,.649),(s*.124+j*.046,.109,.696),.0016,crease,thigh)
    # Frayed fabric ridges and heel reinforcement.
    for j in range(3):
        z=.284+j*.025
        cord((s*.081,.068,z),(s*.145,.072,z-.012),.003,crease,shin,5)
    for j in range(2):
        z=.584+j*.024
        cord((s*.086,.109,z),(s*.154,.11,z+.016),.0025,crease,thigh,5)
    section='Boots'
    box((s*.137,-.07,.108),(.098,.02,.079),ink,foot,.008)
    section='Fatigues'
    for k in range(3):
        box((s*(.147+k*.006),.136,.473-k*.009),(.014,.002,.0016),trim,lambda v: blend(shin,thigh,(v.z-.378)/.156),.0005,-s*.55)
section='Harness'
box((.174,-.089,.877),(.092,.065,.158),plate,'pelvis',.011,-.11)
box((.211,-.086,.874),(.031,.076,.104),web,'pelvis',.006,-.11)
box((.231,-.083,.877),(.012,.041,.031),leather,'pelvis')
section='BallisticHelmet'
loft([(1.636,.094,.116,-.005),(1.651,.099,.119,-.004),(1.67,.099,.12,-.005),
      (1.711,.093,.111,-.009),(1.747,.071,.089,-.011),(1.765,.043,.056,-.011),
      (1.771,.014,.021,-.011)], [ink,web,cloth,cloth,cloth,light],'head',n=24)
loft([(1.648,.101,.121,-.004),(1.666,.101,.123,-.004)],crease,'head',n=24)
box((0,.112,1.681),(.066,.022,.069),rubber,'head',.008,tilt=.25)
box((0,.125,1.681),(.042,.015,.045),ink,'head',.005,tilt=.25)
box((0,.134,1.683),(.023,.007,.012),black,'head')
for s in [-1,1]:
    box((s*.092,-.005,1.665),(.027,.139,.032),rubber,'head',.006)
    for j in range(5): box((s*.107,.039-j*.022,1.668),(.009,.013,.018),trim,'head')
    box((s*.092,-.008,1.592),(.049,.079,.094),ink,'head',.016)
    box((s*.112,-.01,1.59),(.025,.065,.076),plate,'head',.011)
    box((s*.123,-.014,1.591),(.008,.028,.034),web,'head')
    for a,b in [((s*.079,.052,1.649),(s*.071,.058,1.543)),
                ((s*.071,.058,1.543),(s*.035,.066,1.495)),
                ((s*.035,.066,1.495),(0,.074,1.493))]:
        cord(a,b,.006,web,'head',8)
    box((s*.071,.063,1.551),(.017,.011,.021),ink,'head')
    box((s*.061,.065,1.71),(.024,.022,.009),web,'head')
cord((-.112,.016,1.56),(-.073,.117,1.531),.003,black,'head')
cord((-.073,.117,1.531),(-.043,.121,1.538),.003,black,'head')
box((-.038,.12,1.539),(.031,.017,.015),ink,'head')
box((0,-.116,1.695),(.112,.034,.058),plate,'head',.008,tilt=-.25)
box((0,-.136,1.695),(.039,.008,.01),rust,'head')

for s in [-1,1]:
    for j in range(3):
        x=s*(.038+j*.006)
        cord((x,.105-j*.004,1.659),(x+s*.003,.104-j*.004,1.653),.001,trim,'head',4)

kits = "--kits" in sys.argv
if kits:
    sys.dont_write_bytecode = True
    sys.path.insert(0,str(Path(__file__).parent))
    from field_soldier_kits import build_kits
    def select_section(name):
        global section
        section = name
    build_kits(select_section,box,cord,tube)

def linear(c): return tuple((int(c[j:j+2],16)/255)**2.2 for j in (0,2,4))+(1,)
mat = bpy.data.materials.new('Field palette')
mat.use_nodes=True
nodes,links=mat.node_tree.nodes,mat.node_tree.links
nodes.clear()
def node(t,x,y):
    a=nodes.new(t)
    a.location=(x,y)
    return a
vc=node('ShaderNodeVertexColor',-450,0)
vc.layer_name='Color'
output=node('ShaderNodeOutputMaterial',260,0)
base=node('ShaderNodeBsdfPrincipled',0,-290)
base.inputs['Roughness'].default_value=.82
links.new(vc.outputs['Color'],base.inputs['Base Color'])
toon=node('ShaderNodeBsdfToon',0,80)
toon.inputs['Size'].default_value=.6
toon.inputs['Smooth'].default_value=.11
links.new(vc.outputs['Color'],toon.inputs['Color'])
links.new(base.outputs[0],output.inputs[0])
meshes=[]
for name,(vs,fs,cs,ws) in parts.items():
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vs,[],fs)
    mesh.update()
    assert not mesh.validate(), name
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    meshes.append(obj)
    obj.parent=rig
    mesh.materials.append(mat)
    colors=mesh.color_attributes.new(name='Color',domain='CORNER',type='BYTE_COLOR')
    for poly,c in zip(mesh.polygons,cs):
        for i in poly.loop_indices: colors.data[i].color=linear(c)
    for i,weights in enumerate(ws):
        assert abs(sum(weights.values())-1)<1e-6
        for key,value in weights.items():
            assert key in arm.bones,key
            group=obj.vertex_groups.get(key) or obj.vertex_groups.new(name=key)
            group.add([i],value,'REPLACE')
    obj.modifiers.new('Skin','ARMATURE').object=rig
    print(name,len(vs),'verts',sum(len(p.vertices)-2 for p in mesh.polygons),'triangles')
    obj.select_set(not kits or name.startswith("kit_"))
bpy.ops.export_scene.gltf(filepath=str(out/('field-soldier-kits.glb' if kits else 'field-soldier.glb')),export_format='GLB',use_selection=True,
    export_animations=False,export_def_bones=False,export_yup=True,export_skins=True,export_leaf_bone=False)
links.new(toon.outputs[0],output.inputs[0])
# Review lights and camera are excluded from the runtime GLB.
scene.render.engine='CYCLES'
scene.cycles.samples=12
scene.cycles.max_bounces=2
scene.cycles.use_denoising=True
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new("Overcast")
scene.world.use_nodes=True
bg=scene.world.node_tree.nodes.get('Background')
bg.inputs['Color'].default_value=(.51,.64,.8,1)
bg.inputs['Strength'].default_value=.65
def sun(name,loc,energy,col):
    bpy.ops.object.light_add(type='SUN',location=loc)
    ob=bpy.context.object
    ob.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    ob.data.energy=energy
    ob.data.angle=.11
    ob.data.color=col
sun('Sun',(-3,4,5),3.6,(1,.89,.73))
sun('Edge',(2,-3,2),3.1,(.74,.87,1))
bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.001))
ground=bpy.context.object
ground.name='Review floor'
floor=bpy.data.materials.new('Slate')
floor.diffuse_color=(.2,.25,.28,1)
ground.data.materials.append(floor)
bpy.ops.object.camera_add()
cam=bpy.context.object
scene.camera=cam
cam.data.type='ORTHO'
def camera(pos,target,scale):
    cam.location=pos
    cam.rotation_euler=(Vector(target)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    cam.data.ortho_scale=scale
def render(file,w,h):
    scene.render.resolution_x=w
    scene.render.resolution_y=h
    scene.render.filepath=str(out/(file+'.png'))
    bpy.ops.render.render(write_still=True)
camera((1.6,5,1.86),(0,0,.9),1.96)
scene.render.resolution_x=960
scene.render.resolution_y=1280
for obj in [ground,cam]+[x for x in scene.objects if x.type=='LIGHT']:
    obj.hide_set(True)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        view=area.spaces.active
        view.shading.color_type='VERTEX'
        view.region_3d.view_distance=2.7
        view.region_3d.view_location=(0,0,.91)
        view.region_3d.view_rotation=cam.rotation_euler.to_quaternion()
        view.overlay.show_floor=False
        view.overlay.show_bones=False
        view.overlay.show_axis_x=view.overlay.show_axis_y=False
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
bpy.context.view_layer.objects.active=rig
if kits:
    def show_class(role):
        for obj in meshes:
            if obj.name=="PlateCarrier":
                obj.hide_render = role=="recon"
                obj.hide_set(obj.hide_render)
            if obj.name.startswith("kit_"):
                obj.hide_render = not obj.name.startswith("kit_"+role+"_")
                obj.hide_set(obj.hide_render)
    show_class("medic")
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'field-soldier-kits.blend'),compress=True)
    camera((2.3,-5,2.1),(0,0,1.22),1.25)
    for role in ["assault","medic","support","engineer","recon"]:
        show_class(role)
        render(role,480,576)
    sys.exit(0)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'field-soldier.blend'),compress=True)
render('front',720,960)
camera((-2.1,5,1.96),(0,.035,1.519),.605)
render('portrait',768,768)
# Transient articulation study. No animation or test pose in the delivered bind scene.
def turn(name,axis,degrees):
    pb=rig.pose.bones[name]
    basis=pb.bone.matrix_local.to_quaternion()
    pb.rotation_mode='QUATERNION'
    pb.rotation_quaternion=basis.inverted() @ Quaternion(axis,math.radians(degrees)) @ basis
X,Y,Z=(1,0,0),(0,1,0),(0,0,1)
turn('head',Z,13)
turn('chest',Z,-9)
turn('upper-arm-right',Y,18)
turn('lower-arm-right',X,83)
turn('upper-arm-left',Y,-19)
turn('lower-arm-left',X,28)
turn('upper-leg-left',X,29)
turn('lower-leg-left',X,-42)
turn('foot-left',X,13)
turn('upper-leg-right',X,-12)
turn('lower-leg-right',X,-11)
turn('foot-right',X,8)
for key in fingers:
    if key.endswith('right') and 'thumb' not in key: turn(key,Y,37)
bpy.context.view_layer.update()
camera((3.45,4.7,1.95),(0,0,.92),1.98)
render('pose',720,960)
camera((-2.5,-4,1.65),(0,0,.91),1.98)
render('back',720,960)
