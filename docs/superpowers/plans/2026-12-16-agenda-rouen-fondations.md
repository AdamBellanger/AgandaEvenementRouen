# Agenda Rouen — Plan 1 : fondations (données, récupération, admin) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une app Next.js qui récupère les événements de Rouen depuis OpenAgenda dans une base SQLite, calcule la sélection de la semaine (avec complément automatique) et offre un admin à mot de passe pour sélectionner, masquer et annoter les événements. Le plan s'arrête au choix de la DA par Adam.

**Architecture:** Une seule app Next.js (App Router). Une couche `lib/` sans React (base, sources, récupération, requêtes, auth) testée avec Vitest sur une base SQLite en mémoire. Les pages admin appellent cette couche via des server actions. La récupération est une fonction `ingest()` appelée par `npm run ingest` et par un bouton de l'admin.

**Tech Stack:** Next.js 16.3 (même version que Portfolio2026), React 19, TypeScript, Tailwind CSS v4, Drizzle ORM + `@libsql/client` (SQLite en fichier, binaires précompilés sous Windows), drizzle-kit, Vitest, tsx.

**Spec:** `docs/superpowers/specs/2026-12-16-agenda-culturel-rouen-design.md`

**Suite :** les pages publiques (accueil en affiches, liste filtrable, fiche événement), les animations et le déploiement Docker font l'objet d'un **plan 2**, écrit une fois la DA choisie (Task 9). Ils en dépendent entièrement.

## Global Constraints

- Poste de dev **Windows, sans Docker** : tout tourne avec `npm run dev`, `npm test` et `npm run ingest`. Aucune dépendance native à compiler.
- Fuseau de référence : **Europe/Paris** pour toute notion de jour ou de semaine. Les dates sont stockées en ISO 8601 UTC (`2026-12-16T19:30:00.000Z`).
- Semaine = **lundi → dimanche**, identifiée par la date du lundi (`YYYY-MM-DD`, heure de Paris).
- La sélection compte **5 à 10** événements ; sous **5**, complément automatique jusqu'à 5.
- La récupération ne modifie **jamais** `hidden` ni `editorialNote`.
- Aucun secret dans le code : `OPENAGENDA_KEY`, `ADMIN_PASSWORD`, `SESSION_SECRET` dans `.env` (ignoré par Git), documentés dans `.env.example`.
- Next 16 : le middleware s'appelle **`proxy.ts`** (convention de Portfolio2026), pas `middleware.ts`.
- Si framer-motion est ajouté : `LazyMotion` + `domAnimation` en `strict`, `m.div` jamais `motion.div` (pas utile dans ce plan).
- Textes de l'interface en **français**.

## Review Focus

1. **Événement passé de la sélection** : un événement sélectionné dont la dernière date est passée disparaît de la sélection et est remplacé par le complément automatique (test dans Task 6).
2. **Semaine du changement d'heure** : `weekStart` d'un dimanche 23 h 30 heure de Paris le 29/03/2026 (passage à l'heure d'été) renvoie `2026-03-23`, et un lundi 00 h 30 heure de Paris renvoie ce lundi, pas le précédent (tests dans Task 6).
3. **Source en panne** : si OpenAgenda répond 500 ou expire, la récupération échoue proprement, la base reste intacte et l'admin affiche l'erreur (tests dans Task 5).
4. **Événement disparu de la source** : un événement qui n'est plus renvoyé par OpenAgenda n'est pas supprimé. Il expire normalement à sa dernière date (test dans Task 5).
5. **Force brute sur l'admin** : au-delà de 5 essais de mot de passe en 15 min par IP, la connexion est refusée, même avec le bon mot de passe (test dans Task 7).

---

## Fichiers

