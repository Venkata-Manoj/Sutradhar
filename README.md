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

## New Updates

- **Chat history and Easy grounding:** Stopped prefixing old assistant turns with internal persona/language labels and stripped any leading bracketed prefix on stream. Tightened Easy reading level rules so it keeps who did what exact and never invents a "For example" sentence.
- **Local-day streak, due dates, and review labels:** Switched streak, trail, and Leitner due dates from UTC to local calendar days (so a card missed at 9 PM is due when the next local day begins). Reading Trail now says "N due now" or "N in deck, next due tomorrow" instead of a misleading "N to review", and shows Export deck whenever the deck or My words has items.
- **Word help fixes and dark-mode contrast:** Verified word-help examples strictly against the real page text, loaded page text server-side to prevent shared cache poisoning, checked cache before applying the rate limit (default 40/hr), added a playing state on the speaker button, flipped the popover above when space below is tight, and raised dark-mode contrast across sub-labels and pills.

- **Hidden task prompts & OCR retry:** Quick buttons like "Chapter summary" and "Explain page N" now show clean labels in the chat and keep instructions server-side. Scanned PDF pages retry once automatically on network errors and keep working pages if one fails, with a "Retry page" button. File inputs reset after every pick so re-picking the same PDF reopens the picker, and the PDF grid marks loading state with `aria-busy`.
- **Review deck:** Wrong quiz answers go straight into a local spaced-repetition deck in `localStorage` with zero extra API calls. Cards move across boxes (1 day, 3 days, 7 days, 14 days, then graduate) and reset to box 1 when missed. Adds a "Review (N due)" chip in the header, counts reviews toward the day streak, shows "N to review" on Reading Trail entries, and adds JSON export and import buttons.
- **Reading level:** Added Easy (age 8 to 10), Standard, and Deep (college) in Book Page mode. Chat explanations and recall quizzes follow the selected level, with "Explain simpler" and "Go deeper" buttons under each answer. Reading Trail entries show the level.
- **Word help & My words:** Select up to 4 words in an answer or in "What I read" (works with mobile long-press) to see a one-line meaning in the current language, a page example, and a Bulbul speaker button. Lookups run one short Sarvam 105B call and cache by word, language, and source hash in Upstash and memory. Save words to "My words" in the Reading Trail and turn any word into a review card.

### Dec 26, 2026

- **Hands-free Talk mode:** Tap the 64px Talk button to speak out loud in any supported language. Web Audio RMS stops on 1.5s of silence (30s max), Saaras (`saaras:v4`) transcribes and detects the language, Sarvam 105B answers from the active source, and Bulbul (`bulbul:v4-pro`) reads it back. Includes Pause/Resume, Auto-send (resets off when voice mode ends), barge-in, Stop, and Conversation mode with Wake Lock.
- **PDF chapters:** Lazy-loads `pdfjs-dist` with a same-origin worker when a PDF is picked. Pick up to 10 pages (40,000 char cap). Pages with real text extract free in the browser, while scanned pages go one JPEG at a time to Document AI. Saves the chapter as one `[p.N]` source with Chapter summary, Explain page N, a 5-question chapter quiz, and jump-to-page highlighting.
- **Session, cache, and silence fixes:** Fixed the stale session ID bug on first upload turn, kept book-page answers grounded in the page text, unified the global OCR cache key, and kept the New chat button visible on cold load. Added client and server guards against silence hallucinations, made quiz checking purely local, restored chapter controls on reload, kept chapter filenames in the Reading Trail, and added range input plus Select all/Clear in the PDF picker.

### Dec 25, 2026

- **Quiz, drag and drop, theme, and motion:** Moved the recall quiz inline with Fisher-Yates shuffled options and same-type distractors. Added full-page drag and drop plus clipboard paste, a Light/Dark/System theme switcher with no white flash on load, and CSS motion (scan line, weaving thread, shimmer, quiz feedback) respecting `prefers-reduced-motion`.
- **Reliability, languages, and sharing:** Fixed the quiz source bug, Vercel IP lookup, Upstash fixed-window rate limits, and the global daily Sarvam cap (`DAILY_SARVAM_CALL_CAP`). Added `camera`/`microphone` permissions, `robots.txt`, `sitemap.xml`, custom 404, MIT `LICENSE`, desktop camera modal, staged progress bar, Share/WhatsApp/MP3 download, exhibit deep links with QR codes, and 12 supported languages (36 voice and language combinations).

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
