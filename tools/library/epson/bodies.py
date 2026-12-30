# the other cases: EB-L1755/L1505, EB-L30000, EB-QL3000, EB-L890 families. x as seen from the front, y above the feet, z from the case front back
from solid import *; import math,views
def hatch(poly,slope,pitch,w):
    """slots inside a polygon; slope = x shift per unit of height (None: the slots lie, given as rise per unit of x)"""
    p=np.array(poly,float);x0,y0=p.min(0);x1,y1=p.max(0);dx=slope*(y1-y0);o=[]
    x=x0-abs(dx)-pitch
    while x<x1+abs(dx)+pitch: o.append([(x,y0),(x+w,y0),(x+w+dx,y1),(x+dx,y1)]);x+=pitch
    return multi(o)^(cs(p) if cs(p).area()>0 else cs(p[::-1]))
def foot(x,z,r,y0,y1,top,neck):
    g=[(x+(r if i%2 else r-1)*math.cos(math.pi*i/28),z+(r if i%2 else r-1)*math.sin(math.pi*i/28)) for i in range(56)]
    return plan(cs(g),y0,y1)+plan(cs(circle(x,z,r*.7,24)),y0-3,y0+1)+plan(cs(circle(x,z,neck,24)),y1-.5,top)
def bay(c,x,y0,y1,r,LY,depth,sc=1,hole=57):
    """lens bay with Epson's quarter-turn holder: opening |x| wide, plate at `depth`"""
    c.sub(along_z(cs(rect(-x,y0,x,y1,r,8)),-60,depth))
    P=lambda q:cs([(a*sc,LY+(b-90.8)*sc) for a,b in q])
    c.add((along_z(P([(-79,59),(-49,59),(-40,48),(-38,24),(28,24),(38,31),(48,31),(58,41),(70,60),(76.5,82),(76.5,102),(68,130),(58,143),(44,151),(-18,148),(-37,162),(-53,154),(-79,122)])-cs(circle(0,LY,hole)),depth-20,depth+1))^along_z(cs(rect(-x-1,y0-1,x+1,y1+1)),-99,99))
    c.add(along_z(P([(-73,72),(-59,72),(-59,96),(-63,101),(-29,141),(-38,150),(-49,146),(-66,128),(-73,112)]),depth-26,depth-19)+along_z(P([(42,132),(66,125),(58,137),(45,142)]),depth-26,depth-19))
    c.add(box(-3,y0-1,depth-20,3,y0+8,depth+1))
def lid(c,p,y0,y1): p=cs(p);c.body=c.body-((plan(p-p.offset(-.9,M.JoinType.Miter),y0,y1))-c.inset(.9))
def screws(c,face,ps,r=3.8):
    for x,y in ps: c.cut(face,circle(x,y,r,16),1)

def ports(c,d,rs,cs_):
    for x0,y0,x1,y1 in rs: c.cut('back',rect(x0,y0,x1,y1,1.5,3),d+1);c.cut('back',rect(x0+2,y0+2.5,x1-2,y1-2.5,1,3),d+5)
    for x,y,r in cs_: c.cut('back',circle(x,y,r,20),d+1);c.cut('back',multi([circle(x,y,r-1.4,20),circle(x,y,r*.35,12)]),d+5)

