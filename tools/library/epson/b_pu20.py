# 545 x 164 x 436 case: EB-PU2010 family (spec page 115) and, with old=True, EB-L1075U family (page 9). y above the feet, case 25..189
from solid import *; import math,pu20,views
def foot(x,z,r=20):
    g=[(x+(r if i%2 else r-1)*math.cos(math.pi*i/28),z+(r if i%2 else r-1)*math.sin(math.pi*i/28)) for i in range(56)]
    return plan(cs(g),3.5,10)+plan(cs(circle(x,z,r-3,28)),0,4)+plan(cs(circle(x,z,14,28)),9.5,42)
def build(old=False):
    fo,so,to=pu20.front.outline(),pu20.sL.outline(),pu20.top.outline()
    back=views.l107()['back'] if old else pu20.back
    F=clean(fo,-300,25,300,200);S_=clean(so,0,25,436,200);T_=clean(to,-300,0,300,436)
    c=Case(F,S_,T_,(545,436));LX,LY=0,90.78
    # belly, front lip
    c.add(side(cs([(19,40),(19,12.3),(200,11.5),(343,11.5),(347,15),(380,15),(380,40)]),-228,240)^plan(cs(T_),0,60))
    c.add(along_z(cs([(-86,30),(-76,8),(-60,5),(60,5),(76,8),(86,30)]),38,150))
    # seams: top cover line, lower line, side skirts
    c.groove(box(-300,165,8,300,165.8,428.5));c.groove(box(-300,45.4,-5,300,46.2,62));c.groove(box(-300,20,428,300,200,428.8))
    # lens cover on top
    lid=cs([(-76,-5),(-72,76),(-68,86),(-55,92.5),(55,92.5),(68,86),(72,76),(76,-5)])
    c.body=c.body-((plan(lid-lid.offset(-.9,M.JoinType.Miter),160,205))-c.inset(.9))
    c.cut('top',rect(-22.5,399.5,22.5,408.5,2),1);c.cut('top',rect(-13,246.5,13,271.5,1),.8);c.cut('top',rect(248,223,256.5,231,2),.8)
    c.cut('top',rect(-214,404,-170,450,2),9)
    for x in(124,140,156,172.5,188.7): c.cut('top',rect(x-2,-5,x+2,17,0),5)
    for x in(124,140,156,172.5,188.7): c.cut('front',rect(x-2,158,x+2,174,0),5)
    # lens well: rounded opening through the front, funnel sides
    well=lambda o:cs(rect(-87.5-o,14.7-o,87.5+o,163+o,26,8))
    c.sub(along_z(well(0),-5,40));c.sub(Manifold.batch_hull([along_z(well(4),-6,-5),along_z(well(0),6,6.1)]))
    c.add(along_z(cs(rect(-88,14,88,164,4)),39,46))
    flange=[(-79,59),(-49,59),(-40,48),(-38,24),(28,24),(38,31),(48,31),(58,41),(70,60),(76.5,82),(76.5,102),(68,130),(58,143),(44,151),(-18,148),(-37,162),(-53,154),(-79,122)]
    c.add(along_z(cs(flange)-cs(circle(0,LY,57)),20,41))
    c.add(along_z(cs([(-73,72),(-55,72),(-55,96),(-63,101),(-29,141),(-38,150),(-49,146),(-66,128),(-73,112)]),14,21))
    c.add(along_z(cs([(39,132),(66,125),(58,137),(42,142)]),14,21))
    # release lever housing beside the lens (sticks out of the front in the drawing)
    c.add(along_z(cs([(44,33),(48,31),(58,41),(70,60),(74.5,82),(74.5,102),(68,125),(60,134),(60,110),(62,91),(58,70),(50,52),(40,40)]),-7 if old else -21,22))
    # vents and sensors, front
    c.grille('front',-223,50.5,-99,157,12,1,bar=3,r=1,d=6);
    for x in(-186,-152): c.add(along_z(cs(rect(x-.9,50.5,x+.9,157)),4,20)^c.inset(3))
    for y0,x0 in((39,-221),(34,-218),(28.5,-215)): 
        for a,b in((x0,-187),(-185,-152.5),(-150.5,-117)): c.cut('front',rect(a,y0,b,y0+2.8,1),4)
    c.cut('front',rect(-111,51,-99.5,62.5,1),1);c.cut('front',rect(99.5,51,111,62.5,1),1)
    # sides (seen from the front: left = x-)
    c.grille('left',75,51,417,157,12,1,bar=3,r=1,d=6);c.grille('left',75,42.5,142,46.5,1,1,r=1,d=5)
    for z in(105,143,384): c.add(side(cs(rect(z-1.1,51,z+1.1,157)),-272.5,-255)^c.inset(3))
    door=cs(rect(62,40,408.5,161.5,3));c.body=c.body-((side(door-door.offset(-.9,M.JoinType.Miter),200,300))-c.inset(.9))
    c.grille('right',74,55,387,131,9,6,bar=3,rib=2.2,r=.8,d=6);c.cut('right',rect(223,173.5,231.5,176.5,1.4),1.2)
    # back: connectors, keypad, label, mains
    c.engrave('back',back,only=[(-147,38,108,182)],skip=[(37,38,40.5,146)],step=1.2,most=5,amin=10)
    c.cut('back',rect(121,77,241,142,1),.8)
    c.cut('back',rect(166,49,194,68.5,3),3);c.cut('back',rect(168.5,51,191.5,66.5,3),12);c.add(along_z(cs(rect(171,54,189,63.5,2)),424,433))
    c.cut('back',[(-188,20),(-187,62),(-172,62),(-170,20)],7)
    # underside: rails, label
    c.sub(plan(cs(rect(-225,108,-145.5,201,4)),0,12.4))
    for z in(92,177,259): c.sub(plan(cs(rect(-250,z,-241,z+(82 if z<250 else 75))),0,20))
    for z in(135,178,260): c.sub(plan(cs(rect(243,z,250,z+(41 if z<170 else 80 if z<200 else 61))),0,20))
    for x,z in((-125,394),(125,394),(-90,104),(90,104)): c.add(plan(cs(circle(x,z,12.5,24))-cs(circle(x,z,5,16)),3.2,20))
    for x in(-247,247):
        c.add(foot(x,60));c.add(Manifold.batch_hull([plan(cs(circle(x,60,14.5,28)),12.5,13),plan(cs(circle(x*.985,58,12,28)),40,41)])^plan(cs(T_),0,60))
    fx,fz=(229,370) if old else (215,394)
    for x in(-fx,fx): c.add(plan(cs(circle(x,fz,14.7,28)),2,10)+plan(cs(circle(x,fz,9,20)),0,3)+plan(cs(circle(x,fz,13,28)),9.5,30))
    return c.body
LY=90.78
def lens(): # ELPLM15 of the drawing: 53 mm out of the front
    return lathe([(41,46),(0,46),(0,50),(-2,50),(-2,55.5),(-14,55.5),(-14,55),(-32.7,55),(-32.7,52.3),(-54.7,52.3),(-54.7,46.5),(-52,45),(-47,43.5),(-42,43)]+[(-42-3.5*(1-(r/43)**2),r) for r in(36,28,18,8)],0,LY)
