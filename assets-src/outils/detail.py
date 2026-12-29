"""Relief fin : le modèle complet est reporté dans une carte de relief pour le modèle léger. detail.py nom[:taille] …"""
import sys,numpy as np; from glb import *; from scipy.ndimage import distance_transform_edt,gaussian_filter
def lit(f): return lire(f)
def grille(k):  # points barycentriques réguliers
    a=[(i+1/3,j+1/3) for i in range(k) for j in range(k-i)]+[(i+2/3,j+2/3) for i in range(k-1) for j in range(k-1-i)]; a=np.array(a)/k; return np.c_[1-a.sum(1),a]
def pose(UV,F,V,T,k_max=40):
    """V : valeurs aux trois coins (n,3,c) ; renvoie carte (T,T,c) moyenne et couverture"""
    t=(UV%1.0000001)*T; p=t[F]; e=np.max([np.linalg.norm(p[:,i]-p[:,i-1],axis=1) for i in range(3)],0); k=np.clip(np.ceil(e*1.25).astype(int),1,k_max); c=V.shape[2]; S=np.zeros((T*T,c)); n=np.zeros(T*T)
    ok=e<T*.4
    for K in np.unique(k):
        i=np.where((k==K)&ok)[0]; g=grille(K)
        for b in np.array_split(i,max(1,len(i)*len(g)//4000000+1)):
            q=np.einsum('gi,nic->ngc',g,p[b]).reshape(-1,2).astype(int)%T; v=np.einsum('gi,nic->ngc',g,V[b]).reshape(-1,c); id=q[:,1]*T+q[:,0]
            n+=np.bincount(id,minlength=T*T)
            for j in range(c): S[:,j]+=np.bincount(id,v[:,j],minlength=T*T)
    return S.reshape(T,T,c)/np.maximum(n,1).reshape(T,T,1),n.reshape(T,T)>0
def nrm(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
def fais(nom,T=2048):
    H=lit(f'../prepare/{nom}.glb'); L=lit(f'../prepare/{nom}-leger.glb'); NH=normales(H['P'],H['F']) if False else H['N']; NL=L['N']; F=L['F']
    nh,ch=pose(H['UV'],H['F'],NH[H['F']],T); 
    P,U=L['P'][F],L['UV'][F]; q0,q1=P[:,1]-P[:,0],P[:,2]-P[:,0]; s0,s1=U[:,1]-U[:,0],U[:,2]-U[:,0]; nc=NL[F]
    a=np.cross(q1[:,None],nc); b=np.cross(nc,q0[:,None]); tx=a*s0[:,None,:1]+b*s1[:,None,:1]; bx=a*s0[:,None,1:]+b*s1[:,None,1:]; m=np.maximum((tx**2).sum(-1),(bx**2).sum(-1)).max(1)**.5; m=np.maximum(m,1e-12)[:,None,None]
    v,cl=pose(L['UV'],F,np.concatenate([nc,tx/m,bx/m],2),T,140); n,t,b=v[:,:,:3],v[:,:,3:6],v[:,:,6:]; n=nrm(n); s=1/np.maximum(np.sqrt(np.maximum((t*t).sum(2),(b*b).sum(2))),1e-6)[:,:,None]; t=t*s; b=b*s
    w=nrm(nh); # w = x t + y b + z n (t,b perpendiculaires à n)
    g11=(t*t).sum(2); g12=(t*b).sum(2); g22=(b*b).sum(2); r1=(w*t).sum(2); r2=(w*b).sum(2); d=np.maximum(g11*g22-g12**2,1e-5); x=(r1*g22-r2*g12)/d; y=(r2*g11-r1*g12)/d; z=np.maximum((w*n).sum(2),.15)
    R=nrm(np.stack([x,y,z],2)); ok=ch&cl&(np.abs(x)<3)&(np.abs(y)<3); R[~ok]=0; i=distance_transform_edt(~ok,return_distances=False,return_indices=True); R=R[tuple(i)]
    for c in range(2): R[:,:,c]=gaussian_filter(R[:,:,c],.55)
    R=nrm(R); Image.fromarray(np.clip((R*.5+.5)*255+.5,0,255).astype(np.uint8)).save(f'../../public/modeles/{nom}-relief.webp',quality=90); print(nom,'couverture',round(ok.mean(),2),'écart moyen',round(float(np.degrees(np.arccos(np.clip(R[ok][:,2],-1,1))).mean()),1),'°',flush=True)
if __name__=='__main__':
  for a in sys.argv[1:]: x=a.split(':'); fais(x[0],int(x[1]) if len(x)>1 else 2048)
