import { NextResponse } from "next/server";
import { createGoal, listGoals, rateLimit } from "../../../lib/store";
import { anonKeyFrom, clientIp, handleError } from "../../../lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const result = await listGoals({
      anonKey: anonKeyFrom(req),
      category: url.searchParams.get("category"),
      search: url.searchParams.get("search") ?? "",
      sort: url.searchParams.get("sort") ?? "newest",
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const anonKey = anonKeyFrom(req, body);
    rateLimit(`post:${clientIp(req)}`, 20, 60 * 60 * 1000);
    rateLimit(`post:${anonKey}`, 5, 60 * 60 * 1000);
    const goal = await createGoal({
      anonKey,
      name: String(body.name ?? ""),
      goal: String(body.goal ?? ""),
      category: String(body.category ?? ""),
      deadlineMonth: body.deadlineMonth ?? null,
      ownerKey: req.headers.get("x-owner-key"),
    });
    return NextResponse.json({ goal }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
