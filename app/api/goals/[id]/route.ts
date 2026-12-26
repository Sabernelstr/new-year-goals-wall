import { NextResponse } from "next/server";
import { deleteGoal } from "../../../../lib/store";
import { anonKeyFrom, handleError } from "../../../../lib/api";

export const dynamic = "force-dynamic";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    await deleteGoal(Number(id), anonKeyFrom(req), req.headers.get("x-owner-key"));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