```
lib/db/schema.ts          tables Drizzle
lib/db/client.ts          createDb(url) + db par défaut (DATABASE_URL)
lib/sources/types.ts      NormalizedEvent, SourceAdapter
lib/sources/openagenda.ts mapping + récupération paginée
lib/ingest.ts             upsertEvents, ingest
lib/time.ts               weekStart, helpers Europe/Paris
lib/queries.ts            listUpcoming, getWeekSelection, actions admin
lib/auth.ts               session signée, vérif mot de passe, limitation
proxy.ts                  protège /admin
app/admin/...             pages admin + server actions
scripts/ingest.ts         point d'entrée `npm run ingest`
tests/...                 Vitest
docs/openagenda.md        résultat de la vérification (Task 2)
docs/da/                  pistes de DA (Task 9)
```

---

### Task 1: Squelette du projet

**Files:**
- Create: projet Next.js à la racine du repo (garder `CLAUDE.md` et `docs/`), `vitest.config.ts`, `.env.example`, `tests/smoke.test.ts`
- Modify: `.gitignore` (ajouter `.env`, `data/`, `*.db`)

**Interfaces:**
- Produces: scripts npm `dev`, `build`, `lint`, `test` (`vitest run`), `ingest` (`tsx scripts/ingest.ts`, créé en Task 5), `db:generate` (`drizzle-kit generate`), `db:migrate` (`tsx scripts/migrate.ts`, créé en Task 3). Alias `@/` → racine.

- [ ] **Step 1:** `npx create-next-app@16.3 . --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*"` (répondre de façon à garder les fichiers existants). Installer `vitest`, `tsx`, `drizzle-orm`, `drizzle-kit`, `@libsql/client`.
- [ ] **Step 2:** Écrire `tests/smoke.test.ts` : `expect(1 + 1).toBe(2)`. Configurer `vitest.config.ts` (environnement `node`, alias `@`).
- [ ] **Step 3:** `.env.example` avec `DATABASE_URL=file:data/agenda.db`, `OPENAGENDA_KEY=`, `OPENAGENDA_AGENDA_UID=`, `ADMIN_PASSWORD=`, `SESSION_SECRET=` (commentaire : 32+ caractères aléatoires).
- [ ] **Step 4:** Run `npm test` → 1 passed ; `npm run build` → succès ; `npm run lint` → aucune erreur.
- [ ] **Step 5:** Commit `chore: squelette Next.js + Vitest + Drizzle`.

---

### Task 2: Vérifier OpenAgenda (point d'arrêt possible)

Pas de code applicatif : on vérifie que la source tient la route et on capture un échantillon réel pour les tests.

**Files:**
- Create: `docs/openagenda.md`, `tests/fixtures/openagenda-events.json`

**Interfaces:**
- Produces: `OPENAGENDA_AGENDA_UID` connu ; fixture = réponse brute réelle d'une page de `/v2/agendas/{uid}/events` (au moins 20 événements, dont un sur plusieurs dates si possible).

