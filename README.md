# Omni Guide

Point at any plaque, sign, or book page. Hear it explained your way across 3 personas and 7 Indian languages without losing context.

## 60-Second Demo GIF

![Omni Guide 60-second demo](./public/demo-placeholder.gif)
*(Placeholder: replace with a 60-second GIF showing upload, Telugu/Hindi switch, Compare all 3, and Book Page quiz.)*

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

## Architecture

```mermaid
flowchart LR
  U[Browser / Mobile PWA] -->|Image / PDF <4MB| I[/api/ingest/]
  U -->|Mic Audio| S[/api/stt/]
  U -->|Question| C[/api/chat/]
  U -->|OCR Text Toggle| TR[/api/translate/]
  U -->|Book Page Quiz| Q[/api/quiz/]

  I --> DOC[Sarvam Document AI]
  DOC --> VC[Untrusted OCR Fence + Cache]
  S --> SA[Saaras saaras:v4]
  TR --> MA[Mayura mayura:v1]
  C --> RT[Priority Router + Optional Prism]
  RT --> LLM[Sarvam 105B SSE]
  Q --> LLM
  LLM -->|Ordered Chunks| TTS[/api/tts -> Bulbul bulbul:v4-pro/]
  LLM -.->|Async Non-Blocking| EV[/api/evaluate -> Prism/]
```

---

## Local Setup

```bash
npm install
cp .env.example .env.local
# Fill in SARVAM_API_KEY in .env.local
npm run dev
```

Open `http://localhost:3000`.

### Environment Variables

See [.env.example](.env.example):

- `SARVAM_API_KEY` (required, server-only)
- `SARVAM_BASE_URL` (default `https://api.sarvam.ai`)
- `NEXT_PUBLIC_SITE_URL` (canonical URL for metadata, OG images, and Origin checks)
- `RATE_LIMIT_CHAT_PER_HOUR`, `RATE_LIMIT_TTS_PER_HOUR`, `RATE_LIMIT_INGEST_PER_HOUR`, `RATE_LIMIT_EVAL_PER_HOUR`, `RATE_LIMIT_ROUTE_PER_HOUR`, `RATE_LIMIT_STT_PER_HOUR`, `RATE_LIMIT_TRANSLATE_PER_HOUR`, `RATE_LIMIT_QUIZ_PER_HOUR`
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (optional; defaults to in-memory sessions)
- `VISION_TIMEOUT_MS`, `PRISM_CONFIDENCE_THRESHOLD`, `PERSONA_SWITCH_COOLDOWN_TURNS`, `PRISM_EVAL_ENABLED`
- `DEMO_PASSCODE` (optional passcode gate for public testing links)
- `TRUST_PROXY_HEADERS` (set `true` only behind a trusted proxy setting `X-Forwarded-For`)

### Pre-cache Sample Fixtures

Generates 63 static answers (`3 samples x 3 personas x 7 languages`) and 21 MP3 files into `public/cache/`:

```bash
npm run precache
```

---

## Deploy (Vercel)

1. Push the repository to GitHub and import it in Vercel.
2. Add `SARVAM_API_KEY` and `NEXT_PUBLIC_SITE_URL` in Project Settings → Environment Variables.
3. Optionally add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` so sessions persist across serverless invocations.
4. Deploy. All Sarvam API routes already export `runtime = "nodejs"` and `maxDuration = 60`.

---

## Rate Limits (Defaults per IP per Hour)

- Chat (`/api/chat`): `15`
- Voice synthesis (`/api/tts`): `30`
- Document uploads (`/api/ingest`): `15`
- Voice input (`/api/stt`): `25`
- Translations (`/api/translate`): `25`
- Recall quizzes (`/api/quiz`): `20`
- Evaluations (`/api/evaluate`): `20`
- Persona routing (`/api/route-persona`): `20`

Pre-cached sample default questions run with `0` API calls.

---

## Known Limits

- Document AI performs OCR/text parsing, not visual captioning of unlabeled sculptures or artwork.
- Tamil, Telugu, Kannada, and Malayalam currently reuse Hindi/English speakers on Bulbul (`bulbul:v4-pro`); accent naturalness varies.
- Without Upstash Redis env vars, sessions live in bounded server memory (`30 min` TTL) and reset on restart.
- Reading Trail is stored in browser `localStorage` only (no login or database).
- Prism evaluation checks persona, tone, instruction adherence, and safety signals only; it does not prove factual accuracy.
- `npm run lint` prompts interactively because ESLint is not pre-configured in this repo.

---

## Verification

```bash
npm run typecheck
npm test
npm run build
```
