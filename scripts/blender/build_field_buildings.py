"""Generate editable Blender sources. Use -- <slug> to build a single asset."""
import sys
import bpy
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from field_architecture import box, ladder, landing, mast, roof, save, shell, stair, start, strip, text_plate


def signal_hq():
    start()
    front = [(-5,-2.5,"window"),(-2.5,-.3,"door"),(-.3,2.35,"window"),(2.35,5,"window")]
    back = [(-5,-2.5,"solid"),(-2.5,-.3,"door"),(-.3,2.35,"window"),(2.35,5,"solid")]
    ends = [(-2.76,-.1,"window"),(-.1,2.76,"window")]
    shell(10,6,2,[front,[(-5,-2.5,"window"),(-2.5,-.3,"window"),*front[2:]]],
          [[back[0],(-2.5,-.3,"solid"),*back[2:]],back],[ends,ends])
    roof("office",-1.92,5.42,6.8,6,1.23)
    # Radio tower above a flat observation terrace.
    platform = box("watch-deck",(-3.48,0,6.095),(3.4,6.6,.19),"cement",kind="roof")
    for i, (x,y,w,d) in enumerate([(-3.48,3.21,3.4,.18),(-5.09,0,.18,6.24),
                                    (-1.87,0,.18,6.24),(-2.65,-3.21,1.74,.18)]):
        wall = box("parapet-"+str(i),(x,y,6.57),(w,d,.76),"stone")
        box("cap",(x,y,6.97),(w+.06,d+.06,.09),"chalk",wall)
    for x in (-5.04,-1.91):
        box("coping",(x,0,7.035),(.24,6.6,.083),"green",platform)
    mast(platform,-3.74,1.16,6.19)
    ladder(-4.15,-3.46,6.19)
    stair("rear-stairs",-.32,-3.79)
    landing(-1.45,2.26,3)
    for i,x in enumerate((-4.88,-2.54,-.27,2.35,4.87)):
        pier = box("buttress-"+str(i),(x,3.114,3),(.22,.228,6),"stone",kind="support")
        for j in range(10):
            strip(pier,(x,3.235,.3+.6*j),.22,.59,"cast")
        for h in (.32,2.88,5.86):
            box("collar",(x,3.145,h),(.31,.28,.16),"slate",pier)
    canopy = box("entry-hood",(-1.4,3.66,2.75),(2.65,1.46,.16),"slate",kind="roof")
    for i,x in enumerate((-2.52,-.28)):
        box(f"entry-post-{i}",(x,4.24,1.335),(.14,.14,2.67),"oak",kind="support")
        box("marker",(x,4.39,2.75),(.33,.04,.16),"hazard",canopy)
    sign = box("insignia",(-3.68,3.28,5.79),(2.08,.14,.67),"green",kind="support")
    text_plate(sign,"HQ  /  01",(-3.68,3.36,5.79),.39,"chalk")
    box("unit",(-3.68,3.36,5.48),(2.06,.025,.085),"TeamTrim",sign)
    for i in range(3):
        box("vent",(-2.39,1-i*.42,6.54),(.6,.4,.7),"zinc",platform)
        for j in range(4):
            box("grille",(-2.39,1.21-i*.42,6.34+.12*j),(.5,.04,.05),"slate",platform)
    for floor in range(2):
        counter = box(f"operations-{floor}",(1.6,.16,.48+3*floor),(3.1,.86,.96),"oak")
        for i in range(6):
            box("desk-top",(.31+i*.516,.16,.986+floor*3),(.515,.94,.06),"grain",counter)
        box("chart",(1.27,.14,1.022+floor*3),(1.05,.72,.01),"chalk",counter)
        box("radio",(2.69,.13,1.18+floor*3),(.52,.38,.35),"green",counter)
        for i in range(4):
            box("speaker",(2.6,.328,1.09+.05*i+floor*3),(.24,.02,.018),"slate",counter)
        for x in (-2.4,2.4):
            box("ceiling-light",(x,0,2.74+3*floor),(1.3,.24,.064),"light",
                bpy.data.objects["deck-"+str(floor)])
    save("signal-hq")


