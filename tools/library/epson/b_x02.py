# ELPLX02 family on the PU22 body (spec file p.25): x from the axis, y above the feet, z from the case front
from solid import *
k=.2388
Vy=lambda x:(x-80.05)/k
Z=lambda y:(y-470.35)/k
U=lambda x:(x-306)/k
Hy=lambda y:(y-301.5)/k
def S(p): return cs([(Z(y),Vy(x)) for x,y in p])
def Fp(p): return cs([(U(x),Hy(y)) for x,y in p])
LY=125;EXIT=(0,344,Z(534.3))
def build():
    low=side(S([(110.5,470.35),(125,457),(127.7,455.2),(131,454.1),(157.2,454.1),(156.6,487.2),(110.5,487.2)]),-200,200)
    low=low^along_z(Fp([(288.2,379),(288.2,366.8),(289,365.5),(292.9,363),(292.9,323),(297,318.5),(315,318.5),(319.1,323),(319.1,363),(323,365.5),(323.8,366.8),(323.8,379)]),-90,75)
    neck=side(S([(108,470.2),(108,484),(156,484),(156,470.2)]),-200,200)^along_z(Fp([(292.9,360.5),(292.9,318.5),(319.1,318.5),(319.1,360.5)]),-5,56)
    arm=side(S([(156.6,455.5),(160.5,456),(163,457.5),(177.5,472),(179.8,475),(180.5,479),(180.5,516),(149.5,516),(149.5,487.2),(156.6,487.2)]),-200,200)
    w=Fp([(288.2,379),(288.2,366.8),(289,365.5),(292.9,363),(292.9,356),(319.1,356),(319.1,363),(323,365.5),(323.8,366.8),(323.8,379)])+Fp([(290,379),(290,396),(296.5,401.8),(315,401.8),(321.9,396),(321.9,379)])
    arm=arm^along_z(w,-80,240)
    head=rect(U(281.6),Hy(367.8),U(330),Hy(408.1),28,6)
    tap=lambda z,d:along_z(cs(head).offset(-d,M.JoinType.Round,2,48),z,z+.01)
    h=Manifold.batch_hull([tap(Z(515.3),0),tap(Z(528),3.5)])+along_z(cs(head).offset(-9,M.JoinType.Round,2,48),Z(528)-1,Z(530.2))
    dome=[(Z(530.2)-2,78)]+[(Z(530.2)+(Z(534.3)-Z(530.2))*(1-(r/78)**2),r) for r in(76,66,54,40,26,12,4)]
    h=h+lathe(dome,0,344)
    hood=along_z(cs(rect(-60,277,60,303,6)),Z(529),Z(535.7))
    b=low+neck+arm+h+hood
    # cover joints, ribs and thumb screws of the drawing
    for a,b2 in((168.6,169.6),(170.6,171.4)):
        r=side(S([(a,515.2),(a,480),(a-1.4,477),(a-12,466.4),(a-11.2,465.6),(a,476.6),(b2+.5,479.5),(b2+.5,515.2)]),-76.2,76.2);b=b-(r-box(-73.8,-500,-500,73.8,900,900))
    for x in(-1,1): b=b+side(cs(circle(Z(484.8),Vy(154.8),5.5,18)),min(x*54,x*58),max(x*54,x*58))
    b=b+side(cs(circle(Z(496),Vy(156.5),4.6,16)),-77,-74)+side(cs(circle(Z(511.7),Vy(168),4.6,16)),-77,-74)
    return b
if __name__=='__main__':
    m=build();print([round(q,1) for q in m.bounding_box()],m.num_tri(),len(m.decompose()),EXIT)
    import runpy;g=runpy.run_path('b_pu22.py');from look import js
    js([g['c'].body.simplify(.05),m],'m_x02.json',[0x8f939b,0x55585f])
