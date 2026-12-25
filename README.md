# Omni Guide: Adaptive Visual Guide on Sarvam AI

> **Core promise:** This is not three separate chatbots. It is one continuous interaction that adapts its explanation, voice, language, and accessible presentation without losing context or user control.

A focused, context-preserving multimodal web app built with **Next.js 15 App Router**, **React 19**, **TypeScript**, and **Tailwind CSS v4**. No extra databases, Redis, or WebSockets required.

---

## Setup & Run

```bash
npm install
cp .env.example .env.local
# Add your real SARVAM_API_KEY in .env.local
npm run dev
```

Open `http://localhost:3000`.

### Temporary Public Testing Share

Run the production build on port 3000 in one terminal and start the temporary HTTPS tunnel script in another:

```bash
npm run build
npm run start
# In a second terminal:
npm run tunnel
```

Note: Set `DEMO_PASSCODE` in `.env.local` before sharing a temporary URL so anonymous visitors cannot consume your `SARVAM_API_KEY` quota.

### Environment Variables (`.env.example`)

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `SARVAM_API_KEY` | Yes | Required | Server-only API key sent via `api-subscription-key` (never exposed to browser) |
| `SARVAM_BASE_URL` | No | `https://api.sarvam.ai` | Sarvam API base URL |
| `NEXT_PUBLIC_APP_URL` | No | `http://localhost:3000` | Public app URL |
| `VISION_TIMEOUT_MS` | No | `45000` | Max wait for Sarvam Vision Document AI parse/poll |
| `PRISM_CONFIDENCE_THRESHOLD` | No | `0.72` | Minimum top probability for automatic Prism persona switches |
| `PERSONA_SWITCH_COOLDOWN_TURNS` | No | `1` | Minimum assistant turns between automatic Prism switches |
| `PRISM_EVAL_ENABLED` | No | `true` | Toggle asynchronous post-turn Prism evaluation |

---

## Sarvam Services Used

