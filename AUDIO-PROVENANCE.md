# Provenance audio de La Tournée des Toits

Les musiques, l'ambiance et la fanfare sont générées localement avec **Stable Audio 3** (backend `sa3.cpp`, GPU RTX 5070, quantification Q8_0), via le kit local `D:/0CODE/OpenCode/AudioGen`. Les effets sonores, le moteur, le vent procédural et le repli musical sont synthétisés en Web Audio dans `src/game/ProceduralAudioSynth.ts`.

## Fichiers livrés

| Fichier | Modèle | Graine | Durée générée | Boucle livrée | Normalisation | Encodage |
| --- | --- | --- | --- | --- | --- | --- |
| `public/audio/nuit-polaire.mp3` | Stable Audio 3 Medium | 8099 | 64 s | 62 s (fondu croisé 2 s) | -16 LUFS, TP -1,5 dB | MP3 128 kbps, 44,1 kHz stéréo |
| `public/audio/mode-feerie.mp3` | Stable Audio 3 Medium | 28786 | 56 s | 54 s (fondu croisé 2 s) | -16 LUFS, TP -1,5 dB | MP3 128 kbps, 44,1 kHz stéréo |
| `public/audio/tempete.mp3` | Stable Audio 3 Medium | 44117 | 56 s | 54 s (fondu croisé 2 s) | -16 LUFS, TP -1,5 dB | MP3 128 kbps, 44,1 kHz stéréo |
| `public/audio/ambiance-hiver.mp3` | Stable Audio 3 Small-SFX | 71185 | 32 s | 30 s (fondu croisé 2 s) | -24 LUFS, TP -3 dB | MP3 96 kbps, 44,1 kHz stéréo |
| `public/audio/fanfare-victoire.mp3` | Stable Audio 3 Medium | 52808 | 6 s | 5,95 s (silence de tête retiré, fondu de sortie 0,9 s) | -15 LUFS, TP -1,5 dB | MP3 128 kbps, 44,1 kHz stéréo |

## Prompts

- **Nuit polaire** : « Loopable festive synthwave video game soundtrack, 124 BPM, C major, instrumental, no vocals, no intro, starts with full band immediately, no outro fade. Groovy bass, electronic drums, jingle bells, catchy synth lead, warm pads, twinkling arpeggios, snowy city night, uplifting arcade energy, polished stereo mix. »
- **Mode Féerie** : « Continuous high-energy Christmas synthwave fever music loop, 156 BPM, C major, instrumental only, no vocals, no choir, no intro, no fade, full energy from start. Four-on-the-floor drums, aggressive synth bass, soaring lead, rapid arpeggios, sleigh bells, turbocharged festive arcade, clean stereo mix. »
- **Tempête** : « Driving winter blizzard synthwave video game soundtrack, 132 BPM, D minor, instrumental, no vocals, no intro, starts with full band immediately, no outro fade. Pounding four-on-the-floor drums, icy arpeggios, howling storm wind, sleigh bells, urgent arcade energy, polished stereo mix. »
- **Ambiance d'hiver** : « Cold winter night ambience on snowy city rooftops, soft howling wind, distant traffic hum, faint faraway sleigh bells, light snow flurries, no music, no voices, stereo, seamless loop. »
- **Fanfare de victoire** : « Short festive victory fanfare, bright sleigh bells, triumphant synth brass, sparkling chimes, upbeat, 4 seconds, instrumental, no vocals, clean stereo. »

## Licence

Stability AI Community License, usage commercial autorisé sous 1 M$ de chiffre d'affaires annuel. Les sidecars de provenance et les WAV sources sont conservés localement dans `docs/audio-provenance/` (dossier non suivi par Git).

## Traitement

1. Génération WAV 44,1 kHz stéréo 16 bits avec `sa3_local` (8 pas).
2. Boucle sans clic par fondu croisé égal-puissance de 2 secondes entre la fin et le début.
3. Normalisation de loudness et de crête avec `ffmpeg loudnorm`.
4. Encodage MP3 avec `libmp3lame`.
5. Décodage dans le navigateur avec `AudioContext.decodeAudioData`, lecture en boucle via `AudioBufferSourceNode`, fondu de 450 ms au démarrage et bascule croisée de 0,16 s entre les thèmes normal et Féerie.
6. Repli automatique sur la musique synthétisée en Web Audio si un fichier manque ou ne se décode pas.
