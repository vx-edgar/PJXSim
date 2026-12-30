from view import *
P='pu20';sc=192/545.;cx=(169.08+361.08)/2;Z0=648.4
top=View(P,(166,494,364,669),sc,(cx,494.78+436*sc),((-1,0),(0,-1)))
front=View(P,(166,755,364,826),sc,(264.78,825.44),((-1,0),(0,-1)))   # h above the feet
back=View(P,(166,364,364,436),sc,(cx,367.52),((-1,0),(0,1)))          # u as in the front view
bottom=View(P,(166,86,364,263),sc,(cx,262.4-436*sc),((-1,0),(0,1)))
sL=View(P,(34,494,103,669),sc,(34.28,494.78+436*sc),((0,-1),(1,0)))   # page left of the top view: u=+ side
sR=View(P,(388,494,458,669),sc,(456.24,494.78+436*sc),((0,-1),(-1,0)))  # u=- side
if __name__=='__main__':
    for n in ['front','back','top','bottom','sL','sR']:
        v=globals()[n];print(n,v.lo.round(1),v.hi.round(1),v.draw(f'g_{n}.png',2.4))
