# Agenda Rouen — Plan 2 : site public (DA « Talon »), animations, déploiement — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Le site public de l'agenda dans la DA « Talon » choisie par Adam : l'accueil (sélection en billets + liste filtrable), la fiche événement, les animations de la famille, puis le déploiement Docker sur Hetzner avec récupération planifiée dans le conteneur.

**Architecture:** Pages App Router rendues côté serveur à chaque requête (`dynamic = "force-dynamic"`, lecture SQLite ~60 ms) à partir de la couche `lib/` du plan 1. Les filtres passent par l'URL (`?quand=…&categorie=…&commune=…`) : ils marchent sans JS. Les animations sont des composants client isolés sous `components/motion/`, montés une fois dans le layout. La récupération planifiée tourne dans le processus Next (`instrumentation.ts`), sans cron.

**Tech Stack:** Next.js 16.3.8, React 19, Tailwind CSS v4, `next/font/google`, `next/image`, framer-motion 15 (`LazyMotion` + `domAnimation`, `strict`), Lenis 1.3, Vitest (+ `react-dom/server` pour les composants), Docker (Node 22 alpine, `output: "standalone"`).

**Spec:** `docs/superpowers/specs/2026-12-16-agenda-culturel-rouen-design.md`. **DA :** `docs/da/piste-1.html` (référence visuelle à suivre au plus près) et `docs/da/README.md`. **Socle :** plan 1, `docs/superpowers/plans/2026-12-16-agenda-rouen-fondations.md`.

## Global Constraints

