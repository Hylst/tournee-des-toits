# TODO de La Tournée des Toits

## PWA et confort mobile 2.5.0 (24/12/2026)

- [x] Manifeste PWA, icones 192/512/maskable et metadonnees iOS/Android.
- [x] Service worker genere au build, precache HTML, icones et cinq MP3, purge des anciens caches.
- [x] Test Playwright du hors ligne : rechargement en mode avion simule et partie lancee avec les cinq musiques.
- [x] Zones sures et unites dvh sur titre, panneaux, HUD et commandes tactiles.
- [x] Matrice responsive 360x640, 412x915, 768x1024, 844x390, 915x412, 1280x720, 1920x1080 sans debordement.
- [ ] Validation sur smartphone Android reel (installation PWA, mode avion, rotation, tactile).

## Correction affichage 2.4.2 (22/12/2026)

- [x] Ascenseur horizontal du titre supprimé, conteneurs défilants en overflow-x hidden.
- [x] Grille des livrées en flex-wrap sans débordement.
- [x] Test E2E 1920 x 1080 sans ascenseur horizontal dans titre, carnet, réglages, pause et bilan.

## Consolidation 2.4.1 (22/12/2026)

- [x] Marqueur radar colis express et teinte de livrée sur traînée de drift et réacteurs.
- [x] Accessibilité des boutons de livrée, livrée verrouillée, fond inerte sous la pause.
- [x] Statut de réactivation des conseils, test axe permanent sur carnet, réglages, pause et bilan.

## Audio 2.4.0 (22/12/2026)

- [x] Piste Tempête locale (Stable Audio 3, 54 s, -16 LUFS), piste de base du mode Tempête, provenance mise à jour.
- [x] Ducking de la musique, panoramique des clochettes selon le cap, carillons de colis express et de quartier.
- [x] Curseur Ambiance séparé, sauvegarde v3 étendue.

## Graphismes et performance 2.3.0 (22/12/2026)

- [x] Qualité graphique Automatique, Basse, Moyenne, Haute : pixel ratio, neige, VFX.
- [x] Quartiers enrichis : grande roue, cathédrale et vitraux, péniches et grues, bannière et brouillard par quartier.
- [x] Traîneau vivant : hotte qui se vide, lanterne réactive, traînée teintée par la livrée.
- [x] Lueurs de cheminées sur la neige et skyline lointaine.
- [x] Image Open Graph et capture régénérées.

## Gameplay et progression 2.2.0 (22/12/2026)

- [x] Contrats de tournée déterministes, suivi en direct, affichage en pause et au bilan.
- [x] Colis express temporaire, bonus, turbo et +2 s, sans pénalité.
- [x] Journal du Défi du jour : série, grille des sept jours, paliers bronze, argent, or.
- [x] Fantôme du record et graine rejouable (Défier le record, Rejouer la même ville).
- [x] Livrées de traîneau débloquées par trophées, sauvegarde v3 étendue.

## Contrôles et confort 2.1.0 (22/12/2026)

- [x] Pause clavier, bouton tactile, auto-pause sur blur et visibilité, reprise avec décompte 3-2-1.
- [x] Manette Gamepad API mappée par fonction pure testée, manette simulée en E2E.
- [x] Pilotage tactile analogique, accélération automatique, mode gaucher, vibration optionnelle.
- [x] Première tournée guidée, réglages persistés en sauvegarde v3 migrée depuis v1 et v2.

## Consolidation 2.0.1 (22/12/2026)

- [x] HUD mobile sans chevauchement en Tournee et Tempete (voeu, grappins, mute, bannieres, radar) verifie en 390 x 844, 320 x 568 et 844 x 390.
- [x] Panneaux defilables au doigt, titre inerte sous un panneau, curseurs de volume a 44 px.
- [x] Shaders GLSL sans smoothstep inverse, metadonnees SEO des trois modes, docs source alignees.
- [x] Test Playwright dedie au HUD mobile et aux volumes musique et effets.

## Modes et progression 2.0.0 (22/12/2026)

