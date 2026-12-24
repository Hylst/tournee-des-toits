# Fonctionnalités de La Tournée des Toits

## Version 2.5.0

- ✅ PWA : manifeste, icones 192/512/maskable, service worker avec precache du jeu et des cinq MP3, hors ligne apres premiere visite.
- ✅ Mise a jour propre : cache versionne par hash du build, ancien cache purge a l'activation sans rechargement force.
- ✅ Responsive et zones sures : safe-area-inset sur commandes, HUD et panneaux, unites dvh avec repli vh.
- ✅ Tests PWA et responsive : 79 tests Vitest et 26 E2E Playwright, matrice mobile et paysage jusqu'a 1920 x 1080.
- ✅ Zero ressource externe, aucun changement de gameplay ni de sauvegarde (v3 inchangee).

## Version 2.4.2

### Correction d'affichage
- ✅ Ascenseur horizontal du titre supprimé (padding élargi et overflow-x masqué sur les conteneurs défilants)
- ✅ Panneaux carnet, réglages, pause et bilan sans débordement horizontal
- ✅ Grille des livrées du carnet en flex-wrap, libellé verrouillé sans débordement
- ✅ Test E2E permanent sur titre, carnet, réglages, pause et bilan en 1920 x 1080

## Version 2.4.1

### Consolidation
- ✅ Marqueur radar dédié au colis express avec anneau doré pulsant
- ✅ Teinte de la livrée sur la traînée de drift au palier 0 et sur les réacteurs, en plus des lignes de vitesse
- ✅ Boutons de livrée accessibles sans aria-label redondant, livrée verrouillée jamais marquée équipée
- ✅ Écran de pause inerte sur le HUD et sur le conseil de première tournée, statut après « Revoir les conseils »
- ✅ Audit axe-core permanent sur carnet, réglages, pause et bilan en plus de l'accueil, de la partie et du bilan
- ✅ 75 tests Vitest et 18 E2E Playwright

## Version 2.4.0

### Audio et musique
- ✅ Cinquième piste locale Tempête (132 BPM, boucle 54 s, -16 LUFS) dédiée au mode Tempête sans fin, avec bascule Mode Féerie au combo x8
- ✅ Ducking de la musique sous la fanfare et les vœux, mix dynamique et fondu de pause
- ✅ Clochettes de livraison, de boîte aux lettres et d'étoile panoramisées selon le cap du traîneau
- ✅ Carillon d'alerte et fanfare courte du colis express, carillon discret d'entrée de quartier
- ✅ Troisième curseur Ambiance séparé de la musique et des effets, persisté en sauvegarde v3
- ✅ Provenance complétée, 75 tests Vitest et 17 E2E Playwright

## Version 2.3.0

### Graphismes et performance
- ✅ Qualité graphique Automatique, Basse, Moyenne ou Haute (pixel ratio, densité de neige, particules VFX), persistée et appliquée à chaud
- ✅ Grande roue illuminée et animée au Marché de Noël, cathédrale à vitraux en Vieille ville, péniches gelées et grues aux Quais gelés
- ✅ Bannière d'entrée de quartier et brouillard teinté par quartier (Marché, Vieille ville, Quais)
- ✅ Hotte qui se vide au fil des livraisons, lanterne réactive au combo et au boost, traînée teintée par la livrée
- ✅ Lueur chaude des cheminées sur la neige et skyline lointaine à fenêtres scintillantes
- ✅ Image Open Graph et capture plateforme régénérées, 74 tests Vitest et 17 E2E Playwright

## Version 2.2.0

