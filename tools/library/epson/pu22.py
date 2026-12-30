from view import *
S=.42099;sc=176.851/586
def px(x0,y0,x1,y1):return (x0*S,841.89-y1*S,x1*S,841.89-y0*S)
cx=(248.6255+425.4755)/2
P='pu22_m15'
# u,v in mm; front: u=page x (X=-u), v=height above the feet. top/bottom: v = Z from case front (back +). sides: u=Z, v=height
front=View(P,px(588,1024,1014,1190),sc,(cx,342.675))
back=View(P,px(588,278,1014,443),sc,(cx,722.929),((1,0),(0,-1)))
top=View(P,px(588,528,1014,908),sc,(cx,461.629+26*sc))
bottom=View(P,px(588,1355,1014,1735),sc,(cx,269.554-26*sc),((1,0),(0,-1)))
left=View(P,px(370,528,534,908),sc,(157.875,461.625+26*sc),((0,1),(1,0)))   # X+ side (page left): u=Z
right=View(P,px(1130,528,1292,908),sc,(542.399,461.628+26*sc),((0,1),(-1,0))) # X- side
if __name__=='__main__':
    for n in ['front','back','top','bottom','left','right']:
        v=globals()[n];print(n,v.lo.round(1),v.hi.round(1),v.draw(f'g_{n}.png',2.6))