def relay_outpost():
    start()
    front = [(-3,-.98,"window"),(-.98,.98,"door"),(.98,3,"window")]
    end = [(-1.96,1.96,"window")]
    shell(6,4.4,1,[front],[[(-3,-.8,"solid"),(-.8,3,"window")]],[end],shutter="slate")
    deck = box("lookout",(0,0,3.10),(6.6,5,.2),"stone",kind="roof")
    for i,(x,y,w,d) in enumerate([(0,2.4,6.6,.2),(1,-2.4,4.6,.2),(-2.95,-2.4,.7,.2),
                                   (-3.2,0,.2,4.6),(3.2,0,.2,4.6)]):
        rim = box(f"rim-{i}",(x,y,3.64),(w,d,.88),"cement")
        box("lip",(x,y,4.098),(w+.034,d+.034,.052),"slate",rim)
    for i,x in enumerate((-.4,2.85)):
        for j,y in enumerate((-1.54,1.77)):
            box(f"post-{i}-{j}",(x,y,4.41),(.13,.13,2.42),"green",kind="support")
    shade = box("canopy",(1.225,.115,5.72),(3.85,3.96,.2),"green",kind="roof")
    for j in range(13):
        box("seam",(-.56+.3*j,.115,5.83),(.046,3.96,.052),"zinc",shade)
    mast(deck,-2.46,1.42,3.2)
    ladder(-1.95,-2.66,3.2)
    badge = box("station",(0,2.53,3.59),(1.4,.08,.54),"slate")
    text_plate(badge,"OP  02",(0,2.58,3.59),.34,"hazard")
    box("unit",(0,2.58,3.34),(1.39,.025,.075),"TeamTrim",badge)
    save("relay-outpost")


def porch(width, depth, count, finish):
    canopy = box("porch-roof",(0,depth/2+.86,2.71),(width,1.96,.18),finish,kind="roof")
    for i in range(count):
        x = (width-.54)*(i/(count-1)-.5)
        post = box(f"porch-post-{i}",(x,depth/2+1.6,1.31),(.16,.18,2.62),"oak",kind="support")
        box("shoe",(x,depth/2+1.6,.22),(.26,.26,.44),"stone",post)
        for sign in (-1,1):
            box("brace",(x+sign*.23,depth/2+1.6,2.4),(.66,.11,.11),"fir",post,tilt=sign*.77)
    for i in range(round(width*2)):
        box("rafter",((i+.5)*.5-width/2,depth/2+.85,2.616),(.094,2.04,.084),"dark",canopy)


def chimney(x,y,h):
    stack = box("chimney",(x,y,h+.87),(.7,.74,1.74),"red",kind="support")
    for sign in (-1,1):
        for j in range(4):
            strip(stack,(x,y+sign*.377,h+.22+.43*j),.7,.43,"brick")
    box("chimney-cap",(x,y,h+1.78),(.88,.9,.13),"stone",stack)
    for sign in (-1,1):
        box("flue",(x+sign*.17,y,h+1.98),(.22,.26,.34),"oxide",stack)


def orchard_farmhouse():
    start()
    front = [(-4.5,-1.35,"window"),(-1.35,1.35,"door"),(1.35,4.5,"window")]
    end = [(-2.76,.2,"window"),(.2,2.76,"solid")]
    shell(9,6,1,[front],[front],[end],shutter="oxide")
    roof("barn",-4.92,4.92,6.8,3,2.15)
    porch(9,6,4,"oak")
    chimney(-3.28,-1.48,3)
    for i,x in enumerate((-4.39,-1.38,1.38,4.39)):
        box(f"timber-{i}",(x,3.061,1.38),(.14,.125,2.76),"dark",kind="support")
    for s in (-1,1):
        beam = bpy.data.objects["barn-west-gable-"+str(s+1)+"-5"]
        for j in range(-4,5):
            h = 2.11-abs(j)*.41
            box("king-post",(j*.86,3.026*s,3+h/2),(.11,.14,h),"oak",beam)
    for i in range(3):
        box(f"hay-{i}",(-3.58+i*1.21,-1.98,.41),(1.18,.88,.82),"fir")
    save("orchard-farmhouse")