- [ ] **Step 1:** Adam crée une clé API gratuite sur openagenda.com (compte → paramètres → clé API) et la met dans `.env` (`OPENAGENDA_KEY`). Ne jamais la coller dans la conversation.
- [ ] **Step 2:** Trouver l'UID de l'agenda `rouen-normandie-metropole` (`GET https://api.openagenda.com/v2/agendas?slug=rouen-normandie-metropole&key=…`, ou depuis la page de l'agenda) et le mettre dans `.env`.
- [ ] **Step 3:** Récupérer les événements à venir (`GET /v2/agendas/{uid}/events?key=…&detailed=1&size=100&relative[]=current&relative[]=upcoming`, pagination par `after`). Vérifier la documentation actuelle de l'API v2 : ces paramètres sont à confirmer.
- [ ] **Step 4:** Noter dans `docs/openagenda.md` : UID, nombre d'événements à venir, part avec image, champs disponibles (titre, description, image + crédit, lieu, ville, timings, mots-clés ou catégories, prix, lien), licence des données et des images, limites de l'API, format de pagination.
- [ ] **Step 5:** Enregistrer une page brute dans `tests/fixtures/openagenda-events.json`.
- [ ] **Step 6 — décision :** **ARRÊTER et revenir vers Adam** si : moins de 50 événements à venir, moins de la moitié avec image, ou licence qui interdit d'afficher les images. Sinon, continuer.
- [ ] **Step 7:** Commit `docs: vérification de la source OpenAgenda`.

---

### Task 3: Base de données

**Files:**
- Create: `lib/db/schema.ts`, `lib/db/client.ts`, `drizzle.config.ts`, `scripts/migrate.ts`, `drizzle/` (migrations générées), `tests/helpers/db.ts`, `tests/db.test.ts`

**Interfaces:**
- Produces:
  - Table `events` : `id` integer PK auto ; `source` text ; `sourceId` text ; **unique(`source`, `sourceId`)** ; `title` text non nul ; `description`, `imageUrl`, `imageCredit`, `venueName`, `address`, `city`, `category`, `priceText`, `url` text nullable ; `firstDate`, `lastDate` text ISO non nuls ; `hidden` boolean (integer mode) défaut `false` ; `editorialNote` text nullable ; `createdAt`, `updatedAt` text ISO.
  - Table `event_dates` : `id` PK ; `eventId` FK → `events.id` **on delete cascade** ; `start`, `end` text ISO.
  - Table `week_selections` : `weekStart` text (`YYYY-MM-DD`) ; `eventId` FK cascade ; `position` integer ; PK(`weekStart`, `eventId`).
  - Table `ingest_runs` : `id` PK ; `startedAt`, `finishedAt` text ; `ok` boolean ; `inserted`, `updated` integer ; `error` text nullable.
  - `createDb(url: string): Db` dans `lib/db/client.ts` (drizzle + libsql, active `PRAGMA foreign_keys = ON`) ; `export const db` = `createDb(process.env.DATABASE_URL ?? "file:data/agenda.db")` créé à la demande ; `type Db`.
  - `tests/helpers/db.ts` : `testDb(): Promise<Db>`, base `:memory:` migrée avec `drizzle/`.

- [ ] **Step 1:** Test `tests/db.test.ts` : « refuse deux événements avec la même source et le même sourceId » (le second insert rejette) ; « supprimer un événement supprime ses dates et sélections » (cascade).
- [ ] **Step 2:** Run `npm test` → FAIL (modules absents).
- [ ] **Step 3:** Écrire le schéma, le client et `drizzle.config.ts` (dialect `turso`/sqlite selon la version de drizzle-kit). `npm run db:generate`. `scripts/migrate.ts` applique `drizzle/` sur `DATABASE_URL` (crée `data/` si besoin).
- [ ] **Step 4:** Run `npm test` → PASS ; `npm run db:migrate` crée `data/agenda.db`.
- [ ] **Step 5:** Commit `feat: schéma SQLite (événements, dates, sélections, journal de récupération)`.

---

### Task 4: Adaptateur OpenAgenda

**Files:**
- Create: `lib/sources/types.ts`, `lib/sources/openagenda.ts`, `tests/openagenda.test.ts`

**Interfaces:**
- Produces:
```ts
export type NormalizedEvent = {
  source: string; sourceId: string; title: string;
  description: string | null; imageUrl: string | null; imageCredit: string | null;
  venueName: string | null; address: string | null; city: string | null;
  category: string | null; priceText: string | null; url: string | null;
  dates: { start: string; end: string }[]; // ISO UTC, triées
};
export type SourceAdapter = { name: string; fetchUpcoming(): Promise<NormalizedEvent[]> };
```
  - `mapOpenAgendaEvent(raw: unknown): NormalizedEvent | null` : renvoie `null` si pas de titre ou aucune date. `source = "openagenda"`, `sourceId = String(raw.uid)`. Textes multilingues : prendre `fr`, sinon la première langue. `url` = lien de l'événement sur openagenda.com ou lien d'inscription, d'après `docs/openagenda.md`.
  - `openAgendaSource(opts: { key: string; agendaUid: string; fetchImpl?: typeof fetch }): SourceAdapter` : suit la pagination jusqu'au bout ; lève une `Error` si une réponse n'est pas 2xx (message avec le code HTTP).

- [ ] **Step 1:** Tests sur `tests/fixtures/openagenda-events.json` : chaque événement de la fixture donne un `NormalizedEvent` non nul avec `title` non vide et `dates.length ≥ 1` ; un événement à plusieurs dates garde toutes ses dates, triées ; titre en `{ en: "X" }` seul → `title === "X"` ; sans timings → `null`. Pagination : avec un `fetchImpl` simulé qui renvoie 2 pages, `fetchUpcoming()` renvoie la somme ; une réponse 500 → rejette avec un message contenant `500`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implémenter d'après les champs relevés en Task 2.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: adaptateur OpenAgenda`.

---

### Task 5: Récupération (upsert + `npm run ingest`)

**Files:**
- Create: `lib/ingest.ts`, `scripts/ingest.ts`, `tests/ingest.test.ts`

**Interfaces:**
- Consumes: `Db`, `NormalizedEvent`, `SourceAdapter`.
- Produces:
  - `upsertEvents(db: Db, events: NormalizedEvent[], now?: Date): Promise<{ inserted: number; updated: number }>` : une transaction. Insère ou met à jour par (`source`, `sourceId`) ; remplace les `event_dates` de l'événement ; recalcule `firstDate`/`lastDate` ; **ne touche jamais `hidden` ni `editorialNote`** ; ne supprime aucun événement absent du lot.
  - `ingest(db: Db, sources: SourceAdapter[]): Promise<IngestResult>` avec `IngestResult = { ok: boolean; inserted: number; updated: number; errors: string[] }`. Une source qui lève une erreur n'empêche pas les autres ; chaque appel écrit une ligne dans `ingest_runs`.
  - `defaultSources(): SourceAdapter[]` : OpenAgenda depuis `.env` (erreur claire si la clé ou l'UID manque).
  - `scripts/ingest.ts` : migre, appelle `ingest(db, defaultSources())`, affiche le résultat, code de sortie 1 si `ok === false`.

- [ ] **Step 1:** Tests (sources simulées) : relancer deux fois le même lot → 2 insérés puis 0 inséré / 2 mis à jour, toujours 2 lignes ; un événement `hidden = true` et avec une `editorialNote` reste masqué et garde sa note après une nouvelle récupération qui change son titre ; dates modifiées à la source → anciennes dates remplacées, `lastDate` recalculée ; un événement absent du 2ᵉ lot est toujours en base ; une source qui rejette (500) → `ok: false`, `errors` contient le message, les événements déjà en base sont intacts, une ligne `ingest_runs` avec `ok = false` ; une source en panne + une source qui marche → les événements de la seconde sont insérés.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implémenter.
- [ ] **Step 4:** Run → PASS. Puis, avec `.env` rempli : `npm run ingest` → affiche un nombre d'insérés > 0 ; un 2ᵉ lancement → 0 inséré.
- [ ] **Step 5:** Commit `feat: récupération idempotente des événements`.

---

### Task 6: Requêtes publiques et sélection de la semaine

**Files:**
- Create: `lib/time.ts`, `lib/queries.ts`, `tests/time.test.ts`, `tests/queries.test.ts`

**Interfaces:**
- Produces:
  - `weekStart(now: Date): string` : lundi de la semaine en heure de Paris, `YYYY-MM-DD` (Intl.DateTimeFormat avec `timeZone: "Europe/Paris"`, sans dépendance).
  - `type EventListItem` = colonnes d'`events` (sauf `hidden`) + `nextDate: { start: string; end: string }` + `dateCount: number`.
  - `listUpcoming(db: Db, opts: { now: Date; from?: Date; to?: Date; category?: string; city?: string }): Promise<EventListItem[]>` : non masqués, `lastDate >= now`, au moins une date qui chevauche [`from`, `to`] si fournis ; tri par `nextDate.start` (prochaine date dont la fin est ≥ `now`).
  - `getWeekSelection(db: Db, now: Date): Promise<(EventListItem & { auto: boolean })[]>` : les choix de la semaine `weekStart(now)` encore à venir et non masqués, dans l'ordre `position` ; s'il y en a moins de 5, complète jusqu'à 5 avec des événements à venir **avec image**, hors choix, en prenant d'abord une catégorie pas encore présente, puis par date la plus proche (`auto: true`).
  - `listCategories(db)`, `listCities(db): Promise<string[]>` : valeurs distinctes des événements à venir ; Rouen en premier dans les villes.

- [ ] **Step 1:** Tests `time.test.ts` : `weekStart(new Date("2026-12-16T12:00:00Z")) === "2026-12-14"` ; dimanche 29/03/2026 23 h 30 à Paris (`2026-03-29T21:30:00Z`) → `"2026-03-23"` ; lundi 30/03/2026 00 h 30 à Paris (`2026-03-29T22:30:00Z`) → `"2026-03-30"` ; dimanche 25/10/2026 23 h 30 à Paris (`2026-10-25T22:30:00Z`) → `"2026-10-19"`.
- [ ] **Step 2:** Tests `queries.test.ts` : événement masqué absent de `listUpcoming` ; événement terminé hier absent ; expo du 1/12 au 31/03 incluse pour un filtre `from`/`to` sur cette semaine, une seule fois, avec `dateCount = 1` ; spectacle à 3 dates dont 1 passée → `nextDate` = la 2ᵉ ; filtre `city: "Rouen"` ; sélection de 2 événements → 2 choisis + 3 `auto`, tous avec image, catégories variées en priorité ; un choix dont la date est passée disparaît et le complément en ajoute un autre ; 7 choisis → 7, aucun `auto` ; un choix masqué n'apparaît pas.
- [ ] **Step 3:** Run → FAIL. Implémenter. Run → PASS.
- [ ] **Step 4:** Commit `feat: requêtes publiques et sélection de la semaine avec complément`.

---

### Task 7: Authentification admin

**Files:**
- Create: `lib/auth.ts`, `proxy.ts`, `tests/auth.test.ts`

**Interfaces:**
- Produces:
  - `SESSION_COOKIE = "agenda_admin"`, durée 7 jours, cookie `httpOnly`, `secure` en production, `sameSite: "lax"`, `path: "/"`.
  - `createSessionToken(secret: string, now: Date): string` (`<expiration>.<HMAC-SHA256>` en base64url) ; `verifySessionToken(token: string | undefined, secret: string, now: Date): boolean` (comparaison à temps constant, expiration vérifiée). Avec Web Crypto (`crypto.subtle`), utilisable dans `proxy.ts`.
  - `checkPassword(input: string, expected: string): boolean` à temps constant.
  - `loginLimiter` : 5 essais / 15 min par IP, en mémoire. `loginLimiter.hit(ip: string, now: Date): boolean` (`false` = bloqué). Même mécanisme que le formulaire de contact de Portfolio2026.
  - `proxy.ts` : sur `/admin/:path*` sauf `/admin/login`, redirige vers `/admin/login` si la session est invalide.

- [ ] **Step 1:** Tests : un jeton créé se vérifie ; modifié d'un caractère → `false` ; expiré (now + 8 jours) → `false` ; autre secret → `false` ; `undefined` → `false` ; `checkPassword` vrai et faux ; `loginLimiter` : 5 `hit` → `true`, le 6ᵉ → `false`, à nouveau `true` 15 min plus tard, une autre IP n'est pas bloquée.
- [ ] **Step 2:** Run → FAIL. Implémenter. Run → PASS.
- [ ] **Step 3:** Commit `feat: session admin signée et limitation des essais`.

---

### Task 8: Pages admin

Interface simple et lisible (Tailwind de base). La DA soignée est réservée au site public.

**Files:**
- Create: `app/admin/login/page.tsx`, `app/admin/login/actions.ts`, `app/admin/page.tsx`, `app/admin/actions.ts`, `lib/admin.ts`, `tests/admin.test.ts`

**Interfaces:**
- Consumes: `listUpcoming`, `getWeekSelection`, `weekStart`, `ingest`, `defaultSources`, fonctions de `lib/auth.ts`.
- Produces (`lib/admin.ts`, testées sans React) :
  - `setHidden(db, eventId: number, hidden: boolean)` ; masquer retire aussi l'événement des sélections futures et de la semaine en cours.
  - `addToSelection(db, week: string, eventId: number)` (position = dernière + 1 ; refuse au-delà de **10** avec une erreur « La sélection est pleine (10 maximum) ») ; `removeFromSelection(db, week, eventId)` ; `moveInSelection(db, week, eventId, direction: "up" | "down")`.
  - `setEditorialNote(db, eventId: number, note: string | null)` : texte coupé à **280** caractères, chaîne vide → `null`.
  - `lastIngestRun(db)` : dernière ligne d'`ingest_runs`.
- Pages :
  - `/admin/login` : champ mot de passe ; message « Trop d'essais, réessayez dans 15 minutes » si bloqué ; « Mot de passe incorrect » sinon.
  - `/admin` : en haut, la sélection de la semaine (choix + complément auto marqué « auto »), avec monter/descendre/retirer ; bouton « Lancer une récupération » et résultat de la dernière (date, insérés, mis à jour, erreur éventuelle) ; liste des événements à venir avec recherche par titre, filtre « masqués » ; sur chaque ligne : ajouter à la sélection, masquer/réafficher, note éditoriale (textarea + enregistrer) ; bouton « Se déconnecter ».
  - Chaque server action revérifie la session (ne pas se fier qu'à `proxy.ts`) puis appelle `revalidatePath("/admin")`.

- [ ] **Step 1:** Tests `lib/admin.ts` : 11ᵉ ajout → erreur ; masquer un événement sélectionné le retire de la sélection ; note de 300 caractères → 280 ; note vide → `null` ; une récupération après `setEditorialNote` conserve la note.
- [ ] **Step 2:** Run → FAIL. Implémenter `lib/admin.ts`. Run → PASS.
- [ ] **Step 3:** Pages et actions. Vérification manuelle (`npm run dev`, base remplie par `npm run ingest`) : `/admin` sans session → redirigé vers login ; connexion ; ajouter 3 événements, en monter un ; masquer un événement puis relancer une récupération → toujours masqué ; écrire une note, relancer → note conservée ; déconnexion → `/admin` redemande le mot de passe.
- [ ] **Step 4:** `npm test`, `npm run lint`, `npm run build` → tout passe.
- [ ] **Step 5:** Commit `feat: admin (sélection, masquage, notes, récupération manuelle)`.

---

### Task 9: Pistes de DA (point d'arrêt obligatoire)

**Files:**
- Create: `docs/da/piste-1.html`, `docs/da/piste-2.html`, `docs/da/piste-3.html` (facultative), `docs/da/README.md`

- [ ] **Step 1:** Relire la DA des deux portfolios (`AdamBellanger/Portfolio2026` : `app/globals.css`, `components/hero/` ; `AdamBellanger/PortfolioManon` : `CLAUDE.md`, section DA) pour reprendre les *mécanismes* listés dans le design, pas l'identité.
- [ ] **Step 2:** Pour chaque piste, une maquette HTML statique autonome (Google Fonts autorisées pour la maquette) montrant l'accueil avec **de vrais événements** tirés de la base : la sélection en affiches + le début de la liste. Chaque piste fixe : typo display (ni Clash Display ni League Gothic) + typo texte, palette (fond sombre + couleurs d'accent par catégorie), signature graphique liée à l'affiche ou au billet (pas l'étoile ✦), traitement de la note éditoriale.
- [ ] **Step 3:** `docs/da/README.md` : une ligne par piste (intention, typos, palette) + captures.
- [ ] **Step 4:** Commit `docs: pistes de DA`.
- [ ] **Step 5 — ARRÊT :** présenter les pistes à Adam et attendre son choix. Ensuite, écrire le **plan 2** (pages publiques, animations, déploiement Docker + récupération planifiée dans le conteneur) à partir de la piste choisie.
