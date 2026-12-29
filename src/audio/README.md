# Son de Brise-lance

Web Audio pur. `creerSon()` tout de suite, `son.demarrer()` dans le premier clic ou la première touche. L'interface complète est dans `index.ts`.
Page d'écoute : http://localhost:3150/son.html (un bouton par son, douze scénarios).

## Brancher

- **À chaque image** : `auditeur`, `allure('joueur', …)`, `allure('adversaire', …)`, `frottement` tant que ça glisse. Sans appel pendant un tiers de seconde, le bruit s'éteint seul.
- **À l'événement** : `sabot` (poids en kg, à chaque appui, pour les deux montures), `impact`, `chute`, `cri`, `reaction`, `annonce`.
- **Valeurs qui restent** : `casque`, `ralenti`, `foule`, `respiration` (`-1` pour la couper), `ambiance`, `musique`. Un appel par image ne coûte rien.
- `respiration(effort, true)` au coup reçu : souffle coupé, puis reprise. `sonne(1)` une fois : l'acouphène décroît tout seul.
- **Le silence d'avant le choc** part seul quand l'adversaire arrive (vitesse de rapprochement mesurée entre `auditeur` et `allure`). Pour un calage exact, appeler `avantImpact()` 0,25 s avant. Si le coup manque, tout revient avec le bruit du passage.
- `casque(1)` fait claquer la visière au passage de 0,97. `tribunes(a, b)` une fois, pour que la foule reste en place quand on tourne la tête.
- `repos()` en quittant la lice, `preparer()` pendant un écran de chargement.
- `annonce('vache')` tire une moquerie au hasard. Clés : a-vos-lances, laissez-aller, lance-brisee, desarconne, au-heaume, manque, disqualifie, joute-finie, bienvenue, derniere-lance, egalite, victoire, defaite, a-pied, beau-coup, releve, vache-1 à 3.
- `arme` : lance, epee, masse, marteau, fleau.

## Doser

Tout le mixage est dans `niveaux.ts`, en décibels. Rien à refabriquer pour monter ou baisser un son.

## Ajouter un son

Les sons actuels ne sont pas dans le dépôt (`docs/SOURCES.md`). Un nouveau son doit être enregistré par son auteur ou sous licence CC0, avec sa source notée dans `docs/SOURCES.md`. Le `.gitignore` écarte `public/son/*.m4a` : l'ajouter avec `git add -f`, et le déclarer dans `public/son/manifeste.json`.
Chaque fichier commence par un tic à 20 ms, jamais joué : il sert à mesurer le retard du décodeur.

## Contrôler

`node scripts/son.mjs fichiers`, `scenarios <dossier> [filtre]` ou `direct`.
