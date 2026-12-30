import pickle,numpy as np,cv2
class View:
    """A drawing view: polylines in mm. x0,y0: page point that becomes (0,0); s: points per mm; flips/rotation via m (2x2)."""
    def __init__(s,pkl,box,scale,org,m=((1,0),(0,1)),drop=None):
        L=pickle.load(open(f'v/{pkl}.pkl','rb'));x0,y0,x1,y1=box;s.L=[]
        for q,w,f in L:
            a=np.array(q)
            if (a[:,0]>=x0).all() and (a[:,0]<=x1).all() and (a[:,1]>=y0).all() and (a[:,1]<=y1).all():
                b=(a-np.array(org))/scale@np.array(m,float).T
                if drop and drop(b): continue
                s.L.append(b)
        A=np.vstack(s.L);s.lo=A.min(0);s.hi=A.max(0)
    def draw(s,path,ppm=3,box=None,step=20):
        lo,hi=(s.lo-5,s.hi+5) if box is None else (np.array(box[:2],float),np.array(box[2:],float))
        W,H=((hi-lo)*ppm).astype(int);im=np.full((H,W,3),255,np.uint8)
        f=lambda b:np.round(np.c_[(b[:,0]-lo[0])*ppm,H-(b[:,1]-lo[1])*ppm]*16).astype(np.int32)
        for k in range(int(np.ceil(lo[0]/step)),int(hi[0]//step)+1):
            X=int((k*step-lo[0])*ppm);cv2.line(im,(X,0),(X,H),(255,215,190) if k%5 else (255,150,100),1);cv2.putText(im,str(k*step),(X+1,10),0,.35,(0,0,255),1)
        for k in range(int(np.ceil(lo[1]/step)),int(hi[1]//step)+1):
            Y=H-int((k*step-lo[1])*ppm);cv2.line(im,(0,Y),(W,Y),(255,215,190) if k%5 else (255,150,100),1);cv2.putText(im,str(k*step),(1,Y-1),0,.35,(0,0,255),1)
        for b in s.L: cv2.polylines(im,[f(b)],False,(0,0,0),1,cv2.LINE_AA,4)
        cv2.imwrite(path,im);return im.shape
    def outline(s,ppm=8,close=.8,tol=.25,box=None):
        """Outer silhouette: draw, close gaps, flood from outside, take the biggest blob's contour."""
        lo,hi=s.lo-8,s.hi+8
        W,H=((hi-lo)*ppm).astype(int);im=np.zeros((H,W),np.uint8)
        for b in s.L:
            if box is not None and not ((b>=np.array(box[:2])).all() and (b<=np.array(box[2:])).all()): continue
            cv2.polylines(im,[np.round((b-lo)*ppm*16).astype(np.int32)],False,255,1,cv2.LINE_8,4)
        k=max(1,int(close*ppm));K=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*k+1,2*k+1))
        d=cv2.dilate(im,K);m=np.zeros((H+2,W+2),np.uint8);ff=d.copy();cv2.floodFill(ff,m,(0,0),128)
        solid=(ff!=128).astype(np.uint8);solid=cv2.erode(solid,K)
        c,_=cv2.findContours(solid,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);c=max(c,key=cv2.contourArea)
        c=cv2.approxPolyDP(c,tol*ppm,True)[:,0].astype(float)/ppm+lo
        return c
