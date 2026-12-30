from pu22 import *; from solid import *; from look import export
fo,so,to=front.outline(),left.outline(),top.outline()
F=clean(fo,-300,33,300,220);S_=clean(so,0,33,495,220);T_=clean(to,-300,0,300,495)
c=Case(F,S_,T_,(586,492))
LX,LY=0,125
B0=c.body
# bezel: the lower lip of the front dips to 27 at the middle; belly plate under the case
lip=cs(clean(fo,-222,24,222,40));c.add(along_z(lip,3,32)^plan(cs(T_),0,60))
belly=cs([(57,33),(71,25),(365,25),(372,24),(428,29),(432,33.5),(432,40),(57,40)])
c.add(side(belly,-219,239)^along_z(cs(clean(fo,-219,20,239,60)),0,492))
# side rail with the carrying edge (left of the front view)
rail=cs([(62,64),(62,42),(66,33),(77,20),(360,20),(366,33),(368,42),(368,64)])
c.add(side(rail,-293,-269.5)^along_z(cs([(-293,64),(-278.5,20),(-269.5,20),(-269.5,66),(-293,66)]),0,492))
# seams
c.groove(box(-300,63.7,-5,300,64.7,500));c.groove(box(-300,198.6,-5,300,199.4,40.6));c.groove(box(-300,64,40,300,199,40.9))
c.groove(box(-300,201.5,45,-250,202.3,452))
# lens cover on top
lid=cs([(-80.3,-5),(-76.5,118),(-74,123),(-66,127),(66,127),(74,123),(76.5,118),(80.3,-5)])
c.body=c.body-((plan(lid-lid.offset(-.9,M.JoinType.Miter),190,230))-c.inset(.9))
for x in (0,): c.cut('top',rect(-1,8,1,18,.9),.8);c.cut('top',rect(-1,475,1,485,.9),.8)
c.cut('top',rect(-23,457,23,467,2),1);c.cut('top',rect(-13,254,13,279,1),.8)
c.cut('top',rect(-219,458.6,-178.5,500),12) # cable gap over the mains inlet
for x in (124.3,140,156,172,188): c.cut('top',rect(x-1.3,-5,x+1.3,20,0),7)
# lens well
well=cs(rect(-112,43,112,205,42,8));c.sub(along_z(well,-5,62)^side(cs([(-5,30),(-5,212),(6,211),(62,205),(62,30)]),-120,120))
wl=cs(rect(-112,43,112,205,42,8))
flange=[(-80,92),(-58,92),(-40,80),(-38,57),(30,57),(42,64),(54,70),(66,88),(75,110),(76,132),(70,152),(60,170),(42,190),(-28,190),(-36,196),(-52,190),(-80,157)]
c.add(along_z(cs(flange)-cs(circle(0,LY,57)),30,63));c.add(along_z(cs([(-74,106),(-56,106),(-54,134),(-64,138),(-30,178),(-38,184),(-52,176),(-68,160),(-74,140)]),24,31))
c.add(along_z(cs([(38,167),(64,160),(66,168),(42,177)]),24,31))
for x in(-72.5,72.5): c.add(along_z(cs(rect(x-8,182,x+8,205,3)),6,62));c.add(along_z(cs(circle(x,189.5,4.4,16)),3.5,7))
for x in(-100,100): c.add(along_z(cs(rect(x-12.5,146,x+12.5,166)),14,62))
# front: cover panel, label window, vents
c.groove(box(-300,180.6,-5,-129,181.4,45));c.groove(box(-300,96.3,-5,-129,97.1,45));c.groove(box(-129.8,97,-5,-129,181,8))
c.cut('front',rect(-246,108,-165,142,4),1)
c.grille('front',-256,68,-129,94.5,4,3,bar=2.6,r=1)
for y0,x0,x1 in((46.5,-243,-129),(52,-249,-140),(57.7,-254,-158)): c.cut('front',[(x0+2,y0),(x1,y0),(x1-3,y0+2.8),(x0,y0+2.8)],4)
c.grille('front',121,68,215,181,12,3,bar=2.8,r=1)
# sides. left face (x-): exhaust, label, intake
c.grille('left',136,107,226,177,10,3,bar=2.2);c.cut('left',rect(236,119.5,357,185.5,1),.8)
c.grille('left',371,77,477,183,14,8,bar=2.6,rib=2,frame=2)
for x,y in((50.5,186),(50.5,73),(30,125),(207,73),(348.5,73)): c.cut('left',circle(x,y,3.8,16),1)
for i in range(4): c.grille('right',47.5+i*108,87,147.5+i*108,194,13,4,bar=2.6,rib=2.4)
for x,y in((50.5,73),(260,73)): c.cut('right',circle(x,y,3.8,16),1)
# back: recessed panel, connectors from the drawing, vents
c.cut('back',rect(-250,64.5,250,209,8),2)
c.sub(along_z(cs(rect(-200,38,-108,105,3)),462,500))                      # mains inlet bay
c.add(along_z(cs(rect(-172,54,-137,81,2))-cs(rect(-169,57,-140,78,2)),462,484));c.add(along_z(cs(rect(-169,57,-140,78,2)),462,474))
c.add(along_z(cs(rect(-198,40,-186,104)),462,478))
c.engrave('back',back,only=[(-168,72,122.5,210)],skip=[(-205,30,-105,107),(119,70,245,175)],step=1.3,most=5.2,amin=10)
c.grille('back',125.5,75,241,170,16,3,bar=2,frame=.0);c.cut('back',rect(120,179.5,207,208,2),.8+2)
c.grille('back',56.5,39,181.5,54.5,3,3,bar=2.4,d=4);c.cut('back',rect(200,33,217,58,3),9)
# underside
c.grille('bottom',115,72,179,208,22,2,bar=2.4,d=4);c.grille('bottom',115,224,179,360,22,2,bar=2.4,d=4)
c.grille('bottom',56.5,434,181.5,485,8,3,bar=2.2,d=4)
c.engrave('bottom',bottom,only=[(180,95,282,360),(-215,300,-55,500)],step=1,most=2,amin=12)
# feet
import math
def foot(x,z):
    g=[(x+(20 if i%2 else 18.9)*math.cos(math.pi*i/28),z+(20 if i%2 else 18.9)*math.sin(math.pi*i/28)) for i in range(56)]
    return plan(cs(g),4,27.5)+plan(cs(circle(x,z,18,28)),27,30)+plan(cs(circle(x,z,14,28)),0,4.5)+plan(cs(circle(x,z,9,16)),29,40)
for x,z in((-258.5,35.5),(258.5,35.5),(-245,400.5),(245,400.5)): c.add(foot(x,z))
if __name__=='__main__':
    m=c.body.simplify(.05);b=m.bounding_box();print([round(q,1) for q in b],m.num_tri(),m.status(),len(m.decompose()))
    # ELPLM15: from the drawing
    lens=lathe([(62,49),(8,49),(8,50),(0,50),(0,55),(-4,55),(-4,52.3),(-22.8,52.3),(-22.8,51.6),(-23.4,51.6),(-23.4,52.3),(-26,52.3),(-26,49.5),(-24,48),(-20,45.5),(-17,43.5)]+[(-17-4*(1-(r/43)**2),r) for r in(36,28,18,8)],0,LY)
    # front opening: concave cup with the glass at its base
    print('lens',[round(q,1) for q in lens.bounding_box()],lens.num_tri());from look import js;js([m,lens],'m_pu22.json',[0x8f939b,0x55585f])
