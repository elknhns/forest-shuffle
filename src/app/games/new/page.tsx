import { permanentRedirect } from "next/navigation";

/** Where rooms used to be created; old links still lead somewhere. */
export default function OldNewGamePage() {
  permanentRedirect("/games");
}
