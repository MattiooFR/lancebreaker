# Développer Brise-lance (Lancebreaker)

Le corps des cavaliers et des montures est calculé par la physique : rien n'est animé à l'avance.

    npm run dev        # http://localhost:3150
    npm test           # contrôles sans image
    npm run typecheck
    npm run build      # dossier dist, à relire avec npm run preview (port 3151)

Il faut un navigateur avec WebGPU : Chrome, Edge ou Safari 26.

## Jouer

Espace éperonner · souris viser · clic gauche coucher la lance · clic droit se protéger · Q et D se pencher · V visière · E descendre de cheval · Échap pause · F3 images par seconde. Une manette marche aussi : A, stick droit, gâchettes, stick gauche.

Seul : un combat à mort, sans coupure, contre six adversaires de plus en plus forts. À l'atelier, un clic sur un des six écus choisit contre qui on joue, de « Très facile » à « Redoutable », tous ouverts dès le départ. Vainqueur, on passe au suivant ; tué, on prend sa revanche ; les six battus, dans n'importe quel ordre, on est champion.

- **À cheval** : au bout de la lice les deux montures font demi-tour, on reprend une lance au râtelier si la sienne est brisée, et on recharge. Les coups de lance s'additionnent : après quelques bons coups encaissés, plus personne ne tient en selle.
- **Descendre de cheval** : E (B à la manette) à tout moment, même avant le signal. La monture s'arrête, le cavalier passe la jambe par-dessus la croupe et tire l'épée ; l'adversaire vient descendre à son tour près de lui. E ou Espace avant l'arrêt : on se ravise.
- **Un seul à terre** : il se relève, tire l'épée et attend la charge suivante. Un coup sur le cavalier ou sa monture au bon moment le fait tomber.
- **Tous les deux à terre** : la barrière a une brèche au milieu, on se rejoint par là.
- **À l'épée** : Z Q S D marcher, clic gauche maintenu pour armer et relâché pour frapper, la souris choisit le sens (droite, gauche, haut, estoc), clic droit écu, Espace esquiver, F coup d'écu, C vue par-dessus l'épaule. Un écu usé ou brisé par la lance reste perdu.

Un coup compte selon la vitesse de la lame au contact, l'angle du tranchant et l'endroit touché. Un membre déjà entamé peut être tranché, un homme épuisé ou mourant peut être décapité. Le réglage « Sang et membres tranchés » coupe les deux.

**À deux, en ligne** : « Défier un ami » à l'atelier ouvre un salon de quatre lettres et donne un lien à copier. Chacun voit le chevalier de l'autre, garde l'atelier, et le combat part quand les deux sont prêts ; la revanche aussi. Le combat continue derrière les réglages, et il attend quand un des deux se tait plus d'une seconde et demie (page cachée, connexion coupée). Sang, membres tranchés et ralentis : seulement si les deux joueurs les ont laissés. Rien de tout cela ne touche au tournoi.

Dans le code, « outrance » désigne ces règles : `new Joute(…)` sans ce réglage donne encore la passe d'origine, dont se servent les tests de physique.

## Où est quoi

