# Sutradhar (सूत्रधार)

*Sutradhar: the narrator in Sanskrit theatre who holds the threads of the story.*

**Sarvam AI Year-End Hackathon · Track: Read More Books**

Live demo: [https://sutradhar-alpha.vercel.app](https://sutradhar-alpha.vercel.app)

## Screenshots & Demo Video

![Dark theme](public/dark.png)

---

## What It Does

Point at any plaque, sign or book page and hear it explained by **Acharya · आचार्य** (the scholar), **Mitra · मित्र** (the friend) or **Kathakaar · कथाकार** (the storyteller) across **12 language modes** (`36` voice × language combinations) without losing context.

| Display Name | Devanagari | Subtitle | Internal ID | Sarvam Ramp |
| --- | --- | --- | --- | --- |
| **Acharya** | आचार्य | The scholar | `expert_guide` | Indigo (`#4250d5`) |
| **Mitra** | मित्र | The friend | `simple_explainer` | Green (`#496d21`) |
| **Kathakaar** | कथाकार | The storyteller | `storyteller` | Orange (`#a5460f` / `#e96c2f`) |

---

## New Features

- **Hands-free Talk mode**: tap the 64px **Talk** button to speak out loud in any supported language. Web Audio RMS detects 1.5s of silence (30s max), **Saaras (`saaras:v4`)** transcribes and auto-detects language (`language_code="unknown"`), **Sarvam 105B** answers grounded in the active source, and **Bulbul (`bulbul:v4-pro`)** speaks back in the detected language. Includes barge-in, Stop at any stage, optional Conversation mode with Wake Lock, and the same rate limits / daily cap.
- **PDF Chapters (Book Page mode)**: lazy-loads `pdfjs-dist` with a same-origin worker (`/pdf.worker.min.mjs`) when a PDF is picked. Pick up to 10 pages (40,000 char cap): pages with a real text layer extract free in the browser, while scanned pages go one JPEG at a time to **Document AI** (`"Reading page X of Y"`). Stored as one `[p.N]`-marked source with **Chapter summary**, **Explain page N**, **Quiz me on this chapter** (5 questions with page citations), and jump-to-page highlighting in **What I read**.
- **Full-page drag & drop + clipboard paste**: drag any PNG, JPG, WebP, or PDF anywhere onto the window (with animated dashed overlay and shake validation error) or press `Ctrl+V` to paste a screenshot directly.
- **Light, Dark & System theme switcher**: header sun/moon/monitor toggle persisted in `localStorage` with a flash-free inline `<head>` script and dynamic `<meta name="theme-color">`.
- **Subtle CSS motion**: thumbnail fly-in, OCR scan line, weaving sutra thread while thinking, checkmark draw-in on completed steps, skeleton shimmer, quiz option slide-in/glow/shake, and `prefers-reduced-motion` fallbacks.
- **Share a story**: Web Share API (with clipboard fallback), direct WhatsApp share link, and one-click MP3 audio download per answer.
- **Exhibit deep links + QR**: open `/?sample=<id>&persona=<id>&lang=<code>` preloaded, or print a QR code directly from the **QR code** modal. Pre-cached samples cost zero credits.
- **12 languages**: English, Hinglish, Hindi, Bengali, Marathi, Gujarati, Punjabi, Odia, Tamil, Telugu, Kannada, and Malayalam (all backed by Sarvam 105B, Bulbul, Mayura, Saaras, and Document AI per `docs.sarvam.ai`).
- **Desktop camera modal**: live `getUserMedia` capture on desktop; native `capture="environment"` camera picker on mobile.
- **Staged progress**: `Uploading → Reading text (Document AI) → Thinking (Sarvam 105B) → Preparing voice (Bulbul)` with elapsed seconds and long-document notice after 20s.
- **Source-strict recall quiz & Reading Trail**: quizzes validate strictly against the active source hash/sample ID (never leaking a previous upload), with `localStorage` day streak badge in the header.
- **Durable Upstash rate limits & global daily cap**: Redis fixed-window limits across serverless instances plus `DAILY_SARVAM_CALL_CAP` per IST day (`Asia/Kolkata`).

---

## Sarvam AI Products Used

| Product | Model / Endpoint | Where in Code |
| --- | --- | --- |
| **Document AI** | `POST /doc-ai/v1/job/parse` | [lib/sarvam-client.ts](lib/sarvam-client.ts), [app/api/ingest/route.ts](app/api/ingest/route.ts), [lib/visual-context.ts](lib/visual-context.ts) |
| **Prism** | `POST /v2/systemone` (`sarvam-prism`) | [lib/server-router.ts](lib/server-router.ts), [lib/evaluator.ts](lib/evaluator.ts), [app/api/evaluate/route.ts](app/api/evaluate/route.ts) |
| **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b-conversations`) | [app/api/chat/route.ts](app/api/chat/route.ts), [app/api/quiz/route.ts](app/api/quiz/route.ts) |
| **Bulbul** | `POST /text-to-speech/stream` (`bulbul:v4-pro`) | [app/api/tts/route.ts](app/api/tts/route.ts), [lib/audio-queue.ts](lib/audio-queue.ts) |
| **Saaras** | `POST /speech-to-text` (`saaras:v4`) | [app/api/stt/route.ts](app/api/stt/route.ts), [components/OmniComposer.tsx](components/OmniComposer.tsx) |
| **Mayura** | `POST /translate` (`mayura:v1`) | [app/api/translate/route.ts](app/api/translate/route.ts), [components/WhatIReadPanel.tsx](components/WhatIReadPanel.tsx) |

---

## Local Setup

```bash
npm install
cp .env.example .env.local
# Fill in SARVAM_API_KEY in .env.local
npm run dev
```

Open `http://localhost:3000`.

### Rate Limits & Global Daily Cap

Per-IP hourly defaults (durable via Upstash Redis REST when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, in-memory fallback otherwise):

- Chat: `15/hr` · TTS: `30/hr` · Uploads: `15/hr` · Voice input: `25/hr` · Translate: `25/hr` · Quiz: `20/hr` · Eval: `20/hr` · Route: `20/hr`
- Global daily cap: `DAILY_SARVAM_CALL_CAP` (default `400` outbound Sarvam calls per IST day). Pre-cached samples continue working with `0` API calls when the cap is reached.

Vercel client IP resolution reads `cf-connecting-ip`, then (when `VERCEL` is set) `x-vercel-forwarded-for`, `x-real-ip`, and the first `x-forwarded-for` address.

---

## Verification

```bash
npm run typecheck
npm test
npm run build
```

## License

[MIT](./LICENSE)
