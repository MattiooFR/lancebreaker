"""Environnement d'éclairage de la nuit : ajoute au ciel les reflets des feux (deux rangées) et de la lune, pour que l'acier noir ait quelque chose à refléter.
Le ciel visible (ciel-nuit.exr) n'est pas touché. usage : python3 env_nuit.py (repart de env-nuit-base.exr)"""
import os; os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import cv2, numpy as np, json, shutil
ICI=os.path.dirname(os.path.abspath(__file__)); PUB=os.path.join(ICI,'../../public/decor'); BASE=ICI+'/env-nuit-base.exr'
if not os.path.exists(BASE): shutil.copy(PUB+'/env-nuit.exr',BASE)
e=cv2.imread(BASE,cv2.IMREAD_UNCHANGED).astype(np.float32)[...,:3]; H,W=e.shape[:2]; y,x=np.mgrid[0:H,0:W]; az=(x+.5)/W*2*np.pi-np.pi; el=np.pi/2-(y+.5)/H*np.pi
D=np.stack([np.cos(el)*np.cos(az),np.sin(el),np.cos(el)*np.sin(az)],-1)
def tache(d,ang,rad,coul):
    d=np.array(d,np.float32); d/=np.linalg.norm(d); c=np.clip((D*d).sum(-1),-1,1); return np.exp(-(np.arccos(c)/ang)**2)[...,None]*rad*np.array(coul[::-1],np.float32)
FEU=(1,.44,.13)
for s in (-1,1):
    for z in np.arange(-52,53,8.):
        g=abs(z)>40; p=(s*(4.5 if g else 7),(.1 if g else .8),z); d=np.linalg.norm(p); e+=tache(p,max(.028,(.55 if g else .28)/d*1.3),1.7 if g else 1.7,FEU)
    e+=tache((s,.02,0),.42,.030,(1,.55,.25))      # public et charpente éclairés par les feux
J=json.load(open(PUB+'/ciels.json'))['nuit']; e+=tache(J['soleil'],.075,2.4,(.66,.80,1)); e+=tache(J['soleil'],.55,.055,(.60,.76,1))
cv2.imwrite(PUB+'/env-nuit.exr',e.astype(np.float32),[cv2.IMWRITE_EXR_TYPE,cv2.IMWRITE_EXR_TYPE_HALF,cv2.IMWRITE_EXR_COMPRESSION,cv2.IMWRITE_EXR_COMPRESSION_ZIP]); print(os.path.getsize(PUB+'/env-nuit.exr')//1024,'Ko',e.max())
