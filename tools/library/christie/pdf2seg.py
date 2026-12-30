import pdfplumber,sys,numpy as np
src,pg,out,k=sys.argv[1],int(sys.argv[2]),sys.argv[3],float(sys.argv[4])
p=pdfplumber.open(src).pages[pg];H=float(p.height);S=[]
for o in p.lines+p.curves+p.rects:
    pts=o.get('pts') or []
    if len(pts)>1:
        # flatten beziers from path ops
        path=o.get('path');q=[]
        if path:
            for op in path:
                if op[0] in 'ml': q.append(op[1]) if op[0]=='l' or not q else q.append(op[1])
                elif op[0]=='c' and q:
                    a=np.array(q[-1]);b,c,d=map(np.array,op[1:4])
                    for t in np.linspace(.125,1,8): q.append(tuple((1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*c+t**3*d))
        else: q=pts
        q=np.array(q,float);q[:,1]=H-q[:,1];S.append(np.hstack([q[:-1],q[1:]]))
s=np.vstack(S)*k; print(s.shape,s.min(0),s.max(0))
np.savez_compressed(out,s=s,e=np.zeros(len(s),int),l=np.array(['a']))
