# quick shaded views with crease lines
import numpy as np,trimesh,sys
def tri(m):
    g=m.to_mesh();return np.asarray(g.vert_properties)[:,:3],np.asarray(g.tri_verts)
def export(parts,path):
    # app frame: x right seen from behind (= -x), y up, z back; winding turned by the mirror
    V=[];F=[];n=0
    for m in parts:
        v,f=tri(m);V.append(v*[-1,1,1]);F.append(f[:,::-1]+n);n+=len(v)
    np.savez(path,v=np.vstack(V),f=np.vstack(F))
def js(parts,path,colors=()):
    import json
    o=[]
    for i,m in enumerate(parts):
        v,f=tri(m);v=v*[-1,1,1];o.append({'v':v.round(3).ravel().tolist(),'f':f[:,::-1].ravel().tolist(),**({'c':colors[i]} if i<len(colors) else {})})
    json.dump({'parts':o},open(path,'w'))
