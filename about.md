# À propos de La Tournée des Toits

**La Tournée des Toits** est un jeu d'arcade 3D de livraison et de drift sur les toits, développé par **Geoffroy Streit** (alias **Hylst**).

## Le jeu

Le Père Noël pilote un traîneau à réaction sur les toits d'une ville enneigée. En 60 secondes, il faut livrer les cadeaux dans les cheminées et les boîtes aux lettres, éteindre les conduits en feu à la boule de neige, collecter les étoiles pour exaucer des vœux, enchaîner les drifts, les sauts, les tonneaux et les grinds sur les guirlandes pour faire monter le combo. Dans les dix dernières secondes, la Dernière Tournée relance la musique et la pression. Trois modes sont proposés : la Tournée 60 s, la Tempête sans fin avec trois grappins et le Défi du jour à graine datée. Un carnet de tournée réunit trophées, statistiques, série et calendrier du Défi du jour et livrées de traîneau ; chaque tournée propose trois contrats tirés de sa graine et un colis express temporaire, le fantôme du record rejoue le meilleur tour sur la même graine, la qualité graphique s'ajuste en quatre presets, les quartiers enrichis (grande roue, cathédrale, péniches et grues) défilent sous une skyline lointaine, la hotte se vide au fil des livraisons, les volumes de musique et d'effets se règlent séparément, la pause et l'auto-pause protègent chaque tournée, la manette et un pilotage tactile analogique optionnel complètent le clavier et les boutons, et la sauvegarde locale v3 conserve records, top 5 par mode, journal du défi, fantômes et options.

Le jeu se joue au clavier et à la souris sur ordinateur, et avec des commandes tactiles à l'écran sur mobile et tablette. Une panne de WebGL affiche un message clair au lieu d'une page blanche.

## Le créateur

- Développeur d'applications, ancien graphiste et compositeur
- Adepte de rétrocomputing et de démoscène
- Créateur de la plateforme [Hylst.Games](https://games.hylst.fr/)

## Stack technique

- React 19, TypeScript 5.9 et Three.js 0.187
- Vite 7 avec `vite-plugin-singlefile` et minification Terser
- Tailwind CSS 4 pour la remise à zéro et les styles de base, complété par une feuille CSS dédiée
- Musiques, ambiance et fanfare générées localement avec Stable Audio 3, décodées en Web Audio
- Effets sonores, moteur, glace, grind et vent synthétisés en Web Audio avec réverbération et compresseur maître
- Graphismes 3D 100 % procéduraux, sans image externe : aurores boréales, quartiers thématiques (marché de Noël, vieille ville, quais gelés), rennes spectraux en Mode Féerie
- PWA installable et hors ligne après la première visite (service worker et precache du jeu), responsive jusqu'au paysage mobile
- Tests Vitest et Playwright, audit axe-core, CI GitHub Actions

## Transparence

Création : Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes 3D et musiques générés par IA, effets sonores synthétisés en Web Audio. Jeu disponible en Tournée 60 s, Tempête sans fin et Défi du jour, avec carnet de tournée, pause, manette et sauvegarde locale v3.

## Contact

- Email : geoffroy.streit@ik.me
- Site : [games.hylst.fr](https://games.hylst.fr/)