def l15():
    v=views.l15();B=34.5
    c=Case(clean(v['front'].outline(),-300,B,300,225),clean(v['left'].outline(),0,B,492,225),clean(v['top'].outline(),-300,0,300,492),(586,492))
    fo=cs(clean(v['front'].outline(),-300,20,300,225))
    c.add(along_z(fo^cs(rect(-105,20,108,60)),2,38));c.add(box(-120,30,95,120,38,350))
    c.groove(box(-300,90.6,50,300,91.4,452));c.groove(box(-300,34,49,300,230,49.8));c.groove(box(-300,34,452,300,230,452.8))
    lid(c,[(-78,-5),(-78,136),(-74,145),(-64,149),(64,149),(74,145),(78,136),(78,-5)],195,235)
    c.cut('top',rect(-24,430,24,443,6),1);c.cut('top',rect(-13,232,13,258,1),.8);c.cut('top',rect(-215,453,-172,500,2),9)
    for z in(99.5,116,132,148,164.5): c.cut('top',rect(272,z-2.3,300,z+2.3,1),5)
    # front: dark frame, lens opening with a raised bezel, four windows with upright slats
    ring=cs(rect(-95,24,98,209,32,8))-cs(rect(-88,31,91,203,28,8));c.body=c.body-((along_z(ring,-5,60))-c.inset(1.2))
    bay(c,79,45,194,14,121.4,52)
    for x0,x1 in((-262,-106),(110,262)):
        for y0,y1 in((149,205),(77,145)):
            c.cut('front',rect(x0+4,y0,x1-4,y1,16),2.5);w=cs(rect(x0+13,y0+7,x1-9,y1-6,10));c.cut('front',w,16)
            for i in range(1,12): c.add((along_z(cs(rect(x0+13+i*11.6-.9,y0+6,x0+13+i*11.6+.9,y1-5)),0,200)^(c.inset(4.5)-c.inset(17.5))))
    c.cut('front',rect(140,38,216,65,8),2)
    # sides
    c.grille('left',78,97,208,155,7,1,bar=2.8,r=2.4,d=6);c.cut('left',rect(228,97,343,155,1),.8);screws(c,'left',[(63.5,188),(63.5,100),(219,100),(397,100)],4.5)
    d=cs([(58,78),(63,73),(405,73),(405,216),(198,216),(198,197),(65,197),(58,190)]);c.body=c.body-(side(d-d.offset(-.9,M.JoinType.Miter),200,300)-c.inset(.9))
    c.grille('right',77,81,377,187,10,6,bar=5.4,rib=2,r=1,d=6);c.cut('right',rect(388,123,404,152,1),4);c.cut('right',multi([circle(294+4*i+(j%2)*2,42+3.5*j,1.4,8) for i in range(16) for j in range(8)]),2)
    c.cut('right',rect(324,206,331,212,1),1)
    # back: two meshed exhausts, connector plate, keypad, mains
    for x0,x1 in((-277,-155),(160,277)): 
        c.cut('back',rect(x0,72,x1,205,14),2.5);c.grille('back',x0+7,77,x1-6,200,6,7,bar=2.4,rib=2.4,r=.6,d=12)
    c.cut('back',rect(-150,85,80,207,4),1.6)
    ports(c,1.6,[(-71,187,-42,205),(-37,188,5,203),(14,183,34,202),(44,184,64,202),(-107,170,-92,184),(-134,113,-103,128),(-64,113,-32,128),(-20,113,9,128),(-104,93,-93,104)],[(x,148,8) for x in(-97,-78,-60,-42,-25)]+[(-129,141,7),(-82,120,7),(-59,99,7),(-16,99,7),(21,110,7),(23,125,4.5)])
    c.engrave('back',v['back'],only=[(84,95,152,197)],step=1.2,most=3,amin=10)
    c.sub(along_z(cs(rect(-82,42,-13,82,2)),474,500));c.add(along_z(cs(rect(-66,48,-31,79,2))-cs(rect(-62,52,-35,75,3)),473,484)+along_z(cs(rect(-62,52,-35,75,3)),473,477))
    c.cut('back',[(213,30),(216,62),(231,62),(236,30)],8)
    for x in(-251,250):
        for z in(57,390): c.add(foot(x,z,20,11,17,40,16))
    for x,z in((-124,398),(126,398),(-90,108),(93,108)): c.add(plan(cs(circle(x,z,14,24))-cs(circle(x,z,5,16)),26,40))
    return c.body,121.4,(B,219.5)

tap=lambda x0,x1,y0,y1,z,r:along_z(cs(rect(x0,y0,x1,y1,r,8)),z,z+.01)
def l30_hood():
    h=Manifold.batch_hull([tap(-138,138,76.5,369.5,12,24),tap(-138,138,76.5,369.5,-2,24),tap(-131,131,85,358,-57,26),tap(-127,127,89,354,-65,24)])
    h=h-Manifold.batch_hull([tap(-117,117,101,332,-66,18),tap(-110,110,106,326,13,16)])
    for s in(-1,1): h=h+box(min(s*137,s*147),192,-12,max(s*137,s*147),241,5)
    return h
