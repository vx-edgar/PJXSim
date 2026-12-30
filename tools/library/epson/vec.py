# Vector line work of a PDF page as polylines (page points, y up), forms included.
import sys,pickle,ctypes,pypdfium2 as P,pypdfium2.raw as r
def mul(a,b): # apply a then b
    return (a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3],a[4]*b[0]+a[5]*b[2]+b[4],a[4]*b[1]+a[5]*b[3]+b[5])
def lines(pdf,page):
    d=P.PdfDocument(pdf);p=d[page-1];out=[]
    def walk(n,get,m):
        for i in range(n):
            o=get(i);t=r.FPDFPageObj_GetType(o);M=r.FS_MATRIX();r.FPDFPageObj_GetMatrix(o,M);mm=mul((M.a,M.b,M.c,M.d,M.e,M.f),m)
            if t==5: walk(r.FPDFFormObj_CountObjects(o),lambda j,o=o:r.FPDFFormObj_GetObject(o,j),mm)
            elif t==2:
                cur=[];st=None;bez=[]
                x=ctypes.c_float();y=ctypes.c_float()
                W=ctypes.c_float();r.FPDFPageObj_GetStrokeWidth(o,W)
                f=ctypes.c_int();s=ctypes.c_int();r.FPDFPath_GetDrawMode(o,f,s)
                def T(a,b):return (a*mm[0]+b*mm[2]+mm[4],a*mm[1]+b*mm[3]+mm[5])
                def end():
                    if len(cur)>1: out.append((list(cur),W.value,f.value))
                for k in range(r.FPDFPath_CountSegments(o)):
                    g=r.FPDFPath_GetPathSegment(o,k);r.FPDFPathSegment_GetPoint(g,x,y);q=T(x.value,y.value);ty=r.FPDFPathSegment_GetType(g)
                    if ty==2: end();cur=[q];st=q
                    elif ty==0: cur.append(q)
                    elif ty==1:
                        bez.append(q)
                        if len(bez)==3:
                            a=cur[-1];b,c,e=bez;bez=[]
                            for h in range(1,9):
                                u=h/8;v=1-u;cur.append(tuple(v**3*a[z]+3*v*v*u*b[z]+3*v*u*u*c[z]+u**3*e[z] for z in(0,1)))
                    if r.FPDFPathSegment_GetClose(g) and st: cur.append(st)
                end()
    walk(r.FPDFPage_CountObjects(p.raw),lambda i:r.FPDFPage_GetObject(p.raw,i),(1,0,0,1,0,0))
    return out
if __name__=='__main__':
    L=lines(sys.argv[1],int(sys.argv[2]));xs=[q[0] for l in L for q in l[0]];ys=[q[1] for l in L for q in l[0]]
    print(len(L),min(xs),max(xs),min(ys),max(ys));pickle.dump(L,open(sys.argv[3],'wb'))
