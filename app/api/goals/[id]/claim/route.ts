import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// There is no claim flow on this wall. This route exists only so old links
// get a clean 404 instead of a stale handler.
export async function POST() {
  return NextResponse.json({ error: "Not found." }, { status: 404 });
}