def l30():
    B,H=71.5,370.5
    fr=[(-395,79),(-388,B),(388,B),(395,79),(395,H-13),(382,H),(-382,H),(-395,H-13)]
    c=Case(fr,[(0,B+18),(27,B),(692,B),(710,B+5),(710,H-6),(692,H),(27,H),(0,H-16)],[(-395,28),(-364,0),(364,0),(395,28),(395,694),(383,710),(-383,710),(-395,694)],(790,710))
    # lens opening (the hood around the straight lenses is l30_hood: the ELPLX03 is fitted without it)
    c.sub(Manifold.batch_hull([tap(-114,114,97,336,-3,16),tap(-106,106,112,321,30,16)]));c.sub(lathe([(-10,87),(75,87)],0,216.5))
    for s in(-1,1): c.add(along_z(cs(circle(s*158,178.5,8.5,20)),-5,2));c.groove(box(s*172-.4,60,-5,s*172+.4,400,30))
    c.groove(box(s*0-172,360,167,172,380,167.8));c.groove(box(-172.4,360,-5,-171.6,380,167));c.groove(box(171.6,360,-5,172.4,380,167))
    c.add(along_z(cs(circle(-190,217.5,9.5,20)),-4,2))
    c.cut('front',rect(-333,97,-176,335,5),1.2);c.grille('front',-323,109,-202,332,19,1,bar=7.8,r=1.9,d=8)
    c.cut('front',rect(269,237,346,264,13),1);c.cut('front',rect(252,117,288,125,2),1);c.cut('front',rect(315,109,347,141),1)
    screws(c,'front',[(-374,331),(-374,109),(376,331),(376,109)],6);screws(c,'front',[(-346,327),(347,327)],9)
    for i in range(5): c.cut('front',rect(-385,222+i*16,-365,231+i*16,1),4)
    V=views.D['l30']()
    c.engrave('left',V['left'],only=[(48,71.5+42,186,71.5+110),(215,170,650,342)],step=1.4,most=5,amin=14)
    c.cut('left',rect(88,90,156,109,1),.8);c.cut('left',rect(280,115,315,165,3),.8);c.cut('left',rect(320,115,418,165,3),.8);c.cut('left',rect(423,135,523,165,3),.8);c.cut('left',rect(528,107,645,165,1),.8)
    c.cut('right',rect(72,104,392,338,3),1.4);c.grille('right',137,111,379,329,16,1,bar=8,r=2.8,d=7);c.grille('right',410,111,529,329,16,1,bar=8,r=2.8,d=7);c.cut('right',circle(97,226,13,28),2)
    for f in('left','right'): screws(c,f,[(z,y) for z in(66,264,475,671) for y in(90,352)],6)
    # back: fifteen deep slats over the fans
    c.grille('back',-383,104,383,331,17,1,bar=2.6,r=.5,d=14);screws(c,'back',[(x,y) for x in(-339,-203,-14,182,338) for y in(86,349)],6);c.cut('back',rect(-383,252,-268,283,2),1.5)
    c.groove(box(-400,95,690,400,95.8,720));c.groove(box(-400,352,690,400,352.8,720))
    # grips over the corners, feet
    for s in(-1,1):
        for z in(142,612):
            o=lambda r:cs([(s*395,z+r*1.02),(s*350,z+r*1.02)]+[(s*(350-r*.98*math.sin(a)),z+r*1.02*math.cos(a)) for a in np.linspace(0,math.pi,14)[1:-1]]+[(s*350,z-r*1.02),(s*395,z-r*1.02)][:2][::1]) if s<0 else cs([(s*395,z-r*1.02)]+[(s*395,z+r*1.02),(s*350,z+r*1.02)]+[(s*(350-r*.98*math.sin(a)),z+r*1.02*math.cos(a)) for a in np.linspace(0,math.pi,14)[1:-1]]+[(s*350,z-r*1.02)])
            q=o(42);q=q if q.area()>0 else cs(q.to_polygons()[0][::-1])
            c.add(Manifold.batch_hull([plan(q,340,340.1),plan(q,H,H+.1),plan(q^cs(rect(-383,0,383,710)),H+8,H+8.1)]));i=o(27);c.sub(plan(i^cs(rect(-380,0,380,710)),H-6,H+20))
        for z in(137,612):
            x=s*370;c.add(plan(cs(circle(x,z,25,40)),5,54)+plan(cs(circle(x,z,23,40)),0,6)+plan(cs(circle(x,z,20,32)),53,80))
            c.sub(plan(cs(circle(x,z,26,40))-cs(circle(x,z,24.3,40)),12.4,13.4))
    c.cut('top',rect(-24,600,24,615,7),1);c.cut('top',rect(-25,255,25,305,1),.8);screws(c,'top',[(0,395),(-275,395),(275,395),(0,192),(-275,192),(275,192),(-178,550),(-178,285)],9)
    screws(c,'top',[(-323,692),(323,692),(-377,366),(377,366),(-377,59),(377,59)],12)
    c.cut('bottom',rect(-24,300,24,347),.8);
    for s in(-1,1): c.grille('bottom',s*371-6,140,s*371+6,560,1,3,r=1,rib=3,d=4)
    c.grille('bottom',-290,12,290,26,3,2,bar=2.5,d=4,r=1)
    return c.body,216.5,(B,H)

