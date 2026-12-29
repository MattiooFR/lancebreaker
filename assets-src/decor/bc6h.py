"""Ciels EXR -> BC6H (HDR compressé que la carte graphique lit telle quelle : 1 octet par point au lieu de 8, rien à décoder au chargement), rangé en gzip.
Modes à une région (11 à 14), le meilleur pour chaque carré de 4 x 4 ; l'erreur est mesurée après décodage. usage : python3 bc6h.py ciel-*.exr dossier_sortie"""
import os; os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import cv2, numpy as np, sys, gzip
cv2.setNumThreads(4); P=np.array([0,4,9,13,17,21,26,30,34,38,43,47,51,55,60,64],np.int64); MODES=((3,10,10),(7,11,9),(11,12,8),(15,16,4))   # code, bits de la base, bits de l'écart
def deq(q,b): return q if b>=15 else np.where(q==0,0,np.where(q==(1<<b)-1,65535,((q<<16)+32768)>>b))
def quant(v,b): return np.clip(np.rint(v if b>=15 else (v*(1<<b)-32768)/65536),0,(1<<b)-1).astype(np.int64)
def essai(X,A,B,code,b,dl):
    a,c=quant(A,b),quant(B,b); lim=1<<(dl-1)
    if dl<b: c=a+np.clip(c-a,-lim,lim-1); c=np.clip(c,0,(1<<b)-1)
    pal=(deq(a,b)[:,None]*(64-P)[None,:,None]+deq(c,b)[:,None]*P[None,:,None]+32)>>6            # n,16,3
    d=((X[:,:,None]-pal[:,None])**2).sum(-1); i=d.argmin(-1); e=np.take_along_axis(d,i[...,None],-1)[...,0].sum(-1)
    s=i[:,0]>7; a2=np.where(s[:,None],c,a); c2=np.where(s[:,None],a,c); i=np.where(s[:,None],15-i,i)          # le premier point n'a que 3 bits
    if dl<b: bad=((c2-a2)<-lim)|((c2-a2)>lim-1); e=np.where(bad.any(-1),np.inf,e)
    return a2,c2,i,e
def bloc(X):
    m=X.mean(1); D=X-m[:,None]; C=np.einsum('nki,nkj->nij',D,D); w,V=np.linalg.eigh(C); ax=V[:,:,2]; t=np.einsum('nki,ni->nk',D,ax); A=m+ax*t.min(1)[:,None]; B=m+ax*t.max(1)[:,None]
    n=len(X); best=np.full(n,np.inf); mo=np.zeros(n,int); ra=np.zeros((n,3),np.int64); rc=ra.copy(); ri=np.zeros((n,16),np.int64)
    for tour in range(2):
        for k,(code,b,dl) in enumerate(MODES):
            a,c,i,e=essai(X,np.clip(A,0,65535),np.clip(B,0,65535),code,b,dl); g=e<best; best=np.where(g,e,best); mo[g]=k; ra[g]=a[g]; rc[g]=c[g]; ri[g]=i[g]
        w=P[ri]/64; aa=((1-w)**2).sum(1); bb=(w*w).sum(1); ab=(w*(1-w)).sum(1); de=aa*bb-ab*ab; ok=de>1e-6; de=np.where(ok,de,1); xa=((1-w)[...,None]*X).sum(1); xb=(w[...,None]*X).sum(1)   # moindres carrés, puis second passage
        A=np.where(ok[:,None],(xa*bb[:,None]-xb*ab[:,None])/de[:,None],A); B=np.where(ok[:,None],(xb*aa[:,None]-xa*ab[:,None])/de[:,None],B)
    return mo,ra,rc,ri,best
def range_bits(mo,a,c,i):
    n=len(mo); bits=np.zeros((n,128),np.uint8)
    for k,(code,b,dl) in enumerate(MODES):
        s=np.where(mo==k)[0]
        if not len(s): continue
        o=np.zeros((len(s),128),np.uint8); p=0
        def met(v,nb):
            nonlocal p
            for q in range(nb): o[:,p]=(v>>q)&1; p+=1
        met(np.full(len(s),code),5); A,C=a[s],c[s]
        for ch in range(3): met(A[:,ch],10)
        for ch in range(3):
            met((C[:,ch]-A[:,ch])&((1<<dl)-1) if dl<b else C[:,ch],dl)
            for q in range(b-1,9,-1): o[:,p]=(A[:,ch]>>q)&1; p+=1
        assert p==65
        for t in range(16): met(i[s][:,t],3 if t==0 else 4)
        bits[s]=o
    return np.packbits(bits,axis=1,bitorder='little')
for f in sys.argv[1:-1]:
    v=cv2.imread(f,cv2.IMREAD_UNCHANGED).astype(np.float32)[...,2::-1]; H,W=v.shape[:2]; h2=(H+3)//4*4; v=np.concatenate([v,np.repeat(v[-1:],h2-H,0)]); x=np.clip(v,0,65000).astype(np.float16).view(np.uint16).astype(np.float64)*64/31
    X=x.reshape(h2//4,4,W//4,4,3).transpose(0,2,1,3,4).reshape(-1,16,3); sortie=[]; err=0; compte=np.zeros(4,int)
    for k in range(0,len(X),20000):
        mo,a,c,i,e=bloc(X[k:k+20000]); err+=e.sum(); compte+=np.bincount(mo,minlength=4); sortie.append(range_bits(mo,a,c,i))
    d=np.concatenate(sortie).T.tobytes();   # rangés octet par octet : 17 % de moins une fois comprimés, sans perte
    s=os.path.join(sys.argv[-1],os.path.basename(f)[:-4]+'.bc6'); open(s,'wb').write(gzip.compress(d,9,mtime=0))
    print(os.path.basename(f),W,h2,'écart moyen %.2f %% d\'une octave'%(np.sqrt(err/X.size)*31/64/1024*100),'modes',compte,os.path.getsize(s)//1024,'Ko',flush=True)
