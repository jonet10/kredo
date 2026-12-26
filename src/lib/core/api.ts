import { NextResponse } from "next/server";

export type ApiErrorBody = { error: string; details?: unknown; code?: string };

export function ok<T>(data: T, init?: number | ResponseInit): NextResponse<T> {
  const responseInit = typeof init === "number" ? { status: init } : init;
  return NextResponse.json(data, responseInit);
}

export function badRequest(message: string, details?: unknown): NextResponse<ApiErrorBody> {
  return NextResponse.json({ error: message, details }, { status: 400 });
}

export function serverError(message = "Erreur interne."): NextResponse<ApiErrorBody> {
  return NextResponse.json({ error: message }, { status: 500 });
}

export async function readJson<T>(request: Request): Promise<T | null> {
  return (await request.json().catch(() => null)) as T | null;
}

export function apiError(error: unknown, fallback = "Requête invalide."): NextResponse<ApiErrorBody> {
  if (typeof error === "object" && error && "message" in error && typeof (error as { message: unknown }).message === "string") {
    return badRequest((error as { message: string }).message);
  }
  if (error instanceof Error) return badRequest(error.message || fallback);
  return badRequest(fallback);
}