- DA « Talon » : fond `#0d1310`, papier `#efe9dc`, encre `#121612`, gris `#8b928b`, filets `#2a332d` ; typos **Bricolage Grotesque** (display, axes `wdth` 75–100 et `opsz`), **Instrument Sans** (texte), **JetBrains Mono** (dates, étiquettes) via `next/font/google` ; grain léger ; billet à encoches, perforation, talon daté.
- Accent **par catégorie**, valeurs de la piste 1 : Spectacle `#ff6a3d`, Musique `#f5c84c`, Exposition `#8db8ff`, Fête - Salon - Marché `#ff8cc6`, Balades - Découverte - Visite `#9be39a`, Stage - Atelier - Jeu `#ffab5e`, Jeune public `#c3a6ff`, Projection - Cinéma `#5ed6c8`, Sport `#d4f75a`, Conférence - Rencontre - Débat `#e0d2aa`, défaut `#efe9dc`.
- framer-motion allégé : `LazyMotion features={domAnimation} strict`, **`m.div`, jamais `motion.div`**.
- Lenis **`lerp: 0.2`**, curseur **sans latence** (position posée directement, pas de ressort).
- `prefers-reduced-motion` respecté partout ; curseur custom pour **pointeurs fins uniquement** ; mobile dès le départ ; **Lighthouse 90+**.
- Pas de GSAP ni de WebGL. Aucun secret dans le code.
- Toute écriture en base passe par `db.transaction` (file d'attente de `createDb`, plan 1).
- Fuseau Europe/Paris pour tout affichage et tout calcul de jour ou de semaine.
- Textes de l'interface en **français**. Pas de version anglaise.
- Poste de dev Windows sans Docker : tout se vérifie avec `npm run dev`, `npm test`, `npm run build` et `node .next/standalone/server.js`.
- Crédits : afficher `imageCredit` quand il existe, et l'attribution Licence Ouverte « Source : <organisateur> via OpenAgenda » sur la fiche ; mention de la licence en pied de page.

## Review Focus

1. **Lien de fiche périmé** : `/evenement/123` d'un événement masqué, terminé ou inexistant (ou `/evenement/abc`) → page 404 de la DA, jamais une erreur 500 (test dans Task 3).
2. **URL de filtres trafiquée** : `?quand=demain&categorie=<script>&commune=Paris` → filtres inconnus ignorés, la page s'affiche (test dans Task 3).
3. **Événement sans image** (2 sur 737 aujourd'hui) dans la liste et sur la fiche → billet typographique sans `<img>` cassée (test dans Task 4).
4. **Description piégée** : une description OpenAgenda contenant du HTML ou un lien `javascript:` → affichée comme texte, lien supprimé (test dans Task 5).
5. **Récupération planifiée en panne ou longue** : OpenAgenda en erreur → le serveur continue de servir ; deux passages ne se chevauchent jamais (tests dans Task 8).

---

## Fichiers

```
app/layout.tsx                 polices, en-tête, pied de page, couche d'animation
app/globals.css                jetons DA Talon, grain, masques, billets
app/page.tsx                   accueil : sélection + liste filtrable
app/evenement/[id]/page.tsx    fiche
app/not-found.tsx, app/error.tsx
lib/categories.ts              accents et libellés courts
lib/format.ts                  dates affichées (« mer. 16 déc. », « jusqu'au 12 janvier »)
lib/filters.ts                 lecture des filtres d'URL, plages de dates
lib/markdown.ts                Markdown OpenAgenda → blocs sûrs
lib/scheduler.ts               récupération planifiée
instrumentation.ts             démarre le planificateur en production
components/ticket/Ticket.tsx   billet de la sélection
components/agenda/*            FilterBar, EventRow
components/event/Description.tsx
components/ui/LiveBadge.tsx
components/motion/*            MotionProvider, SmoothScroll, Cursor, ScrollProgress, HoverPreview, PageCurtain
Dockerfile, .dockerignore, docker-compose.yml, deploy.sh, .github/workflows/deploy.yml
```

---

### Task 1: Jetons DA et polices

**Files:**
- Modify: `app/globals.css`, `app/layout.tsx`, `vitest.config.mts`
- Create: `lib/categories.ts`, `tests/categories.test.ts`
- Delete: `app/page.module.css` s'il existe, contenu de démo de `app/page.tsx` (remplacé par un `<main>` vide jusqu'à Task 4), `public/*.svg` de create-next-app

**Interfaces:**
- Produces: `CATEGORY_ACCENTS: Record<string, string>` ; `categoryAccent(category: string | null): string` (défaut `#efe9dc`) ; `categoryShort(category: string | null): string` (segment avant `" - "`, `"Divers"` si null : `"Fête - Salon - Marché"` → `"Fête"`). Variables CSS `--bg --paper --ink --muted --line` et utilitaires Tailwind `bg-bg text-paper text-ink text-muted border-line font-display font-sans font-mono`. Classes CSS `.grain`, `.mask-title` (titre qui sort d'un masque, CSS seul, coupé sous `prefers-reduced-motion`), `.notch-x` (encoches gauche/droite via `mask`, variable `--n`), `.perforation`. Vitest accepte `tests/**/*.test.tsx` (`esbuild: { jsx: "automatic" }`).

- [ ] **Step 1:** Test `tests/categories.test.ts` : `categoryAccent("Musique") === "#f5c84c"` ; `categoryAccent(null) === "#efe9dc"` ; `categoryAccent("Inconnue") === "#efe9dc"` ; `categoryShort("Fête - Salon - Marché") === "Fête"` ; `categoryShort("Jeune public") === "Jeune public"` ; `categoryShort(null) === "Divers"`.
- [ ] **Step 2:** `npm test` → FAIL (module absent).
- [ ] **Step 3:** Implémenter `lib/categories.ts` (valeurs des Global Constraints). Écrire les jetons dans `app/globals.css` (`@theme inline`, grain en `body::before` comme la maquette, `html { background: var(--bg) }`). `app/layout.tsx` : `lang="fr"`, polices `next/font/google` (`Bricolage_Grotesque` avec `axes: ["wdth", "opsz"]`, `Instrument_Sans`, `JetBrains_Mono`, `display: "swap"`), `metadata` titre « Agenda Rouen — que faire à Rouen cette semaine », description, `themeColor` `#0d1310`. Ajouter `server-only` en alias vide dans `vitest.config.mts` si un test importe une page.
- [ ] **Step 4:** `npm test` → PASS ; `npm run build` → succès.
- [ ] **Step 5:** Commit `feat: DA Talon (jetons, polices, accents par catégorie)`.

---

### Task 2: Dates affichées

**Files:**
- Create: `lib/format.ts`, `tests/format.test.ts`
- Modify: `lib/time.ts`, `tests/time.test.ts`

**Interfaces:**
- Consumes: `weekStart` (`lib/time.ts`), `EventListItem` (`lib/queries.ts`).
- Produces (`lib/time.ts`) : `parisDayStart(ymd: string): Date` (minuit à Paris de ce jour, en instant UTC) ; `addDays(ymd: string, n: number): string`.
- Produces (`lib/format.ts`, tout en Europe/Paris) : `formatDay(iso: string): string` (`"mer. 16 déc."`) ; `dayNumber(iso)` (`"16"`, deux chiffres : `"05"`) ; `monthShort(iso)` (`"déc."`) ; `weekdayLong(iso)` (`"mercredi"`) ; `formatHour(iso)` (`"20 h 30"`, `"17 h"`, `""` à minuit) ; `spanLabel(e: Pick<EventListItem, "nextDate" | "lastDate" | "dateCount">): string` ; `weekRangeLabel(weekStartYmd: string): string` (`"du 14 au 20 décembre"`, `"du 28 décembre au 3 janvier"`).
- Règle `spanLabel` : `dateCount <= 1` → `formatHour(nextDate.start)` ou `"toute la journée"` si vide ; sinon, si `lastDate` est à plus de 6 jours de `nextDate.start` → `"jusqu'au 12 janvier"` ; sinon `"3 dates"`.

- [ ] **Step 1:** Tests : `parisDayStart("2026-12-16").toISOString() === "2026-12-15T23:00:00.000Z"` ; `parisDayStart("2026-07-01")` → `"2026-06-30T22:00:00.000Z"` ; `parisDayStart("2026-03-29")` → `"2026-03-28T23:00:00.000Z"` ; `addDays("2026-12-28", 6) === "2027-01-03"`. `formatDay("2026-12-16T19:00:00.000Z") === "mer. 16 déc."` ; `formatHour("2026-12-16T19:30:00.000Z") === "20 h 30"` ; `formatHour("2026-12-16T16:00:00.000Z") === "17 h"` ; `formatHour("2026-12-15T23:00:00.000Z") === ""` ; `spanLabel` : 1 date à 20 h → `"20 h"`, 1 date à minuit → `"toute la journée"`, 3 dates sur 4 jours → `"3 dates"`, 35 dates jusqu'au 12/01/2027 → `"jusqu'au 12 janvier"` ; `weekRangeLabel("2026-12-14") === "du 14 au 20 décembre"` ; `weekRangeLabel("2026-12-28") === "du 28 décembre au 3 janvier"`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implémenter avec `Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", … })`, sans dépendance. `parisDayStart` : partir de midi UTC du jour, lire le décalage Paris de cet instant (`timeZoneName: "longOffset"`), soustraire.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: formats de dates en français (Paris)`.

