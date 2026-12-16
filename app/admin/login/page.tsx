import type { Metadata } from "next";
import { login } from "./actions";

export const metadata: Metadata = { title: "Connexion — Admin", robots: { index: false } };

const MESSAGES: Record<string, string> = {
  bloque: "Trop d'essais, réessayez dans 15 minutes",
  mdp: "Mot de passe incorrect",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const { erreur } = await searchParams;
  const message = erreur ? MESSAGES[erreur] : undefined;

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">Admin de l&apos;agenda</h1>
      <form action={login} className="flex flex-col gap-3">
        <label htmlFor="password" className="text-sm">
          Mot de passe
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoFocus
          autoComplete="current-password"
          className="rounded border border-neutral-400 bg-transparent px-3 py-2"
        />
        {message && (
          <p role="alert" className="text-sm text-red-600">
            {message}
          </p>
        )}
        <button type="submit" className="rounded bg-neutral-900 px-3 py-2 text-white dark:bg-white dark:text-neutral-900">
          Se connecter
        </button>
      </form>
    </main>
  );
}
