import { NextResponse } from "next/server";
import { HttpError, SetupError } from "./store";

export function anonKeyFrom(req: Request, body?: Record<string, unknown>): string {
  const fromHeader = req.headers.get("x-anon-key") ?? "";
  const fromBody = typeof body?.anonKey === "string" ? body.anonKey : "";
  const key = fromHeader || fromBody;
  if (key.length < 8 || key.length > 80) throw new HttpError(400, "Missing browser identity.");
  return key;
}

export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
}

export function handleError(err: unknown): NextResponse {
  if (err instanceof SetupError)
    return NextResponse.json({ error: err.message, setup: true }, { status: 503 });
  if (err instanceof HttpError)
    return NextResponse.json({ error: err.message }, { status: err.status });
  console.error(err);
  return NextResponse.json(
    { error: "Something broke on our side. Try again in a moment." },
    { status: 500 }
  );
}
