@AGENTS.md

# CLAUDE.md — Agenda culturel de Rouen

> Lu automatiquement par Claude Code à chaque session sur ce repo. Il remplace
> la conversation d'origine (session cloud du 16/12/2026), qui ne voyage pas
> avec le repo.

## Contexte

- Projet d'**Adam Bellanger** : un agenda culturel de Rouen, éditorial et
  animé. Chaque semaine, une sélection d'événements est mise en avant comme
  des affiches, et tous les événements à venir, récupérés automatiquement,
  sont filtrables en dessous.
- Même famille visuelle que ses deux portfolios, **sans en être une copie** :
  `AdamBellanger/Portfolio2026` (le sien) et `AdamBellanger/PortfolioManon`
  (celui de Manon Foucart). Reprendre leurs mécanismes d'animation, pas leur
  identité.
- **Le document de design fait foi** :
  `docs/superpowers/specs/2026-12-16-agenda-culturel-rouen-design.md`. Le lire
  en entier avant toute chose.
- Nom du repo : `AgandaEvenementRouen` (orthographe du repo, à garder telle
  quelle). Nom du site : pas encore choisi (nom de travail « Agenda Rouen »).

## État au 16/12/2026

- [x] Idée et design discutés, approche A retenue (Next.js + SQLite/Drizzle,
      récupération planifiée dans le conteneur, admin à mot de passe unique).
- [x] Design validé par Adam (16/12/2026).
- [x] Note éditoriale dans l'admin retenue (jamais écrasée par la récupération).
- [x] Plan 1 écrit : `docs/superpowers/plans/2026-12-16-agenda-rouen-fondations.md`
      (squelette, vérif OpenAgenda, base, récupération, sélection, admin, pistes de DA).
- [x] Plan 1 exécuté (Tasks 1 à 9, branche `2026-12-16-agenda-rouen-fondations`).
      OpenAgenda validé : agenda `11362982`, 737 événements à venir, 735 avec
      image, Licence Ouverte 2.0 (`docs/openagenda.md`).
- [x] DA choisie par Adam (16/12/2026) : **piste 1 · Talon** (chaque événement
      est un billet à talon détachable), référence `docs/da/piste-1.html`.
- [x] Plan 2 écrit : `docs/superpowers/plans/2026-12-16-agenda-rouen-site-public.md`
      (jetons DA, dates, filtres, accueil, fiche, animations, rideau,
      récupération planifiée, Docker + Lighthouse).
- [ ] **Prochaine étape : Adam relit le plan 2, puis on l'exécute à partir de
      la Task 1.** Point d'arrêt : Task 9 Step 6 (premier déploiement sur le serveur).
- En local : `npm run ingest` remplit `data/agenda.db`, puis `npm run dev` et
  `/admin` (mot de passe dans `.env`). Toute écriture en base passe par
  `db.transaction` (file d'attente dans `createDb`, voir `lib/db/client.ts`).

## Contraintes (résumé, détail dans le design)

- Next 16 : le middleware s'appelle `proxy.ts` (comme dans Portfolio2026).
- Poste de dev **Windows, sans Docker** : tout doit tourner avec `npm run dev`.
  Docker ne sert que sur le serveur Hetzner (Nginx Proxy Manager).
- framer-motion allégé (`LazyMotion` + `domAnimation`, `strict`) : `m.div`,
  jamais `motion.div`. Lenis `lerp: 0.2`, curseur sans latence.
- `prefers-reduced-motion` partout, mobile dès le départ, Lighthouse 90+.
- Pas de GSAP ni de WebGL. Aucun secret dans le code : tout dans `.env`.
- Ordre de construction : récupération + base + admin, puis **choix de la DA
  par Adam** (2 ou 3 pistes en maquettes), puis seulement les pages publiques.
