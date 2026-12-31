# Lancebreaker

*[Version française](README.fr.md)*

A first-person knight game that runs in the browser. It started as a joust. The goal now is to turn it, together, into a completely unhinged knight game that goes far beyond jousting.

**[Play it now](https://play.la-minute-ia.fr/brise-lance/)**: free, on a computer, in Chrome, Edge or Safari 26 (it needs WebGPU).

![A knight in blue waits at the end of the lists, a castle behind him](docs/images/chevalier.jpg)

| | | |
|---|---|---|
| ![The charge, seen through the visor](docs/images/charge.jpg) | ![Sword fight on foot](docs/images/epee.jpg) | ![The workshop, where you can ride a cow](docs/images/vache.jpg) |

## What already works

- **Jousting**, seen from inside the helm. Riders and mounts are driven by physics (MuJoCo), not by canned animations: every fall is different.
- **Sword fighting on foot**, once someone is unhorsed or decides to get off: five strikes, parries, feints, shield bashes. There is blood, and a setting to turn it off.
- **Six opponents**, from "Very easy" to "Brutal".
- **Online duels** with a friend, through a four-letter code.
- **A workshop** to change everything: horse, pony, cow or bull, armor, helm, weapon, heraldry. Yes, the lance can be a baguette.
- **VR, in beta**: a “Play in VR” button shows up if your headset and browser allow it (WebXR with WebGPU). Tried in a Quest 3 emulator, not on a real headset yet: tell us how it goes.
- French and English.

## Where it could go

Nothing here is promised or assigned. Pick one, twist it, or bring something stranger.

- Battles with more than two knights, on foot and mounted
- Storming a castle: ladders, rams, boiling oil
- A dragon. Obviously.
- Archery, flails, throwing whatever is lying around
- New mounts: boar, ostrich, giant snail
- A tavern brawl between two tournaments
- Quests, a map, a rival who remembers you
- Touch controls, so that it runs on a phone

Start with an [issue](../../issues/new/choose) for anything big, so two people don't build the same dragon.

## Run it

You need [Node.js](https://nodejs.org) 22.19 or newer (24 and 26 work too) and a browser with WebGPU.

    git clone https://github.com/MattiooFR/lancebreaker.git
    cd lancebreaker
    npm install
    npm run dev        # http://localhost:3150

**The game will be silent, and that's normal.** I'm not allowed to share the sounds of the online game, because of the rights attached to them, so they are not in this repository. You have to make your own: [docs/SONS.md](docs/SONS.md) lists all 118 of them and shows how to plug yours in.

Before a pull request:

    npm run typecheck
    npm test           # physics fights without images, about a minute on a fast machine

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to propose a change, and where things are in the code. The full guide, in French, is [docs/DEVELOPPEMENT.md](docs/DEVELOPPEMENT.md).

## How it was made

The code was written with Claude. The 3D models and part of the scenery come from AI image and 3D tools, the skies and most ground textures from Poly Haven. [docs/SOURCES.md](docs/SOURCES.md) lists every source (in French).

## License

- **Code**: [GNU AGPL 3.0](LICENSE) or later. Use it, change it, even sell it, but share your source under the same terms, including when people only play your version online.
- **Models, images and textures made for the game**: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), credit "Lancebreaker contributors". Several were made with AI tools, as detailed in [docs/SOURCES.md](docs/SOURCES.md).
- **Poly Haven files** stay CC0, and the **fonts** stay under the SIL Open Font License.
- **Sounds** of the online game are not included and are not covered by these licenses. Don't reuse them.
