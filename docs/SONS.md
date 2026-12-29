# Sounds: make your own

*[En français](#sons--faites-les-vôtres)*

**This repository has no sound files, on purpose.** The sounds of the online game were made with ElevenLabs, whose terms forbid sharing them as separate files. They can't be handed out, not even on request. Please don't copy them from the online game either.

So when you run the game from this repository, it is silent. That is not a bug. To hear something, make your own sounds:

1. Record or generate them, or take CC0 ones (for example on [Freesound](https://freesound.org), with the CC0 filter). A few are enough: any missing sound simply stays silent.
2. Put them in `public/son/`, named as in the list below: `epee-choc.mp3`, `mus-menu.ogg`… MP3, M4A, WAV and OGG work.
3. Run `node scripts/mes-sons.mjs` (it needs [ffmpeg](https://ffmpeg.org)), then restart `npm run dev`.

`public/son/` is ignored by Git, so your sounds stay on your computer. Volumes are set in `src/audio/niveaux.ts`.

**Want to give a sound to everyone?** If you recorded it yourself or if it is CC0, add it to a pull request with `git add -f public/son/<name>.mp3` and write its source in `docs/SOURCES.md`. A complete set of free sounds would be a wonderful contribution.

---

# Sons : faites les vôtres

**Ce dépôt ne contient aucun son, et c'est voulu.** Ceux du jeu en ligne ont été faits avec ElevenLabs, dont les conditions interdisent de les partager en fichiers séparés. Je ne peux pas les donner, même sur demande. Merci de ne pas les copier non plus depuis le jeu en ligne.

Lancé depuis ce dépôt, le jeu est donc muet. Ce n'est pas un bug. Pour entendre quelque chose, faites vos propres sons :

1. Enregistrez-les, générez-les, ou prenez-en sous licence CC0 (par exemple sur [Freesound](https://freesound.org), avec le filtre CC0). Quelques-uns suffisent : un son absent reste simplement muet.
2. Mettez-les dans `public/son/`, avec les noms de la liste : `epee-choc.mp3`, `mus-menu.ogg`… MP3, M4A, WAV et OGG conviennent.
3. Lancez `node scripts/mes-sons.mjs` (il faut [ffmpeg](https://ffmpeg.org)), puis relancez `npm run dev`.

Git ignore `public/son/` : vos sons restent chez vous. Les volumes se règlent dans `src/audio/niveaux.ts`.

**Envie d'offrir un son à tout le monde ?** S'il est enregistré par vous ou sous licence CC0, ajoutez-le à une PR avec `git add -f public/son/<nom>.mp3` et notez sa source dans `docs/SOURCES.md`. Une série complète de sons libres serait une superbe contribution.

---

## The list / La liste

118 sounds. "Loop" means it plays continuously: cut it so that the end meets the start. / « Loop » : joué en continu, la fin doit rejoindre le début.

### Hooves and animals

| Name | Loop | What it is |
|---|---|---|
| `sabot-boue-lourd` |  | Heavy warhorse hoof in thick mud, one step |
| `sabot-boue-leger` |  | Light pony hoof in mud, one step |
| `sabot-sable-lourd` |  | Heavy hoof on packed sand |
| `sabot-sable-leger` |  | Light hoof on dry sand |
| `sabot-neige-lourd` |  | Heavy hoof crunching into snow |
| `sabot-neige-leger` |  | Light hoof in snow |
| `cheval-souffle` |  | One strong breath of a galloping horse |
| `cheval-ebroue` |  | Horse snorting through its lips |
| `cheval-hennit` |  | Warhorse neigh |
| `poney-hennit` |  | Small, funny pony whinny |
| `vache-meugle` |  | Indignant cow moo |
| `vache-souffle` |  | Cow huffing while running |
| `taureau-mugit` |  | Menacing bull bellow |
| `taureau-souffle` |  | One deep bull snort |

### Armor, harness, lance

| Name | Loop | What it is |
|---|---|---|
| `harnais` |  | Bridle and small rings jingling |
| `cuir` |  | Leather saddle creaking |
| `mailles` |  | Chainmail being shaken |
| `plaques` |  | Plate armor pieces knocking |
| `visiere-ferme` |  | Helm visor slamming shut |
| `visiere-ouvre` |  | Visor lifted, hinge squeak and click |
| `lance-abaisse` |  | Lance lowered, wood groan, clunk into the rest |
| `lance-grince` |  | Long wooden pole creaking |

### Inside the helm

| Name | Loop | What it is |
|---|---|---|
| `homme-calme` | yes | Man breathing calmly in a steel helm |
| `homme-fort` | yes | Man panting in a steel helm |
| `homme-coupe` |  | Wind knocked out of a man |
| `homme-reprise` |  | Man gasping his breath back |
| `vent-fente` | yes | Wind through the eye slit |
| `pluie-casque` | yes | Rain drumming on the helm |

### Impacts

| Name | Loop | What it is |
|---|---|---|
| `choc-ecu` |  | Lance smashing into a wooden shield |
| `choc-plastron` |  | Lance hitting a steel breastplate |
| `choc-casque` |  | Helm struck, heard from inside |
| `choc-chair` |  | Heavy blow on the body of an animal |
| `choc-barriere` |  | Rider crashing into a wooden barrier |
| `glisse-metal` |  | Steel skidding across steel |
| `bris-court` |  | Lance snapping, short and sharp |
| `bris-long` |  | Lance exploding, long splintering tail |
| `eclats` |  | Splinters raining on dirt |
| `boom` |  | Deep low boom under the biggest hits |
| `chute` |  | Armored knight hitting the ground |
| `roule` |  | Armored knight tumbling |
| `frottement` | yes | Armored body sliding across dirt |
| `passage` |  | Warhorse rushing past, very close |

### Weapons

| Name | Loop | What it is |
|---|---|---|
| `epee-siffle` |  | Sword swung through the air |
| `epee-choc` |  | Sword striking plate armor |
| `masse-siffle` |  | Mace swung through the air |
| `masse-choc` |  | Mace crushing plate armor |
| `marteau-choc` |  | War hammer on steel |
| `fleau-siffle` |  | Flail swing, chain rattle |
| `fleau-choc` |  | Flail ball hitting steel |

### Crowd

| Name | Loop | What it is |
|---|---|---|
| `foule-calme` | yes | Large crowd murmuring |
| `foule-attente` | yes | Crowd growing tense before a charge |
| `foule-clameur` | yes | Crowd roaring without stopping |
| `react-clameur` |  | Sudden explosion of joy |
| `react-choc` |  | Collective, shocked "oooh" |
| `react-rires` |  | Crowd bursting into laughter |
| `react-huees` |  | Crowd booing |
| `react-applaudissements` |  | Warm applause |

### Places and weather

| Name | Loop | What it is |
|---|---|---|
| `amb-aube` | yes | Dawn on a misty meadow |
| `amb-plomb` | yes | Hot midday field, insects |
| `amb-pluie` | yes | Heavy rain on mud and canvas |
| `amb-neige` | yes | Cold wind over snow |
| `amb-nuit` | yes | Night, crickets, distant owl |
| `torches` | yes | Torches crackling in the wind |
| `drapeau` | yes | Large banners flapping |
| `oiseau` |  | Crows in the distance |

### Music, trumpets, drums

| Name | Loop | What it is |
|---|---|---|
| `mus-menu` | yes | Menu theme, dark and majestic |
| `mus-tension` | yes | Tension before the charge |
| `mus-victoire` |  | Victory |
| `mus-amere` |  | Defeat, slow lament |
| `fanfare` |  | Short victory fanfare |
| `trompettes` |  | Heralds, long straight trumpets |
| `tambour-grave` |  | One hit on a huge war drum |
| `tambour-caisse` |  | One hit on a field snare drum |

### Slow motion and menus

| Name | Loop | What it is |
|---|---|---|
| `ralenti-entre` |  | Time slowing down |
| `ralenti-nappe` | yes | Low drone during slow motion |
| `ralenti-sort` |  | Time speeding back up |
| `ui-survol` |  | Tiny buckle tick |
| `ui-valide` |  | Confirm, sword pommel on oak |
| `ui-retour` |  | Thick book closing |
| `ui-forge` |  | Hammer on an anvil |

### The herald

| Name | He says |
|---|---|
| `heraut-a-vos-lances` | Chevaliers ! À vos lances ! |
| `heraut-laissez-aller` | Laissez aller ! |
| `heraut-lance-brisee` | Lance brisée ! |
| `heraut-desarconne` | Désarçonné ! |
| `heraut-au-heaume` | Au heaume ! |
| `heraut-manque` | Manqué ! |
| `heraut-disqualifie` | Disqualifié ! Il a frappé la monture ! |
| `heraut-joute-finie` | La joute est finie ! |
| `heraut-bienvenue` | Oyez, oyez ! Que s'avancent les champions ! |
| `heraut-derniere-lance` | Dernière lance ! Tout se joue maintenant ! |
| `heraut-egalite` | Égalité ! On remet une lance ! |
| `heraut-victoire` | Victoire ! Gloire au vainqueur ! |
| `heraut-defaite` | Il est à terre ! L'honneur est perdu ! |
| `heraut-a-pied` | À pied, chevaliers ! Tirez vos armes ! |
| `heraut-beau-coup` | En plein écu ! Quel coup ! |
| `heraut-releve` | Il se relève ! Il se relève ! |
| `heraut-vache-1` | Mais... c'est une vache ! |
| `heraut-vache-2` | Messire, votre destrier a des pis ! |
| `heraut-vache-3` | Place, place ! Laissez passer la laitière ! |
| `heraut-en-a-vos-lances` | Knights! Ready your lances! |
| `heraut-en-laissez-aller` | Let them ride! |
| `heraut-en-lance-brisee` | Lance broken! |
| `heraut-en-desarconne` | Unhorsed! |
| `heraut-en-au-heaume` | On the helm! |
| `heraut-en-manque` | Missed! |
| `heraut-en-disqualifie` | Disqualified! That lance struck the mount! |
| `heraut-en-joute-finie` | The joust is over! |
| `heraut-en-bienvenue` | Hear ye, hear ye! Let the champions come forth! |
| `heraut-en-derniere-lance` | Last lance! It all comes down to this! |
| `heraut-en-egalite` | A tie! One more lance! |
| `heraut-en-victoire` | Victory! Glory to the winner! |
| `heraut-en-defaite` | Down in the dirt! Honor is lost! |
| `heraut-en-a-pied` | On foot, knights! Draw your weapons! |
| `heraut-en-beau-coup` | Full on the shield! What a blow! |
| `heraut-en-releve` | Back on their feet! Back on their feet! |
| `heraut-en-vache-1` | Wait... that's a cow! |
| `heraut-en-vache-2` | My lord, your steed has udders! |
| `heraut-en-vache-3` | Make way, make way! Let the milkmaid through! |
