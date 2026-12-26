import { ImageResponse } from "next/og";
import { OUTPUT_LANGUAGE_COUNT } from "@/lib/languages";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT =
  `Sutradhar (सूत्रधार): Read any page in your language. Then actually remember it across 3 voices and ${OUTPUT_LANGUAGE_COUNT} language modes.`;
export const OG_CONTENT_TYPE = "image/png";

async function loadGoogleFont(family: string, weight = 400): Promise<ArrayBuffer | null> {
  try {
    const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(
      family
    )}:wght@${weight}&display=swap`;
    // Request TTF/OTF format supported by Satori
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
  const [notoSerifBold, notoSans, notoDeva, notoTelugu] = await Promise.all([
    loadGoogleFont("Noto Serif", 700),
    loadGoogleFont("Noto Sans", 500),
    loadGoogleFont("Noto Sans Devanagari", 500),
    loadGoogleFont("Noto Sans Telugu", 500),
  ]);

  const fonts: Array<{
    name: string;
    data: ArrayBuffer;
    weight: 400 | 500 | 700;
    style: "normal";
  }> = [];
  if (notoSerifBold) {
    fonts.push({ name: "Noto Serif", data: notoSerifBold, weight: 700, style: "normal" });
  }
  if (notoSans) {
    fonts.push({ name: "Noto Sans", data: notoSans, weight: 500, style: "normal" });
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
    "Document AI",
    "Sarvam 105B",
    "Prism",
    "Bulbul",
    "Saaras",
    "Mayura",
    "#SarvamYearEndHackathon",
  ];

  const bodyFont = '"Noto Sans", "Noto Sans Devanagari", "Noto Sans Telugu", sans-serif';
  const headingFont = '"Noto Serif", "Noto Sans Devanagari", serif';

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#fcfcfc",
          backgroundImage:
            "radial-gradient(circle, #d1d5db 1px, transparent 1px), radial-gradient(circle at 86% 12%, rgba(66, 80, 213, 0.14) 0%, rgba(233, 108, 47, 0.08) 34%, rgba(252, 252, 252, 0) 68%)",
          backgroundSize: "24px 24px, 100% 100%",
          padding: "56px 64px 44px 64px",
          color: "#141414",
          fontFamily: bodyFont,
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
                gap: "12px",
                marginBottom: "22px",
              }}
            >
              <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
                <rect x="0" y="0" width="36" height="36" rx="10" fill="#141414" />
                <path
                  d="M9 22.5C12.5 22.5 14 11 18 11C22 11 23.5 22.5 27 22.5"
                  stroke="#6a88e2"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M12.5 19.5C14.8 24 21.2 24 23.5 19.5"
                  stroke="#fcfcfc"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="18" cy="11" r="2.3" fill="#e96c2f" />
              </svg>
              <span
                style={{
                  fontSize: "24px",
                  fontWeight: 700,
                  color: "#141414",
                  letterSpacing: "-0.01em",
                  fontFamily: headingFont,
                }}
              >
                Sutradhar
              </span>
              <span
                style={{
                  fontSize: "19px",
                  fontWeight: 500,
                  color: "#a5460f",
                }}
              >
                सूत्रधार
              </span>
            </div>

            <div
              style={{
                fontSize: "52px",
                fontWeight: 700,
                lineHeight: 1.08,
                letterSpacing: "-0.025em",
                color: "#141414",
                fontFamily: headingFont,
                display: "flex",
                flexDirection: "column",
              }}
            >
              <span>Read any page in your</span>
              <span>language. Remember it.</span>
            </div>

            <div
              style={{
                marginTop: "22px",
                fontSize: "22px",
                lineHeight: 1.45,
                color: "#3d3d3d",
                display: "flex",
              }}
            >
              Snap a book page, PDF chapter or notes. Quiz, teach it back and review in {OUTPUT_LANGUAGE_COUNT} languages.
            </div>
          </div>

          {/* Right column: Sarvam-style mock output card + 3 bubbles */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: "450px",
              backgroundColor: "#ffffff",
              borderRadius: "20px",
              border: "1px solid #e6e6e6",
              padding: "22px",
              gap: "12px",
              boxShadow: "0px 0px 40px 0px rgba(0, 0, 0, 0.06)",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                backgroundColor: "#f5f5f5",
                borderRadius: "12px",
                padding: "12px 14px",
                gap: "4px",
              }}
            >
              <span style={{ fontSize: "12px", fontWeight: 700, color: "#666666" }}>
                PANCHATANTRA · BOOK PAGE
              </span>
              <span style={{ fontSize: "15px", color: "#141414" }}>
                The rabbit led Bhasuraka to a deep stone well. Wisdom defeats blind strength.
              </span>
            </div>

            {/* Acharya bubble (Sarvam Indigo) */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                backgroundColor: "#e8effc",
                border: "1px solid #d2dff9",
                borderRadius: "12px",
                padding: "12px 14px",
                gap: "4px",
              }}
            >
              <span style={{ fontSize: "13px", fontWeight: 700, color: "#4250d5" }}>
                Acharya आचार्य · English
              </span>
              <span style={{ fontSize: "15px", color: "#212191" }}>
                Bhasuraka mistook his reflection in the well for a rival.
              </span>
            </div>

            {/* Mitra bubble (Sarvam Green, Telugu) */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                backgroundColor: "#f2f8eb",
                border: "1px solid #c8e4b0",
                borderRadius: "12px",
                padding: "12px 14px",
                gap: "4px",
              }}
            >
              <span style={{ fontSize: "13px", fontWeight: 700, color: "#496d21" }}>
                Mitra मित्र · తెలుగు
              </span>
              <span style={{ fontSize: "16px", color: "#263d0e" }}>
                భసురక అనే సింహం బావిలో తన నీడనే చూసి మోసపోయింది.
              </span>
            </div>

            {/* Kathakaar bubble (Sarvam Orange, Hindi) */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                backgroundColor: "#feede6",
                border: "1px solid #f9bb9e",
                borderRadius: "12px",
                padding: "12px 14px",
                gap: "4px",
              }}
            >
              <span style={{ fontSize: "13px", fontWeight: 700, color: "#a5460f" }}>
                Kathakaar कथाकार · हिन्दी
              </span>
              <span style={{ fontSize: "16px", color: "#682906" }}>
                चतुर खरगोश ने भसुरक को कुएँ के किनारे ला खड़ा किया।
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
                  color: isTag ? "#212191" : "#3d3d3d",
                  backgroundColor: isTag ? "#e8effc" : "#ffffff",
                  border: isTag ? "1px solid #d2dff9" : "1px solid #e6e6e6",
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
