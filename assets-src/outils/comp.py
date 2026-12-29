import sys,numpy as np; from glb import *; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
for n in sys.argv[1:]:
    m=lire(f'../brut/{n}.glb'); P,F=m['P'],m['F']; _,inv=np.unique(np.round(P,5),axis=0,return_inverse=True); inv=inv.ravel(); f=inv[F]; k=inv.max()+1
    e=np.concatenate([f[:,:2],f[:,1:]]); c,l=cc(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(k,k)),False); s=np.bincount(l[f[:,0]],minlength=c); o=np.argsort(-s)
    print(n,'sommets',len(P),'soudés',k,'morceaux',c,'les plus gros',s[o][:12])
