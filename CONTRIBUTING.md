# Contributing

*[En français](#en-français)*

Everything is welcome: code, 3D models, sounds, balancing, translations, bug reports, wild ideas.

## Propose a change

1. For anything big, open an issue first and say what you want to build. Small fixes can go straight to a pull request.
2. Fork, create a branch, make your change. One subject per pull request.
3. Run `npm run typecheck` and `npm test`.
4. Open the pull request. If it changes what players see, add a screenshot or a short video.

The same checks run on every pull request. A merged change is not online right away: the public game is published by hand.

## The code is in French

File names, functions and comments are in French. You can write yours in English, and discuss in either language. A few words to find your way:

| French | English | Where |
|---|---|---|
| joute | joust, and the whole simulation | `src/sim/joute.ts` |
| duel, escrime | sword fight, opponent's swordplay | `src/sim/duel.ts`, `src/jeu/escrime.ts` |
| coups, parade | strikes, parry | `src/sim/coups.ts`, `src/sim/parade.ts` |
| monture, robe, pelage | mount, coat color, fur | `src/render` |
| adversaires | opponents | `src/jeu/adversaires.ts` |
| lice, foule | tiltyard, crowd | `src/render/arene` |
| atelier | workshop, the customization screen | `src/ui/atelier.ts` |
| salon | online room | `src/net/salon.ts`, `worker` |

## Rules that save time

- **Two languages.** Every text shown to players is written in French in the code, inside `t('…')`, with its English version in `src/anglais.ts`. A missing translation fails the tests. If you only speak one of the two, say so in the pull request.
- **Physics first.** Bodies move through muscles and contacts. Avoid canned animations for riders and mounts.
- **Smooth.** The game aims for 60 frames per second. Say what your change costs if it draws a lot.
- **Online duels.** One player's computer runs the fight and sends it to the other. Anything new in a fight must travel through `src/net/format.ts`, or the second player won't see it.
- **Files you add must be yours or CC0**, with the source written in `docs/SOURCES.md`. Say so if an AI tool made them. No models, music or logos taken from other games or films.
- **New npm packages**: ask in the issue first.

## Sounds

The sounds of the online game are not in this repository: I'm not allowed to share them. The game is silent until you make your own, see [docs/SONS.md](docs/SONS.md). Sounds you recorded yourself, or CC0 ones, are very welcome in a pull request.

## License of your contributions

By opening a pull request, you agree that your code is shared under the AGPL 3.0 or later, and your models, images and sounds under CC BY-SA 4.0 (or CC0 if you say so). You keep your copyright.

---

## En français

Tout est bienvenu : code, modèles 3D, sons, équilibrage, traductions, bugs, idées folles.

1. Pour un gros morceau, ouvrez d'abord un ticket qui dit ce que vous voulez faire. Une petite correction peut arriver directement en PR.
2. Faites un fork, une branche, votre changement. Un sujet par PR.
3. Lancez `npm run typecheck` et `npm test`.
4. Ouvrez la PR. Si elle change ce que voit le joueur, ajoutez une capture ou une courte vidéo.

Les mêmes contrôles tournent sur chaque PR. Un changement fusionné n'est pas en ligne tout de suite : le jeu public est publié à la main.

À savoir avant de coder :

- **Deux langues.** Un texte affiché s'écrit en français dans le code, dans `t('…')`, et sa version anglaise va dans `src/anglais.ts`. Une traduction oubliée fait échouer les tests.
- **La physique d'abord.** Les corps bougent par leurs muscles et leurs contacts. Pas d'animation toute faite pour les cavaliers et les montures.
- **Fluide.** Le jeu vise 60 images par seconde. Si votre ajout dessine beaucoup, dites ce qu'il coûte.
- **Duel en ligne.** L'ordinateur d'un des joueurs calcule le combat et l'envoie à l'autre. Toute nouveauté dans un combat doit passer par `src/net/format.ts`, sinon le second joueur ne la voit pas.
- **Les fichiers ajoutés sont à vous ou sous CC0**, avec leur source dans `docs/SOURCES.md`. Dites-le si un outil d'IA les a faits. Rien qui vienne d'un autre jeu ou d'un film.
- **Nouveau paquet npm** : demandez d'abord dans le ticket.
- **Sons** : je n'ai pas le droit de partager ceux du jeu en ligne. Le jeu est muet tant que vous n'avez pas fait les vôtres, voir [docs/SONS.md](docs/SONS.md). Les sons enregistrés par vous ou sous CC0 sont les bienvenus en PR.

**Licence** : en ouvrant une PR, vous acceptez que votre code soit partagé sous AGPL 3.0 ou ultérieure, et vos modèles, images et sons sous CC BY-SA 4.0 (ou CC0 si vous le précisez). Vous gardez vos droits d'auteur.