| Dossier | Rôle |
|---|---|
| `src/sim` | Physique (MuJoCo) : muscles, équilibre, lance, choc, chute |
| `src/sim/piste.ts`, `src/sim/duel.ts` | Demi-tour et râtelier ; combat à pied, blessures, membres tranchés |
| `src/sim/descente.ts` | Descendre de cheval de son plein gré ; la réponse de l'adversaire est dans `src/jeu/ia.ts` (`honneur`) |
| `src/sim/coups.ts`, `src/sim/parade.ts` | Les cinq coups d'épée, du pied d'appui à la pointe ; où se place l'écu ou la lame qui pare |
| `src/sim/appuis.ts` | La marche à pied : le pied part, se pose, puis le corps passe dessus ; un pied posé ne glisse plus |
| `src/jeu/vr.ts` | Le jeu dans un casque VR : tête, mains, écu, voile de confort, panneau de texte |
| `src/jeu` | Déroulé d'une course, adversaires, pilote automatique, ralenti (`pied.ts` commandes à pied, `escrime.ts` adversaire à pied) |
| `src/render` | Montures, étoffes, harnais, armures, armes, éclats, chaîne d'image |
| `src/render/sang.ts` | Sang, plaies, membres coupés, fourreau |
| `src/render/arene` | Lice, brèche de la barrière, tribunes, foule, château, météo |
| `src/net` | Duel en ligne : `salon.ts` les deux joueurs se trouvent, `fiche.ts` ce que chacun dit de lui (vérifié à l'arrivée), `ligne.ts` le combat, `format.ts` ce qui passe sur la ligne, `direct.ts` le chemin direct entre les deux ordinateurs |
| `worker`, `wrangler.jsonc` | Le salon, côté serveur : il dit qui est là et passe les messages |
| `src/audio` | Sons et mixage (voir son README) |
| `src/ui` | Atelier et habillage |
| `src/langue.ts`, `src/anglais.ts` | Français et anglais : le français reste dans le code, `t('…')` le traduit à l'affichage. Un texte nouveau sans traduction fait échouer `tests/langue.test.ts` |
| `src/essais`, `*.html` | Bancs d'essai : `banc.html` pour une joute filmée d'où l'on veut |
| `assets-src` | Scripts de fabrication des modèles et du décor. Les fichiers bruts (plus de 500 Mo) ne sont pas dans le dépôt : ouvrir un ticket pour les demander |

Repère : mètres, Y vers le haut. La lice suit Z, le joueur part vers −Z. Les règles d'affichage et les budgets d'image sont à la fin de ce guide.

## Duel en ligne

Un seul ordinateur calcule le combat : celui du premier arrivé. L'autre reçoit la place de chaque os (1 300 octets par image) et renvoie ses ordres. Les deux ne calculent pas en parallèle : deux navigateurs ne donnent pas exactement les mêmes nombres, et les combats divergeraient. Chez l'invité, le monde fait un demi-tour et les camps s'échangent : partout dans le jeu, `cotes[0]` reste le joueur devant l'écran. Les gestes de l'hôte partent avec un léger retard, égal à la moitié de l'aller-retour, pour ne pas l'avantager.

Les messages passent en direct d'un ordinateur à l'autre quand le réseau le permet, sinon par le salon. Avec un VPN comme NordVPN, deux fenêtres du même Mac ne se joignent jamais en direct. Un joueur qui perd sa connexion rappelle le salon pendant deux minutes et demie, et le combat l'attend. Sans nouvelles de lui pendant trois minutes (cinq si le salon le croit encore relié), l'autre retourne à l'atelier, salon ouvert. `tests/enligne-salon.test.ts` rejoue ces coupures sans réseau.

    scripts/relais.sh                                        # construit et sert le jeu comme en ligne, salons compris : http://localhost:3152/
    node scripts/salon.mjs                                   # le salon seul : plein, code pris, onglet en double, départ
    node scripts/enligne.mjs <dossier> http://localhost:3152/ 30 cheval     # deux navigateurs, la charge
    node scripts/enligne.mjs <dossier> http://localhost:3152/ 45 mort       # à pied, jusqu'au bilan et à la revanche
    node scripts/enligne.mjs <dossier> http://localhost:3152/ 30 incidents  # réglages ouverts, page cachée, page rechargée

En développement, `npm run relais` à côté de `npm run dev` suffit (relancer `npm run dev` s'il tournait avant le 28/12/2026).

## Contrôler

Les photos passent par une file d'attente : une seule à la fois sur la machine.

Tous les scripts ouvrent Chrome par `scripts/navigateur.mjs`, qui simule la capture de la souris : sinon Chrome, même invisible, prend la vraie souris du Mac.

    node scripts/clavier.mjs <dossier>          # vraies touches, pause, combat qui continue, ralenti de la mort
    node scripts/partie.mjs <dossier> graine=5  # une passe en pilote automatique
    node scripts/rejeu.mjs <dossier> "g=11"     # le ralenti du coup fatal, sous trois caméras
    node scripts/plans.mjs <dossier> 0,5        # présentations des adversaires
    node scripts/atelier.mjs <dossier>          # tous les onglets de l'atelier
    node scripts/choix.mjs <dossier> [lang=en]  # choisir son adversaire par de vrais clics, mourir, gagner, revenir
    node scripts/profil.mjs                     # temps processeur par poste
    node scripts/appels.mjs                     # objets et triangles dessinés
    node scripts/postes.mjs -30 pluie           # carte graphique : coût de chaque étape et de chaque élément (SEUL=1 : étapes seulement)
    L=1512 H=982 node scripts/frein.mjs         # en charge, est-ce la carte graphique qui limite ?
    node scripts/qualites.mjs                   # les trois qualités tiennent-elles 60 images par seconde en course ?
    node scripts/tournoi.mjs 30                 # les six adversaires par les vrais boutons (DEPART=5 commence au dernier), et les arrêts de plus de 0,7 s ; code 1 = pas champion ou bouton bloqué (vu seulement quand la carte graphique est prise ailleurs)
    node scripts/reglages.mjs <dossier>         # le menu des réglages
    node scripts/catalogue.mjs <dossier> casques # une planche par série : blasons, metaux, casques, cimiers, montures, robes, armes
    node scripts/memoire.mjs                    # la mémoire graphique revient-elle à son niveau après chaque tour ?
    node scripts/public.mjs [adresse]           # ce que voit un visiteur : téléphone, sans WebGPU, ordinateur trop lent
    node scripts/extrait.mjs sortie.webm g=11   # filme 24 s de combat pour la carte du site des jeux
    node scripts/fichiers.mjs                   # fichiers manquants, fichiers jamais demandés
    node scripts/ecus.mjs                       # refait l'image des six écus du menu : après un changement d'armes, de figure ou de dessin
    node scripts/chargement.mjs                 # temps et poids du chargement
    node scripts/lance-ts.mjs scripts/equilibre.ts 3 6 .6   # l'adversaire 3 est-il bien dosé ? 6 combats jusqu'à la mort ; PIED=1 : l'épée seule, DETAIL=1 : coups donnés et parés

Combat à pied :

    node scripts/compare.mjs <dossier> 5                  # les cinq vues du jeu, à cheval et à pied, contre l'adversaire 5
    node scripts/detail.mjs <dossier> 0                   # gros plans : lame, écu, fourreau (la charpente est cachée exprès pour dégager la vue)
    node scripts/outrance-main.mjs <dossier>              # vraies touches et vraie souris à pied
    node scripts/outrance-jeu.mjs <dossier> graine=4 45 2 # combat en pilote automatique ; dernier nombre : 1 les deux à pied, 2 le joueur, 3 l'adversaire
    node scripts/outrance-pose.mjs <dossier> graine=2 1   # bras tranché, décapitation, ralenti, écran de fin ; 0 le joueur, 1 l'adversaire
    node scripts/outrance-ms.mjs graine=2 16              # fluidité du combat à pied en 2560×1600
    node scripts/descente-main.mjs <dossier>    # descendre avec la vraie touche E, avant le signal puis au galop
    node scripts/film-descente.mjs <dossier> monture=poney  # la descente image par image, de côté et en vue casque ; film=8 pour une vidéo
    node scripts/lance-ts.mjs scripts/descente.ts           # la descente sur chaque monture, sans image ; descente-duel.ts : le combat entier
    node scripts/lance-ts.mjs scripts/outrance.ts graines=4,5 pied=2 max=110 # combats sans image
    node scripts/lance-ts.mjs scripts/outrance-charge.ts 4 # l'homme à pied touche-t-il le cavalier à chaque charge ?
    node scripts/lance-ts.mjs scripts/coup.ts             # chaque coup : vitesse du bassin, du buste, de la main, de la pointe ; ce qu'il touche
    node scripts/lance-ts.mjs scripts/garde.ts [sans]     # une garde bien placée arrête-t-elle chaque coup ? « sans » : sans écu
    node scripts/film-duel.mjs <dossier> vue=cote combat=8 # filme deux robots (vue=pov ou epaule, fin=1 : l'adversaire est à bout, w=1280 h=800)
    node scripts/lance-ts.mjs scripts/poids.ts graines=1,2 # les hommes à pied pèsent-ils leur poids ? pas, glissades, à-coups de la lame
    IWER=<iwer.min.js> node scripts/vr.mjs <dossier>       # un combat dans un faux casque Quest 3 (npm pack iwer, hors du projet)
    node scripts/zen.mjs                                  # Zen et Firefox accepteront-ils tous les programmes d'affichage ? à lancer après tout changement de matière

## Image

La scène est calculée sur 3,5 millions de points au plus, puis reconstituée à la taille de l'écran à partir des images précédentes (`src/render/reconstruction.ts`, copie d'un module de three corrigée pour les tissus en mouvement). Si le Mac peine, seule cette taille de calcul baisse, l'image finale garde celle de l'écran. À 3024×1964, une charge en qualité cinéma tient 60 images par seconde sur un M5 Max.

Quatre niveaux d'image, du plus beau au plus léger : `ultra`, `cinema` (celui d'origine), `haute`, `fluide`. `ultra` calcule la scène en pleine définition jusqu'en 4K, avec plus d'herbe, de pelage, de spectateurs en relief et des ombres plus fines ; il demande une carte graphique très puissante et ne s'enclenche jamais tout seul. Ses ombres, son occlusion et ses reflets ont été allégés le 01/01/2027 parce que la différence ne se voyait pas : au plus 0,06 % des points changeaient nettement sur cinq vues figées.

