import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon: an open book on the warm dark background. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#1a1815", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg width="120" height="120" viewBox="0 0 64 64">
          <path d="M18 46V20c0-2 1.5-3 3.5-3H32v29H21.5C19.5 46 18 46.5 18 48" fill="none" stroke="#93ad8c" strokeWidth="3" strokeLinejoin="round" />
          <path d="M46 46V20c0-2-1.5-3-3.5-3H32v29h10.5c2 0 3.5.5 3.5 2" fill="none" stroke="#e6dfd2" strokeWidth="3" strokeLinejoin="round" />
        </svg>
      </div>
    ),
    size,
  );
}