### Gameplay et progression
- ✅ Trois contrats de tournée déterministes par graine, validés en direct avec toast et bonus, récapitulés dans l'écran de pause et au bilan
- ✅ Colis express temporaire sur une cheminée dorée avec faisceau dédié, bonus de points, turbo et +2 s, sans pénalité si manqué
- ✅ Défi du jour suivi : journal local des scores, série de jours consécutifs, grille des sept derniers jours, paliers bronze, argent et or
- ✅ Fantôme du record : échantillonnage compact de la trajectoire, traîneau spectral interpolé, Défier le record depuis le titre et Rejouer la même ville au bilan
- ✅ Quatre livrées de traîneau par palettes de matériaux (Rouge classique, Nuit polaire, Pain d'épices, Or des toits), sélection dans le carnet, option Fantôme du record dans les réglages
- ✅ Sauvegarde v3 étendue et validée défensivement (journal du défi, fantômes, livrée)
- ✅ Décomptes de lancement, reprise et bilan basés sur le temps réel pour les machines lentes
- ✅ 70 tests Vitest et 16 E2E Playwright

## Version 2.1.0

### Contrôles et confort
- ✅ Pause au clavier (P, Échap) et au bouton tactile Pause de 44 px, voile Pause avec Reprendre, Recommencer et Quitter vers le titre
- ✅ Auto-pause sur perte de focus ou onglet caché, reprise avec décompte 3-2-1, musique atténuée et filtrée en pause
- ✅ Manette Gamepad API : stick analogique avec zone morte, gâchettes, A/X/B, LB/RB drift, Start pause, croix directionnelle en secours
- ✅ Options tactiles persistées : pilotage par glissement analogique, accélération automatique, mode gaucher, vibration Android (désactivée par défaut)
- ✅ Première tournée guidée en trois conseils contextuels non bloquants, bouton Compris, réactivation depuis les réglages
- ✅ Sauvegarde v3 migrée automatiquement depuis la v1 et la v2, valeurs bornées et testées
- ✅ 56 tests Vitest et 14 E2E Playwright (pause, reprise, options, tutoriel, manette simulée)

## Version 2.0.1

### Consolidation
- ✅ HUD mobile sans chevauchement : jauge de vœu sous le score, ligne GRAPPINS compacte en Tempête, bannières Féerie et Dernière Tournée repositionnées en portrait
- ✅ Panneaux Carnet, Réglages et écrans défilables au doigt (`touch-action: pan-y`), titre inerte quand un panneau est ouvert
- ✅ Curseurs de volume de 44 px de hauteur, noms accessibles et test E2E de non-chevauchement du HUD en 390 x 844, 320 x 568 et 844 x 390
- ✅ Shaders GLSL normalisés (smoothstep sans bornes inversées), métadonnées SEO mises à jour pour les trois modes
- ✅ Documentation source alignée (README, structure, about, changelog) et test Playwright des volumes musique et effets
- ✅ 50 tests Vitest et 12 E2E Playwright

## Version 2.0.0

### Modes, progression et confort
- ✅ Trois modes : Tournée 60 s, Tempête sans fin (chrono croissant, difficulté croissante, trois grappins, fin à la troisième chute) et Défi du jour (graine dérivée de la date locale, même ville pour tous)
- ✅ Sélecteur de mode accessible sur l'écran titre, records dédiés par mode
- ✅ Carnet de tournée : 14 trophées, statistiques cumulées, top 5 par mode
- ✅ Sauvegarde v2 migrée automatiquement depuis la v1 (record et son conservés) : records, top 5, statistiques, trophées, volumes
- ✅ Volumes séparés musique et effets dans un panneau Réglages, conservés avec le son coupé
- ✅ Écran de bilan adapté au mode, trophées débloqués affichés, bouton Changer de mode
- ✅ 50 tests Vitest et 11 E2E Playwright

## Version 1.3.0

### Féerie hivernale chaleureuse
- ✅ Aurores boréales animées, étoiles filantes, lune et halo réchauffés ; palette ambre et violette en Mode Féerie et Dernière Tournée
- ✅ Trois quartiers déterministes tous les quatre tronçons : Marché de Noël, Vieille ville et Quais gelés, avec façades, liserés et décors dédiés
- ✅ Marché de Noël avec chalets et guirlandes, beffroi à horloge lumineuse, patinoire et lampadaires
- ✅ Rafales de neige, traces du traîneau, traînées de drift colorées, feux d'artifice de livraison, de lettre et de vœu
- ✅ Traîneau enrichi : lanterne chaude et rennes spectraux dorés en Mode Féerie
- ✅ Image Open Graph et capture plateforme régénérées
- ✅ 36 tests Vitest et 9 E2E Playwright

## Version 1.2.0

### Gameplay enrichi
- ✅ Étoiles de Noël semées sur les toits, les rampes et les guirlandes, avec étoiles dorées rares (3 points de vœu)
- ✅ Jauge de vœu au HUD : 10 étoiles déclenchent un effet contextuel, souffle polaire qui éteint les feux, sablier +3 s ou pluie de cadeaux
- ✅ Boîtes aux lettres du Père Noël verrouillables au cadeau : +4 s, points, turbo et combo
- ✅ Figures nommées et enchaînements : tonneau parfait, double tonneau, donut polaire (drift soutenu 4,2 s), grind d'or (2,5 s)
- ✅ Dernière Tournée dans les 10 dernières secondes : musique Mode Féerie, feux et VIP plus fréquents, étoiles renforcées
- ✅ Bilan étendu : lettres livrées et figures, en plus des tonneaux, grinds et du combo
- ✅ Tests Vitest de la jauge, des vœux, des figures, du climax et de la balistique des boîtes aux lettres
- ✅ Test Playwright dédié : collecte réelle d'étoile, vœu, figures, climax et bilan

## Version 1.1.0

### Boucle de jeu
- ✅ Partie de 60 secondes avec compte à rebours 3, 2, 1, GO
- ✅ Ville verticale infinie générée par tronçons : départ, toits larges, pentes, rampes et carrefours à double voie
- ✅ Quatre types de cheminées : classique, VIP dorée, en feu à éteindre, géante à double conduit
- ✅ Verrouillage magnétique de la cheminée dans un cône de 45 m et arche balistique prédictive
- ✅ Cadeaux et boules de neige avec balistique inversée garantie sur cible verrouillée
- ✅ Obstacles destructibles (bonhomme de neige, cartons, antenne) et solides (climatiseur, verrière)
- ✅ Drift sur trois paliers avec mini-turbo, ultra-boost et invincibilité au palier 3
- ✅ Saut avec temps de grâce, tonneaux aériens, rampes de lancement et rebonds de bord
- ✅ Grind sur les guirlandes avec points continus et recharge du turbo
- ✅ Grappin magique en cas de chute : moins 4 secondes, combo remis à 1, invincibilité temporaire
- ✅ Combo jusqu'à x12, mode Féerie x2 à partir de x8, difficulté adaptative
- ✅ Huit rangs de Lutin Piéton à Légende Supersonique du Pôle Nord
- ✅ Bilan détaillé : score, cheminées livrées, distance, meilleur combo, grinds, tonneaux, record
- ✅ Record local et réglage du son sauvegardés (version 1, tolérant aux données abîmées)

### Contrôles et interface
- ✅ Clavier ZQSD, WASD et flèches, Shift pour le drift, Espace pour le saut, E et clic gauche pour le cadeau, F et clic droit pour la boule de neige, M pour le son, R pour relancer
- ✅ Visée libre à la souris avec réticule projeté et verrouillage automatique
- ✅ Huit commandes tactiles nommées et d'au moins 44 px : Gauche, Droite, Freiner, Accélérer, Drift, Sauter, Cadeau, Neige
- ✅ HUD adapté aux écrans 320 x 568, 390 x 844 et 844 x 390
- ✅ Écran titre avec record, commandes adaptées au mode d'entrée et crédits visibles
- ✅ Repli WebGL avec message lisible

### Audio et rendu
- ✅ Musique principale Nuit polaire (synthwave de Noël 124 BPM, boucle 62 s) et variante Mode Féerie (156 BPM, boucle 54 s) générées localement avec Stable Audio 3
- ✅ Ambiance d'hiver en boucle (vent, ville, grelots lointains) et fanfare de victoire locale
- ✅ Bascule en fondu croisé entre les deux thèmes au mode Féerie, fondu de sortie à la fin de la tournée
- ✅ Repli automatique sur une musique synthwave synthétisée en Web Audio si un MP3 manque ou ne se décode pas
- ✅ Moteur à quatre couches (graves, sous, sifflement, souffle), glace à deux couches, grind métallique et vent procédural
- ✅ Effets enrichis : livraison, cheminées en feu, boules de neige, boost, tonneau, grappin, compte à rebours, alerte de chrono et sons d'interface
- ✅ Réverbération à convolution procédurale, bus séparés, compresseur limiteur maître et stéréo
- ✅ Coupure du son au choix, réglage conservé dans la sauvegarde
- ✅ Caméra spring-damper, FOV dynamique, speed lines, hitstop, ralenti VIP, particules poolées
- ✅ Mouvement réduit : secousses et speed lines désactivés, animations CSS neutralisées

### Qualité
- ✅ SEO complet : description, mots-clés, Open Graph, Twitter, canonical, favicon, icône Apple et `icon.webp`
- ✅ Aucune requête externe au runtime, aucune police distante
- ✅ Tests Vitest : sauvegarde, RNG, Pool, toits inclinés, balistique, guirlandes, rangs
- ✅ Tests Playwright : clavier, tactile 390 x 844, 320 x 568, paysage 844 x 390, audio local et mute, fin de tournée et sauvegarde abîmée
- ✅ Audit axe-core sur l'accueil, la partie et le bilan en bureau et sur mobile
- ✅ CI GitHub Actions : typecheck, Vitest, build, Playwright
- ✅ Build single-file minifié Terser d'environ 928 Ko (251 Ko gzip) et 4 MP3 locaux (2,3 Mo)
