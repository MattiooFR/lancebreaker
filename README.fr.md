# Lancebreaker (Brise-lance)

*[English version](README.md)*

Un jeu de chevalier à la première personne, dans le navigateur. Au départ, c'était une joute. Le but maintenant : en faire ensemble un jeu de chevalier complètement fou, qui va bien au-delà de la joute.

**[Y jouer tout de suite](https://play.la-minute-ia.fr/brise-lance/)** : gratuit, sur ordinateur, avec Chrome, Edge ou Safari 26 (il faut WebGPU).

![Un chevalier en bleu attend au bout de la lice, un château derrière lui](docs/images/chevalier.jpg)

| | | |
|---|---|---|
| ![La charge, vue par la fente du casque](docs/images/charge.jpg) | ![Combat à l'épée, à pied](docs/images/epee.jpg) | ![L'atelier, où l'on peut monter une vache](docs/images/vache.jpg) |

## Ce qui marche déjà

- **La joute**, vue de l'intérieur du casque. Les cavaliers et les montures obéissent à la physique (MuJoCo), pas à des animations toutes faites : aucune chute ne ressemble à une autre.
- **Le combat à l'épée**, à pied, dès que quelqu'un tombe ou choisit de descendre : cinq coups, parades, feintes, coups d'écu. Il y a du sang, et un réglage pour l'enlever.
- **Six adversaires**, de « Très facile » à « Redoutable ».
- **Le duel en ligne** avec un ami, par un code de quatre lettres.
- **Un atelier** pour tout changer : cheval, poney, vache ou taureau, armure, casque, arme, blason. Oui, la lance peut être une baguette.
- **La VR, en bêta** : un bouton « Jouer en VR » apparaît si le casque et le navigateur le permettent (WebXR avec WebGPU). Essayée dans un émulateur de Quest 3, pas encore sur un vrai casque : vos retours comptent.
- Français et anglais.

## Où ça peut aller

Rien n'est promis ni attribué. Prenez une idée, tordez-la, ou amenez plus étrange.

- Des batailles à plus de deux chevaliers, à pied et montés
- Prendre un château d'assaut : échelles, béliers, huile bouillante
- Un dragon. Évidemment.
- Le tir à l'arc, le fléau, lancer tout ce qui traîne
- D'autres montures : sanglier, autruche, escargot géant
- Une bagarre de taverne entre deux tournois
- Des quêtes, une carte, un rival qui se souvient de vous
- Des commandes tactiles, pour jouer sur téléphone

Pour un gros morceau, commencez par un [ticket](../../issues/new/choose) : ça évite que deux personnes construisent le même dragon.

## Lancer le jeu

Il faut [Node.js](https://nodejs.org) 22.19 ou plus récent (24 et 26 conviennent) et un navigateur avec WebGPU.

    git clone https://github.com/MattiooFR/lancebreaker.git
    cd lancebreaker
    npm install
    npm run dev        # http://localhost:3150

**Le jeu sera muet, et c'est normal.** Je n'ai pas le droit de partager les sons du jeu en ligne, à cause des droits qui y sont attachés : ils ne sont pas dans ce dépôt. À vous de faire les vôtres : [docs/SONS.md](docs/SONS.md) donne la liste des 118 sons et explique comment brancher les vôtres.

Avant une PR :

    npm run typecheck
    npm test           # des combats sans image, une minute environ sur une machine rapide

[CONTRIBUTING.md](CONTRIBUTING.md#en-français) explique comment proposer un changement. Le guide complet du code est dans [docs/DEVELOPPEMENT.md](docs/DEVELOPPEMENT.md).

## Comment il a été fait

Le code a été écrit avec Claude. Les modèles 3D et une partie du décor viennent d'outils d'IA, les ciels et la plupart des matières de Poly Haven. [docs/SOURCES.md](docs/SOURCES.md) donne toutes les sources.

## Licence

- **Code** : [GNU AGPL 3.0](LICENSE) ou version ultérieure. Vous pouvez l'utiliser, le modifier, même le vendre, à condition de publier votre code sous les mêmes conditions, y compris si l'on joue à votre version seulement en ligne.
- **Modèles, images et matières faits pour le jeu** : [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr), à créditer « Lancebreaker contributors ». Plusieurs viennent d'outils d'IA, voir [docs/SOURCES.md](docs/SOURCES.md).
- **Les fichiers de Poly Haven** restent en CC0, et les **polices** sous licence SIL Open Font.
- **Les sons** du jeu en ligne ne sont pas fournis et ne sont pas couverts par ces licences. Ne les réutilisez pas.
