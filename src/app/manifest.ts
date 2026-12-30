import type { MetadataRoute } from "next";

/** Opened from the home screen of a phone, the game has the whole screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Forest Shuffle 3D",
    short_name: "Forest Shuffle 3D",
    start_url: "/",
    display: "standalone",
    background_color: "#c9dce2",
    theme_color: "#c9dce2",
    icons: [
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon.png", sizes: "192x192", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" }
    ]
  };
}
