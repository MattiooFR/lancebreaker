"""Textures de brins, entièrement calculées (aucune photo) : poil court couché qui se répète, et planche de mèches de crin.
poils.py [court] [crins] -> public/pelage/poil.webp (R pente en travers, G hauteur, B teinte du brin) et crins.webp (R teinte du brin, G couverture, B profondeur dans la mèche)"""
import sys,numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter,zoom
D='../../public/pelage/'
def bruit(n,k,g):  # bruit doux qui se répète
    a=g.normal(size=(k,k)); a=np.pad(a,3,mode='wrap'); f=n/k; z=zoom(a,f,order=3,mode='grid-wrap',grid_mode=True); o=int(3*f); z=z[o:o+n,o:o+n]; return z/z.std()
def court(T=1024,S=2,mm=80.,nb=34000):
    n=T*S; g=np.random.default_rng(3); e=n/mm; ang=bruit(256,7,g)*.11+bruit(256,19,g)*.07; H=np.zeros(n*n,np.float32); Z=np.full(n*n,-1.,np.float32); X=np.zeros(n*n,np.float32); B=np.zeros(n*n,np.float32)
    # touffes : les pointes se rassemblent
    tc=g.random((900,2))*n; from scipy.spatial import cKDTree; t=cKDTree(tc,boxsize=n)
    for bloc in range(8):
        m=nb//8; x0=g.random(m)*n; y0=g.random(m)*n; L=(6.5+5*g.random(m))*e; l=(.075+.055*g.random(m))*e; q=ang[(y0/n*256).astype(int)%256,(x0/n*256).astype(int)%256]+g.normal(size=m)*.075; cb=g.normal(size=m)*.10; idn=g.random(m); cou=g.random(m)*.55
        px=(x0+np.sin(q)*L)%n; py=(y0+L)%n; _,i=t.query(np.c_[px,py]); dx=(tc[i,0]-px+n/2)%n-n/2; dx=np.clip(dx,-22*S/2,22*S/2)*.55
        ns=int(L.max()/.8)+1; s=(np.arange(ns)+.5)/ns; w=int(np.ceil(l.max()))+1; o=np.arange(-w,w+1)
        for a in range(0,ns,32):
            u=s[None,a:a+32]; xc=x0[:,None]+np.sin(q)[:,None]*L[:,None]*u+cb[:,None]*L[:,None]*u*u+dx[:,None]*u**1.6; yc=y0[:,None]+L[:,None]*u; hw=l[:,None]*np.minimum(1,(1.02-u)*2.6)**.7
            xi=np.floor(xc)[:,:,None]+o; d=(xi+.5-xc[:,:,None])/np.maximum(hw[:,:,None],.3); k=np.abs(d)<=1; h=(cou[:,None]+.45*np.sin(np.minimum(u*1.25,1)*np.pi/2)**1.2)[:,:,None]*1.; z=(h-.05*d*d)[k]
            ix=(np.broadcast_to(np.floor(yc)[:,:,None],d.shape)[k].astype(np.int64)%n)*n+(xi[k].astype(np.int64)%n); r=np.argsort(z); ix=ix[r]; z=z[r]; gd=np.zeros(len(z),bool); v,p=np.unique(ix[::-1],return_index=True); p=len(ix)-1-p; ok=z[p]>Z[v]; v=v[ok]; p=p[ok]
            Z[v]=z[p]; X[v]=d[k][r][p]*.8+np.broadcast_to(np.sin(q)[:,None,None],d.shape)[k][r][p]*.9; B[v]=(np.broadcast_to((.30+.70*idn)[:,None,None],d.shape)[k]*np.broadcast_to((.58+.42*np.minimum(u*1.6,1))[:,:,None],d.shape)[k])[r][p]
    f=lambda a:a.reshape(T,S,T,S).mean((1,3)); Z=np.clip(Z,0,1); Z=f(Z.reshape(n,n)); X=f(X.reshape(n,n)); B=f(B.reshape(n,n)); lis=gaussian_filter(Z,7,mode='wrap'); Z=np.clip((Z-lis)*1.0+.5+(lis-lis.mean())*1.2,0,1); gx=np.gradient(gaussian_filter(Z,1.6,mode='wrap'),axis=1); X=np.clip(X*.62-gx*5.,-1,1)
    # relief et teinte centrés, pour que l'image lointaine (moyenne) reste neutre
    X-=X.mean(); B=B/B.mean()*.5; o=np.stack([X*.5+.5,Z,np.clip(B,0,1)],2); print('poil hauteur',Z.mean().round(3),Z.std().round(3),'teinte',B.std().round(3)); Image.fromarray((np.clip(o,0,1)*255+.5).astype(np.uint8)).save(D+'poil.webp',lossless=True,method=5)
