import { ImageResponse } from "next/og";

// The home-screen icon (board `Brand`): the mark on a full red square; iOS
// rounds the corners itself.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#D61F3A",
      }}
    >
      <svg width="150" height="150" viewBox="5 3 26 26">
        <path
          d="M10 13l8 11.5L26 13"
          fill="none"
          stroke="#fff"
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="8.8" r="2" fill="#fff" />
      </svg>
    </div>,
    size,
  );
}
