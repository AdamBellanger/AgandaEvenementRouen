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
- [ ] **Prochaine étape : exécuter le plan 1, à partir de la Task 1.** Cocher les
      cases du plan au fur et à mesure.
- [ ] Plan 2 (pages publiques, animations, déploiement) : à écrire après le
      choix de la DA (Task 9 du plan 1).
- Points d'arrêt du plan 1 : Task 2 (si OpenAgenda ne suffit pas) et Task 9
  (choix de la DA par Adam).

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
