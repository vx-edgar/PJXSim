# Solids from drawing outlines (mm). Model axes: x = page x of the front view (left/right as seen from the front),
# y = height above the feet, z = depth from the case front, back is +.
import numpy as np,cv2,manifold3d as M
from manifold3d import Manifold,CrossSection
def cs(p): return CrossSection.non_zero([np.asarray(p,float)])
def multi(ps): return CrossSection.even_odd([np.asarray(p,float) for p in ps])
def rect(x0,y0,x1,y1,r=0,n=5):
    if r<=0: return [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
    out=[]
    for cx,cy,a in((x1-r,y0+r,-90),(x1-r,y1-r,0),(x0+r,y1-r,90),(x0+r,y0+r,180)):
        for i in range(n+1):
            t=np.radians(a+90*i/n);out.append((cx+r*np.cos(t),cy+r*np.sin(t)))
    return out
def circle(x,y,r,n=40): return [(x+r*np.cos(2*np.pi*i/n),y+r*np.sin(2*np.pi*i/n)) for i in range(n)]
def T(rows): return np.array(rows,float)
# prism of a face-view section between two depths
def along_z(c,z0,z1): return c.extrude(z1-z0).translate((0,0,z0))                          # section (x,y)
def along_x(c,x0,x1): return c.extrude(x1-x0).transform(T([[0,0,1,x0],[0,1,0,0],[-1,0,0,0]])) # section (-z,y)
def along_y(c,y0,y1): return c.extrude(y1-y0).transform(T([[1,0,0,0],[0,0,1,y0],[0,-1,0,0]])) # section (x,-z)
flip=lambda c:c.mirror((1,0)); flipy=lambda c:c.mirror((0,1))
def side(c,x0,x1): return along_x(flip(c),x0,x1)   # section given as (z,y)
def plan(c,y0,y1): return along_y(flipy(c),y0,y1)  # section given as (x,z)
def box(x0,y0,z0,x1,y1,z1): return Manifold.cube((x1-x0,y1-y0,z1-z0)).translate((x0,y0,z0))
def lathe(prof,x,y,n=64):
    """prof: [(z,r)...] closed by the axis; turned about the lens axis through (x,y)."""
    pts=[(r,z) for z,r in prof]; pts=[(0,prof[0][0])]+pts+[(0,prof[-1][0])]
    a=np.array(pts); 
    if np.sum(a[:,0]*np.roll(a[:,1],-1)-np.roll(a[:,0],-1)*a[:,1])<0: a=a[::-1]
    return CrossSection.non_zero([a]).revolve(n).translate((x,y,0))
class Case:
    def __init__(s,front,sidep,top,size):
        """front (x,y), sidep (z,y), top (x,z) outlines; size W,D and y range for the prisms."""
        s.f,s.s,s.t=cs(front),cs(sidep),cs(top);s.W,s.D=size;s.body=s.inset(0);s.shape=s.body
    def inset(s,d):
        g=lambda c:c.offset(-d,M.JoinType.Miter) if d else c
        return along_z(g(s.f),-1,s.D+1)^side(g(s.s),-s.W,s.W)^plan(g(s.t),-500,900)
    def prism(s,face,c):
        W=s.W/2
        return {'front':lambda:along_z(c,-5,s.D*.3),'back':lambda:along_z(c,s.D*.7,s.D+5),'left':lambda:side(c,-W-5,-W*.4),'right':lambda:side(c,W*.4,W+5),
                'top':lambda:plan(c,s.shape.bounding_box()[4]-26,900),'bottom':lambda:plan(c,-500,s.ymid())}[face]()
    def ymid(s): b=s.shape.bounding_box();return (b[1]+b[4])/2
    def cut(s,face,c,d): 
        if isinstance(c,(list,np.ndarray)): c=cs(c)
        s.body=s.body-(s.prism(face,c)-s.inset(d))
    def add(s,m): s.body=s.body+m
    def sub(s,m): s.body=s.body-m
    def groove(s,slab,d=.9): s.body=s.body-(slab-s.inset(d))
    def grille(s,face,x0,y0,x1,y1,rows,cols=1,bar=2.2,rib=2.2,d=5,frame=0,r=2,vertical=False):
        """vent: rows of slots, split by ribs in columns."""
        if frame: s.cut(face,rect(x0-frame,y0-frame,x1+frame,y1+frame,r+frame),1.2);d+=1
        H=(y1-y0-bar*(rows-1))/rows;Wc=(x1-x0-rib*(cols-1))/cols
        ps=[rect(x0+i*(Wc+rib),y0+j*(H+bar),x0+i*(Wc+rib)+Wc,y0+j*(H+bar)+H) for i in range(cols) for j in range(rows)]
        s.cut(face,multi(ps),d)
    def engrave(s,face,view,skip=(),only=None,step=1.2,most=3.6,amin=18,amax=60000,ppm=8,bg=None):
        """every closed area of the drawing becomes a step in the face; the deeper it is nested, the deeper it goes."""
        for lv,ps in sorted(regions(view,skip,only,amin,amax,ppm).items()): s.cut(face,multi(ps),min(step*lv,most))
def regions(view,skip,only,amin,amax,ppm):
    lo,hi=view.lo-4,view.hi+4;W,H=((hi-lo)*ppm).astype(int);im=np.zeros((H,W),np.uint8)
    ins=lambda b,r:(b>=np.array(r[:2])).all() and (b<=np.array(r[2:])).all()
    for b in view.L:
        if only and not any(ins(b,r) for r in only): continue
        if any(ins(b,r) for r in skip): continue
        cv2.polylines(im,[np.round((b-lo)*ppm*16).astype(np.int32)],False,255,2,cv2.LINE_8,4)
    im=cv2.morphologyEx(im,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8))
    con,h=cv2.findContours(im,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)
    free=(im==0).astype(np.uint8);n,lab,st,_=cv2.connectedComponentsWithStats(free,connectivity=4)
    # nesting level: how many line rings must be crossed from the outside
    level={lab[0,0]:0};dist=np.full(n,99);dist[lab[0,0]]=0
    K=np.ones((9,9),np.uint8);todo=[lab[0,0]];nb={}
    big=[i for i in range(1,n) if st[i,4]>amin*ppm*ppm*.5]
    for i in big:
        x,y,w,hh=st[i,:4];x0,y0=max(0,x-6),max(0,y-6);sub=lab[y0:y+hh+6,x0:x+w+6]
        ring=cv2.dilate((sub==i).astype(np.uint8),K).astype(bool);nb[i]=set(np.unique(sub[ring]))-{0,i}
    for i in list(nb):
        for j in list(nb[i]):
            nb.setdefault(j,set()).add(i)
    while todo:
        i=todo.pop(0)
        for j in nb.get(i,()):
            if dist[j]>dist[i]+1: dist[j]=dist[i]+1;todo.append(j)
    out={}
    for i in big:
        A=st[i,4]/ppm/ppm
        if A<amin or A>amax or dist[i]<1 or dist[i]>90: continue
        x,y,w,hh=st[i,:4];m=np.zeros((hh+6,w+6),np.uint8);m[3:-3,3:-3]=(lab[y:y+hh,x:x+w]==i)
        core=cv2.erode(m,np.ones((int(ppm*1.0),)*2,np.uint8))
        if core.sum()<amin*ppm*ppm*.15: continue
        m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((int(ppm*.7),)*2,np.uint8))
        c,_=cv2.findContours(m,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)
        for q in c:
            if cv2.contourArea(q)<amin*ppm*ppm*.3: continue
            q=cv2.approxPolyDP(q,.35*ppm,True)[:,0]
            if len(q)>2: out.setdefault(int(dist[i]),[]).append((q+np.array([x-3,y-3]))/ppm+lo)
    return out
def clean(p,x0,y0,x1,y1):
    """outline clipped to a rectangle, as one polygon"""
    c=(cs(p) if cs(p).area()>0 else cs(p[::-1]))^cs(rect(x0,y0,x1,y1));ps=c.to_polygons();return max(ps,key=lambda q:abs(cv2.contourArea(np.float32(q))))
