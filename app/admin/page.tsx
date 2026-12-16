import type { Metadata } from "next";
import Link from "next/link";
import { lastIngestRun, listAdminEvents } from "@/lib/admin";
import { getWeekSelection } from "@/lib/queries";
import { getReadyDb } from "@/lib/server-db";
import { requireSession } from "@/lib/session";
import { TIME_ZONE, weekStart } from "@/lib/time";
import { logout } from "./login/actions";
import { addAction, hideAction, ingestAction, moveAction, noteAction, removeAction } from "./actions";

export const metadata: Metadata = { title: "Admin — Agenda Rouen", robots: { index: false } };

const LIST_LIMIT = 200;

const dateFmt = new Intl.DateTimeFormat("fr-FR", {
  timeZone: TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const fmt = (iso: string | null) => (iso ? dateFmt.format(new Date(iso)) : "—");

const btn = "rounded border border-neutral-400 px-2 py-1 text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; masques?: string; erreur?: string }>;
}) {
  await requireSession();
  const { q = "", masques, erreur } = await searchParams;
  const db = await getReadyDb();
  const now = new Date();
  const [selection, list, run] = await Promise.all([
    getWeekSelection(db, now),
    listAdminEvents(db, { now, q, hiddenOnly: masques === "1", limit: LIST_LIMIT + 1 }),
    lastIngestRun(db),
  ]);
  const chosen = new Set(selection.filter((e) => !e.auto).map((e) => e.id));
  const truncated = list.length > LIST_LIMIT;
  const rows = list.slice(0, LIST_LIMIT);

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-10 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Admin de l&apos;agenda</h1>
        <form action={logout}>
          <button type="submit" className={btn}>
            Se déconnecter
          </button>
        </form>
      </header>

      {erreur && (
        <p role="alert" className="rounded border border-red-500 p-3 text-sm text-red-600">
          {erreur}
        </p>
      )}

      <section aria-labelledby="selection" className="flex flex-col gap-3">
        <h2 id="selection" className="text-lg font-semibold">
          Sélection de la semaine du {weekStart(now)}
        </h2>
        <p className="text-sm text-neutral-500">
          5 à 10 événements. Sous 5, le site complète automatiquement (marqués « auto »).
        </p>
        <ol className="flex flex-col gap-2">
          {selection.map((e, i) => (
            <li key={e.id} className="flex flex-wrap items-center gap-3 rounded border border-neutral-300 p-2 dark:border-neutral-700">
              <span className="w-6 text-right text-sm text-neutral-500">{i + 1}</span>
              <span className="flex-1">
                <strong>{e.title}</strong>
                <span className="block text-xs text-neutral-500">
                  {fmt(e.nextDate.start)} · {e.city ?? "—"} · {e.category ?? "sans catégorie"}
                </span>
              </span>
              {e.auto ? (
                <>
                  <span className="rounded bg-neutral-200 px-2 py-0.5 text-xs dark:bg-neutral-800">auto</span>
                  <form action={addAction}>
                    <input type="hidden" name="eventId" value={e.id} />
                    <button type="submit" className={btn}>
                      Garder
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex gap-1">
                  <form action={moveAction}>
                    <input type="hidden" name="eventId" value={e.id} />
                    <input type="hidden" name="direction" value="up" />
                    <button type="submit" className={btn} aria-label={`Monter ${e.title}`}>
                      ↑
                    </button>
                  </form>
                  <form action={moveAction}>
                    <input type="hidden" name="eventId" value={e.id} />
                    <input type="hidden" name="direction" value="down" />
                    <button type="submit" className={btn} aria-label={`Descendre ${e.title}`}>
                      ↓
                    </button>
                  </form>
                  <form action={removeAction}>
                    <input type="hidden" name="eventId" value={e.id} />
                    <button type="submit" className={btn}>
                      Retirer
                    </button>
                  </form>
                </div>
              )}
            </li>
          ))}
          {selection.length === 0 && <li className="text-sm text-neutral-500">Aucun événement à venir.</li>}
        </ol>
      </section>

      <section aria-labelledby="recuperation" className="flex flex-col gap-3">
        <h2 id="recuperation" className="text-lg font-semibold">
          Récupération
        </h2>
        {run ? (
          <p className="text-sm">
            Dernière : {fmt(run.finishedAt)} — {run.ok ? "réussie" : "en échec"}, {run.inserted} insérés,{" "}
            {run.updated} mis à jour
            {run.error && <span className="block whitespace-pre-wrap text-red-600">{run.error}</span>}
          </p>
        ) : (
          <p className="text-sm text-neutral-500">Aucune récupération pour l&apos;instant.</p>
        )}
        <form action={ingestAction}>
          <button type="submit" className={btn}>
            Lancer une récupération
          </button>
        </form>
      </section>

      <section aria-labelledby="evenements" className="flex flex-col gap-3">
        <h2 id="evenements" className="text-lg font-semibold">
          Événements à venir
        </h2>
        <form className="flex flex-wrap items-center gap-3" role="search">
          <label htmlFor="q" className="sr-only">
            Rechercher par titre
          </label>
          <input
            id="q"
            name="q"
            defaultValue={q}
            placeholder="Rechercher par titre"
            className="flex-1 rounded border border-neutral-400 bg-transparent px-3 py-1.5"
          />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="masques" value="1" defaultChecked={masques === "1"} />
            Masqués seulement
          </label>
          <button type="submit" className={btn}>
            Filtrer
          </button>
          {(q || masques) && (
            <Link href="/admin" className="text-sm underline">
              Réinitialiser
            </Link>
          )}
        </form>
        {truncated && (
          <p className="text-sm text-neutral-500">
            Seuls les {LIST_LIMIT} premiers sont affichés : affinez la recherche.
          </p>
        )}
        <ul className="flex flex-col gap-2">
          {rows.map((e) => (
            <li
              key={e.id}
              className={`flex flex-col gap-2 rounded border border-neutral-300 p-3 dark:border-neutral-700 ${e.hidden ? "opacity-60" : ""}`}
            >
              <div className="flex flex-wrap items-start gap-3">
                <span className="flex-1">
                  <strong>{e.title}</strong>
                  {e.hidden && <span className="ml-2 text-xs uppercase text-red-600">masqué</span>}
                  <span className="block text-xs text-neutral-500">
                    {fmt(e.nextStart)} · {e.venueName ?? "—"}, {e.city ?? "—"} · {e.category ?? "sans catégorie"}
                    {!e.imageUrl && " · sans image"}
                  </span>
                </span>
                {!e.hidden && !chosen.has(e.id) && (
                  <form action={addAction}>
                    <input type="hidden" name="eventId" value={e.id} />
                    <button type="submit" className={btn}>
                      Ajouter à la sélection
                    </button>
                  </form>
                )}
                {chosen.has(e.id) && <span className="text-xs">Dans la sélection</span>}
                <form action={hideAction}>
                  <input type="hidden" name="eventId" value={e.id} />
                  <input type="hidden" name="hidden" value={e.hidden ? "0" : "1"} />
                  <button type="submit" className={btn}>
                    {e.hidden ? "Réafficher" : "Masquer"}
                  </button>
                </form>
              </div>
              <form action={noteAction} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="eventId" value={e.id} />
                <label className="flex flex-1 flex-col gap-1 text-xs">
                  Note éditoriale (280 caractères max)
                  <textarea
                    name="note"
                    defaultValue={e.editorialNote ?? ""}
                    maxLength={280}
                    rows={2}
                    className="rounded border border-neutral-400 bg-transparent px-2 py-1 text-sm"
                  />
                </label>
                <button type="submit" className={btn}>
                  Enregistrer
                </button>
              </form>
            </li>
          ))}
          {rows.length === 0 && <li className="text-sm text-neutral-500">Aucun événement.</li>}
        </ul>
      </section>
    </main>
  );
}