class Hull(Case):
    """a convex case given by its corner points"""
    def __init__(s,pts,size): s.pts=np.array(pts,float);s.W,s.D=size;s.lo,s.hi=s.pts.min(0),s.pts.max(0);s.shape=s.body=s.inset(0)
    def inset(s,d): c=(s.lo+s.hi)/2;h=(s.hi-s.lo)/2;return Manifold.hull_points((c+(s.pts-c)*(1-d/h)).tolist())
def ql3():
    LY=92.3;oc=[(184,0),(284,95),(284,473),(184,568)];p=[]
    for s in(-1,1):
        p+=[(s*x,y,z) for x,z in oc for y in(168,174)]+[(s*184,192,95),(s*184,192,473),(s*234,24,48),(s*234,30,520),(s*133,11,0),(s*284,30,140),(s*284,30,432),(s*137,11,473),(s*133,30,568)]
    c=Hull(p,(568,568))
    c.groove(box(-300,167.6,-5,300,168.6,600),1.2)
    # lens front: eight-cornered plate and bay
    o=[(-102,38),(-78,12),(78,12),(102,38),(102,144),(78,167),(-78,167),(-102,144)];q=cs(o);c.body=c.body-(along_z(q-q.offset(-.9,M.JoinType.Miter),-5,30)-c.inset(.9))
    w=[(-83,34),(-68,19),(68,19),(83,34),(83,148),(68,164),(-68,164),(-83,148)];c.sub(along_z(cs(w),-5,45))
    bay(c,20,60,120,2,LY,45) if 0 else None
    P=lambda a:cs([(x,y+1.5) for x,y in a])
    c.add((along_z(P([(-79,59),(-49,59),(-40,48),(-38,24),(28,24),(38,31),(48,31),(58,41),(70,60),(76.5,82),(76.5,102),(68,130),(58,143),(44,155),(-18,155),(-37,162),(-53,154),(-79,122)])-cs(circle(0,LY,57)),25,46)))
    c.add(along_z(P([(-73,72),(-59,72),(-59,96),(-63,101),(-29,141),(-38,150),(-49,146),(-66,128),(-73,112)]),18,26)+along_z(P([(42,132),(66,125),(58,137),(45,142)]),18,26));c.add(along_z(P([(48,31),(58,41),(70,60),(74.5,82),(74.5,102),(68,125),(60,134),(60,110),(62,91),(58,70),(50,52)]),-6,26))
    # vents of slanted slots
    c.cut('front',hatch([(-171,154),(-117,154),(-117,42),(-136,42)],-.31,7.4,4.6),7)
    t=hatch([(60,-223),(154,-184),(42,-222),(42,-148)][:0] or [(-184,154),(-147,42),(-222,42),(-222,55)],3.2,24,15);c.cut('front',t,7)
    c.cut('front',hatch([(-256,154),(-190,154),(-226,58)],.34,8.2,5),7)
    c.cut('left',hatch([(96,42),(444,42),(476,150),(126,150)],30/108,7.2,4.6),7);c.cut('left',hatch([(446,60),(446,42),(506,42),(472,148)],-34/106,7.2,4.6),7)
    c.cut('right',hatch([(92,55),(440,55),(462,132),(114,132)],22/77,7.2,4.6),7)
    for i in range(9): c.cut('back',[(-283,150-12*i),(-283,148-12*i),(-283+(i+1)*4.5,42),(-281+(i+1)*4.5,42)],2)
    c.cut('front',[(-133,37),(-107,37),(-102,21.5),(-128,21.5)],1);c.cut('front',[(107,21.5),(103,21.5),(108,37),(133,37),(128,21.5)][1:],1)
    for x in(210,221.7,233.4,245,256.7): c.cut('front',rect(x-1.6,151,x+1.6,154.5),1.5);c.cut('front',rect(x-2.4,143,x+2.4,149),1)
    c.cut('back',[(-199,67),(-174,67),(-172,40),(-196,40)],1);c.cut('back',[(-85,25),(85,25),(91,11),(-91,11)],20)
    for s in(-1,1):
        for i in range(7): c.groove(box(min(s*300,s*200),14+2*i,160,max(s*300,s*200),14.9+2*i,412),2)
    for x,z in((-247,106),(247,106)): c.add(foot(x,z,12.5,4,14,30,11))
    for x,z in((-215,440),(215,440)): c.add(foot(x,z,12.5,3,11,30,11))
    for x,z in((-125,440),(125,440),(-90,150),(90,150)): c.add(plan(cs(circle(x,z,7,20))-cs(circle(x,z,3,12)),6,20))
    c.cut('bottom',hatch([(-220,65),(-136,65),(-136,118),(-220,118)],-1,9,4),3)
    return c.body,LY,(11,192)