def crins(W=2048,H=1024,N=8,S=2):
    """huit mèches côte à côte, racine en haut, pointe en bas, de la plus fournie à la plus fine"""
    g=np.random.default_rng(9); w=W*S//N; h=H*S; P=np.zeros((h,W*S,3),np.float32); nb=[150,130,112,92,72,52,32,18]
    for c in range(N):
        z=np.full((h,w),-1.,np.float32); im=np.zeros((h,w,3),np.float32); k=nb[c]; ong=g.normal(size=(6,)); y=np.arange(h)/h
        sous=3+int(g.integers(3)); ce=np.sort(g.random(sous))*.7+.15 # sous-mèches qui se séparent vers la pointe
        for i in range(k):
            a=(i+.5)/k*.80+.10+g.normal()*.02; lo=np.clip(.62+.38*g.random()**.6-.25*abs(a-.5),.3,.995); s=y/lo; j=np.argmin(abs(ce-a)); co=ce[j]*.72+.5*.28; b=a+(co-a)*np.clip(s,0,1)**1.35*(.55+.30*g.random()); on=.020*np.sin(s*(3.2+ong[0]*.3)+ong[1]+c)*s+.010*np.sin(s*(7+2*g.random())+g.random()*6)*s+g.normal()*.018*s*s
            x=(b+on)*w; ep=(1.15+1.05*g.random())*S*np.clip((1-s)*5,0,1)**.6*(s<1); pr=g.random(); t=.45+.55*g.random()
            for d in range(-int(3*S),int(3*S)+1):
                xi=np.floor(x).astype(int)+d; e=(xi+.5-x)/np.maximum(ep/1.,.01); ok=(abs(e)<=1)&(ep>.12)&(xi>=1)&(xi<w-1); yy=np.where(ok)[0]; xx=xi[ok]; zz=pr-.12*e[ok]**2; m=zz>z[yy,xx]; yy=yy[m];xx=xx[m]; z[yy,xx]=zz[m]; im[yy,xx,0]=t*(1-.25*e[ok][m]**2); im[yy,xx,1]=1; im[yy,xx,2]=.25+.75*pr
        P[:,c*w:(c+1)*w]=im
    f=P.reshape(H,S,W,S,3).mean((1,3)); a=f[:,:,1:2]; q=np.where(a>.02,f/np.maximum(a,.02),0)
    # couleur étalée sous les bords transparents : pas de liseré noir dans les réductions
    from scipy.ndimage import distance_transform_edt
    ix=distance_transform_edt(a[:,:,0]<.25,return_distances=False,return_indices=True); proche=q[tuple(ix)]
    flou=np.stack([gaussian_filter(f[:,:,i],(9,3)) for i in range(3)],2); fd=np.where(flou[:,:,1:2]>.04,flou/np.maximum(flou[:,:,1:2],1e-3),proche); o=np.where(a>.25,q,fd); o[:,:,1]=a[:,:,0]; print('couverture par mèche',[round(float(a[:,i*W//N:(i+1)*W//N].mean()),2) for i in range(N)]); Image.fromarray((np.clip(o,0,1)*255+.5).astype(np.uint8)).save(D+'crins.webp',lossless=True,method=5)
if __name__=='__main__':
    a=sys.argv[1:] or ['court','crins']; [globals()[k]() for k in a]