Flaques : `sol.ts` marque l'eau dans le quatrième canal des normales, et `src/render/reflets.ts` y suit le rayon réfléchi dans l'image déjà calculée (`ultra` et `cinema`). Flou d'arrière-plan : `src/render/profondeur.ts` remplace une passe de three qui cernait de noir les feuillages et la foule.

Finition (`src/render/image.ts`) : le dedans du casque n'est calculé que là où la tôle se voit, et son relief est dessiné une seule fois au démarrage. Cette étape coûtait 4,8 ms à 2560×1600, elle en coûte 0,9. Avant d'alléger quoi que ce soit, passer par `postes.mjs` : diviser par deux le flou des ombres, par exemple, ne rapportait rien.

`assets-src/anciens-modeles` garde les quatre montures d'origine : `scripts/flancs.mjs` y relève la forme du tronc pour la physique.

## Sons

Les sons ne sont pas dans le dépôt : leur licence interdit de les diffuser en fichiers séparés. Sans eux, le jeu est muet, sans erreur. Chacun fait les siens et les branche avec `node scripts/mes-sons.mjs` : tout est dans `docs/SONS.md`.

## Fichiers du jeu

Tout fichier se demande par `prends(url)` de `src/fichiers.ts`, jamais par `fetch` ni par les chargeurs de three : `tests/fichiers.test.ts` le contrôle. La réponse arrive entière et bonne. Ligne coupée, ligne muette ou serveur débordé : `prends` attend et reprend seul, un fichier à la fois essaie, de plus en plus espacé (0,5 s à 5 s), et le premier octet reçu relance tous les autres. Après 3 s sans rien recevoir, le joueur est prévenu en bas de l'écran de chargement ; après 22 s, les demandes en cours sont abandonnées et refaites. Un fichier qui n'existe pas échoue en moins d'une seconde (`Absent`). Le programme et son style, que le navigateur charge lui-même, ont leur reprise dans `index.html`. Après le menu, le même avertissement se montre sous « Entrer en lice » et entre deux duels, tant qu'on attend l'adversaire ; reprendre celui qui est encore en lice n'attend rien (`Partie.reste`), et l'autre, arrivé trop tard, n'entre pas.

