"""Champs de peau d'une monture, calculés sur le modèle complet soudé : lissage, globes des yeux, occlusion, sens et longueur du poil, zones."""
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components
def nrm(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
def ss(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def lisse(A,Q,n,poids,lam=.5,mu=-.53):
    """lissage qui garde le volume (Taubin) : efface les vaguelettes du générateur, garde les muscles"""
    S=Q.copy()
    for _ in range(n): S=S+lam*(A@S-S); S=S+mu*(A@S-S)
    return Q+(S-Q)*poids[:,None]
def fond(A,Q,n,poids):
    """fait fondre un relief sculpté (crinière, toupet) vers la peau"""
    S=Q.copy(); p=poids[:,None]
    for _ in range(n): S=S+p*.9*(A@S-S)
    return S
def membrane(A,Q,k):
    """remplace la zone k par la peau tendue sur son bord (surface harmonique) : supprime une mèche sculptée"""
    from scipy.sparse import identity; from scipy.sparse.linalg import splu
    i=np.where(k)[0]; o=np.where(~k)[0]; L=(identity(len(Q),format='csr')-A.tocsr())[i]; lu=splu((L[:,i]+1e-7*identity(len(i))).tocsc()); b=-(L[:,o]@Q[o]); S=Q.copy()
    for c in range(3): S[i,c]=lu.solve(b[:,c])
    return S
# contour de l'ouverture de chaque œil (z,y) relevé sur les vues agrandies, rayon du globe en mètres
YEUX={'cheval':(.0235,[(-1.3033,1.8108),(-1.3133,1.8192),(-1.3233,1.8245),(-1.335,1.8267),(-1.3403,1.825),(-1.3408,1.8167),(-1.3367,1.8075),(-1.33,1.8003),(-1.325,1.8008),(-1.3158,1.8042),(-1.3075,1.8083)]),
 'poney':(.0225,[(-1.1827,1.3905),(-1.1938,1.3983),(-1.2063,1.4038),(-1.2163,1.4047),(-1.2238,1.401),(-1.2255,1.393),(-1.2213,1.3813),(-1.2113,1.371),(-1.2055,1.3713),(-1.1938,1.3772),(-1.1863,1.3838)]),
 'vache':(.0205,[(-1.205,1.3555),(-1.215,1.3572),(-1.225,1.36),(-1.2333,1.361),(-1.2337,1.3555),(-1.2308,1.3447),(-1.2292,1.3372),(-1.225,1.3372),(-1.215,1.3405),(-1.2092,1.3447),(-1.2058,1.3505)]),
 'taureau':(.0225,[(-1.1583,1.2105),(-1.1683,1.2155),(-1.18,1.2213),(-1.1917,1.2238),(-1.2,1.223),(-1.2025,1.2147),(-1.2,1.2055),(-1.1958,1.1972),(-1.19,1.1972),(-1.175,1.2005),(-1.1633,1.2055)])}
def dpoly(p,V):
    """distance signée au contour (négative dedans)"""
    V=np.array(V); d=np.full(len(p),9.); c=np.zeros(len(p),bool)
    for i in range(len(V)):
        a,b=V[i],V[i-1]; e=b-a; w=p-a; t=np.clip(w@e/(e@e),0,1); d=np.minimum(d,np.linalg.norm(w-t[:,None]*e,axis=1)); k=((a[1]>p[:,1])!=(b[1]>p[:,1]))&(p[:,0]<(b[0]-a[0])*(p[:,1]-a[1])/((b[1]-a[1]) or 1e-9)+a[0]); c^=k
    return np.where(c,-d,d)
def yeux(n,Q,A,N):
    """pose un globe sous les paupières, puis creuse l'œil sculpté derrière lui"""
    R,V=YEUX[n]; out=[]; enf=np.zeros(len(Q)); cz,cy=np.mean(V,0); dp=dpoly(Q[:,[2,1]],V)
    for c in (1,-1):
        v0=(np.hypot(Q[:,2]-cz,Q[:,1]-cy)<.03)&(Q[:,0]*c>.02); xm=np.median(Q[v0&(dp<-.004),0]*c); g=(dp<-.0006)&(np.abs(Q[:,0]*c-xm)<.02); k=(dp<-.0045)&g; X=Q[k]; m=X.mean(0); nn=nrm((N[k]).mean(0)[None])[0]; C=m-nn*R
        for _ in range(80):  # centre au sens des moindres carrés, rayon fixé
            v=X-C; l=np.linalg.norm(v,axis=1,keepdims=True); C=C+((l-R)*v/l).mean(0)*1.5
        res=float(np.abs(np.linalg.norm(X-C,axis=1)-R).max()); h=ss(-.0004,-.0022,dp)*g*.0062; Q=Q-nrm(Q-C)*h[:,None]; enf=np.maximum(enf,h/.0062)
        out.append(dict(c=[round(float(v),5) for v in C],r=R,n=[round(float(v),4) for v in nn],ecart=round(res*1000,2),nb=int(k.sum())))
    return Q,out,enf
def occlusion(Q,F,N,nd=140,pas=.008):
    """visibilité du ciel et du sol, par projections successives"""
    P=np.concatenate([Q,Q[F].mean(1)]); i=np.arange(nd)+.5; ph=np.arccos(1-2*i/nd); th=np.pi*(1+5**.5)*i; D=np.c_[np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)]; V=np.zeros(len(Q)); W=np.zeros(len(Q))
    for d in D:
        p=1. if d[1]>-.1 else .35; a=nrm(np.cross(d,[0,1,0] if abs(d[1])<.9 else [1,0,0])[None])[0]; b=np.cross(d,a); u=((P@a)/pas).astype(int); v=((P@b)/pas).astype(int); u-=u.min()-2; v-=v.min()-2; w=u.max()+3; h=v.max()+3; z=P@d; G=np.full(w*h,-9.); np.maximum.at(G,v*w+u,z); G=G.reshape(h,w)
        M=G.copy()  # bouche les trous d'une case
        for s in((0,1),(0,-1),(1,0),(-1,0)): M=np.maximum(M,np.where(G<-8,np.roll(G,s,(0,1)),G))
        c=np.clip(N@d,0,1)*p; vis=np.clip(1-(M[v[:len(Q)],u[:len(Q)]]-z[:len(Q)]-.022)/.03,0,1); V+=c*vis; W+=c
    return V/np.maximum(W,1e-6)
# sens du poil : une direction par os, un rayonnement autour de l'épi du front, des épis en spirale au flanc et au poitrail
def flux(n,Q,N,A,W,os_,J,e,s,yeux_):
    noms=[o[0] for o in os_]; D=np.zeros((len(Q),3)); lat=np.abs(N[:,0])
    for i,(nom,pa,a,b,*_) in enumerate(os_):
        ax=nrm((b-a)[None])[0]; d=np.tile(ax,(len(Q),1))
        if nom in('dos','reins','bassin','garrot'): d=np.c_[np.zeros(len(Q)),-.16-.75*lat,np.ones(len(Q))]
        elif nom.startswith('enc'): d=-ax+np.c_[np.zeros(len(Q)),-.55*lat,.15*lat]
        elif nom[:5]=='omopl' or nom[:4]=='bras': d=np.tile(nrm(np.array([[0,-1.,.45]]))[0],(len(Q),1))
        elif nom.startswith('femur'): d=np.tile(nrm(np.array([[0,-.9,.55]]))[0],(len(Q),1))
        elif nom.startswith('tibia') or nom.startswith('avant'): d=ax+np.array([0,-.25,.12])
        elif nom in('tete','machoire'):
            fr=J['tete']+(e['mu'][1]*s*np.array([0,1,0])+np.array([0,0,-e['mu'][0]*s])-J['tete'])*.30; k=np.where((abs(Q[:,0])<.02)&(np.hypot(Q[:,1]-fr[1],Q[:,2]-fr[2])<.16*s))[0]; k=k[np.argmax((Q[k]-fr)@np.array([0,.62,-.78]))]; ep=Q[k]; r=Q-ep; tr=ax if nom=='tete' else nrm((np.array([0,e['mu'][1]*s,-e['mu'][0]*s])-J['tete'])[None])[0]
            d=nrm(r)*1.+tr*.35; J['_epi']=ep
        D+=W[:,i:i+1]*nrm(d)
    # épis
    def epi(c,r,sens):
        nonlocal D; v=Q-c; l=np.linalg.norm(v,axis=1); p=ss(r,r*.35,l)[:,None]; nn=N; ra=nrm(v-nn*np.einsum('ij,ij->i',v,nn)[:,None]); D=nrm(D)*(1-p)+p*nrm(ra*.75+sens*np.cross(nn,ra)*.75)
    for c in(1,-1):
        z=.5*(-e['re'][0]*s)+.5*J['femurD'][2]-.03*s; y=.5*J['tibiaD'][1]+.5*J['reins'][1]-.02*s; k=np.where((np.hypot(Q[:,2]-z,Q[:,1]-y)<.03*s)&(Q[:,0]*c>0))[0]; epi(Q[k[np.argmax(Q[k,0]*c)]],.055*s,c)
        k=np.where((abs(Q[:,0]-c*.045*s)<.015*s)&(abs(Q[:,1]-(J['omoplateD'][1]*.35+J['brasD'][1]*.65))<.02*s))[0]; epi(Q[k[np.argmin(Q[k,2])]],.045*s,-c)
    T=nrm(D-N*np.einsum('ij,ij->i',D,N)[:,None]); T0=T.copy(); f=np.linalg.norm(D-N*np.einsum('ij,ij->i',D,N)[:,None],axis=1)/np.maximum(np.linalg.norm(D,axis=1),1e-6); f=np.clip(f,.02,1)[:,None]
    for _ in range(40): T=(A@T)+.18*f*T0; T=nrm(T-N*np.einsum('ij,ij->i',T,N)[:,None])
    return T
def composantes(F,k,n):
    """composantes connexes des sommets retenus par le masque k"""
    from scipy.sparse import coo_matrix
    f=F[k[F].all(1)]; e=np.concatenate([f[:,:2],f[:,1:]]); c,l=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)),directed=False); return np.where(k,l,-1)
