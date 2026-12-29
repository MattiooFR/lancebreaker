# Sources du décor

Les fichiers finis sont dans `public/decor`. Les fichiers de travail cités ici (`ciels/`, `foule/brut/`, `lointain/brut/`, `tissus/brut/`) ne sont pas dans le dépôt.

## Poly Haven, licence CC0 (polyhaven.com)
- Ciels et éclairages : `hilly_terrain_01_puresky` (aube), `overcast_soil_puresky` (plomb, et pluie : retourné, assombri, trouée claire et rideaux de pluie ajoutés par `ciel_pluie.py`), `snow_field_puresky` (neige), `kloppenheim_07_puresky` (nuit). Retouchés par `ciels.py`, gardés en EXR dans `ciels/`, puis compressés pour la carte graphique par `bc6h.py` ; reflets des feux et de la lune ajoutés à l'éclairage de nuit par `env_nuit.py`.
- Matières : `playground_sand`, `brown_mud_02`, `brown_mud_03`, `brown_mud_dry`, `leafy_grass`, `snow_02`, `rough_wood`, `thatch_roof_angled`, `rough_linen`. Préparées par `matieres.py`. Les reliefs les plus lourds sont en AVIF (`avif.py`, réglages et critère dedans), le reste en WebP.
- Modèles : `wine_barrel_01` (tonneau), `wooden_bucket_01` (seau), `wicker_basket_01` (panier).

## Images générées
15 images GPT Image 2.6 (`gpt-image-2.6-sunburst`, qualité haute), aucune photo de personne réelle en référence :
- 9 planches de spectateurs, `foule/brut/` (usage exact dans `foule/brut/journal.txt`) ;
- château, arbres, forêt, collines, `lointain/brut/` ;
- meubles héraldiques et tapisserie, `tissus/brut/`.

## Outil de préparation
Depth Anything V2 Small (licence Apache 2.0), exécuté sur ce Mac par `profondeur.py` : donne leur volume aux spectateurs. Le modèle n'est pas livré avec le jeu.

## Fabriqué ici
Relief de la lice (`relief_lice.py`, à partir des matières ci-dessus), charpente, toiles, herbe, cailloux, paille, crottin, particules, feux : calculés par le code de `src/render/arene/`.
