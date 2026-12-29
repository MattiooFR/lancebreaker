"""Relief fin d'une monture, exprimé dans le repère du poil (x = en travers, y = dans le sens de pousse) : aucune couture visible.
Bleu = détail peint du modèle d'origine, débarrassé de la lumière cuite. detail_monture.py nom[:taille] … -> public/pelage/<nom>-relief.webp"""
import sys,json,struct,numpy as np; from glb import *; from detail import pose,nrm; from scipy.ndimage import distance_transform_edt,gaussian_filter
def extra(f,noms=('_FLUX',)):
    b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[20+n+8:]; at=j['meshes'][0]['primitives'][0]['attributes']; o=[]
    for k in noms:
        a=j['accessors'][at[k]]; v=j['bufferViews'][a['bufferView']]; c=NC[a['type']]; st=v.get('byteStride',4*c); r=np.frombuffer(B,np.uint8,a['count']*st-(st-4*c),v.get('byteOffset',0)+a.get('byteOffset',0)); o.append(np.lib.stride_tricks.as_strided(r,(a['count'],4*c),(st,1)).copy().view(np.float32).reshape(-1,c).astype(float))
    return o
def bruit(p,g):
    """bruit doux en trois dimensions (valeurs aux coins d'une grille, mélange lissé)"""
    i=np.floor(p).astype(int); f=p-i; f=f*f*f*(f*(f*6-15)+10); o=0
    for k in range(8):
        d=np.array([k&1,k>>1&1,k>>2&1]); j=(i+d)&31; w=np.prod(np.where(d,f,1-f),axis=1); o=o+w*g[j[:,0],j[:,1],j[:,2]]
    return o
def veines(P,n,t,b,force):
    """pente des veines sous la peau : un réseau de lignes d'épaisseur constante, qui s'efface par endroits"""
    g=np.random.default_rng(4).normal(size=(32,32,32)).astype(np.float32); f=np.array([7.5,5.5,7.5]); gau=np.array([3.,2.,1.])
    def champ(q): return bruit(q*f+.55*np.stack([bruit(q*13+k*9,g) for k in range(3)],1),g)
    e=.0012; c=champ(P); db=(champ(P+b*e)-champ(P-b*e))/(2*e); dt=(champ(P+t*e)-champ(P-t*e))/(2*e); G=np.sqrt(db*db+dt*dt)+2.; d=c/G; s_=.0042; h=np.exp(-(d/s_)**2); m=np.clip(bruit(P*4.3+gau,g)*.9+.35,0,1)*np.clip((G-3.5)/3.,0,1)*force; k=-2*d/s_**2*h*.00125*m; return k*db/G,k*dt/G
def fais(nom,T=2048):
    H=lire(f'../prepare/{nom}.glb'); L=lire(f'../prepare/{nom}-leger.glb'); t,=extra(f'../prepare/{nom}-leger.glb'); F=L['F']; fo=np.load(f'../prepare/{nom}-fond.npy')
    nh,ch=pose(H['UV'],H['F'],np.concatenate([H['N'],fo],1)[H['F']],T); v,cl=pose(L['UV'],F,np.concatenate([L['N'],t,L['P'],extra(f'../prepare/{nom}-leger.glb',('_PEAU',))[0]],1)[F],T,160); P=v[:,:,6:9]; pe=v[:,:,9:13]; n=nrm(v[:,:,:3]); t=v[:,:,3:6]; t=nrm(t-n*(t*n).sum(2,keepdims=True)); b=np.cross(n,t); w=nrm(nh[:,:,:3]); x=(w*b).sum(2); y=(w*t).sum(2)
    Lp=pe[:,:,3]**2*.05; s0={'cheval':1.86,'poney':1.34,'vache':1.43,'taureau':1.5}[nom]; Y=P[:,:,1]/s0; Z=P[:,:,2]/s0; ss=lambda a,b_,q:np.clip((q-a)/(b_-a),0,1)
    fo_=np.maximum.reduce([ss(-.60,-.66,Z)*ss(1.02,.94,Y)*.9, ss(.72,.60,Y)*ss(.20,.28,Y)*1., ss(-.40,-.2,Z)*ss(.80,.70,Y)*.7])*ss(.022,.010,Lp)*(1-pe[:,:,0]*.7)*{'cheval':1.,'poney':.45,'vache':.6,'taureau':.75}[nom]
    k=cl&(fo_>.02); vb,vt=veines(P[k],n[k],t[k],b[k],fo_[k]); x[k]-=vb; y[k]-=vt; print('  veines : pente la plus forte',round(float(np.hypot(vb,vt).max()),3))
    im=np.asarray(Image.open(f'../prepare/{nom}.webp').convert('RGB').resize((T,T),Image.LANCZOS)).astype(float).mean(2)/255; ba=nh[:,:,3+(nom=='vache')]; d=np.log2(np.clip(im/np.maximum(ba,.02),.25,4)); 
    if nom=='vache': bord=nh[:,:,5]*(1-nh[:,:,5])*4; d=d*(1-np.clip(bord*1.5,0,.85))
    ok=ch&cl; R=np.stack([x,y,d],2); R[~ok]=0; i=distance_transform_edt(~ok,return_distances=False,return_indices=True); R=R[tuple(i)]; R[:,:,0]=gaussian_filter(R[:,:,0],.6); R[:,:,1]=gaussian_filter(R[:,:,1],.6)
    o=np.stack([np.clip(R[:,:,0],-1,1)*.5+.5,np.clip(R[:,:,1],-1,1)*.5+.5,np.clip(R[:,:,2]*.35+.5,0,1)],2); Image.fromarray((o*255+.5).astype(np.uint8)).save(f'../../public/pelage/{nom}-relief.webp',quality=93,method=5,use_sharp_yuv=True); print(nom,'couverture',round(ok.mean(),2),'pente moyenne',round(float(np.degrees(np.arcsin(np.clip(np.hypot(x,y)[ok],0,1))).mean()),2),'°',flush=True)
if __name__=='__main__':
    for a in sys.argv[1:]: x=a.split(':'); fais(x[0],int(x[1]) if len(x)>1 else 2048)
