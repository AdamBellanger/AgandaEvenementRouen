"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  addToSelection,
  moveInSelection,
  removeFromSelection,
  setEditorialNote,
  setHidden,
} from "@/lib/admin";
import { defaultSources, ingest } from "@/lib/ingest";
import { getReadyDb } from "@/lib/server-db";
import { requireSession } from "@/lib/session";
import { weekStart } from "@/lib/time";

function eventId(formData: FormData): number {
  const id = Number(formData.get("eventId"));
  if (!Number.isInteger(id) || id <= 0) throw new Error("Identifiant d'événement invalide");
  return id;
}

export async function addAction(formData: FormData) {
  await requireSession();
  try {
    await addToSelection(await getReadyDb(), weekStart(new Date()), eventId(formData));
  } catch (e) {
    revalidatePath("/admin");
    redirect(`/admin?erreur=${encodeURIComponent(e instanceof Error ? e.message : String(e))}`);
  }
  revalidatePath("/admin");
}

export async function removeAction(formData: FormData) {
  await requireSession();
  await removeFromSelection(await getReadyDb(), weekStart(new Date()), eventId(formData));
  revalidatePath("/admin");
}

export async function moveAction(formData: FormData) {
  await requireSession();
  const direction = formData.get("direction") === "up" ? "up" : "down";
  await moveInSelection(await getReadyDb(), weekStart(new Date()), eventId(formData), direction);
  revalidatePath("/admin");
}

export async function hideAction(formData: FormData) {
  await requireSession();
  await setHidden(await getReadyDb(), eventId(formData), formData.get("hidden") === "1");
  revalidatePath("/admin");
}

export async function noteAction(formData: FormData) {
  await requireSession();
  await setEditorialNote(await getReadyDb(), eventId(formData), String(formData.get("note") ?? ""));
  revalidatePath("/admin");
}

export async function ingestAction() {
  await requireSession();
  const db = await getReadyDb();
  let sources;
  try {
    sources = defaultSources();
  } catch (e) {
    redirect(`/admin?erreur=${encodeURIComponent(e instanceof Error ? e.message : String(e))}`);
  }
  await ingest(db, sources);
  revalidatePath("/admin");
}