---

### Task 3: Filtres d'URL, fiche et attribution

**Files:**
- Create: `lib/filters.ts`, `tests/filters.test.ts`, migration `drizzle/0001_*.sql` (générée)
- Modify: `lib/db/schema.ts` (colonne `attribution`), `lib/sources/types.ts`, `lib/sources/openagenda.ts`, `lib/ingest.ts`, `lib/queries.ts`, `tests/openagenda.test.ts`, `tests/ingest.test.ts`, `tests/queries.test.ts`, `tests/helpers/events.ts`

**Interfaces:**
- Consumes: `listUpcoming`, `listCategories`, `listCities`, `parisDayStart`, `addDays`, `weekStart`.
- Produces:
  - `events.attribution` text nullable ; `NormalizedEvent.attribution: string | null` = `rights.licensor.name` d'OpenAgenda ; `upsertEvents` l'écrit (comme les autres champs source).
  - `type When = "semaine" | "weekend" | "mois"` ; `type PublicFilters = { when?: When; category?: string; city?: string }`.
  - `parseFilters(sp: Record<string, string | string[] | undefined>, allowed: { categories: string[]; cities: string[] }): PublicFilters` — paramètres `quand`, `categorie`, `commune` ; toute valeur hors liste est ignorée ; un tableau → première valeur.
  - `filterRange(when: When, now: Date): { from: Date; to: Date }` — `semaine` : de `now` à la fin du dimanche (Paris) ; `weekend` : du samedi 00:00 (ou `now` si on y est déjà) à la fin du dimanche ; `mois` : de `now` à `now + 30 jours`.
  - `filterHref(current: PublicFilters, change: Partial<Record<keyof PublicFilters, string | undefined>>): string` — `"/?quand=semaine&categorie=Musique"`, `"/"` si vide, `#agenda` en ancre finale.
  - `getEvent(db: Db, id: number, now: Date): Promise<(EventListItem & { dates: EventDate[]; attribution: string | null }) | null>` dans `lib/queries.ts` : `null` si inexistant, masqué ou terminé ; `dates` = dates dont la fin est ≥ `now`, triées.

