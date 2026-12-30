# Epson lenses as our own solids (mm): x as seen from the front, y up, z towards the back. Straight ones have the
# front ring at z = 0 on the axis; the ultra-short ones keep the frame of the drawing they come from.
from solid import *
import bodies
def turned(prof): return lathe(prof,0,0,72)
def glass(z,r,d): return [(z-d*(1-(q/r)**2),q) for q in(r*.98,r*.82,r*.62,r*.4,r*.18)]
def straight(D,L,front,cup,bulge=4,r1=54,taper=14,rings=()):
    """D: published diameter; L: how far it reaches back; front: length of the front ring; cup: radius of the glass.
    The rings, the taper and the glass radius are our estimate."""
    R=D/2;r1=min(r1,R-.6);t=taper if R-r1>4 else 1.5;p=[(L,r1-6),(L-14,r1-6),(L-14,r1)]
    for a,b in rings: p+=[(b,r1),(b,r1+1.8),(a,r1+1.8),(a,r1)]      # focus / zoom rings on the barrel
    p+=[(front+t,r1),(front,R-.8),(front-1.4,R-.8),(front-1.4,R-1.6),(front-2.4,R-1.6),(front-2.4,R),(1.2,R),(0,R-1.2),(0,R-3.4)]
    d=min(12,(R-cup)*.45+3);p+=[(d*.45,cup+(R-3.4-cup)*.45),(d,cup+.8)]
    return turned(p+glass(d+.6,cup,bulge))
def M15():  # drawn: EB-PU2010 sheet, front view and side view
    return turned([(118,46),(104,46),(104,50),(52.7,50),(52.7,55.5),(40.7,55.5),(40.7,55),(22,55),(22,52.3),(0,52.3),(0,46.5),(2.7,45),(7.7,43.5)]+glass(12.7,43,3.5))
def M08():  # drawn: EB-L1075U sheet
    return turned([(108,46),(94,46),(94,50),(41,50),(41,51),(20.5,51),(20.5,56.2),(19.3,57.45),(1,57.45),(0,56.6),(0,50),(3,46),(9,38),(16,33)]+glass(16.8,32,3))
STRAIGHT={'elplm15':M15,'elplm08':M08,
 'elpls04':lambda:straight(112,112,20,40,rings=[(48,62)]),
 'elplr04':lambda:straight(115,112,20,44,5,rings=[(46,58)]),
 'elplu03':lambda:straight(149.9,150,28,61,9,taper=30,rings=[(72,88)]),
 'elplu04':lambda:straight(150,178,46,60,8,taper=34,rings=[(94,110),(116,126)]),
 'elplw05':lambda:straight(135,116,20,49,6,taper=22,rings=[(50,62)]),
 'elplw08':lambda:straight(138.5,178,44,52,6,taper=30,rings=[(88,104),(110,120)]),
 'elplw06':lambda:straight(129.8,150,26,47,5,taper=24,rings=[(66,82)]),
 'elplm10':lambda:straight(104.6,156,24,45,4,r1=50,rings=[(38,56),(66,78)]),
 'elplu06':lambda:U06(),
 'elplu07':lambda:straight(153,152,30,64,10,taper=30,rings=[(74,90)]),
 'elpll11':lambda:straight(131,206,34,55,4,r1=50,taper=26,rings=[(76,92),(104,118)]),
 'elpll08':lambda:straight(104,160,26,47,4,r1=50,rings=[(40,60),(72,84)])}
def hooded(protrusion,D,front,cup,bulge,rings=()):  # EB-L30000U: the lens inside the hood of the drawing, 170 mm wide as drawn on page 5
    return straight(D,protrusion+72,front,cup,bulge,r1=80,taper=6,rings=rings)+bodies.l30_hood().translate((0,-216.5,protrusion))