- [x] Mode Tempête sans fin : chrono croissant, difficulté croissante, trois grappins, fin à la troisième chute, record dédié.
- [x] Mode Défi du jour : graine dérivée de la date locale, record du jour, même ville pour tous.
- [x] Carnet de tournée : 14 trophées, statistiques cumulées, top 5 par mode.
- [x] Sauvegarde v2 migrée depuis la v1, volumes musique et effets séparés.
- [x] Panneaux Carnet et Réglages accessibles, bilan adapté au mode, bouton Changer de mode.
- [x] 50 tests Vitest et 11 E2E Playwright.

## Graphismes 1.3.0 (22/12/2026)

- [x] Aurores boréales, étoiles filantes, lune et palette ambre/violette en Féerie.
- [x] Trois quartiers déterministes : Marché de Noël, Vieille ville, Quais gelés.
- [x] Décors : chalets, beffroi à horloge, patinoire, lampadaires et liserés colorés.
- [x] VFX : rafales de neige, traces, traînées de drift, feux d'artifice ; lanterne et rennes spectraux.
- [x] Image Open Graph et capture plateforme régénérées, tests à jour.

## Gameplay 1.2.0 (22/12/2026)

- [x] Étoiles de Noël et jauge de vœu, effets contextuels : souffle polaire, sablier +3 s, pluie de cadeaux.
- [x] Boîtes aux lettres du Père Noël verrouillables au cadeau, +4 s et combo.
- [x] Figures nommées et enchaînements : tonneau parfait, double tonneau, donut polaire, grind d'or.
- [x] Dernière Tournée dans les 10 dernières secondes : Mode Féerie, feux et VIP renforcés.
- [x] HUD, bilan, tests Vitest et Playwright dédiés.

## Audio 1.1.0 (22/12/2026)

- [x] Quatre MP3 locaux générés avec Stable Audio 3 : Nuit polaire (62 s), Mode Féerie (54 s), Ambiance d'hiver (30 s), Fanfare de victoire (5,95 s).
- [x] Boucles sans clic par fondu croisé, normalisation de loudness, MP3 128 kbps (96 kbps pour l'ambiance).
- [x] Moteur, glace, grind et vent enrichis, réverbération à convolution, bus séparés et compresseur maître.
- [x] Effets retravaillés, sons d'interface, fanfare de fin et repli musical synthétisé si un fichier manque.
- [x] Test Playwright audio (chargement des quatre MP3, mode fichier, mute persistant), provenance dans `AUDIO-PROVENANCE.md`.

## Intégration 1.0.0 (22/12/2026)

- [x] Archive `rooftop-delivery-arcade-specifications.zip` extraite, auditée et archivée dans `_archives/zip/done/`.
- [x] Renommage en La Tournée des Toits, slug `tournee-des-toits`, base `/tournee-des-toits/`.
- [x] SEO complet, favicon, icône Apple 180 px, `icon.webp` et image Open Graph 1200 x 630.
- [x] Crédits Geoffroy Streit (Hylst) et aide IA visibles sur l'accueil et le bilan.
- [x] Sauvegarde version 1 `tournee-des-toits-v1` tolérante aux données abîmées, record et son conservés.
- [x] Commandes tactiles nommées et d'au moins 44 px sur mobile et tablette, HUD adapté 320, 390 et paysage.
- [x] Accessibilité : repère principal, boutons nommés, audit axe-core sur accueil, partie et bilan, mouvement réduit.
- [x] Tests Vitest (21) et Playwright (6) verts, CI GitHub Actions verte.
- [x] Build Terser single-file de 928 Ko (251 Ko gzip), sans requête externe.

## Améliorations futures

- [ ] Ajouter un mode sans fin ou un mode deux joueurs.
- [ ] Proposer un réglage de sensibilité, un volume séparé musique et effets, et un choix de musique.
- [ ] Ajouter un classement local des cinq meilleurs scores.
- [ ] Tester sur un iPhone et un Android réels, la vérification tactile actuelle étant simulée en navigateur.