- [ ] **Step 1:** Tests `filters.test.ts` : `parseFilters({ quand: "weekend", categorie: "Musique", commune: "Rouen" }, allowed)` → les trois ; `parseFilters({ quand: "demain", categorie: "<script>", commune: "Paris" }, allowed)` → `{}` ; `parseFilters({ categorie: ["Musique", "Sport"] }, allowed)` → `{ category: "Musique" }` ; `filterRange("weekend", mercredi 16/12 12:00 UTC)` → `from` `2026-12-18T23:00:00.000Z`, `to` `2026-12-20T22:59:59.999Z` ; même chose un samedi 19/12 15:00 UTC → `from` = maintenant ; `filterRange("semaine", mercredi)` → `to` `2026-12-20T22:59:59.999Z` ; `filterHref({ when: "semaine" }, { category: "Musique" }) === "/?quand=semaine&categorie=Musique#agenda"` ; `filterHref({ category: "Musique" }, { category: undefined }) === "/#agenda"`.
- [ ] **Step 2:** Tests `queries.test.ts` : `getEvent` d'un id inexistant, d'un événement masqué et d'un événement terminé hier → `null` ; d'un spectacle à 3 dates dont une passée → `dates` de longueur 2. Tests `openagenda.test.ts` : un événement avec `rights.licensor.name: "Rouen Bibliothèques"` → `attribution === "Rouen Bibliothèques"`, sans `rights` → `null`. Test `ingest.test.ts` : l'attribution est écrite puis mise à jour.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4:** Implémenter. `npm run db:generate` (migration `0001` qui ajoute la colonne, sans toucher les données).
- [ ] **Step 5:** Run → PASS ; `npm run db:migrate` puis `npm run ingest` → les 737 événements ont une attribution.
- [ ] **Step 6:** Commit `feat: filtres d'URL, fiche événement et attribution de la source`.

---

### Task 4: Accueil — billets de la sélection et liste filtrable

**Files:**
- Create: `components/ticket/Ticket.tsx`, `components/agenda/EventRow.tsx`, `components/agenda/FilterBar.tsx`, `components/ui/LiveBadge.tsx`, `components/layout/SiteHeader.tsx`, `components/layout/SiteFooter.tsx`, `tests/ticket.test.tsx`
- Modify: `app/page.tsx`, `app/layout.tsx`, `next.config.ts`

