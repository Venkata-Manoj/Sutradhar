import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT =
  "Omni Guide: One guide. Three voices. Same context. Explain plaques and pages in 7 Indian languages.";
export const OG_CONTENT_TYPE = "image/png";

async function loadGoogleFont(family: string, weight = 400): Promise<ArrayBuffer | null> {
  try {
    const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(
      family
    )}:wght@${weight}&display=swap`;
    // Use an older User-Agent so Google Fonts returns a TTF/OTF file Satori supports
    const cssRes = await fetch(cssUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 6.1; rv:27.0) Gecko/20100101 Firefox/27.0",
      },
    });
    if (!cssRes.ok) return null;
    const css = await cssRes.text();
    const match = css.match(/src:\s*url\(([^)]+)\)\s*format\(['"](?:truetype|opentype)['"]\)/);
    if (!match?.[1]) return null;
    const fontRes = await fetch(match[1]);
    if (!fontRes.ok) return null;
    return await fontRes.arrayBuffer();
  } catch {
    return null;
  }
}

export async function renderOgImage() {
  const [notoSans, notoSansBold, notoDeva, notoTelugu] = await Promise.all([
    loadGoogleFont("Noto Sans", 400),
    loadGoogleFont("Noto Sans", 700),
    loadGoogleFont("Noto Sans Devanagari", 500),
    loadGoogleFont("Noto Sans Telugu", 500),
  ]);

  const fonts: Array<{
    name: string;
    data: ArrayBuffer;
    weight: 400 | 500 | 700;
    style: "normal";
  }> = [];
  if (notoSans) fonts.push({ name: "Noto Sans", data: notoSans, weight: 400, style: "normal" });
  if (notoSansBold) {
    fonts.push({ name: "Noto Sans", data: notoSansBold, weight: 700, style: "normal" });
  }
  if (notoDeva) {
    fonts.push({
      name: "Noto Sans Devanagari",
      data: notoDeva,
      weight: 500,
      style: "normal",
    });
  }
  if (notoTelugu) {
    fonts.push({
      name: "Noto Sans Telugu",
      data: notoTelugu,
      weight: 500,
      style: "normal",
    });
  }

  const chips = [
    "Sarvam Vision",
    "Sarvam 105B",
    "Prism",
    "Bulbul",
    "Saaras",
    "Mayura",
    "#SarvamYearEndHackathon",
  ];

  const fontStack = '"Noto Sans", "Noto Sans Devanagari", "Noto Sans Telugu", sans-serif';

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#FAFAF7",
          backgroundImage:
            "radial-gradient(circle at 88% 12%, rgba(29, 78, 216, 0.16) 0%, rgba(29, 78, 216, 0.04) 36%, rgba(250, 250, 247, 0) 68%)",
          padding: "56px 64px 44px 64px",
          color: "#141413",
          fontFamily: fontStack,
        }}
      >
        {/* Main split row */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "48px",
            flex: 1,
          }}
        >
          {/* Left column */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: "560px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                marginBottom: "18px",
              }}
            >
              <div
                style={{
                  width: "30px",
                  height: "30px",
                  borderRadius: "8px",
                  backgroundColor: "#1d4ed8",
                  color: "#FFFFFF",
                  fontSize: "14px",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                OG
              </div>
              <span
                style={{
                  fontSize: "22px",
                  fontWeight: 700,
                  color: "#1d4ed8",
                  letterSpacing: "-0.01em",
                }}
              >
                Omni Guide
              </span>
            </div>

            <div
              style={{
                fontSize: "62px",
                fontWeight: 700,
                lineHeight: 1.06,
                letterSpacing: "-0.03em",
                color: "#141413",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <span>One guide. Three voices.</span>
              <span>Same context.</span>
            </div>

            <div
              style={{
                marginTop: "22px",
                fontSize: "24px",
                lineHeight: 1.45,
                color: "#52504b",
                display: "flex",
              }}
            >
              Point at any plaque or page. Hear it explained your way, in 7 Indian languages.
            </div>
          </div>

          {/* Right column: mock plaque card + 3 bubbles */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: "450px",
              backgroundColor: "#FFFFFF",
              borderRadius: "20px",
              border: "1px solid #e4e1d9",
              padding: "22px",
              gap: "12px",
              boxShadow: "0 20px 50px -24px rgba(20, 20, 19, 0.14)",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                backgroundColor: "#f3f1ec",
                borderRadius: "12px",
                padding: "12px 14px",
                gap: "4px",
              }}
            >
              <span style={{ fontSize: "12px", fontWeight: 700, color: "#6f6c65" }}>
                GALLERY 3 · PLAQUE #GM-214
              </span>
              <span style={{ fontSize: "15px", color: "#141413" }}>
                Standing bronze oil lamp (Deepa), acquired 1968.
              </span>
            </div>

            {/* Expert bubble */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                backgroundColor: "#eff6ff",
                border: "1px solid #bfdbfe",
                borderRadius: "12px",
                padding: "12px 14px",
                gap: "4px",
              }}
            >
              <span style={{ fontSize: "13px", fontWeight: 700, color: "#1d4ed8" }}>
                Expert · English
              </span>
              <span style={{ fontSize: "15px", color: "#1e3a8a" }}>
                Multi-tiered wick trays; foundry date unconfirmed.
              </span>
            </div>

            {/* Simple bubble (Telugu) */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                backgroundColor: "#ecfdf5",
                border: "1px solid #a7f3d0",
                borderRadius: "12px",
                padding: "12px 14px",
                gap: "4px",
              }}
            >
              <span style={{ fontSize: "13px", fontWeight: 700, color: "#047857" }}>
                Simple · తెలుగు
              </span>
              <span style={{ fontSize: "16px", color: "#065f46" }}>
                ఇది పాత ఇత్తడి దీపం, 1968లో సేకరించారు.
              </span>
            </div>

            {/* Story bubble (Hindi) */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                backgroundColor: "#fffbeb",
                border: "1px solid #fde68a",
                borderRadius: "12px",
                padding: "12px 14px",
                gap: "4px",
              }}
            >
              <span style={{ fontSize: "13px", fontWeight: 700, color: "#b45309" }}>
                Story · हिन्दी
              </span>
              <span style={{ fontSize: "16px", color: "#92400e" }}>
                कल्पना कीजिए, शाम की आरती में यह दीप जलता था।
              </span>
            </div>
          </div>
        </div>

        {/* Bottom strip */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "10px",
            marginTop: "24px",
          }}
        >
          {chips.map((chip) => {
            const isTag = chip.startsWith("#");
            return (
              <div
                key={chip}
                style={{
                  fontSize: "14px",
                  fontWeight: isTag ? 700 : 500,
                  color: isTag ? "#1d4ed8" : "#52504b",
                  backgroundColor: isTag ? "#eff6ff" : "#FFFFFF",
                  border: isTag ? "1px solid #bfdbfe" : "1px solid #e4e1d9",
                  borderRadius: "999px",
                  padding: "6px 14px",
                  display: "flex",
                }}
              >
                {chip}
              </div>
            );
          })}
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: fonts.length > 0 ? fonts : undefined,
    }
  );
}
