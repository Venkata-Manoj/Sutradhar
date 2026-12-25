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
          backgroundColor: "#141414",
          borderRadius: "40px",
        }}
      >
        <svg width="128" height="128" viewBox="0 0 36 36" fill="none">
          <path
            d="M7 23C11 23 13 10.5 18 10.5C23 10.5 25 23 29 23"
            stroke="#6a88e2"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M11.5 20C14.5 25.5 21.5 25.5 24.5 20"
            stroke="#fcfcfc"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="18" cy="10.5" r="2.6" fill="#e96c2f" />
        </svg>
      </div>
    ),
    size
  );
}
