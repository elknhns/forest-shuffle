export const SESSION_COOKIE = "forest_shuffle_session";
export const DEFAULT_SIGNED_IN_PATH = "/games";

export function safeNextPath(nextPath: string | null | undefined): string {
  if (nextPath?.startsWith("/") && !nextPath.startsWith("//") && !nextPath.includes("\\")) {
    return nextPath;
  }

  return DEFAULT_SIGNED_IN_PATH;
}

/** The session a plain request carries. */
export function sessionTokenOf(request: Request): string | undefined {
  const cookie = request.headers.get("cookie")?.split(/;\s*/).find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return cookie?.slice(SESSION_COOKIE.length + 1) || undefined;
}
