/** Chrome and its relatives send this once the page can be put on the home screen. TypeScript does not know it yet. */
type InstallEvent = Event & { prompt: () => Promise<unknown> };

let offer: InstallEvent | null = null;

// It may come before anything is drawn, so this waits for it from the start.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Otherwise the browser shows a banner of its own as well.
    event.preventDefault();
    offer = event as InstallEvent;
  });
}

/** Opened from the home screen, not in a browser. */
export function isInstalled(): boolean {
  return window.matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** A phone or a tablet, which has a home screen. */
export const isTouched = (): boolean => window.matchMedia("(pointer: coarse)").matches;

/** Lets the browser ask whether to save the game. False where it cannot, and somebody has to do it by hand. */
export async function askToInstall(): Promise<boolean> {
  const asking = offer;
  // Each offer can be used only once.
  offer = null;
  try {
    await asking?.prompt();
    return asking !== null;
  } catch {
    return false;
  }
}
