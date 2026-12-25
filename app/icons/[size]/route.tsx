import { ImageResponse } from "next/og";

export const runtime = "edge";

const SIZES: Record<string, { px: number; pad: number; radius: number }> = {
  "192": { px: 192, pad: 24, radius: 42 },
  "512": { px: 512, pad: 64, radius: 112 },
  "maskable-512": { px: 512, pad: 108, radius: 0 },
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ size: string }> }
) {
  const { size } = await context.params;
  const spec = SIZES[size];
  if (!spec) {
    return new Response("Not found", { status: 404 });
  }

  const glyphPx = spec.px - spec.pad * 2;

  return new ImageResponse(
    (
      <div
        style={{
          width: `${spec.px}px`,
          height: `${spec.px}px`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#2B3A8C",
          borderRadius: `${spec.radius}px`,
        }}
      >
        <svg width={glyphPx} height={glyphPx} viewBox="0 0 36 36" fill="none">
          <path
            d="M7 23C11 23 13 10.5 18 10.5C23 10.5 25 23 29 23"
            stroke="#FBF7EE"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M11.5 20C14.5 25.5 21.5 25.5 24.5 20"
            stroke="#FBF7EE"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="18" cy="10.5" r="2.6" fill="#D99A1E" />
        </svg>
      </div>
    ),
    { width: spec.px, height: spec.px }
  );
}
