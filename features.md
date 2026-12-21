# Fonctionnalités de La Tournée des Toits

## Version 1.0.0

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
- ✅ Moteur, crissement de glace, grind, effets de livraison, clochettes harmoniques et musique de Noël synthétisés en Web Audio
- ✅ Musique accélérée en mode Féerie, coupure du son au choix
- ✅ Caméra spring-damper, FOV dynamique, speed lines, hitstop, ralenti VIP, particules poolées
- ✅ Mouvement réduit : secousses et speed lines désactivés, animations CSS neutralisées

### Qualité
- ✅ SEO complet : description, mots-clés, Open Graph, Twitter, canonical, favicon, icône Apple et `icon.webp`
- ✅ Aucune requête externe au runtime, aucune police distante
- ✅ Tests Vitest : sauvegarde, RNG, Pool, toits inclinés, balistique, guirlandes, rangs
- ✅ Tests Playwright : clavier, tactile 390 x 844, 320 x 568, paysage 844 x 390, fin de tournée et sauvegarde abîmée
- ✅ Audit axe-core sur l'accueil, la partie et le bilan en bureau et sur mobile
- ✅ CI GitHub Actions : typecheck, Vitest, build, Playwright
- ✅ Build single-file minifié Terser d'environ 928 Ko (251 Ko gzip)
