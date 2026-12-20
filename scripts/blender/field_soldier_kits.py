"""Class overlays for build_field_soldier.py -- --kits. Blender metres, forward +Y."""

def build_kits(select, box, cord, tube):
    dark, steel, brass, tape = "242829","909B99","C29B54","BBA67C"
    canvas, seam, rubber = "646749","383F32","171C1F"
    chest, belt = "chest", "pelvis"
    def pouch(x,y,z,w,h,color,bone=chest):
        sign = 1 if y>0 else -1
        box((x,y,z),(w,.066,h),color,bone,.011)
        box((x,y+sign*.032,z+h*.22),(w+.002,.018,h*.43),seam,bone,.006)
        box((x,y+sign*.044,z+.008),(.018,.008,.039),tape,bone)
        box((x,y+sign*.050,z),(.014,.007,.012),dark,bone)

    def medic_patch(y,z,size,bone):
        sign = 1 if y>0 else -1
        box((0,y,z),(size,.012,size),"E6DFBF",bone,.006)
        for w,h in [(.72,.23),(.23,.72)]:
            box((0,y+sign*(.008+w*.001),z),(size*w,.006,size*h),"247265",bone,.001)

    for role,accent in [("assault","B89661"),("medic","E6DFBF"),("support","887349"),
                        ("engineer","DF8731"),("recon","44574A")]:
        select("kit_"+role+"_helmet")
        # Rear identification panel and brow tabs leave the headset and face clear.
        box((0,-.139,1.695),(.088,.012,.037),accent,"head")
        for s in (-1,1):
            box((s*.052,.102,1.674),(.034,.016,.02),accent,"head",.003)
        select("kit_"+role+"_armor")
        if role=="assault":
            for s in (-1,1):
                pouch(s*.155,.134,1.172,.062,.14,canvas)
                box((s*.155,.138,1.25),(.049,.045,.045),dark,chest)
                box((s*.155,.138,1.271),(.052,.049,.01),steel,chest)
            for i in range(3):
                box((-.044+.044*i,-.179,1.342),(.024,.012,.046),accent,chest,.002,.32)
        elif role=="medic":
            medic_patch(.187,1.348,.078,chest)
            for s in (-1,1):
                pouch(s*.105,-.161,.96,.115,.115,"864F35",belt)
            select("kit_medic_pack")
            box((0,-.222,1.255),(.298,.17,.354),"566D5B",chest,.045)
            box((0,-.295,1.262),(.267,.057,.31),dark,chest,.024)
            box((0,-.317,1.284),(.258,.055,.233),"788367",chest,.025)
            medic_patch(-.351,1.287,.138,chest)
            for s in (-1,1):
                pouch(s*.153,-.241,1.228,.065,.201,canvas)
                box((s*.099,-.349,1.283),(.014,.012,.183),seam,chest)
                cord((s*.058,-.226,1.42),(s*.047,-.226,1.456),.009,dark,chest)
            cord((-.047,-.226,1.456),(.047,-.226,1.456),.009,dark,chest)
            tube((-.115,-.306,1.121),(.115,-.306,1.121),[(0,.035),(1,.035)],tape,chest)
            for x in (-.078,.078):
                box((x,-.309,1.121),(.021,.079,.077),seam,chest,.012)
        elif role=="support":
            for s in (-1,1):
                box((s*.247,.002,1.384),(.173,.218,.153),seam,"upper-arm-"+("left" if s<0 else "right"),.032,-s*.55)
                box((s*.178,.127,1.21),(.063,.074,.211),dark,chest,.015)
            box((0,.145,1.066),(.238,.056,.099),canvas,belt,.013)
            select("kit_support_pack")
            box((0,-.235,1.259),(.356,.177,.428),dark,chest,.022)
            for z in (1.163,1.36):
                box((0,-.291,z),(.384,.138,.176),"53583B",chest,.014)
                box((0,-.297,z+.066),(.395,.146,.039),canvas,chest,.006)
                box((0,-.365,z),(.114,.012,.042),accent,chest)
                for s in (-1,1):
                    box((s*.124,-.368,z),(.035,.016,.176),seam,chest)
                    box((s*.124,-.38,z+.012),(.047,.016,.043),steel,chest)
                    box((s*.124,-.39,z+.012),(.028,.009,.023),dark,chest)
            for i in range(11):
                z=1.414-i*.026
                x=.19+.032*(1-((i-5)/5)**2)
                cord((x,-.315,z),(x,-.225,z),.01,brass,chest)
                cord((x,-.267,z),(x,-.245,z),.012,dark,chest)
                cord((x,-.225,z),(x,-.205,z),.006,"995731",chest)
        elif role=="engineer":
            for s in (-1,1):
                pouch(s*.108,-.163,.95,.132,.157,"825536",belt)
                box((s*.11,-.205,.99),(.103,.012,.019),accent,belt)
            for x in (-.043,0,.043):
                cord((x,-.183,.875),(x,-.183,1.07),.011,steel,belt)
                cord((x,-.183,1.018),(x,-.183,1.111),.018,accent if x else rubber,belt)
            box((0,-.194,.953),(.142,.046,.09),seam,belt,.009)
            box((0,-.22,.96),(.118,.01,.021),accent,belt)
            for i in range(3):
                box((i*.036-.036,-.182,1.34),(.018,.013,.047),accent,chest,.002,.48)
        else:
            # Low-profile rangefinder pouch and rolled scarf.
            box((0,.112,1.259),(.292,.077,.263),accent,chest,.026)
            box((0,-.116,1.264),(.288,.072,.264),seam,chest,.024)
            for s in (-1,1):
                box((s*.122,.005,1.417),(.056,.221,.067),seam,chest,.013)
                box((s*.122,.113,1.361),(.052,.073,.131),canvas,chest,.009)
                pouch(s*.071,.148,1.189,.122,.109,seam)
                for z in (1.154,1.203):
                    box((s*.166,0,z),(.042,.207,.026),seam,chest)
            pouch(-.085,-.166,.971,.154,.093,accent,belt)
            for j in range(3):
                for s in (-1,1):
                    cord((0,-.117,1.412+j*.019),(s*.128,-.049,1.446+j*.013),.02,
                         accent if j!=1 else seam,chest,8)
            for x in (-.055,.055):
                box((x,-.155,1.337),(.085,.012,.015),canvas,chest,.002,.24)
