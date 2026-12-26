import { NextResponse } from "next/server";
import { rateLimit, toggleCheer } from "../../../../../lib/store";
import { anonKeyFrom, clientIp, handleError } from "../../../../../lib/api";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const anonKey = anonKeyFrom(req);
    rateLimit(`cheer:${clientIp(req)}`, 120, 60 * 60 * 1000);
    rateLimit(`cheer:${anonKey}`, 120, 60 * 60 * 1000);
    const result = await toggleCheer(Number(id), anonKey);
    return NextResponse.json(result);
  } catch (err) {
    return handleError(err);
  }
}