| Service | Endpoint / Model | Role |
| --- | --- | --- |
| **Sarvam Vision** | `POST /doc-ai/v1/job/parse` (create/poll/results) | On-demand OCR/document parsing on new/changed uploads (SHA-256 cached per session) |
| **Sarvam Prism** | `POST /v2/systemone` (`sarvam-prism`) | Optional automatic routing (priority 4 only) and async non-blocking post-turn evaluation |
| **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b-conversations`) | One primary SSE streaming generation call per turn with full cross-persona context |
| **Sarvam's Latest TTS model** | `POST /text-to-speech/stream` | Sentence-chunked (`<= 480` chars) HTTP audio synthesis with FIFO concurrency lock |

---

## Versioned Persona Configuration (`config/personas.ts`, `lib/personas-meta.ts`)

All three personas are defined as versioned configuration (`v1.0.0`) with allowlisted design tokens (`accentColor`, `accentBg`, `accentBorder`, `accentText`, `fontScale`, `spacingDensity`, `contrastMode`), system instructions, constraints, few-shot examples, verified voice presets for Sarvam's Latest TTS model, and Prism evaluation rubrics. Models cannot inject arbitrary CSS, HTML, component code, or override the server's chosen persona or voice.

| Persona | ID | Voice (Sarvam's Latest TTS model) | Allowlisted Theme |
| --- | --- | --- | --- |
| **Expert Guide** | `expert_guide` | `ashok_hi_news` | Blue · normal scale · tight · high contrast |
| **Simple Explainer** | `simple_explainer` | `roopa_hi_companion` | Emerald · comfortable · relaxed · high contrast |
| **Storyteller** | `storyteller` | `dev_en_conversational` | Amber · comfortable · normal · standard contrast |

### Routing Priority (`lib/persona-router.ts`)

1. **Explicit user selection / persona lock** (`user_lock`)
2. **Explicit user style request** (`explicit_request`, e.g., *"explain more simply"*, *"like a story"*, Hindi/Tamil/Telugu cues)
3. **Deterministic session/task rule** (`session_rule`, new image defaults to Expert Guide; cooldown blocks rapid auto-flipping)
4. **Optional Sarvam Prism auto-routing** (`prism_auto`, only when enabled, off cooldown, and `topProbability >= threshold`)

---

## Verified Languages (`lib/languages.ts`)

Only configured languages live-verified on Sarvam's Latest TTS model (`HTTP 200`, `x-tts-warnings: none`) across all 3 persona speakers are exposed in the UI:

- `en-IN`: English
- `hinglish`: Hinglish (Devanagari Hindi + English nouns, `hi-IN` TTS)
- `hi-IN`: Hindi (हिन्दी)
- `ta-IN`: Tamil (தமிழ்)
- `te-IN`: Telugu (తెలుగు)
- `kn-IN`: Kannada (ಕನ್ನಡ)
- `ml-IN`: Malayalam (മലയാളം)

---

## Reliability, Security & Fallbacks

- **Server-side credentials only**: `SARVAM_API_KEY` stays strictly in Node.js route handlers (`lib/sarvam-client.ts` uses `server-only`).
- **Upload limits & dedup**: PNG, JPG, JPEG, WebP, and PDF up to 10 MB. Large images are resized/compressed client-side before upload; identical SHA-256 uploads hit the session cache instead of re-calling Vision.
- **Untrusted OCR fencing**: Extracted text is wrapped inside `<untrusted_image_data>` tags with delimiter-breakout sanitization, prompt-injection detection warnings, and explicit rules forbidding sensitive-attribute inference (religion, ethnicity, caste, personal identity).
- **Vision timeout/error fallback**: Returns structured fallback context (`visionStatus: "timeout" | "error"`) so the user can keep chatting instead of hitting a dead end.
- **Audio playback reliability**: `lib/audio-queue.ts` enforces sequence-numbered chunk playback, cancels obsolete audio immediately on interrupt/new request/persona switch, changes voice only at response boundaries, supports Play/Pause/Resume/Stop/Replay, and drops cleanly into text-only fallback on synthesis failure.
- **Async honest evaluation**: `/api/evaluate` runs outside the blocking response path and stores scores with `interactionId` and `personaConfigVersion`. If Prism is disabled or unavailable, it returns `source: "unavailable"` with no fabricated local score. Prism signals do not prove factual accuracy or eliminate hallucinations and never auto-modify prompts.
- **Bounded in-memory sessions**: `lib/session-store.ts` evicts stale sessions (30 min TTL, max 50 sessions, max 24 turns/session, max 5 cached images/session). State is ephemeral across server restarts.
- **Ethics & legal pages**: Dedicated routes at `/privacy`, `/terms`, and `/ai-ethics` linked from the footer.
- **Optional tunnel passcode**: Set `DEMO_PASSCODE` in `.env.local` to gate API endpoints with a browser unlock prompt (or `x-demo-passcode` header / `omni_passcode` cookie).

---

## Known Limitations

- **Sarvam Vision scope**: `doc-ai/v1/job/parse` is a Document AI / OCR parser, not a general visual scene-captioning VLM. Non-text visual features (materials, colors, unprinted iconography, exact century) are explicitly flagged as uncertain rather than guessed.
- **Ephemeral session memory**: Sessions live in an in-memory `Map` (no Redis/Postgres configured by default).
- **ESLint config**: `npm run lint` (`next lint`) currently prompts for interactive setup because ESLint is not pre-configured in this repo.
- **TTS streaming**: Uses HTTP streaming (`/text-to-speech/stream`) with a server-side FIFO lock per chunk to stay within account in-flight concurrency limits.

---

## 60–90 Second Demo Script

1. **(0:00–0:20)** Upload an exhibit/plaque image (or `tests/fixtures/non-fiction-1.jpeg`) and click **Ask guide**. Point out the image preview, single Vision call, and grounded **Expert Guide** response + voice playback.
2. **(0:20–0:45)** Without re-uploading, type: **`Explain the same thing more simply in Telugu.`** Show that visual context is reused (`cached`), the persona shifts to **Simple Explainer**, theme tokens subtly adjust without moving the layout, voice switches at the response boundary, and Telugu audio speaks cleanly.
3. **(0:45–1:05)** Toggle **Lock persona** on **Expert Guide** and submit **`Tell me like a story in Tamil.`** Show the active persona badge proving the lock blocked auto-switching while keeping Tamil language preference.
4. **(1:05–1:25)** Open the collapsible **Developer / Trace Panel** to show routing source/reason, config version `v1.0.0`, Vision status, measured TTFT/first-audio/total timings, and asynchronous **Prism** evaluation scores + honest disclaimer. Toggle **Text only** (or interrupt playback with **Stop**) to confirm complete text usability.

---

## Verification Commands

```bash
npm run typecheck          # tsc --noEmit
npm test                   # 15 built-in node:test unit tests
npm run build              # Production Next.js build
node scripts/verify-live.mjs  # End-to-end live Sarvam API scenario check (requires .env.local)
```