def l890(kind='std'):
    """kind: std (8,000 lm family), short (0.79-1.36 lens), wide (0.5-0.7 lens)"""
    v=views.D['l890']();B,H,LY=16,138.2,78.2
    c=Case(clean(v['front'].outline(),-230,B,230,145),clean(v['left'].outline(),0,B,304,145),clean(v['top'].outline(),-230,0,230,304),(440,304))
    c.groove(box(-300,133,-5,300,133.7,400));c.groove(box(-300,28,-5,300,28.7,400))
    c.groove(box(-75.5,29,-5,-74.7,140,30));c.groove(box(74.7,29,-5,75.5,140,30));c.groove(box(187,20,-5,187.8,140,30))
    # vents: thirteen slats wrap round the corner
    for face,a,b in(('front',-213,-81),('left',6,298)): c.grille(face,a,31,b,130,14,1,bar=2.6,r=.6,d=6)
    for x in(-177,-162,-147,-132,-117,-102): c.add(along_z(cs(rect(x-1,31,x+1,130)),0,60)^(c.inset(2.5)-c.inset(6.5)))
    c.body=c.body-(side(cs(rect(33,20,277,132))-cs(rect(33.8,20,276.2,131.2)),180,240)-c.inset(.9))
    c.grille('right',45,36,267,112,11,8,bar=2.6,rib=2.4,r=.6,d=6)
    for x in(102,112.5,123,133.5,144,154.5): c.cut('front',rect(x-2,126,x+2,150),3);c.cut('top',rect(x-2,-5,x+2,12),1)
    # top: two shift dials, sensor
    for x in(-44.5,44.5):
        c.sub(plan(cs(circle(x,48.5,21,40)),134.5,150));c.add(plan(cs(circle(x,48.5,19.6,40)),130,136.6)+plan(cs(rect(x-4,31,x+4,66)),130,H))
    c.cut('top',rect(-23.5,281,23.5,293,2),1);c.cut('top',rect(-178,293,-157,310),8)
    lid(c,[(-75,-5),(-75,12),(-31,29),(31,29),(75,12),(75,-5)],125,150)
    # back
    c.cut('back',rect(-93,50,169,130,3),1)
    ports(c,1,[(-68,107,-47,123),(-36,107,-15,123),(20,115,38,124),(49,115,67,124),(78,115,96,124),(111,107,120,124),(133,107,142,124),(150,110,163,124),(-34,79,-13,94),(69,72,82,78),(183,119,189,126)],[(8.5,86.5,7)])
    c.engrave('back',v['back'],only=[(-190,57,-100,112)],step=1.1,most=4,amin=8)
    c.cut('back',rect(103,16,136,34,3),2);c.sub(along_z(cs(rect(107,17,133,32,3)),292,310));c.add(along_z(cs(rect(110,19,130,30,2)),290,300));c.cut('back',[(159,15),(161,43),(177,43),(179,15)],7)
    c.grille('back',-219,31,-198,122,13,1,bar=2.6,r=.6,d=6)
    # underside and feet
    c.add(box(-80,6,30,80,18,140));c.add(box(-150,11,168,36,18,300));c.add(foot(-60,36,20,3,10.5,18,15))
    for x in(-197,197): c.add(foot(x,268,15,3.5,10.5,20,9))
    for x,z in((-161,64),(161,54),(161,244),(-161,244),(-50,63),(50,63),(-50,163),(50,163)): c.add(plan(cs(circle(x,z,9,20))-cs(circle(x,z,3.5,12)),3,18))
    c.sub(lathe([(-5,53),(4,53)],0,LY));
    if kind=='std': # the built-in lens: focus and zoom rings with their levers
        ri=lambda a,b,r,k:along_z(cs([(( r if i%2 else r-.7)*math.cos(math.pi*i/k),LY+(r if i%2 else r-.7)*math.sin(math.pi*i/k)) for i in range(2*k)]),a,b)
        L=lathe([(6,40),(-3,40),(-3,48),(-34,48),(-34.5,46),(-34.5,37),(-26,31.5),(-20,30)]+[(-20-3*(1-(r/30)**2),r) for r in(24,16,8)],0,LY)+ri(-20.5,-6,50.3,60)+ri(-34.3,-24,50.3,60)
        L=L+box(-58,LY-4.5,-30,-46,LY+4.5,-8)+box(46,LY-4.5,-30,58,LY+4.5,-8);c.lens=L
    else: # the wider lenses: flange, two rings, levers, a big front glass
        kn=lambda a,b,r,k:along_z(cs([((r if i%2 else r-.8)*math.cos(math.pi*i/k),LY+(r if i%2 else r-.8)*math.sin(math.pi*i/k)) for i in range(2*k)]),a,b)
        if kind=='short': f=[(-33,64),(-57,64),(-58,63),(-58,55),(-46,45),(-44,41)]+[(-44-7*(1-(r/41)**2),r) for r in(36,28,18,8)];rings=kn(-56.5,-33,67.5,72)
        else: f=[(-33,62),(-46,62),(-46.5,60),(-46.5,55.5),(-44,55)]+[(-44-20*(1-(r/55)**2),r) for r in(48,40,31,21,10)]+[(-64,3)];rings=kn(-45,-34,64.5,72)
        L=lathe([(6,40),(0,40),(0,73),(-9,73),(-10,72),(-10,64)]+f,0,LY)+rings+kn(-30,-12,67.6,72)
        c.lens=L+box(-77,LY-4.5,-24,-64,LY+4.5,-4)+box(64,LY-4.5,-24,77,LY+4.5,-4)
    return c.body,LY,(B,H),c.lens
if __name__=='__main__':
    import sys;from look import js;from b_pu20 import lens as ml
    for n in sys.argv[1:]:
        r=l890(n[5:]) if n[:5]=='l890-' else globals()[n]();m=r[0].simplify(.05);print(n,[round(q,1) for q in m.bounding_box()],m.num_tri(),m.status(),[round(q.volume()/1000,1) for q in m.decompose()][:8])
        L=r[3] if len(r)>3 else ml().translate((0,r[1]-90.78,{'l15':43,'ql3':43.7,'l30':60}[n]))
        js([m,L],f'm_{n}.json',[0x8f939b,0x55585f])
