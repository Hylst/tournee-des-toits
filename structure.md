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
│   │   ├── nuit-polaire.mp3
│   │   └── tempete.mp3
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
│       ├── controls.test.ts
│       ├── controls.ts
│       ├── GameEngine.ts
│       ├── GhostView.ts
│       ├── cosmetics.ts
│       ├── contracts.ts
│       ├── daily.ts
│       ├── ghost.ts
│       ├── quality.ts
│       ├── quality.test.ts
│       ├── ProceduralAudioSynth.ts
│       ├── SleighModel.ts
│       ├── SleighPhysicsEngine.ts
│       ├── UIManager.ts
│       ├── VFXAndCameraRig.ts
│       ├── VerticalCityGenerator.ts
│       ├── ballistics.test.ts
│       ├── core.test.ts
│       ├── core.ts
│       ├── gameplay.test.ts
│       ├── gameplay.ts
│       ├── physics.test.ts
│       ├── progression.test.ts
│       ├── progression.ts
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
- `controls.ts` : mappage pur de la manette Gamepad API (stick, gâchettes, boutons, croix directionnelle) et fusion du braquage.
- `contracts.ts` : trois contrats de tournée tirés de la graine, progression, complétion et bonus.
- `daily.ts` : journal du Défi du jour, série consécutive, grille des sept derniers jours et paliers bronze, argent, or.
- `ghost.ts` : échantillonnage compact du meilleur tour, interpolation de position et de cap, validation des sauvegardes.
- `cosmetics.ts` : quatre livrées de traîneau (palettes de matériaux) débloquées par nombre de trophées.
- `GhostView.ts` : traîneau spectral translucide affiché pendant une tentative sur la graine du record.
- `quality.ts` : résolution des presets graphiques (pixel ratio, échelle de neige, échelle des particules VFX) avec choix automatique mobile ou bureau.
- `save.ts` : lecture et écriture défensives de `tournee-des-toits-v1` en version 3, migrations automatiques depuis la v1 (record, son) et la v2 (volumes, top 5, statistiques, trophées), options de commandes et tutoriel.
- `gameplay.ts` : logique pure des étoiles et vœux, figures, climax, quartiers, modes et graine du Défi du jour.
- `progression.ts` : 14 trophées, évaluation par tournée et mise à jour des records, top 5 et statistiques.
- `SleighPhysicsEngine.ts` : pas fixe à 60 Hz, grip latéral, drift, saut, tonneau, grind, rampes, collisions, grappin.
- `VerticalCityGenerator.ts` : génération infinie par tronçons, pools d'objets, cheminées, obstacles, guirlandes, requêtes de support.
- `CityViews.ts` : vues 3D procédurales (immeubles, toits, cheminées, guirlandes, étoiles, boîtes aux lettres, quartiers et décors, rues, sapins).
- `BallisticsAndChimneys.ts` : verrouillage de cible, balistique inversée, projectiles et règles des cheminées.
- `SleighModel.ts` : traîneau à réaction et Père Noël procéduraux.
- `Atmosphere.ts` : ciel avec aurores boréales et étoiles filantes, lune, sol urbain, neige, lumières, palette Féerie et environnement réfléchi.
- `VFXAndCameraRig.ts` : caméra, secousses, speed lines, particules, débris, anneaux, grappin visuel.
- `ProceduralAudioSynth.ts` : bus et compresseur maître, réverbération à convolution, moteur, glace, grind, vent, effets, chargement des cinq MP3 locaux, piste de base Nuit polaire ou Tempête, bascule Mode Féerie, ducking, panoramique des clochettes, carillons de quartier et de colis express, fanfare et repli musical synthétisé en Web Audio.
- `UIManager.ts` : HUD, écrans titre, pause et bilan, sélecteur de mode, carnet, réglages de volumes musique, effets et ambiance, de qualité et de commandes, conseils de première tournée, commandes tactiles dont le pad de glissement analogique, radar, réticule, popups.
- `GameEngine.ts` : boucle à pas fixe, entrées clavier, souris, tactiles et manette, pause et auto-pause, états, modes Tournée, Tempête et Défi du jour, tutoriel contextuel, score, combo, mode Féerie, sauvegarde, API de test `?debug`.
- `App.tsx` : monte le moteur dans un repère `<main>` et affiche le repli WebGL.
