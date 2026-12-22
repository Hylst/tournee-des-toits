# Structure technique de La Tournée des Toits

```
tournee-des-toits-game-development/
├── .github/
│   └── workflows/ci.yml
├── e2e/
│   ├── a11y.spec.ts
│   ├── helpers.ts
│   └── tournee-des-toits.spec.ts
├── public/
│   ├── apple-touch-icon.png
│   ├── audio/
│   │   ├── ambiance-hiver.mp3
│   │   ├── fanfare-victoire.mp3
│   │   ├── mode-feerie.mp3
│   │   └── nuit-polaire.mp3
│   ├── favicon.png
│   ├── icon.webp
│   └── og-image.png
├── src/
│   ├── App.tsx
│   ├── index.css
│   ├── main.tsx
│   └── game/
│       ├── Atmosphere.ts
│       ├── BallisticsAndChimneys.ts
│       ├── CityViews.ts
│       ├── GameEngine.ts
│       ├── ProceduralAudioSynth.ts
│       ├── SleighModel.ts
│       ├── SleighPhysicsEngine.ts
│       ├── UIManager.ts
│       ├── VFXAndCameraRig.ts
│       ├── VerticalCityGenerator.ts
│       ├── ballistics.test.ts
│       ├── core.test.ts
│       ├── core.ts
│       ├── physics.test.ts
│       ├── save.test.ts
│       ├── save.ts
│       └── ui.test.ts
├── index.html
├── package.json
├── package-lock.json
├── playwright.config.ts
├── tsconfig.json
├── vite.config.ts
├── vitest.config.mts
├── AUDIO-PROVENANCE.md
├── README.md
├── about.md
├── changelog.md
├── features.md
├── structure.md
├── todo.md
└── LICENSE
```

## Rôle des modules

- `core.ts` : constantes de simulation, types du monde, RNG déterministe, Pool, maths des toits inclinés.
- `save.ts` : lecture et écriture défensives de `tournee-des-toits-v1` (record et son).
- `SleighPhysicsEngine.ts` : pas fixe à 60 Hz, grip latéral, drift, saut, tonneau, grind, rampes, collisions, grappin.
- `VerticalCityGenerator.ts` : génération infinie par tronçons, pools d'objets, cheminées, obstacles, guirlandes, requêtes de support.
- `CityViews.ts` : vues 3D procédurales (immeubles, toits, cheminées, guirlandes, rues, sapins).
- `BallisticsAndChimneys.ts` : verrouillage de cible, balistique inversée, projectiles et règles des cheminées.
- `SleighModel.ts` : traîneau à réaction et Père Noël procéduraux.
- `Atmosphere.ts` : ciel, lune, sol urbain, neige, lumières et environnement réfléchi.
- `VFXAndCameraRig.ts` : caméra, secousses, speed lines, particules, débris, anneaux, grappin visuel.
- `ProceduralAudioSynth.ts` : bus et compresseur maître, réverbération à convolution, moteur, glace, grind, vent, effets, chargement des MP3 locaux, bascule Nuit polaire et Mode Féerie, fanfare et repli musical synthétisé en Web Audio.
- `UIManager.ts` : HUD, écrans titre et bilan, commandes tactiles, radar, réticule, popups.
- `GameEngine.ts` : boucle à pas fixe, entrées clavier, souris et tactiles, états, score, combo, mode Féerie, API de test `?debug`.
- `App.tsx` : monte le moteur dans un repère `<main>` et affiche le repli WebGL.