L30={'elplr05':(45.8,78,9),'elplu05':(41.4,72,8),'elplw07':(38.8,66,7),'elplm12':(.3,62,5),'elplm13':(22.3,66,5),'elplm14':(12.3,70,5),'elpll09':(26.4,74,5),'elpll10':(62.2,76,5)}
for k,(p,cup,bu) in L30.items(): STRAIGHT[k]=lambda p=p,cup=cup,bu=bu:hooded(p,170,16,cup,bu,[(24,36)])
def frame(x0,x1,y0,y1,r,za,zb,shrink):
    a=cs(rect(x0,y0,x1,y1,r,8));t=lambda c,z:along_z(c,z,z+.01);return Manifold.batch_hull([t(a,za),t(a.offset(-shrink,M.JoinType.Miter),zb)])
def dome(z0,z1,r,x,y,cut): # bulging glass, cut off below `cut`
    return lathe([(z0-2,r)]+[(z0+(z1-z0)*(1-(q/r)**2)**.6,q) for q in(r*.99,r*.92,r*.8,r*.62,r*.42,r*.2)],x,y,56)^box(-300,cut,-100,300,900,900)
def hooded_ust(): # drawn: EB-XQ2030B sheet pages 17 and 18; glass at z 0, the hood reaches 7 mm further
    b=lambda x,y,z0,z1,r:along_z(cs(rect(-x,-y,x,y,r)),z0,z1)
    hood=turned([(60,76),(60,81),(37,82),(37,87),(32,107),(11,140),(-7,140),(-7,132),(-1,125),(5,117),(5,82),(20,74),(24,70.5)])
    hood=hood-turned([(23,71),(6,71),(5,80),(-9,80)])
    b=hood+turned([(66,50),(41,50),(41,70.5),(24,70.5),(24,60)]+[(24*(1-(1-(q/60)**2)**.62),q) for q in(59,55,48,38,26,12)])+b(54,56,58,196,9)+b(61,50,192,206,3)
    for s in(-1,1):
        b=b-b_side(s,44,150,-27,27)+along_z(cs(circle(s*49,72,5.5,18)),42,68)+along_z(cs(circle(s*49,-72,5.5,18)),42,68)
        for z in(95,118):
            for x in(-30,30): b=b+plan(cs(circle(x,z,4.8,16)),min(s*55,s*57.4),max(s*55,s*57.4))
    return b
def b_side(s,x,z0,y0,y1): return box(min(s*52,s*60),y0,z0,max(s*52,s*60),y1,190) # the hollow in each cheek
def U06(): return hooded_ust()+turned([(300,47),(286,47),(286,50),(212,50),(212,57),(200,57)])
def X04(): # the same head standing up: feet at y 0, mount axis y 151, glass at y 397.6, z 19.8
    head=(hooded_ust()^box(-200,-200,-20,200,200,204)).transform(T([[1,0,0,0],[0,0,-1,397.6],[0,1,0,19.8]]))
    d=cs([(-37,196),(-37,145)]+[(-37*np.cos(a),145-34*np.sin(a)) for a in np.linspace(0,np.pi,16)[1:-1]]+[(37,145),(37,196)])
    elbow=along_z(d,-8,46)^side(cs([(-8,196),(-8,176),(26,111),(60,111),(60,196)]),-60,60)
    return head+elbow+along_z(cs(circle(0,151,40,48)),20,70)+along_z(cs(circle(0,151,50,56)),52,120)
