"""Reliefs du décor en AVIF, chrominance entière : la WebP divise la couleur par deux en taille et abîme les pentes rangées dans le rouge.
Réglage par image : la plus petite qui reste plus proche de l'original que la WebP d'avant (écart moyen, pire zone, chaque canal, détail fin)."""
import os, subprocess
Q={'foule-n':67,'cour-n':68,'lice-n':62,'lice-h':74,'sol-terre-n':60,'sol-neige-n':60,'sol-boue-n':59,'bois-n':55}
def avif(png,nom,pub):
    s=f'{pub}/{nom}.avif'; subprocess.run(['nice','avifenc','-q',str(Q[nom]),'-s','6','-j','3','-d','8','-y','400' if nom.endswith('-h') else '444','-r','full','--cicp','1/13/6',png,s],check=True,capture_output=True)
    print(nom,os.path.getsize(s)//1024,'Ko',flush=True)
