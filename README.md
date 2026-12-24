# La Tournée des Toits

**Drift sur neige et livraisons du Père Noël sur les toits.**

Joue sur : [games.hylst.fr/tournee-des-toits/](https://games.hylst.fr/tournee-des-toits/)

Un traîneau à réaction, des toits enneigés et 60 secondes pour livrer les cadeaux du Père Noël. Drift sur trois paliers, saut, tonneaux aériens, grind sur les guirlandes, cadeaux verrouillés sur les cheminées, boules de neige pour éteindre les conduits en feu, et un grappin magique en filet de sécurité.

## Comment jouer

- 60 secondes au compteur. Chaque livraison ajoute du temps et des points.
- Les cheminées classiques attendent un cadeau, les dorées un cadeau VIP, les en feu d'abord une boule de neige, les géantes deux cadeaux en moins de 4 secondes.
- Les cadeaux et les boules de neige visent automatiquement la cheminée verrouillée dans le cône de portée. Au clavier, la souris permet aussi de viser librement.
- Les étoiles de Noël collectées remplissent la jauge de vœu : à 10 étoiles, un vœu s'exauce selon la situation (souffle polaire qui éteint les feux, sablier +3 s, ou pluie de cadeaux).
- Les boîtes aux lettres du Père Noël, verrouillées au cadeau, rapportent +4 s et des points.
- Les figures sont récompensées : tonneau parfait, donut polaire en drift soutenu, grind d'or et enchaînements.
- Dans les 10 dernières secondes, la Dernière Tournée bascule la musique en Mode Féerie et densifie feux et VIP.
- Le drift se déclenche en tournant avec Shift (ou le bouton Drift) : trois paliers, puis un boost au relâchement.
- Un saut sur une guirlande déclenche le grind : points continus et turbo.
- En cas de chute, le grappin magique ramène le traîneau sur le toit suivant : moins 4 secondes et combo remis à 1.
- Le combo monte jusqu'à x12. À partir de x8, le mode Féerie double les points et accélère la musique.
- Trois modes : Tournée 60 s, Tempête sans fin (trois grappins en réserve, chaque chute en consomme un, la troisième met fin à la tournée) et Défi du jour (même graine pour tout le monde chaque jour).
- Le carnet de tournée regroupe trophées et statistiques cumulées, les réglages séparent le volume de la musique et celui des effets et proposent le pilotage tactile par glissement, l'accélération automatique, le mode gaucher et la vibration (Android). La sauvegarde locale v3 (migrée automatiquement depuis la v1 et la v2) conserve les records, top 5 par mode, médailles et réglages.
- La pause se déclenche avec P, Échap ou le bouton Pause, et automatiquement quand l'onglet perd le focus ou devient caché ; la reprise passe par un court décompte 3-2-1. Une première tournée affiche trois conseils contextuels non bloquants, réactivables depuis les réglages.
- Chaque tournée tire trois contrats déterministes depuis sa graine (livraisons, boîtes aux lettres, figures, grinds, étoiles, vœux, combo, cheminées dorées, tonneaux), validés en direct et récapitulés au bilan avec bonus. Un colis express apparaît périodiquement sur une cheminée dorée clignotante : livré à temps, il rapporte un gros bonus, du turbo et +2 s, sans pénalité s'il est manqué.
- Le Défi du jour tient un journal local : série de jours consécutifs, grille des sept derniers jours et paliers bronze, argent et or. Le fantôme du record rejoue la trajectoire du meilleur tour sur la même graine (Défi du jour, bouton Défier le record ou Rejouer la même ville), et les trophées débloquent quatre livrées de traîneau.
- La qualité graphique se règle en Automatique, Basse, Moyenne ou Haute : pixel ratio plafonné, densité de neige et budget de particules VFX adaptés, avec choix persistant. Les quartiers gagnent une grande roue illuminée au marché, une cathédrale et ses vitraux en vieille ville, des péniches gelées et des grues aux quais, une bannière d'entrée de quartier et une teinte de brouillard dédiée. La hotte du traîneau se vide au fil des livraisons, la lanterne réagit au combo et au boost, les cheminées projettent une lueur chaude sur la neige et une skyline lointaine à fenêtres scintillantes ferme l'horizon.
- La manette est reconnue via la Gamepad API : stick gauche pour diriger, gâchette droite pour accélérer, gâchette gauche pour freiner, A saut, X cadeau, B boule de neige, LB/RB drift et Start pour la pause.

## Contrôles

| Action | Clavier et souris | Tactile |
| --- | --- | --- |
| Piloter | ZQSD, WASD ou flèches | boutons Gauche et Droite |
| Accélérer | W, Z ou flèche haut | maintenir Accélérer |
| Freiner | S ou flèche bas | maintenir Freiner |
| Drift et tonneau | maintenir Shift en tournant | maintenir Drift en tournant |
| Sauter | Espace | Sauter |
| Lancer un cadeau | E, clic gauche ou Entrée | Cadeau |
| Lancer une boule de neige | F ou clic droit | Neige |
| Couper le son | M ou bouton son | bouton Couper le son |
| Pause | P, Échap ou bouton Pause | bouton Pause |
| Relancer | R ou bouton Relancer | bouton Relancer |

À la manette : stick gauche pour diriger, gâchette droite pour accélérer, gâchette gauche pour freiner, A sauter, X cadeau, B boule de neige, LB/RB drift, Start pour la pause. Sur mobile, les réglages permettent de remplacer les boutons gauche et droite par un pad de glissement analogique, d'activer l'accélération automatique et de passer en mode gaucher.

Sur ordinateur, la souris déplace le réticule de visée libre quand la souris a bougé dans les 4 dernières secondes. Les commandes tactiles apparaissent sur petit écran ou pointeur grossier.

## Structure

```
tournee-des-toits-game-development/
├── index.html               # Page unique, SEO et polices système
├── package.json
├── vite.config.ts           # base /tournee-des-toits/, single-file et Terser
├── playwright.config.ts
├── vitest.config.mts
├── public/                  # favicon, icône Apple, icon.webp, og-image.png
│   └── audio/               # 5 MP3 locaux : nuit-polaire, mode-feerie, tempete, ambiance-hiver, fanfare-victoire
├── src/
│   ├── App.tsx              # Monte le moteur et le repli WebGL
│   ├── main.tsx
│   ├── index.css            # HUD, écrans, commandes tactiles et mouvement réduit
│   └── game/
│       ├── core.ts          # Constantes, RNG déterministe, Pool, types du monde
│       ├── controls.ts      # Mappage pur de la manette et fusion du braquage
│       ├── contracts.ts     # Contrats de tournée tirés par graine et suivi
│       ├── daily.ts         # Série, calendrier et paliers du Défi du jour
│       ├── ghost.ts         # Échantillonnage, interpolation et validation du fantôme
│       ├── quality.ts       # Presets graphiques (pixel ratio, neige, VFX)
│       ├── cosmetics.ts     # Livrées de traîneau débloquées par trophées
│       ├── GhostView.ts     # Traîneau spectral du record
│       ├── gameplay.ts      # Logique pure : jauge de vœu, figures, climax, quartiers, modes
│       ├── progression.ts   # Trophées, top 5 et statistiques cumulées
│       ├── save.ts          # Sauvegarde version 3 (migrations v1 et v2 automatiques)
│       ├── SleighPhysicsEngine.ts
│       ├── BallisticsAndChimneys.ts
│       ├── VerticalCityGenerator.ts
│       ├── CityViews.ts
│       ├── SleighModel.ts
│       ├── Atmosphere.ts
│       ├── VFXAndCameraRig.ts
│       ├── ProceduralAudioSynth.ts
│       ├── UIManager.ts
│       └── GameEngine.ts
├── e2e/                     # Tests Playwright (jeu, tactile, audio, accessibilité axe-core)
├── AUDIO-PROVENANCE.md      # Prompts, graines, licence et traitement des MP3
└── .github/workflows/ci.yml
```

## Développement

```bash
npm ci
npm run dev        # serveur Vite local
npm run typecheck
npm test           # Vitest
npm run build      # build single-file dans dist/
npx playwright test  # nécessite Chromium (npx playwright install chromium)
```

Le build final tient dans un seul fichier `dist/index.html` d'environ 1041 Ko (282 Ko gzip), avec les cinq MP3 de `audio/` (3,2 Mo), le manifeste, les icônes PWA et `dist/sw.js` généré par `scripts/build-sw.mjs`. Le service worker précache le jeu complet pour un lancement hors ligne après la première visite. Aucune requête externe au runtime, aucune police distante.

## Audio

- **Nuit polaire** : thème principal synthwave de Noël à 124 BPM, boucle de 62 s.
- **Mode Féerie** : variante haute énergie à 156 BPM, boucle de 54 s, basculée en fondu croisé quand le combo atteint x8.
- **Tempête** : thème blizzard à 132 BPM, boucle de 54 s, piste de base du mode Tempête sans fin, avec bascule Mode Féerie au combo x8.
- **Ambiance d'hiver** : vent polaire, rumeur de ville et grelots lointains, boucle de 30 s, présente sur le titre, en jeu et au bilan.
- **Fanfare de victoire** : jingle de fin de tournée de 5,95 s joué à l'ouverture du bilan.
- **Effets et moteur** : turbine à quatre couches, glace, grind, cadeaux, boules de neige, cheminées en feu, boosts, tonneaux, grappin, compte à rebours et alertes, enrichis d'une réverbération à convolution procédurale et d'un compresseur maître. La musique est duckée sous les jingles, les clochettes de livraison et d'étoile sont panoramisées selon le cap, un carillon d'alerte signale le colis express, un carillon discret marque l'entrée de quartier et les volumes musique, effets et ambiance sont réglables séparément.
- **Repli** : si un MP3 manque ou ne se décode pas, une musique synthwave synthétisée en Web Audio prend le relais sans erreur.
- **Provenance** : cinq MP3 générés localement avec Stable Audio 3 (Stability AI Community License), détails dans `AUDIO-PROVENANCE.md`.

## Graphismes

- Aurores boréales animées, étoiles filantes périodiques, lune et halo réchauffés ; en Mode Féerie et pendant la Dernière Tournée, le ciel, le brouillard et les lumières basculent vers une palette ambre et violette.
- Trois quartiers déterministes qui alternent tous les quatre tronçons : Marché de Noël (chalets lumineux et guirlandes), Vieille ville (beffroi et horloge lumineuse), Quais gelés (patinoire et lampadaires), avec façades et liserés de toit propres à chaque quartier.
- Ville vivante : fenêtres animées, volutes de cheminées, voitures et sapins lumineux, rafales de neige, traces du traîneau dans la neige, traînées de drift colorées par palier, feux d'artifice à la livraison et au vœu.
- Traîneau enrichi : lanterne chaude à l'avant, rennes spectraux dorés visibles en Mode Féerie.
- Image Open Graph et capture plateforme régénérées depuis le rendu 1.3.0.

## Crédits

Création : Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes 3D et musiques générés par IA, effets sonores synthétisés en Web Audio. Code sous licence AGPL-3.0-or-later.
