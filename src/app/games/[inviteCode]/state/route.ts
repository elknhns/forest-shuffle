import { NextResponse } from "next/server";

import { getCurrentUser } from "../../../../auth/server";
import { parseAction } from "../../../../game/engine/parse-action";
import { RuleError } from "../../../../game/engine/state";
import { StaleGameError } from "../../../../game/match-store";
import { getMatchStore } from "../../../../game/server";

type RouteContext = { params: Promise<{ inviteCode: string }> };

/** Returns the caller's view, or 204 when they already have the given version. */
export async function GET(request: Request, { params }: RouteContext): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return failure("Sign in to continue", 401);
  }

  const { inviteCode } = await params;
  const match = await getMatchStore().find(inviteCode, user.id);
  if (!match?.view) {
    return failure("You are not playing at this table", 404);
  }
  if (new URL(request.url).searchParams.get("version") === String(match.view.version)) {
    return new NextResponse(null, { status: 204 });
  }
  return NextResponse.json({ view: match.view });
}

export async function POST(request: Request, { params }: RouteContext): Promise<NextResponse> {
  // Other sites cannot send this content type without a CORS preflight.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return failure("Send the move as JSON", 415);
  }
  const user = await getCurrentUser();
  if (!user) {
    return failure("Sign in to continue", 401);
  }

  const { inviteCode } = await params;
  try {
    const body = (await request.json().catch(() => null)) as { version?: unknown; action?: unknown } | null;
    if (typeof body?.version !== "number") {
      throw new RuleError("That move is not valid");
    }
    const view = await getMatchStore().act({
      inviteCode,
      userId: user.id,
      expectedVersion: body.version,
      action: parseAction(body.action)
    });
    return NextResponse.json({ view });
  } catch (error) {
    if (error instanceof StaleGameError) {
      return failure(error.message, 409);
    }
    if (error instanceof RuleError) {
      return failure(error.message, 400);
    }
    console.error("Applying a move failed", error);
    return failure("Something went wrong. Please try again.", 500);
  }
}

function failure(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}