def garrison_barracks():
    start()
    front = [(-6,-3.6,"window"),(-3.6,-1.2,"window"),(-1.2,1.2,"door"),(1.2,3.6,"window"),(3.6,6,"window")]
    rear = [(-6,-3.6,"solid"),*front[1:]]
    ends = [(-2.26,0,"window"),(0,2.26,"window")]
    shell(12,5,1,[front],[rear],[ends],shutter="green")
    porch(12,5,6,"green")
    top = box("service-deck",(0,0,3.09),(12.48,5.6,.18),"stone",kind="roof")
    for i in range(3):
        vent = box(f"extractor-{i}",(-2.6+i*3,0,3.53),(1.25,1.08,.7),"slate")
        for j in range(5):
            box("vent",(-2.6+i*3,.56,3.32+.1*j),(1.07,.08,.048),"zinc",vent)
        box("cap",(-2.6+i*3,0,3.92),(1.37,1.15,.095),"green",vent)
    for sign in (-1,1):
        box("roof-edge",(sign*6.13,0,3.21),(.13,5.6,.13),"chalk",top)
        for i in range(3):
            x = sign*(1.9+1.54*i)
            bunk = box(f"bunk-{sign+1}-{i}",(x,-1.17,.23),(.93,1.95,.46),"oak")
            box("canvas",(x,-1.17,.5),(.92,1.92,.1),"green",bunk)
            box("pillow",(x,-1.87,.59),(.74,.37,.11),"chalk",bunk)
            box("fold",(x,-.57,.571),(.92,.56,.05),"slate",bunk)
    ladder(-4.78,-2.96,3.18)
    badge = box("barrack-number",(0,4.33,2.75),(2.14,.074,.42),"slate")
    text_plate(badge,"B   /   04",(0,4.38,2.75),.31,"chalk")
    save("garrison-barracks")


def courtyard_house():
    start()
    front = [(-4,-1.42,"window"),(-1.42,.84,"door"),(.84,4,"window")]
    ends = [(-2.56,0,"window"),(0,2.56,"window")]
    upper = [front[0],(-1.42,.84,"window"),front[2]]
    rear = [(-4,-1.94,"door"),(-1.94,1.12,"window"),(1.12,4,"solid")]
    shell(8,5.6,2,[front,upper],[upper,rear],[ends,ends],upper="oak",shutter="green")
    roof("house",-4.42,4.42,6.4,6,1.69)
    chimney(3.03,-1,6)
    landing(-2.94,2.02,2.8)
    stair("gallery-stair",-1.93,-3.59)
    for sign in (-1,1):
        for i,x in enumerate((-3.9,-1.42,.84,3.9)):
            stud = box(f"stud-{sign+1}-{i}",(x,sign*2.88,4.49),(.158,.16,2.86),"dark",kind="support")
            box("corbel",(x,sign*2.98,3.04),(.24,.41,.26),"fir",stud)
    hood = box("door-awning",(-.29,3.2,2.63),(2.36,1.01,.16),"green",kind="roof")
    for x in (-1.24,.66):
        box("bracket",(x,3.1,2.42),(.1,.62,.27),"dark",hood)
    save("courtyard-house")


if __name__ == "__main__":
    builders = [signal_hq, relay_outpost, orchard_farmhouse, garrison_barracks, courtyard_house]
    selected = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    for build in builders:
        if not selected or build.__name__.replace("_","-") in selected:
            build()
