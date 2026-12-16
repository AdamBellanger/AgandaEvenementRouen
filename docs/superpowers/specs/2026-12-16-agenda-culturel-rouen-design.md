# Agenda culturel de Rouen — design

> Nom de travail : « Agenda Rouen » (nom définitif et domaine à choisir plus tard).
> Conversation d'origine : session cloud du 16/12/2026 avec Adam Bellanger.
> **Validé par Adam le 16/12/2026.**

## Intention

Adam a deux portfolios en ligne qui partagent un même ADN : le sien
(`AdamBellanger/Portfolio2026`) et celui de Manon Foucart
(`AdamBellanger/PortfolioManon`). Il veut un nouveau projet web qui se rapproche
de cette DA **sans être un troisième portfolio**.

Le projet retenu : **un agenda culturel de Rouen**, éditorial et animé. Chaque
semaine, une sélection d'événements est mise en avant comme des affiches, et
la liste complète, récupérée automatiquement, est filtrable en dessous.

Pourquoi (lecture de Claude, non contredite par Adam) : c'est un vrai produit
avec un contenu qui change tout le temps. Il réutilise le moteur d'animation
des deux portfolios, touche l'événementiel (le domaine de Manon) et fait
travailler Adam sur du back et de l'infra concrets (récupération de données,
tâches planifiées, base, déploiement). À terme, ce sera une étude de cas pour
son portfolio.

## Objectifs

- Montrer en un coup d'œil « ce qu'il faut faire à Rouen cette semaine » : la
  sélection en grand, façon affiches.
- Lister en dessous tous les événements à venir, filtrables (date, catégorie,
  lieu ou commune).
- Remplir la base **automatiquement**, sans intervention humaine. Le site reste
  vivant même si personne n'y touche pendant des semaines.
- Laisser un admin **choisir la sélection de la semaine** et **masquer les
  événements qui ne lui plaisent pas**.
- Avoir la même finition que les deux portfolios : fluidité, mobile,
  accessibilité, Lighthouse 90+.

## Non-objectifs (v1)

- Pas de comptes visiteurs, favoris, notifications, billetterie ni
  commentaires.
- Pas de saisie d'événements par le public.
- Pas de version anglaise.
- Pas de carte interactive (on pourra l'ajouter plus tard).

## Anti-objectifs (ce qui serait un échec même si ça marche)

- **Un clone d'un des deux portfolios** : même typo display, même palette,
  étoile ✦ de Manon, échos en contour copiés tels quels. Le site doit avoir
  l'air de la même famille, pas d'une copie.
- Un agenda générique « liste de cartes » sans parti pris éditorial.
- Des événements passés encore affichés, ou des doublons visibles.
- Un événement masqué qui réapparaît après la récupération suivante.
- Un site lent ou lourd : pas de GSAP, pas de WebGL.

## Contraintes

- Poste de dev d'Adam : **Windows, sans Docker en local**. Tout doit tourner
  en local avec `npm run dev`, base comprise. Docker ne sert que sur le serveur.
- Hébergement : serveur **Hetzner** d'Adam (Docker + Nginx Proxy Manager), comme
  ses autres sites. Pas de Vercel.
- `prefers-reduced-motion` respecté partout ; curseur custom pour les pointeurs
  fins uniquement ; mobile pensé dès le départ ; menu accessible au clavier.
- framer-motion en version allégée (`LazyMotion` + `domAnimation`, mode
  `strict`) : `m.div`, jamais `motion.div`. Même règle que les deux portfolios.
- Lenis léger (`lerp: 0.2`) et curseur sans latence. Ce sont les réglages
  qu'Adam a choisis pour les deux portfolios ; on ne remet pas de scroll
  « flottant ».
- Aucun secret (clé API, mot de passe admin) dans le code ou le JS client :
  tout passe par `.env`, ignoré par Git.

## Approches envisagées

| | Approche | Pour | Contre |
|---|---|---|---|
| **A (retenue)** | Une app Next.js + SQLite (Drizzle). Un script de récupération dans le repo, lancé périodiquement dans le conteneur. Admin intégré. | Un seul repo et un seul conteneur ; tourne sur Windows sans Docker ; le plus simple à démarrer. | SQLite tient moins bien beaucoup d'écritures en parallèle (sans objet ici : un ou deux admins). |
| B | Next.js + PostgreSQL + service de récupération séparé | Architecture la plus solide pour grossir | Deux conteneurs ; impossible en local sans Docker ou Postgres installé |
| C | n8n (déjà sur le serveur) fait la récupération et pousse vers le site | Visuel, valorise le homelab | Logique hors du code, peu testable, dev impossible sans le serveur |

Adam a validé **A** le 16/12/2026. Le schéma Drizzle doit rester portable pour
passer à B plus tard sans tout refaire.

## Ce qui est décidé

### Fonctionnement « mixte »

1. **Récupération automatique** : un script (`npm run ingest`) interroge les
   sources et fait un *upsert* dans la base, avec une clé unique
   `(source, source_id)`. Il est idempotent : le relancer ne crée pas de doublons.
2. **Sélection de la semaine** : l'admin choisit quelques événements à mettre
   en avant (environ 5 à 10). Ils s'affichent en grand, façon affiches, en haut
   de l'accueil.
3. **Masquer** : l'admin peut masquer un événement. Il reste en base avec un
   état `masqué`, et la récupération ne change jamais cet état : il ne revient
   pas. On peut le réafficher depuis l'admin.
4. **Expiration** : un événement terminé disparaît du site public, sans
   intervention.

### Source de données n° 1

**OpenAgenda**. L'agenda de la Métropole Rouen Normandie semble alimenté par
l'agenda OpenAgenda `rouen-normandie-metropole` (repéré via les pages agenda de
metropole-rouen-normandie.fr). **À vérifier en premier** : l'UID de l'agenda,
le volume d'événements, les champs fournis (images, lieu, catégories, prix) et
les conditions de l'API (clé gratuite, limites, licence des données et des
images). La clé API va dans `.env`.