## Règles d'affichage

- three r188, `WebGPURenderer` et TSL : passer par `T` de `src/render/matieres.ts`. Mètres, Y en haut, avant = −Z, droite = +X. Quaternions physiques [w,x,y,z].
- `src/render/modeles.ts` : `image()`, `geometrie()` (attributs `position`, `repos` = position de repos en mètres, `normal`, `uv`, `color` = masques, `skinIndex/skinWeight`), `Squelette`, `pose()`. Textures `flipY=false`. `monture.point(os, position de repos)` donne le point du monde attaché à un os.
- Maille déformée par le processeur : `mouvante()` de `src/render/forme.ts`, pour que le flou de mouvement et l'anticrénelage soient justes. Matière à `positionNode` animée : remplir `positionPrevious`. Transparent : `m.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) })`.
- Anticrénelage temporel : préférer `alphaTest` ou `alphaHash` et des détails filtrés (mipmaps, bruit atténué au loin selon `fwidth`). Pas de scintillement.
- Budget en 2560×1600, qualité cinéma, deux cavaliers à l'écran, sur un M5 Max : 16 ms au total. Décor 5, chaîne d'image 3, pelage et crins 2,5, étoffes et harnais 1,5, acier et armes 1, physique et processeur 2,5. Prévoir `haute` et `fluide` moins chers quand c'est lourd.

## En ligne

https://play.la-minute-ia.fr/brise-lance/, servi par le worker Cloudflare `brise-lance` (`wrangler.jsonc`) : les fichiers du jeu et les salons. Une PR fusionnée n'est pas en ligne tout de suite : la publication se fait à la main, par `npm run deploy`, sur un ordinateur qui a les sons (`scripts/sons-complets.mjs` refuse une version muette) et un `.env` avec `CLOUDFLARE_ACCOUNT_ID`.
