# Sources et licences des fichiers

- Montures, armures et casques (public/modeles) : 29 images de référence faites avec GPT Image 2.6, mises en volume par Hunyuan3D 3.1 via Higgsfield (images et fichiers bruts non fournis), puis squelettes, relief et matières calculés ici ; aucune photo de personne réelle
- Sons, musique et voix du héraut (public/son) : ElevenLabs. **Absents du dépôt** : leurs conditions interdisent de diffuser les fichiers séparément du jeu. Chacun fait les siens : docs/SONS.md
- Décor (ciels, matières, tonneau, seau, panier) : Poly Haven, CC0 ; spectateurs, château, arbres, collines, héraldique : images générées avec GPT Image 2.6. Détail dans assets-src/decor/SOURCES.md
- Étoffes (public/etoffes : trame, satin, galon, damas, froissé, taches, douze meubles brodés) : calculées par un script maison à partir de public/decor/heraldique.webp, aucune source extérieure ; écus du menu (ecus.png) : dessinés par le jeu avec scripts/ecus.mjs
- Harnais (public/harnais : cuir, laine) : Poly Haven, CC0 (brown_leather, leather_red_02, fabric_leather_02, caban) ; acier brossé et frise gravée calculés par un script maison, aucune source extérieure
- Pelage, crins et yeux des montures (public/pelage : brins de poil, mèches de crin, relief, sens de pousse, veines) : calculés par des scripts maison (assets-src/outils/poils.py, montures.py, detail_monture.py) à partir des quatre modèles de assets-src/brut, aucune source extérieure
- Code : three.js (MIT) et MuJoCo (Apache 2.0) ; src/render/reconstruction.ts est une copie de TAAUNode.js de three r188 (MIT), avec un seul changement signalé dans le fichier ; src/render/profondeur.ts reprend et corrige DepthOfFieldNode.js de three r188 (MIT) ; texte de la licence MIT : docs/licences/three.js-MIT.txt
- Polices (public/polices) : Alegreya Sans, IM Fell DW Pica et Pirata One, licence SIL Open Font 1.1, textes à côté des fichiers