L'architecture prévoit plusieurs sources (un module par source qui renvoie un
format commun), mais la v1 n'en implémente qu'une. D'autres sources (sites de
salles, autres agendas OpenAgenda) viendront plus tard.

### Admin

- Une page `/admin` protégée par **un seul mot de passe** (stocké en `.env`,
  session par cookie signé `httpOnly`). Pas de comptes multiples : ça marche
  que ce soit Adam ou Manon qui tienne la sélection.
- Fonctions : voir les événements à venir, ajouter ou retirer de la sélection,
  masquer ou réafficher, écrire une **note éditoriale** courte sur un
  événement (« Notre avis : … », jamais écrasée par la récupération), et
  lancer une récupération manuelle.
- L'admin peut être simple visuellement. La DA soignée est pour le site public.

### Stack (reprise des deux portfolios)

- Next.js (App Router), même version que Portfolio2026 (16.3 au 16/12/2026) + TypeScript, Tailwind CSS v4, framer-motion
  (allégé), Lenis, `next/font`.
- SQLite + Drizzle ORM (connu d'Adam). Choix du driver laissé au builder, avec
  une condition : il doit s'installer sans compilation pénible sous Windows.
- Docker (build `standalone` multi-stage) + docker-compose, derrière Nginx
  Proxy Manager, avec la base SQLite sur un volume.
- Récupération planifiée **dans le conteneur** (par exemple toutes les 6 h) ;
  en local, lancée à la main avec `npm run ingest`.

### Pages

- `/` : en haut, **la sélection de la semaine** en affiches ; en dessous, **tous
  les événements à venir** en liste filtrable. Badge « Rouen + heure en
  direct », repris de la famille.
- `/evenement/[id]` : fiche (visuel, dates, lieu, prix, description, lien vers
  la source ou la billetterie).
- `/admin` : voir ci-dessus.

### Direction artistique

**Même famille, identité propre.** On reprend des deux portfolios les
*mécanismes*, pas l'identité :

- À reprendre : fond sombre, une typo display géante qui porte la page, grain
  léger, rideau entre les pages avec le nom de la destination, curseur
  contextuel (par exemple « Voir → » sur un événement), aperçu d'image qui suit
  la souris dans la liste, titres qui sortent d'un masque, badge Rouen avec
  l'heure en direct, fil de progression à la place de la barre de défilement.
- À créer : une typo display **différente** de Clash Display (Adam) et de
  League Gothic (Manon) ; une palette propre ; une signature graphique propre
  (pas l'étoile ✦), qui évoque l'affiche ou le billet (talon détachable,
  perforations, tampon de date…).
- Couleur d'accent **par événement** (sur le principe des pages projet de
  Manon) : issue de la catégorie, ou extraite du visuel. Le builder choisit.
- **Étape obligatoire avant de coder les sections** : présenter à Adam 2 ou 3
  pistes de DA (typo + palette + signature) en maquettes visuelles, et le
  laisser choisir.

### Règles précisées après relecture (choix de Claude, à corriger par Adam au besoin)

- **Semaine** = du lundi au dimanche. La sélection est stockée par semaine
  (sélections datées), ce qui garde un historique.
- **Sélection vide ou périmée** : si la semaine en cours a moins de 5
  événements sélectionnés encore à venir, l'accueil complète **automatiquement**
  avec les prochains événements qui ont un visuel (en variant les catégories).
  L'affiche n'est jamais vide et le site vit sans intervention.
- **Événements longs ou à dates multiples** (expo de 3 mois, spectacle à 20
  dates) : **une seule ligne par événement** dans la liste, avec « jusqu'au
  12 mars » ou « 20 dates ». Les dates sont dans une table à part (une ligne
  par date). Le filtre par date retient l'événement si l'une de ses dates
  tombe dans la plage. Il expire après sa dernière date.
- **Zone** : tout ce que contient l'agenda de la Métropole (les communes de la
  Métropole), avec un filtre par commune où Rouen apparaît en premier. Pas de
  filtrage géographique à la récupération.
- **Si la vérification d'OpenAgenda tourne mal** (agenda introuvable, trop
  peu d'événements, pas d'images, licence qui interdit de réutiliser les
  visuels) : **on s'arrête et on revient vers Adam** avant toute interface. La
  DA « affiches » dépend des visuels.
- **Ordre de construction** : la récupération, la base et l'admin d'abord, puis
  le choix de la DA par Adam (2 ou 3 pistes), puis seulement les pages publiques.

## Laissé au builder

- Driver SQLite, outil de planification dans le conteneur, structure exacte du
  schéma.
- Catégories affichées et correspondance avec celles d'OpenAgenda.
- Gestion des images des sources (proxy, cache, `next/image`), en respectant
  les licences et crédits fournis par la source.
- Détail des filtres et des animations, dans le respect de la DA validée.
- Fréquence exacte de la récupération.

## Ouvert (à trancher avec Adam plus tard, ne bloque pas le démarrage)

- Nom du site et domaine.
- Qui tient la sélection au quotidien (Adam, Manon, ou les deux).
