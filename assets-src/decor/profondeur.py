"""Relief de chaque spectateur, estimé par Depth Anything V2 Small (Apache 2.0, modèle déjà en cache local, aucun envoi).
usage : <python avec torch et transformers> profondeur.py ; écrit foule/relief/<planche>-<personne>-<pose>.npz (profondeur 0..1)"""
import os, sys, cv2, numpy as np, torch
os.environ['HF_HUB_OFFLINE']='1'
from transformers import AutoModelForDepthEstimation
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import foule as F
SORT=f'{F.ICI}/foule/relief'; os.makedirs(SORT,exist_ok=True)
dev='mps'; mod=AutoModelForDepthEstimation.from_pretrained('depth-anything/Depth-Anything-V2-Small-hf').to(dev).eval()
moy=np.array([.485,.456,.406],np.float32); ec=np.array([.229,.224,.225],np.float32)
for nom in F.COMMUN+F.COUR:
    for i,poses in enumerate(F.decoupe(nom)):
        for l,s in enumerate(poses):
            c,al=s['c'],s['al']; h,w=al.shape; m=40
            rgb=np.full((h+m,w+2*m,3),118,np.float32); rgb[m:,m:m+w]=c*al[...,None]+118*(1-al[...,None]); rgb=rgb[...,::-1]/255
            H,W=rgb.shape[:2]; k=700/H; tw,th=max(14,int(round(W*k/14))*14),int(round(H*k/14))*14
            x=cv2.resize(rgb.astype(np.float32),(tw,th),interpolation=cv2.INTER_AREA); x=((x-moy)/ec).transpose(2,0,1)[None]
            with torch.no_grad(): d=mod(pixel_values=torch.from_numpy(x.astype(np.float32)).to(dev)).predicted_depth[0].cpu().numpy()
            d=cv2.resize(d,(W,H),interpolation=cv2.INTER_CUBIC)[m:,m:m+w]
            q=d[al>.9]; lo,hi=np.percentile(q,[3,99.5]); d=np.clip((d-lo)/(hi-lo+1e-6),0,1.05)
            np.savez_compressed(f'{SORT}/{nom}-{i}-{l}.npz',d=(np.clip(d,0,1)*65535).astype(np.uint16))
    print(nom,flush=True)