**Interfaces:**
- Consumes: `getWeekSelection`, `listUpcoming`, `listCategories`, `listCities`, `weekStart` ; `parseFilters`, `filterRange`, `filterHref` ; `categoryAccent`, `categoryShort` ; tous les formats de `lib/format.ts` ; `getReadyDb` (`lib/server-db.ts`).
- Produces:
  - `Ticket({ event, index, priority }: { event: SelectionItem; index: number; priority?: boolean })` : un `<a href="/evenement/{id}" data-cursor="Voir →" data-curtain={event.title}>` avec la couleur `--acc`, corps (visuel 4/5, catégorie, titre, lieu — commune), perforation, talon (`dayNumber`, `monthShort` · `weekdayLong`, `spanLabel`, `N° 001`), note éditoriale sur le talon si `editorialNote`. Sans image : bloc typographique (titre en display sur l'accent), **pas** de `<img>`.
  - `EventRow({ event })` : `<li>` contenant un lien vers la fiche, `data-preview={imageUrl}` si image, colonnes date / titre / lieu / catégorie de la maquette.
  - `FilterBar({ filters, categories, cities })` : liens (pas de JS) — Quand (Tout, Cette semaine, Ce week-end, Ce mois-ci), Catégories, Commune (Rouen en premier, `<details>` pour la liste complète) ; l'actif a `aria-current="true"`.
  - `LiveBadge()` : composant client, « Rouen » + heure `HH:MM:SS` Europe/Paris, rendu initial sans heure (pas d'écart d'hydratation), `aria-label="Heure à Rouen"`.
  - `app/page.tsx` : `export const dynamic = "force-dynamic"` ; titre masqué « À voir / cette semaine » + `weekRangeLabel` ; grille de billets (3 colonnes, décalage du 2ᵉ, défilement horizontal à aimantation sous 900 px) ; section `id="agenda"` « Tout l'agenda » + `FilterBar` + liste (`listUpcoming` avec les filtres), message « Rien pour ces filtres. » + lien de remise à zéro si vide.
  - `next.config.ts` : `images.remotePatterns` pour `https://img.openagenda.com/**`.

- [ ] **Step 1:** Tests `ticket.test.tsx` (`renderToStaticMarkup`) : billet avec image → contient `<img`, le titre, `"16"`, `"N° 001"`, `data-cursor="Voir →"` ; billet **sans image** → pas de `<img`, le titre présent ; billet avec `editorialNote` → contient `"Notre avis"` et la note ; `EventRow` sans image → pas de `data-preview`. (Mock de `next/image` par un `<img>` dans le test si nécessaire.)
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implémenter en suivant `docs/da/piste-1.html` (mêmes tailles `clamp`, encoches `mask`, talon qui bascule de `2.2deg` au survol, coupé sous `prefers-reduced-motion`). Images : `next/image` avec `sizes="(min-width: 900px) 33vw, 78vw"`, `priority` sur les 3 premiers billets.
- [ ] **Step 4:** Run → PASS. `npm run dev` : accueil avec la vraie base ; filtres « Ce week-end » + « Musique » + « Rouen » → l'URL change et la liste suit ; à 390 px de large, aucun défilement horizontal de la page.
- [ ] **Step 5:** Commit `feat: accueil (billets de la sélection, liste filtrable)`.

---

### Task 5: Fiche événement, 404 et erreur

**Files:**
- Create: `app/evenement/[id]/page.tsx`, `components/event/Description.tsx`, `lib/markdown.ts`, `tests/markdown.test.ts`, `app/not-found.tsx`, `app/error.tsx`

**Interfaces:**
- Consumes: `getEvent`, formats, `categoryAccent`, `categoryShort`, `Ticket` (styles du talon).
- Produces:
  - `type Inline = { type: "text"; value: string } | { type: "strong"; value: string } | { type: "link"; href: string; value: string } | { type: "br" }` ; `type Block = { type: "p"; children: Inline[] }` ; `parseMarkdown(src: string): Block[]` — paragraphes séparés par une ligne vide, `**gras**`, `[texte](url)` et URL nues `http(s)://…` ; tout autre schéma de lien (`javascript:`, `data:`…) → texte seul ; le HTML reste du texte (React l'échappe).
  - `Description({ markdown }: { markdown: string })`.
  - `/evenement/[id]` : `force-dynamic` ; `id` non entier ou `getEvent` null → `notFound()` ; `generateMetadata` (titre de l'événement, description coupée à 160 caractères, image OpenAgenda en `openGraph`) ; mise en page : grand titre masqué, visuel + crédit, talon géant (prochaine date, `spanLabel`), liste des prochaines dates (10 premières + « et N autres dates »), lieu, adresse, prix, note éditoriale, description, bouton « Réserver / en savoir plus » vers `url` (`target="_blank" rel="noopener"`), « Source : <attribution> via OpenAgenda · Licence Ouverte 2.0 » ; lien retour « ← Tout l'agenda ».
  - `not-found.tsx` : billet « Événement introuvable — il est peut-être passé. » + lien vers l'accueil. `error.tsx` : même gabarit, bouton « Réessayer ».

- [ ] **Step 1:** Tests `markdown.test.ts` : `"Un\n\nDeux"` → 2 paragraphes ; `"**Du 12 novembre** au 19"` → strong puis text ; `"[Billets](https://x.fr/a)"` → link `https://x.fr/a` ; `"[clic](javascript:alert(1))"` → aucun link, texte `"clic"` ; `"voir https://rouen.fr."` → link `https://rouen.fr` (le point final hors du lien) ; `"<b>hi</b>"` → text `"<b>hi</b>"` ; ligne terminée par deux espaces → `br`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implémenter `lib/markdown.ts`, `Description`, la page, `not-found`, `error`.
- [ ] **Step 4:** Run → PASS. `npm run dev` : une fiche à 478 dates affiche 10 dates + « et 468 autres dates » ; `/evenement/999999` et `/evenement/abc` → 404 de la DA (statut 404 vérifié avec `curl -s -o /dev/null -w "%{http_code}"`) ; masquer un événement dans l'admin → sa fiche répond 404.
- [ ] **Step 5:** Commit `feat: fiche événement, pages 404 et erreur`.

---

### Task 6: Couche d'animation (Lenis, curseur, fil, révélations)

**Files:**
- Create: `components/motion/MotionProvider.tsx`, `components/motion/SmoothScroll.tsx`, `components/motion/Cursor.tsx`, `components/motion/ScrollProgress.tsx`, `components/motion/HoverPreview.tsx`, `lib/motion.ts`, `tests/motion.test.ts`
- Modify: `app/layout.tsx`, `app/globals.css`, `package.json` (`framer-motion`, `lenis`)

**Interfaces:**
- Produces:
  - `lib/motion.ts` : `cursorTarget(el: Element | null): { label: string } | null` (cherche le `[data-cursor]` le plus proche) ; `previewSource(el: Element | null): string | null` (le `[data-preview]` le plus proche).
  - `MotionProvider({ children })` : `<LazyMotion features={domAnimation} strict>`.
  - `SmoothScroll()` : Lenis `lerp: 0.2`, rien sous `prefers-reduced-motion`, `ResizeObserver` sur `body`, remonte en haut à chaque changement de route ; exporte `getLenis()`.
  - `Cursor()` : point papier 10 px qui devient l'étiquette `data-cursor` (78×30, carré, JetBrains Mono) ; position posée directement en `transform` sur `pointermove` (**aucun ressort**) ; uniquement si `(pointer: fine)` et sans `prefers-reduced-motion` ; ajoute `html.has-cursor` (`cursor: none`) ; caché quand la souris quitte la fenêtre.
  - `ScrollProgress()` : fil 1 px à droite (20vh → 80vh), rempli en `scaleY`, absent si la page ne défile pas, pointeurs fins uniquement ; masque la barre native (`html.custom-scrollbar`).
  - `HoverPreview()` : image 220×275 qui suit la souris sur les `[data-preview]` de la liste (apparition `opacity` + `scale` en `m.div`), pointeurs fins uniquement.
  - Révélations : `.mask-title` (Task 1) sur tous les grands titres ; blocs sous la ligne de flottaison montés avec `m.div` `whileInView` (`y: 24 → 0`, `once: true`), coupés sous `prefers-reduced-motion`.

- [ ] **Step 1:** Tests `motion.test.ts` (DOM construit avec `document` de happy-dom via `// @vitest-environment happy-dom`, dépendance dev `happy-dom`) : `cursorTarget` sur un `<span>` dans `<a data-cursor="Voir →">` → `{ label: "Voir →" }` ; hors de tout → `null` ; `previewSource` sur un enfant de `<li data-preview="https://img/x.jpg">` → l'URL ; hors liste → `null`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Installer `framer-motion` et `lenis`. Implémenter et monter dans `app/layout.tsx`. Vérifier : `grep -rn "motion\.\(div\|span\|li\|a\)" components app` → aucun résultat.
- [ ] **Step 4:** Run → PASS. `npm run dev` à la souris : curseur collé au pointeur, « Voir → » sur billets et lignes, aperçu dans la liste, fil qui se remplit ; avec l'émulation « prefers-reduced-motion: reduce » des DevTools : ni Lenis, ni curseur, ni révélations ; à l'émulation tactile : curseur natif, barre native.
- [ ] **Step 5:** Commit `feat: animations (Lenis, curseur contextuel, aperçu, fil de progression, révélations)`.

---

### Task 7: Rideau entre les pages

**Files:**
- Create: `components/motion/PageCurtain.tsx`, `tests/curtain.test.ts`
- Modify: `app/layout.tsx`, `lib/motion.ts`

**Interfaces:**
- Consumes: `getLenis`, `MotionProvider`.
- Produces:
  - `curtainLabel(anchor: HTMLAnchorElement): string` dans `lib/motion.ts` : `data-curtain` s'il existe, sinon `"Agenda"` pour `/`, sinon le texte du lien.
  - `shouldIntercept(e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; defaultPrevented: boolean }, anchor: HTMLAnchorElement, location: { origin: string; pathname: string }): boolean` : clic gauche simple, même origine, autre chemin, sans `target="_blank"`, sans `download`, hors `/admin`.
  - `PageCurtain()` : même principe que `PageTransition` de Portfolio2026 (clic intercepté en phase de capture, panneau qui monte, `router.push`, panneau qui part), en `m.div`, panneau **couleur papier** `#efe9dc` aux bords perforés (classe `.perforation`), nom de la destination en Bricolage Grotesque condensée ; rien sous `prefers-reduced-motion`.

- [ ] **Step 1:** Tests `curtain.test.ts` (happy-dom) : `curtainLabel` avec `data-curtain="Les Nuits Polaires"` → ce titre ; lien `/` sans attribut → `"Agenda"` ; `shouldIntercept` : clic gauche vers `/evenement/3` depuis `/` → `true` ; avec `metaKey` → `false` ; `target="_blank"` → `false` ; autre origine → `false` ; même chemin → `false` ; vers `/admin` → `false`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implémenter et monter dans le layout.
- [ ] **Step 4:** Run → PASS. `npm run dev` : clic sur un billet → rideau avec le titre de l'événement, puis la fiche ; « ← Tout l'agenda » → rideau « Agenda » ; Ctrl+clic → nouvel onglet sans rideau ; bouton Précédent du navigateur → pas de rideau bloqué.
- [ ] **Step 5:** Commit `feat: rideau entre les pages`.

---

### Task 8: Récupération planifiée dans le conteneur

**Files:**
- Create: `lib/scheduler.ts`, `instrumentation.ts`, `tests/scheduler.test.ts`
- Modify: `.env.example` (`INGEST_SCHEDULE=on`)

**Interfaces:**
- Consumes: `ingest`, `defaultSources`, `lastIngestRun`, `getReadyDb`.
- Produces:
  - `INGEST_INTERVAL_MS = 6 * 60 * 60 * 1000` ; `isDue(lastRunAt: string | null, now: Date): boolean` (vrai si jamais lancée ou si la dernière date d'au moins 6 h).
  - `createIngestScheduler(deps: { run: () => Promise<unknown>; lastRunAt: () => Promise<string | null>; now?: () => Date; log?: (msg: string) => void }): { tick(): Promise<void> }` — `tick` ne fait rien si un passage est en cours ; lance `run` si `isDue` ; une erreur de `run` est journalisée, jamais relancée.
  - `instrumentation.ts` : `register()` — seulement si `process.env.NEXT_RUNTIME === "nodejs"`, `NODE_ENV === "production"` et `INGEST_SCHEDULE !== "off"` ; import dynamique de `lib/scheduler` et de la base ; `tick()` au démarrage puis toutes les 15 min (`setInterval(...).unref()`).

- [ ] **Step 1:** Tests : `isDue(null, now)` vrai ; dernière il y a 5 h 59 → faux ; il y a 6 h → vrai ; `tick` avec `run` lent appelé deux fois sans attendre → `run` appelé une fois ; `run` qui rejette → `tick` résout, `log` reçoit le message ; dernière il y a 1 h → `run` non appelé.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implémenter. `run` = `ingest(await getReadyDb(), defaultSources())`, `lastRunAt` = `startedAt` de `lastIngestRun`.
- [ ] **Step 4:** Run → PASS. `npm run build` puis `INGEST_SCHEDULE=on` et `NODE_ENV=production` avec `npm start` sur une base dont la dernière récupération a plus de 6 h → une nouvelle ligne `ingest_runs` apparaît au démarrage ; relancé aussitôt → aucune nouvelle ligne.
- [ ] **Step 5:** Commit `feat: récupération planifiée toutes les 6 h dans le serveur`.

---

### Task 9: Docker, déploiement et Lighthouse

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `deploy.sh`, `.github/workflows/deploy.yml`, `docs/deploiement.md`
- Modify: `next.config.ts` (`output: "standalone"`, `outputFileTracingIncludes: { "/**": ["./drizzle/**"] }`), `README.md` (remplacer celui de create-next-app : présentation, commandes locales, lien vers `docs/deploiement.md`)

**Interfaces:**
- Consumes: tout le site ; `MIGRATIONS_FOLDER` (`lib/db/migrate.ts`, `process.cwd()/drizzle`).
- Produces:
  - `Dockerfile` : même trame que Portfolio2026 (deps → build → run, Node 22 alpine, utilisateur `nextjs` 1001, `HEALTHCHECK` wget sur `/`), plus `COPY drizzle ./drizzle`, `ENV DATABASE_URL=file:/app/data/agenda.db INGEST_SCHEDULE=on`, `/app/data` appartenant à `nextjs`.
  - `docker-compose.yml` : service et conteneur `agenda-rouen`, `env_file: .env`, `expose: 3000`, volume nommé `agenda-data:/app/data`, réseau externe `services_default`, durcissement identique au portfolio (`no-new-privileges`, `cap_drop: ALL`, `mem_limit: 512m`, logs tournants).
  - `deploy.sh` et `.github/workflows/deploy.yml` : copies adaptées de Portfolio2026 (nom du conteneur `agenda-rouen`, build Linux + lint + **tests** avant déploiement, déploiement sauté tant que les secrets `DEPLOY_*` manquent).
  - `docs/deploiement.md` : premier déploiement sur Hetzner (clone, `.env` avec `ADMIN_PASSWORD`/`SESSION_SECRET`/clé OpenAgenda, `docker compose up -d --build`, hôte Nginx Proxy Manager → `agenda-rouen:3000` avec SSL), sauvegarde du volume (`docker run --rm -v agenda-data:/data … tar`).

- [ ] **Step 1:** `npm run build` → succès avec `output: "standalone"` ; copier `public` et `.next/static` dans `.next/standalone` comme le Dockerfile ; lancer `node .next/standalone/server.js` depuis `.next/standalone` avec `DATABASE_URL=file:<chemin absolu vers une copie de data/agenda.db>` et `PORT=3200` → `/` et une fiche répondent 200, `/admin` redirige vers la connexion, la base temporaire vide (autre `DATABASE_URL`) est migrée au premier accès (dossier `drizzle` bien embarqué).
- [ ] **Step 2:** Lighthouse mobile sur ce serveur de production (`npx lighthouse http://localhost:3200/ --preset=perf --form-factor=mobile --chrome-flags="--headless=new"` avec `CHROME_PATH` vers Edge, puis catégories `accessibility,best-practices,seo`) pour `/` et une fiche → **90+** partout. Sinon, corriger (tailles d'images, `priority`, polices, contrastes) et relancer.
- [ ] **Step 3:** Navigation au clavier sur `/` : ordre logique, focus visible sur billets, filtres et lignes ; `Entrée` ouvre la fiche.
- [ ] **Step 4:** `npm test`, `npm run lint`, `npm run build` → tout passe.
- [ ] **Step 5:** Commit `chore: Docker, déploiement Hetzner et réglages Lighthouse`.
- [ ] **Step 6 — ARRÊT :** le premier déploiement sur le serveur (pousser, cloner sur Hetzner, configurer Nginx Proxy Manager et le domaine) est une action d'Adam ou se fait avec son accord explicite, en suivant `docs/deploiement.md`.