def X01(): # drawn: EB-PU1008B sheet with the ELPLX01S; axis of the mount y = 90.8, picture leaves at y 259, z 104
    out=[(-63.6,115),(-63,110),(-60,99),(-53,89),(-13,41),(-3,33),(5,29.5),(17,28.4),(40,28.4),(40,178),(32.5,178),(35.7,226),(38,233),(42,237),(47,239),(47,330),(40,329.6),(24,328),(14,325),(3,317),(-51,263),(-58,254),(-62,244),(-63.6,233)]
    wf=cs([(-54.5,47),(-35,29),(39,29),(54.5,47),(51,120),(51,200),(53,250),(55,303),(29,331),(-23,331),(-55,303),(-53,250),(-51,200),(-51,120)])
    top=cs([(-59,47),(-50,-52),(-38,-64),(38,-64),(50,-52),(59,47)])
    arm=side(cs(out),-200,200)^along_z(wf,-90,60)^plan(top,0,500)
    mid=cs([(z,y) for z,y in out if True]);core=side(mid.offset(-4,M.JoinType.Round,2,32),-200,200)
    # raised ribs of the drawing along both cheeks
    for pts in([(-19,226),(-19,102),(-14,95),(1,76)],[(-25,226),(-25,102),(-19,92),(1,68)],[(-31,226),(-31,102),(-24,88),(0,57)]):
        up=[(pts[0][0]+7,pts[0][1]+12),(pts[0][0]+47,pts[0][1]+53)]
        path=[*up[::-1],*pts];g=CrossSection()
        for (a,b),(c_,d) in zip(path,path[1:]):
            n=np.hypot(c_-a,d-b);nx,ny=-(d-b)/n*1.3,(c_-a)/n*1.3
            q=cs([(a+nx,b+ny),(a-nx,b-ny),(c_-nx,d-ny),(c_+nx,d+ny)]);q=q if q.area()>0 else cs([(a+nx,b+ny),(c_+nx,d+ny),(c_-nx,d-ny),(a-nx,b-ny)]);g=g+q+cs(circle(c_,d,1.3,10))
        slab=side(g,-200,200)
        inner=side(cs([(-90,0),(90,0),(90,400),(-90,400)]),-49,49)
        arm=arm-(slab-inner)
    for x in(-22,22): arm=arm-(box(x-.4,60,-90,x+.4,322,60)-side(cs(out).offset(-1,M.JoinType.Miter),-200,200))
    head=frame(-82,82,205,347.5,28,46.5,88.3,2.6)
    head=head-(along_z(cs(rect(-71,214,71,335.5,18,8)),85.5,90))
    face=along_z(cs(rect(-71,214,71,335.5,18,8)),80,85.4)
    g=dome(85,104.3,62,0,259,252)
    lip=side(cs([(80,251.6),(110,251),(110,242),(108,240.5),(99,239),(95.5,238),(92,235),(88,231),(80,231)]),-200,200)^plan(cs([(-65,60),(-65,88),(-48,100),(-30,108),(-14,110),(14,110),(30,108),(48,100),(65,88),(65,60)]),0,400)
    b=arm+head+face+g+lip+along_z(cs(circle(0,90.8,50)),0,60)
    for x in(-46.5,46.5): b=b+along_z(cs(circle(x,334,6.2,20)),40.5,50)
    for x in(-21,24.5): b=b+along_z(cs(circle(x,338.5,2.6,14)),36.5,50)
    for x,y in((-60,318),(60,318),(-64,223),(64,223)): b=b-along_z(cs(circle(x,y,3.2,14)),84.4,90)
    return b
