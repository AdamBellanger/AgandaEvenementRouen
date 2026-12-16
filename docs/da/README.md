# Pistes de DA — Agenda Rouen

> **Choix d'Adam (16/12/2026) : piste 1 · Talon.** Chaque événement est un billet
> avec talon détachable. Le plan 2 (`docs/superpowers/plans/2026-12-16-agenda-rouen-site-public.md`)
> part de `piste-1.html`.

Trois maquettes de l'accueil (sélection de la semaine + début de la liste),
avec de **vrais événements** de la base (récupération OpenAgenda du
16/12/2026). Ouvrir les fichiers `.html` dans un navigateur : l'heure du badge
tourne, le curseur « Voir » et l'aperçu d'image qui suit la souris dans la
liste fonctionnent, les titres sortent d'un masque, le fil de progression
remplace la barre de défilement. `prefers-reduced-motion` coupe les animations.

Les trois pistes reprennent les **mécanismes** des deux portfolios (fond
sombre, typo display géante, grain, curseur contextuel, aperçu qui suit la
souris, titres masqués, badge Rouen + heure, fil de progression) mais aucune
de leurs identités : ni Clash Display ni League Gothic, ni `#121214` ni
`#232020`, pas d'étoile ✦, pas d'échos en contour.

La note éditoriale affichée sur « Installations lumineuses à l'Aître
Saint-Maclou » est **un exemple écrit pour la maquette**, pas une vraie note.

| Piste | Intention | Typos | Palette | Signature | Note éditoriale |
|---|---|---|---|---|---|
| [1 · Talon](piste-1.html) | Chaque événement est un **billet** : on détache le talon pour y aller. Net, typographique, le plus sobre des trois. | Bricolage Grotesque (display, largeur variable), Instrument Sans, JetBrains Mono | Vert Seine de nuit `#0d1310`, papier billet `#efe9dc`, une couleur vive par catégorie | Billet à encoches, perforation, talon daté qui bascule au survol, numéro de série vertical | Sur le talon, filet de la couleur de la catégorie, « Notre avis » en mono |
| [2 · Colle](piste-2.html) | L'**affichage sauvage** : un mur d'affiches collées de travers, imprimées en riso. Le plus vivant et le plus « rue ». | Syne (display large), DM Sans, DM Mono | Aubergine `#18121b`, papier `#f4efe6`, encres riso fluo (rose, jaune, bleu, orange…) | Affiches de travers avec scotch, images en bichromie de la couleur de la catégorie (vraies couleurs au survol), bandeau de date en biais | Gommette ronde jaune « Coup de cœur » collée sur l'affiche |
| [3 · Tampon](piste-3.html) | Le **programme de saison** d'un théâtre : numéroté, éditorial, tamponné. Le plus élégant et le plus « magazine ». | Fraunces (serif display, italiques), Manrope, IBM Plex Mono | Bleu nuit `#0b1024`, crème `#f3ead6`, rouge tampon `#ff4a3d` + une encre par catégorie | Tampon encreur rond (date, catégorie, commune), N°01… N°06, liste à points de conduite comme un programme imprimé | Annotation en marge en italique, filet rouge tampon |

## Captures

| | Bureau (1440 px) | Mobile (390 px) |
|---|---|---|
| Piste 1 · Talon | ![](captures/piste-1-bureau.jpg) | ![](captures/piste-1-mobile.jpg) |
| Piste 2 · Colle | ![](captures/piste-2-bureau.jpg) | ![](captures/piste-2-mobile.jpg) |
| Piste 3 · Tampon | ![](captures/piste-3-bureau.jpg) | ![](captures/piste-3-mobile.jpg) |

## Points à trancher avec la piste

- Couleur d'accent : ici **par catégorie** (stable, lisible dans les filtres).
  L'extraction depuis le visuel reste possible plus tard, sur la fiche.
- Piste 2 : la bichromie déforme les visuels des organisateurs (affiches
  avec texte). Elle ne s'appliquerait qu'à la sélection, avec les vraies
  couleurs au survol et sur la fiche.
- Les Google Fonts de la maquette passeront par `next/font` (auto-hébergées).
