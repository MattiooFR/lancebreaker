"""Cuisson des cartes d'acier : relief fin exprimé dans le repère porté par les sommets (normale + tangente du modèle léger), jour entre plaques, crasse, matières ; tranche des tôles."""
import json,struct,time,numpy as np; from glb import *; from scipy.ndimage import distance_transform_edt,gaussian_filter
def ecrire_t(f,prims,joints=None,extra=None):
    """comme glb.ecrire, avec les tangentes (T) ; prims : liste de dicts P,F,(N,UV,C,J,W), nom. joints : liste de (nom, parent, position monde)."""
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
        if 'T' in p: at['TANGENT']=push(p['T'].astype(np.float32),'VEC4',5126,34962)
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
def nrm(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
def lire2(f):
    b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); bn=b[20+n+8:]; at=j['meshes'][0]['primitives'][0]['attributes']
    def acc(i):
        a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; t=CT[a['componentType']]; c=NC[a['type']]; o=bv.get('byteOffset',0)+a.get('byteOffset',0); sz=np.dtype(t).itemsize*c; st=bv.get('byteStride',0) or sz; r=np.frombuffer(bn,np.uint8,(a['count']-1)*st+sz,o); r=np.lib.stride_tricks.as_strided(r,(a['count'],sz),(st,1)).copy().view(t).reshape(-1,c); return r/np.iinfo(t).max if a.get('normalized') else r
    d=dict(P=acc(at['POSITION']).astype(float),N=acc(at['NORMAL']).astype(float),UV=acc(at['TEXCOORD_0']).astype(float),C=acc(at['COLOR_0']).astype(float),F=acc(j['meshes'][0]['primitives'][0]['indices']).reshape(-1,3).astype(np.int64)); joints=None
    if 'JOINTS_0' in at:
        d['J']=acc(at['JOINTS_0']).astype(int); d['W']=acc(at['WEIGHTS_0']).astype(float); sk=j['skins'][0]; ib=acc(sk['inverseBindMatrices']); par={c:i for i,x in enumerate(j['nodes']) for c in x.get('children',[])}; joints=[(j['nodes'][q]['name'],j['nodes'][par[q]]['name'] if q in par and par[q] in sk['joints'] else None,(-ib[k][12:15]).tolist()) for k,q in enumerate(sk['joints'])]
    return d,joints
def grille(k):
    a=[(i+1/3,j+1/3) for i in range(k) for j in range(k-i)]+[(i+2/3,j+2/3) for i in range(k-1) for j in range(k-1-i)]; a=np.array(a)/k; return np.c_[1-a.sum(1),a].astype(np.float32)