def X03(): # drawn: EB-L30000U sheet page 9; mount axis y 216.5, picture leaves at y 532.3, z 355
    k=1.1243;Z=lambda z:(z-2.64)*k;Y=lambda y:(y-57)*k+71.5;X=lambda x:(x-1.5)*k;yf=lambda y:Y(y-8.2)
    S=lambda p:side(cs([(Z(z),Y(y)) for z,y in p]),-260,260);F=lambda p:along_z(cs([(X(x),yf(y)) for x,y in p]),-140,420);P=lambda p:plan(cs([(X(x),Z(z)) for x,z in p]),-50,900)
    ro=lambda x0,x1,y0,y1,r:cs(rect(X(x0),y0,X(x1),y1,r,8))
    # front plate and the lower cover
    plate=S([(-9,57),(24,57),(24,323),(3,323),(3,115),(-9,115)][::1]) if False else along_z(cs(rect(X(-153),73,X(156),Y(322),2)),-3,14)
    low=S([(-86.3,180),(-85,172),(-80,163),(-74,157),(-9,113),(-9,82),(2,73),(20,73),(30,100),(30,366),(28.5,366.5),(10,387),(5,389.5),(0,390),(-86.3,385)])
    low=low^P([(-108,30),(-98,-45),(-94,-54),(-60,-84),(-52,-86.3),(55,-86.3),(63,-84),(97,-54),(101,-45),(110,30)])^F([(-153,65),(156,65),(156,84),(120,90),(104,160),(105,180),(105,300),(109,330),(109,370),(106,397),(-103,397),(-106,370),(-106,330),(-102,300),(-102,180),(-101,160),(-117,90),(-153,84)])
    for sx in(-1,1): # oval recesses in the cheeks
        o=side(cs(rect(Z(-37),Y(186),Z(-11),Y(291),12,6)),-260,260);w=X(98)
        low=low-(o-box(-w+4,-100,-300,w-4,900,300))
    neck=S([(20,300),(72,300),(72,357),(32,357),(20,357)])^plan(cs(rect(-62,-10,62,Z(72),10)),0,900)
    arm=S([(-67.5,380),(34,366),(91,375.5),(95,380),(104,400),(240,400),(240,549),(44,549),(36,547),(28,543),(20,537),(-58,445),(-64,436),(-65.5,428),(-67.5,411)])
    arm=arm^along_z(cs(rect(X(-80),300,X(83),Y(549),4)),-140,420)^P([(-80,300),(-80,-38),(-77,-46),(-58,-65),(-50,-67.7),(53,-67.7),(61,-65),(80,-46),(83,-38),(83,300)])^along_z(cs([(X(-80),0),(X(83),0),(X(83),Y(520)),(X(80),Y(530)),(X(62),Y(546)),(X(54),Y(549)),(X(-51),Y(549)),(X(-59),Y(546)),(X(-77),Y(530)),(X(-80),Y(520))]),-140,420)
    arm=arm-(box(-200,Y(410.4),-140,200,Y(411.2),Z(34))-S([(-66.5,380),(33,380),(33,440),(-62,440),(-66.5,411)])^box(X(-79),0,-140,X(82),900,300))
    head=frame(X(-101),X(104),Y(387),Y(569.5),46,Z(240),Z(288),4)
    ring=along_z(ro(-96,98,Y(392.5),Y(561),38),Z(287),Z(296.5));ring=ring-along_z(ro(-88,91,Y(400),Y(553),32),Z(295),Z(299))
    g=dome(Z(294),355,X(78),0,532.3,532.3-46)
    lip=S([(290,411),(311,413),(318.5,428.5),(309,440),(290,443)])^P([(-76,270),(-70,298),(-50,309),(-25,316),(1.5,318.5),(28,316),(53,309),(73,298),(79,270)])
    b=plate+low+neck+arm+head+ring+g+lip+along_z(cs(circle(0,216.5,78)),0,70)
    # the three carrying handles
    def loop(half):
        pts=[(44,0),(44,33),(48,42),(56,49),(64,51),(208,51),(216,49),(225,42),(229.5,33),(229.5,0),(214.5,0),(214.5,30),(213,33),(208,36),(65,36),(60,33),(58,30),(58,0)]
        c=cs([(Z(z),h*k) for z,h in pts]);c=c if c.area()>0 else cs([(Z(z),h*k) for z,h in pts][::-1]);return c
    t=loop(0);b=b+side(t.translate((0,Y(549)-1)),-13,13)
    for sx in(-1,1):
        m=side(t,-12.5,12.5) # stands up along y: turn it to the side
        m=m.rotate((0,0,-90*sx)).translate((sx*(X(82)-.5) ,Y(440),0));b=b+m
    for z in(49,223.5): b=b+side(cs(circle(Z(z),Y(440),5.6,16)),X(82.5),X(86))+side(cs(circle(Z(z),Y(440),5.6,16)),-X(86),-X(82.5))
    for x,y in((-79,553),(79,553),(-79,409),(79,409)): b=b-along_z(cs(circle(X(x+1.5),Y(y-8+8),3.4,14)),Z(293.8),Z(299))
    return b
