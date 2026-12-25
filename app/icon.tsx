import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#2B3A8C",
          borderRadius: "8px",
        }}
      >
        <svg width="24" height="24" viewBox="0 0 36 36" fill="none">
          <path
            d="M7 23C11 23 13 10.5 18 10.5C23 10.5 25 23 29 23"
            stroke="#FBF7EE"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <path
            d="M11.5 20C14.5 25.5 21.5 25.5 24.5 20"
            stroke="#FBF7EE"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="18" cy="10.5" r="3" fill="#D99A1E" />
        </svg>
      </div>
    ),
    size
  );
}