def etale(UV,F,V,T,k_max=40):
    """V : valeurs par sommet (n,c) ; moyenne par point de la carte, et couverture"""
    t=((UV%1.0000001)*T).astype(np.float32); p=t[F]; e=np.max([np.linalg.norm(p[:,i]-p[:,i-1],axis=1) for i in range(3)],0); k=np.clip(np.ceil(e*1.3).astype(int),1,k_max); c=V.shape[1]; Som=np.zeros((c,T*T),np.float32); nb=np.zeros(T*T,np.float32); ok=e<T*.4
    for K in np.unique(k):
        i=np.where((k==K)&ok)[0]; g=grille(K)
        for b in np.array_split(i,max(1,len(i)*len(g)//6000000+1)):
            q=np.einsum('gi,nic->ngc',g,p[b]).reshape(-1,2).astype(np.int64)%T; id=q[:,1]*T+q[:,0]; nb+=np.bincount(id,minlength=T*T)
            for j in range(c): Som[j]+=np.bincount(id,np.einsum('gi,ni->ng',g,V[:,j][F[b]]).ravel(),minlength=T*T)
    return (Som/np.maximum(nb,1)).reshape(c,T,T),nb.reshape(T,T)>0
def bouche(M,ok):
    i=distance_transform_edt(~ok,return_distances=False,return_indices=True); return M[:,i[0],i[1]]
def tangentes(N):
    """le fil du polissage : de haut en bas le long des membres"""
    a=nrm(np.array([0,1,.07])); t=a-N*(N@a)[:,None]; l=np.linalg.norm(t,axis=1); t[l<.02]=[1,0,0]; return nrm(t)
def tranche(L,ep=.0024):
    """épaisseur de la tôle : une bande rentrante le long des bords découpés"""
    P,N,F=L['P'],L['N'],L['F']; g=np.round(L['C'][:,2]*32).astype(int); _,inv=np.unique(np.c_[np.round(P,5),g],axis=0,return_inverse=True); inv=inv.ravel(); f=inv[F]; e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); q=inv[e]; n=q.max()+1; cle=np.sort(q,1)@[n,1]; u,k,c=np.unique(cle,return_index=True,return_counts=True); b=e[k[c==1]]; b=b[(g[b[:,0]]>0)]
    if not len(b): return L
    # conormale moyenne de chaque point du bord
    d=nrm(P[b[:,1]]-P[b[:,0]]); co=nrm(np.cross(d,N[b[:,0]]+N[b[:,1]])); M=np.zeros((n,3)); 
    for i in range(3): M[:,i]=np.bincount(inv[b[:,0]],co[:,i],minlength=n)+np.bincount(inv[b[:,1]],co[:,i],minlength=n)
    M=nrm(M)[inv]; v,iv=np.unique(b,return_inverse=True); iv=iv.reshape(-1,2); m=len(P); r=len(v); add=lambda a:np.concatenate([a,a[v],a[v],a[v]])
    out={k:add(L[k]) for k in L if k!='F'}; out['P'][m:m+r]=P[v]; out['N'][m:m+r]=nrm(N[v]*.55+M[v]); out['P'][m+r:m+2*r]=P[v]-N[v]*ep*.55+M[v]*.0004; out['N'][m+r:m+2*r]=nrm(M[v]-N[v]*.1); out['P'][m+2*r:]=P[v]-N[v]*ep; out['N'][m+2*r:]=nrm(M[v]-N[v]*.7)
    a,c=iv[:,0],iv[:,1]; FF=[F]
    for h in(0,1): A,B_=m+h*r+a,m+h*r+c; A2,B2=A+r,B_+r; FF+=[np.stack([A,A2,B_],1),np.stack([B_,A2,B2],1)]
    out['F']=np.concatenate(FF); return out
def gris(a,f,q=92): Image.fromarray(np.clip(a*255+.5,0,255).astype(np.uint8),'L').save(f,quality=q,method=5)
def cuit(n,casque):
    t0=time.time(); H=np.load(f'../prepare/{n}-cuisson.npz'); L,joints=lire2(f'../prepare/{n}-leger.glb'); T=2048 if casque else 4096; S='../../public/modeles/'
    if L.get('N') is None: raise SystemExit('normales absentes')
    L['N']=nrm(L['N']); 
    if not casque: L=tranche(L)
    TG=tangentes(L['N']); F0=L['F']
    # carte : normales du modèle complet, puis repère interpolé du modèle léger
    w,ch=etale(H['UV'],H['F'],H['N'],T); w=w/np.maximum(np.sqrt((w*w).sum(0)),1e-6); w=bouche(w,ch); nl=(np.arange(len(F0))<len(F0)); fr,cl=etale(L['UV'],F0[:H['F'].shape[0]] if False else F0,np.c_[L['N'],TG],T,160)
    N=fr[:3]; N=N/np.maximum(np.sqrt((N*N).sum(0)),1e-6); t=fr[3:]; t=t-N*(t*N).sum(0); t=t/np.maximum(np.sqrt((t*t).sum(0)),1e-6); b=np.cross(N,t,axis=0); x,y,z=(w*t).sum(0),(w*b).sum(0),(w*N).sum(0); ec=np.degrees(np.arccos(np.clip(z[cl],-1,1))); ok=cl&(z>.25); m=np.stack([x,y]); m=bouche(m,ok); aire,ca=etale(H['UV'],H['F'],H['aire'],T//2 if not casque else T); mat,_=etale(H['UV'],H['F'],H['mat'],T//2 if not casque else T); aire=bouche(aire,ca); mat=bouche(mat,ca)
    ma=mat[1]; ma=np.kron(ma,np.ones((2,2),np.float32)) if not casque else ma; m*=1-ma; m=gaussian_filter(m,(0,.6,.6)); code=lambda v:np.sign(v)*np.sqrt(np.abs(v))*.5+.5; gris(code(m[0]),S+n+'-nx.webp'); gris(code(m[1]),S+n+'-ny.webp')
    im=lambda a,f,q:Image.fromarray((np.clip(np.moveaxis(a,0,2),0,1)*255+.5).astype(np.uint8)).save(f,quality=q,method=5); im(aire,S+n+'-aire.webp',90); im(mat,S+n+'-masque.webp',88)
    brut=lire(f'../brut/{n}.glb')['img'][0]; brut.resize((4096 if n=='mailles' else 512 if casque else 2048,)*2,Image.LANCZOS).save(S+n+'-teinte.webp',quality=84,method=5)
    p=dict(nom='casque' if casque else 'armure',T=np.c_[TG,np.ones(len(TG))],**{k:L[k] for k in L}); ecrire_t(f'../prepare/{n}-leger.glb',[p],joints); print(n,'triangles',len(F0),'écart moyen',round(float(ec.mean()),1),'°, couverture',round(float(ok.mean()),2),round(time.time()-t0),'s',flush=True)
