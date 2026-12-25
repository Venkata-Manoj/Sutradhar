import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#1d4ed8",
          borderRadius: "40px",
          color: "#FFFFFF",
          fontSize: "84px",
          fontWeight: 700,
          letterSpacing: "-0.05em",
        }}
      >
        OG
      </div>
    ),
    size
  );
}
