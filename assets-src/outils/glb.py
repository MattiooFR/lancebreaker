"""Lecture et écriture de GLB avec numpy, sans Blender."""
import json,struct,io,numpy as np
from PIL import Image
np.seterr(all="ignore")  # fausses alertes de la bibliothèque de calcul d’Apple
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def lire(f):
    b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); bin=b[20+n+8:]
    def acc(i):
        a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; t=CT[a['componentType']]; c=NC[a['type']]; o=bv.get('byteOffset',0)+a.get('byteOffset',0)
        st=bv.get('byteStride',0); sz=np.dtype(t).itemsize*c
        if st and st!=sz:
            r=np.frombuffer(bin,np.uint8,a['count']*st-(st-sz),o); r=np.lib.stride_tricks.as_strided(r,(a['count'],sz),(st,1)).copy(); return r.view(t).reshape(-1,c)
        return np.frombuffer(bin,t,a['count']*c,o).reshape(-1,c)
    p=j['meshes'][0]['primitives'][0]; at=p['attributes']
    m={'P':acc(at['POSITION']).astype(np.float64),'F':acc(p['indices']).reshape(-1,3).astype(np.int64)}
    if 'TEXCOORD_0' in at: m['UV']=acc(at['TEXCOORD_0']).astype(np.float64)
    if 'NORMAL' in at: m['N']=acc(at['NORMAL']).astype(np.float64)
    m['img']=[]
    for im in j.get('images',[]):
        bv=j['bufferViews'][im['bufferView']]; o=bv.get('byteOffset',0); m['img'].append(Image.open(io.BytesIO(bin[o:o+bv['byteLength']])).convert('RGB'))
    # la rotation du nœud est appliquée : sortie en repère glTF, y vers le haut, avant = +z
    for nd in j.get('nodes',[]):
        if 'mesh' not in nd: continue
        if 'matrix' in nd: M=np.array(nd['matrix']).reshape(4,4).T
        else:
            M=np.eye(4)
            if 'rotation' in nd:
                x,y,z,w=nd['rotation']; M[:3,:3]=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]
            M[:3,:3]*=np.array(nd.get('scale',[1,1,1])); M[:3,3]=nd.get('translation',[0,0,0])
        m['P']=m['P']@M[:3,:3].T+M[:3,3]
        if 'N' in m: m['N']=m['N']@M[:3,:3].T
        break
    return m
def normales(P,F):
    # soudure par position pour que les coutures d'UV ne se voient pas
    _,inv=np.unique(np.round(P,6),axis=0,return_inverse=True); inv=inv.ravel(); fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); k=inv.max()+1; N=np.zeros((k,3))
    for i in range(3): np.add.at(N,inv[F[:,i]],fn)
    N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12; return N[inv]
def ecrire(f,prims,joints=None,extra=None):
    """prims : liste de dicts P,F,(N,UV,C,J,W), nom. joints : liste de (nom, parent, position monde)."""
    bufs=[];bv=[];ac=[]
    def push(a,typ,ct,target=None,mm=False):
        a=np.ascontiguousarray(a); o=sum(len(x) for x in bufs); d=a.tobytes(); d+=b'\0'*(-len(d)%4); bufs.append(d); v={'buffer':0,'byteOffset':o,'byteLength':a.nbytes}
        if target: v['target']=target
        bv.append(v); x={'bufferView':len(bv)-1,'componentType':ct,'count':len(a),'type':typ}
        if mm: x['min']=a.min(0).tolist(); x['max']=a.max(0).tolist()
        ac.append(x); return len(ac)-1
    meshes=[];nodes=[]
    for p in prims:
        at={'POSITION':push(p['P'].astype(np.float32),'VEC3',5126,34962,True),'NORMAL':push(p['N'].astype(np.float32),'VEC3',5126,34962)}
        if 'UV' in p: at['TEXCOORD_0']=push(p['UV'].astype(np.float32),'VEC2',5126,34962)
        if 'C' in p: ac_i=push(np.clip(p['C']*255+.5,0,255).astype(np.uint8),'VEC4',5121,34962); ac[ac_i]['normalized']=True; at['COLOR_0']=ac_i
        if 'J' in p:
            at['JOINTS_0']=push(p['J'].astype(np.uint8),'VEC4',5121,34962); w=np.clip(np.round(p['W']*65535),0,65535).astype(np.int64); w[:,0]+=65535-w.sum(1); wi=push(w.astype(np.uint16),'VEC4',5123,34962); ac[wi]['normalized']=True; at['WEIGHTS_0']=wi
        for k_,a_ in p.get('X',{}).items(): at[k_]=push(a_.astype(np.float32),'VEC%d'%a_.shape[1],5126,34962)
        meshes.append({'name':p['nom'],'primitives':[{'attributes':at,'indices':push(p['F'].astype(np.uint32).ravel(),'SCALAR',5125,34963)}]})
        nd={'name':p['nom'],'mesh':len(meshes)-1}
        if 'J' in p: nd['skin']=0
        nodes.append(nd)
    j={'asset':{'version':'2.0'},'scene':0,'meshes':meshes,'bufferViews':bv,'accessors':ac}
    racine=list(range(len(nodes)))
    if joints:
        b=len(nodes); idx={n:i for i,(n,_,_) in enumerate(joints)}; pos={n:np.array(p,float) for n,_,p in joints}
        for n,pa,p in joints: nodes.append({'name':n,'translation':(pos[n]-(pos[pa] if pa else 0)).tolist()})
        for i,(n,pa,_) in enumerate(joints):
            if pa: nodes[b+idx[pa]].setdefault('children',[]).append(b+i)
            else: racine.append(b+i)
        ib=np.tile(np.eye(4,dtype=np.float32),(len(joints),1,1))
        for i,(n,_,p) in enumerate(joints): ib[i,3,:3]=-pos[n]
        j['skins']=[{'joints':[b+i for i in range(len(joints))],'inverseBindMatrices':push(ib.reshape(-1,16),'MAT4',5126)}]
    j['nodes']=nodes; j['scenes']=[{'nodes':racine}]
    if extra: j['extras']=extra
    bb=b''.join(bufs); j['buffers']=[{'byteLength':len(bb)}]; js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
    open(f,'wb').write(b'glTF'+struct.pack('<II',2,28+len(js)+len(bb))+struct.pack('<I',len(js))+b'JSON'+js+struct.pack('<I',len(bb))+b'BIN\0'+bb)
