# the six views of each drawing in one frame: u = x as seen from the front, height above the feet, z from the case front back
from view import *
def six(P,s,f,t,l,r,b,bo,z0):
    """boxes: front upright, top above it, sides turned with the feet outwards, back upside down, bottom below"""
    B=lambda q:(q[0]-1.5,q[1]-1.5,q[2]+1.5,q[3]+1.5);cx=(t[0]+t[2])/2;cb=(bo[0]+bo[2])/2
    return dict(front=View(P,B(f),s,(cx,f[1])),top=View(P,B(t),s,(cx,z0)),left=View(P,B(l),s,(l[0],z0),((0,1),(1,0))),right=View(P,B(r),s,(r[2],z0),((0,1),(-1,0))),
        back=View(P,B(b),s,(cx,b[3]),((1,0),(0,-1))),bottom=View(P,B(bo),s,(cb,t[1]*0+bo[3]-(z0-t[1])),((1,0),(0,-1))))
D={'l30':lambda:six('l30',.1497,(148.82,235.45,268.09,291.98),(148.53,332.58,267.4,451.82),(66.08,335.57,111.85,451.53),(327.23,335.57,375.93,451.53),(148.85,486.15,268.09,542.79),(148.68,66.72,268.5,186.85),345.3),
 'ql3':lambda:six('ql3',193.21/568,(192.73,355.91,385.94,421.22),(192.73,489.16,385.94,686.07),(87.3,489.15,152.61,686.07),(448.14,489.15,513.45,686.07),(192.73,703.67,385.94,768.98),(192.73,70.79,385.94,267.7),492.87),
 'l890':lambda:six('l890',174.76/440,(243.92,367.11,418.68,422.02),(243.92,475.24,418.68,609.69),(161.15,475.24,216.06,609.69),(460.22,475.24,515.13,609.69),(243.92,664.88,418.68,719.79),(243.92,153.47,418.68,287.9),488.95)}
def l15():
    d=six('l15',.23685,(130.6,269.3,270,321.3),(130.6,353.75,269.4,470.28),(46.9,353.75,97,470.59),(309.44,353.75,360.9,470.59),(130.6,498.7,269.4,549.9),(130.6,106.97,269.4,223.48),353.75)
    for k in('left','right','back'):   # all heights as in the front view: case top at 219.5
        v=d[k];h=219.5-v.hi[1];v.L=[b+[0,h] for b in v.L];v.lo[1]+=h;v.hi[1]+=h
    return d
def l107():
    P='l107';s=127.64/545;x0=182.2;cy=(365.37+493.01)/2
    return dict(front=View(P,(63,364,110,495),s,(64.29,cy),((0,-1),(1,0))),top=View(P,(169,364,286,495),s,(x0,cy),((0,-1),(1,0))),left=View(P,(169,510,286,558),s,(x0,556.4),((1,0),(0,-1))),
      right=View(P,(169,274,286,322),s,(x0,275.64)),back=View(P,(305,364,353,495),s,(351.4,cy),((0,-1),(-1,0))),bottom=View(P,(169,94,286,227),s,(x0,(95.3+222.9)/2),((0,1),(1,0))))
D['l107']=l107;D['l15']=l15
def level(f,top):
    d=f()
    for k in('left','right','back'):
        v=d[k];h=top-v.hi[1];v.L=[b+[0,h] for b in v.L];v.lo[1]+=h;v.hi[1]+=h
    return d
_30=D['l30'];D['l30']=lambda:level(_30,_30()['front'].hi[1])
if __name__=='__main__':
    import sys
    n=sys.argv[1];ppm=float(sys.argv[2]);d=D[n]()
    for k,v in d.items(): print(n,k,v.lo.round(1),v.hi.round(1),v.draw(f'g_{k}.png',ppm))
    import subprocess as S
    S.run(f'convert g_front.png g_back.png -append {n}_a.png;convert g_left.png g_right.png -append {n}_b.png;convert g_top.png g_bottom.png -append {n}_c.png',shell=True)
