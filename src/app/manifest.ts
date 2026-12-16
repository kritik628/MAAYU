import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Senior: placement prep",
    short_name: "Senior",
    description: "Personal placement-prep mentor",
    start_url: "/",
    display: "standalone",
    background_color: "#1a1815",
    theme_color: "#1a1815",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
