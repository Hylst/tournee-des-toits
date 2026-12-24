# Changelog de La Tournée des Toits

## 2.5.0 (24/12/2026)

- PWA installable : manifeste (icones 192, 512 et maskable), service worker genere au build qui precache le jeu complet (HTML, icones, cinq MP3), nom de cache derive du contenu et purge des anciens caches a l'activation.
- Mode hors ligne : apres une premiere visite en ligne, le jeu se relance sans reseau depuis le cache du service worker.
- Confort mobile : zones sures env(safe-area-inset-*) sur les commandes, le HUD et les panneaux, hauteurs 100dvh/94dvh/88dvh avec repli vh.
- Tests : 79 tests Vitest (dont 4 sur le manifeste et le service worker) et 26 E2E Playwright (PWA hors ligne, matrice 360x640, 412x915, 768x1024, 844x390, 915x412, 1280x720, 1920x1080 avec commandes tactiles dans l'ecran).
- Image Open Graph et icones PWA generees depuis le visuel du jeu, aucune ressource externe.

## 2.4.2 (22/12/2026)

- Correction de l'ascenseur horizontal du titre : padding horizontal élargi et débordement masqué sur les conteneurs défilants (titre, carnet, réglages, pause, bilan).
- Grille des livrées du carnet : passage en flex-wrap pour éviter le débordement horizontal causé par le libellé « Verrouillée, 3 trophées ».
- Test E2E permanent : aucun ascenseur horizontal dans le titre, le carnet, les réglages, la pause et le bilan en 1920 x 1080.
- 75 tests Vitest et 18 E2E Playwright, build 1040 Ko (282 Ko gzip).

## 2.4.1 (22/12/2026)

- Consolidation : marqueur radar dédié au colis express (anneau doré pulsant), teinte de la livrée appliquée aussi à la traînée de drift au palier 0 et aux réacteurs.
- Accessibilité : boutons de livrée sans aria-label redondant (fini label-content-name-mismatch), fond inerte sous l'écran de pause y compris le conseil de première tournée, livrée verrouillée jamais affichée comme équipée.
- Confort : message de confirmation après « Revoir les conseils », audit axe-core permanent sur carnet, réglages, pause et bilan.
- 75 tests Vitest et 18 E2E Playwright, build 1040 Ko (282 Ko gzip).

## 2.4.0 (22/12/2026)

- Cinquième piste locale Tempête (Stable Audio 3 Medium, graine 44117, 132 BPM, boucle de 54 s normalisée -16 LUFS), piste de base du mode Tempête sans fin avec bascule Mode Féerie au combo x8.
- Mix dynamique : ducking de la musique sous les jingles et les vœux, clochettes de livraison, de lettre et d'étoile panoramisées selon le cap du traîneau.
- Repères sonores : carillon d'alerte et fanfare courte du colis express, carillon discret d'entrée de quartier.
- Troisième curseur Ambiance séparé de la musique et des effets dans les réglages, sauvegarde v3 étendue.
- Provenance mise à jour dans `AUDIO-PROVENANCE.md` ; 75 tests Vitest et 17 E2E Playwright, build 1039 Ko (281 Ko gzip) et cinq MP3 (3,2 Mo).

## 2.3.0 (22/12/2026)

- Qualité graphique Automatique, Basse, Moyenne ou Haute : pixel ratio plafonné, densité de neige et budget de particules VFX, choix persisté dans les réglages.
- Quartiers enrichis : grande roue illuminée au Marché, cathédrale à vitraux en Vieille ville, péniches gelées et grues aux Quais, bannière d'entrée de quartier et brouillard teinté par quartier.
- Traîneau vivant : la hotte se vide visiblement au fil des livraisons, la lanterne réagit au combo et au boost, la traînée reprend la teinte de la livrée.
- Lueur chaude des cheminées sur la neige et skyline lointaine à fenêtres scintillantes.
- Image Open Graph et capture plateforme régénérées ; 74 tests Vitest et 17 E2E Playwright, build 1036 Ko (281 Ko gzip).

## 2.2.0 (22/12/2026)

- Contrats de tournée : trois objectifs déterministes par graine, validés en direct avec bonus, affichés en pause et au bilan.
- Colis express : cible temporaire sur une cheminée dorée, gros bonus, turbo et +2 s, sans pénalité si manqué.
- Défi du jour : journal local des scores, série de jours consécutifs, grille des sept derniers jours et paliers bronze, argent, or dans le carnet.
- Fantôme du record : trajectoire échantillonnée du meilleur tour, rejouée en traîneau spectral en Défi du jour, via Défier le record ou Rejouer la même ville.
- Quatre livrées de traîneau débloquées par trophées (Rouge classique, Nuit polaire, Pain d'épices, Or des toits), option Fantôme du record dans les réglages.
- Décomptes de lancement, de reprise et de bilan basés sur le temps réel (plafonné) pour éviter les dérives sur machines lentes.
- Sauvegarde v3 étendue (journal du défi, fantômes, livrée) avec validation défensive ; 70 tests Vitest et 16 E2E Playwright, build 1028 Ko (278 Ko gzip).

## 2.1.0 (22/12/2026)

- Contrôles et confort : pause avec P, Échap ou bouton Pause, auto-pause sur perte de focus ou onglet caché, reprise avec décompte 3-2-1 et musique atténuée par passe-bas.
- Manette Gamepad API (stick, gâchettes, boutons standard, croix directionnelle), mappage pur testé en Vitest.
- Options tactiles persistées : pilotage par glissement analogique, accélération automatique, mode gaucher, vibration Android désactivée par défaut.
- Première tournée guidée en trois conseils contextuels non bloquants, réactivables dans les réglages.
- Sauvegarde v3 avec migration automatique depuis la v1 et la v2.
- 56 tests Vitest et 14 E2E Playwright, build 1008 Ko (272 Ko gzip).

## 2.0.1 (22/12/2026)

- Correctif de consolidation : HUD mobile sans chevauchement (jauge de vœu déplacée sous le score, grappins compacts, bannières repositionnées en portrait), panneaux défilables au doigt, titre inerte sous un panneau, curseurs de volume de 44 px.
- Shaders GLSL normalisés, métadonnées SEO des trois modes, documentation source alignée, test E2E du HUD mobile en Tempête et des volumes musique et effets.
- 50 tests Vitest et 12 E2E Playwright.

## 2.0.0 (22/12/2026)

- Trois modes : Tournée 60 s, Tempête sans fin avec trois grappins et chrono croissant, Défi du jour à graine datée.
- Carnet de tournée avec 14 trophées, statistiques cumulées et top 5 par mode.
- Sauvegarde v2 migrée depuis la v1 : records par mode, top 5, statistiques, trophées, volumes musique et effets séparés.
- Panneaux Carnet et Réglages accessibles au clavier et au tactile, bilan adapté au mode avec trophées débloqués et retour au menu.
- 50 tests Vitest et 11 E2E Playwright, build 991 Ko (268 Ko gzip).

## 1.3.0 (22/12/2026)

- Aurores boréales, étoiles filantes et palette chaleureuse, avec bascule ambre et violette en Mode Féerie et Dernière Tournée.
- Trois quartiers déterministes (Marché de Noël, Vieille ville, Quais gelés) avec façades, liserés, chalets, beffroi et patinoire.
- Rafales de neige, traces du traîneau, traînées de drift, feux d'artifice de livraison et de vœu.
- Lanterne et rennes spectraux sur le traîneau en Mode Féerie ; image Open Graph et capture régénérées.
- 36 tests Vitest et 9 E2E Playwright.

## 1.2.0 (22/12/2026)

- Étoiles de Noël sur les toits, rampes et guirlandes, étoiles dorées rares, jauge de vœu et effets contextuels (souffle polaire, sablier +3 s, pluie de cadeaux).
- Boîtes aux lettres du Père Noël verrouillables au cadeau : +4 s, points, turbo et combo.
- Figures nommées : tonneau parfait, double tonneau, donut polaire, grind d'or, enchaînements avec bonus.
- Dernière Tournée dans les 10 dernières secondes : bascule Mode Féerie, génération dopée en feux et VIP, étoiles renforcées.
- HUD enrichi (jauge de vœu, bandeau Dernière Tournée) et bilan étendu (lettres, figures).
- 34 tests Vitest et 9 E2E Playwright.

## 1.1.0 (22/12/2026)

- Refonte audio complète : thème principal Nuit polaire (synthwave de Noël 124 BPM, boucle 62 s), variante Mode Féerie (156 BPM, boucle 54 s), ambiance d'hiver en boucle (30 s) et fanfare de victoire, générés localement avec Stable Audio 3.
- Bascule en fondu croisé entre les thèmes au mode Féerie, fondu de sortie à la fin de la tournée et fanfare sur le bilan.
- Moteur à quatre couches, glace à deux couches, grind métallique, vent procédural, réverbération à convolution, bus séparés et compresseur limiteur maître.
- Effets retravaillés : livraison, cheminées en feu, boules de neige, boosts, tonneaux, grappin, compte à rebours, alerte de chrono et sons d'interface.
- Repli automatique sur une musique synthwave synthétisée en Web Audio si un MP3 manque ou ne se décode pas.
- Build Terser single-file de 943 Ko (255 Ko gzip) et 4 MP3 locaux (2,3 Mo), test Playwright audio, provenance dans `AUDIO-PROVENANCE.md`.

## 1.0.0 (22/12/2026)

- Première version publique sur games.hylst.fr.
- Ville verticale infinie en toits enneigés : tronçons larges, pentes, rampes et carrefours.
- Quatre types de cheminées : classique, VIP, en feu et géante à double conduit.
- Traîneau à réaction : drift sur trois paliers, mini-turbos, tonneaux, saut, grind sur les guirlandes et grappin de secours.
- Combo jusqu'à x12, mode Féerie x2, huit rangs et bilan complet de fin de tournée.
- Audio et graphismes 100 % procéduraux en Web Audio et Three.js, sans ressource externe.
- Commandes tactiles à l'écran, clavier ZQSD, WASD, flèches et souris.
- Sauvegarde locale version 1 du record et du son, tolérante aux données abîmées.
- SEO complet, icônes locales, image Open Graph 1200 x 630 et crédits IA visibles.
- Tests Vitest et Playwright, audit axe-core, CI GitHub Actions.
