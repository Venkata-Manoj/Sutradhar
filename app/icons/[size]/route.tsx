import { ImageResponse } from "next/og";

export const runtime = "edge";

const SIZES: Record<string, { px: number; pad: number; radius: number }> = {
  "192": { px: 192, pad: 0, radius: 42 },
  "512": { px: 512, pad: 0, radius: 112 },
  "maskable-512": { px: 512, pad: 64, radius: 0 },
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

  const innerPx = spec.px - spec.pad * 2;
  const fontSize = Math.round(innerPx * 0.44);

  return new ImageResponse(
    (
      <div
        style={{
          width: `${spec.px}px`,
          height: `${spec.px}px`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#1d4ed8",
          borderRadius: `${spec.radius}px`,
        }}
      >
        <div
          style={{
            width: `${innerPx}px`,
            height: `${innerPx}px`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#FFFFFF",
            fontSize: `${fontSize}px`,
            fontWeight: 700,
            letterSpacing: "-0.05em",
          }}
        >
          OG
        </div>
      </div>
    ),
    { width: spec.px, height: spec.px }
  );
}
