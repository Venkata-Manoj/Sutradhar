# Sutradhar (सूत्रधार)

*Sutradhar: the narrator in Sanskrit theatre who holds the threads of the story.*

**Sarvam AI Year-End Hackathon · Track: Read More Books**

Live demo: [https://sutradhar-alpha.vercel.app](https://sutradhar-alpha.vercel.app)

## Screenshots & Demo Video



https://github.com/user-attachments/assets/7a7ed47d-bfee-4d50-85a8-20fadfa2eff2



![Dark theme](public/dark.png)

---

## What It Does

Snap a book page, upload a PDF chapter, or paste notes and hear it explained by **Acharya · आचार्य** (the scholar), **Mitra · मित्र** (the friend) or **Kathakaar · कथाकार** (the storyteller) across **13 language modes** (`39` voice × language combinations) without losing context. Plaques and signs work too.

**Try it in 60 seconds:**
1. Pick **Idgah** from the bookshelf to load the sample instantly (0 API calls).
2. Listen with read-along highlighting or tap **Retell in Hindi / Telugu**.
3. Open **Page Talk** to hear Acharya and Mitra discuss the passage line by line.
4. Tap **Quiz me**, check answers, and open the **Reading receipt** and **For family** card.

For judges: add **`?dev=1`** to the URL to show advanced routing controls, OCR codes, model names, and the Developer/Trace panel (hidden by default for students).

| Display Name | Devanagari | Subtitle | Internal ID | Sarvam Ramp |
| --- | --- | --- | --- | --- |
| **Acharya** | आचार्य | The scholar | `expert_guide` | Indigo (`#4250d5`) |
| **Mitra** | मित्र | The friend | `simple_explainer` | Green (`#496d21`) |
| **Kathakaar** | कथाकार | The storyteller | `storyteller` | Orange (`#a5460f` / `#e96c2f`) |

---

## New Updates

- **Student-first UX overhaul (first screen = tool, 5 persistent tabs, plain words, dev mode toggle, Help sheet):** Rebuilt the landing hero with 3 immediate choices (Try a story cards, Use my page, and 60-second tour), moved the live guide directly under the hero, moved marketing sections lower down, and fixed the hero `"Try Idgah"` button to load and scroll straight to the answer. Added a 4-step student stepper (`1 Pick a page` to `4 Save and share`), a `"What next?"` card (`Listen`, `Ask a question`, `Quiz me`), and 5 persistent tabs (`Read`, `Ask`, `Practice`, `My shelf`, `Share` — top tabs on desktop, bottom bar on mobile, keeping state intact with notification dots). Replaced technical labels with plain words (`Teacher (detailed)`, `Friend (simple)`, `Storyteller`, `Instant, saved copy`, `Explain it in your words`, `Practice reading aloud`, `Your score card`, `Send when I stop talking`, `Compare the 3 styles`) and collapsed the 13 language chips into one remembered dropdown with native names. Hid advanced routing controls, OCR codes, model names, and the Developer/Trace Panel behind **Settings > Show how it works (for developers)** or **`?dev=1`**. Deduplicated samples behind one `"Change page"` button, unified speaking labels to `"Talk"`, folded earlier-source answers into a collapsed `"Earlier: <title>"` row on source switch, wired `"For family"` directly to the Share/Family card, displayed **Challenge a friend** right under the quiz score, upgraded `public/sw.js` to `sutradhar-v2` with network-first navigation fallbacks (never returning empty responses), added a `?` Help sheet plus 3 dismissible first-visit tips, and synced the 60-second tour to jump smoothly across the new tabs (still 0 credits).
- **Security and reliability fixes (voice cloning, Reading Buddy, Challenge links, shelf search, tour cache, and 390 px):** Signed `/api/family-card` text with an HKDF-derived HMAC-SHA256 token (30-min expiry, derived from `SARVAM_API_KEY` with label `sutradhar-card-v1`) and enforced verification in `/api/voice-clone` so tampered or expired text returns `403`. Added Reading Buddy upstream failure diagnostics (`auth`, `not_found`, `no_version`, `rate_limited`, `upstream`) without logging keys or signed URLs, refunded daily counters on failure, enforced `sec-fetch-site: same-origin` (or `none`) on the proxy GET route, showed the End button immediately on call start, and noted the 180 s dashboard Max call duration cap in `docs/reading-buddy-agent.md`. Fixed the `CompressionStream`/`DecompressionStream` backpressure deadlock in `lib/challenge.ts`, added `try/catch` error UI and a read-only URL box with Copy and WhatsApp in `ReadingReceiptCard.tsx`, and fixed `Search my shelf` to preserve cosine-similarity rank order across List and My shelf views (with `Best match` / `Related` labels, threshold hiding, and `v2` 1,000-char page embeddings). Prefetched static `/cache/page-talk.json` on tour start and checked static cache first in `handleStartPageTalk()` so cached sample Page Talk scripts open instantly with 0 credits. Hardened 390 px mobile wrapping and overflow guards on Reading Buddy and the voice-clone recorder.
- **Dictate silence guard, Reading Buddy, family voice cloning, Challenge a friend, Word bank game, and offline samples:** Added WAV RMS/duration and tiny WebM/OGG silence guards to `/api/dictate` (shared with `/api/stt`) so silent clips return `{ noSpeech: true }` with no Sarvam call and Teach it back shows `"Didn't catch that. Try again."`. Added **Reading Buddy** live voice quiz calls (`@sarvam/voice-agents-sdk/browser`) through an allow-listed signed-URL proxy (`/api/voice-agent/[...path]`), hidden when env vars are missing, capped at 2/IP/day and `VOICE_AGENT_DAILY_CAP` (default `25`), with 3:00 countdown, live transcript, mute/end, and Reading Trail summary (no audio stored). Added consent-gated, memory-only **Read it in a family voice** (`POST /voices/clone`, Content Studio voice library, 8–15 s mono 16 kHz WAV, 3/IP/day, delete button, auto-clear on close). Added zero-server **Challenge a friend** links (`/c#<data>`, `CompressionStream` + base64url + `zod`, 2,000-char cap dropping page lines if needed, side-by-side scores, Web Share/copy/WhatsApp). Added the offline **Word bank game** (0 credits, 5 Idgah starter words when under 4 saved, review-box sync, CSS-only confetti). Upgraded `public/sw.js` (`sutradhar-v1`) to precache the app shell and 3 book samples (JSON, Page Talk, 9 MP3s) with stale-while-revalidate for static pages, an `"Offline, samples still work"` pill, offline disabling of live actions, and zero-credit offline quiz fallback for Idgah. Extended the 60 second judge tour with Challenge a friend and Word bank game (0 credits; skips live Voice Agents and voice cloning).
- **Retell button, Page Talk, Page says, and Family card:** Added `Retell in <Language>` on the last answer (cached samples cost 0 credits; live sources use 1 call without re-running OCR), renamed the transliteration toggle to `<Source> sounds in <Target> letters` (off by default), merged the duplicate translation checkbox into **Bridge**, replaced the static test count with a build-time count from `tests/orchestration.test.mjs`, and added `app/global-error.tsx`. Built **Page Talk** (`/api/page-talk`) with Acharya and Mitra discussing the page in 6 to 8 turns with validated `lineRef`s, dual-voice Bulbul read-along, 9 precached book scripts (`en`/`hi`/`te`), and a closing `Quiz` turn. Added the **`Page says`** badge (`/api/page-says`) with server-side normalized substring verification (dropping fake quotes and hiding unrelated quotes on off-page answers) plus localized UI strings and off-page prefixes for all 13 modes. Added the stateless **For family** card (`/api/family-card`) with a separate family language (default Hindi), page-specific dinner question, parent POV in Kid mode, accessible text under the PNG, 30s Bulbul audio, and PNG+MP3 Web Share with WhatsApp fallback. Fixed 4s auto-hiding toasts above the Install app pill, duplicate sample click scrolling, and `page-says` session hash validation.

### Dec 27, 2026

- **Reading-first metadata, default Book mode, and stricter POST checks:** Updated `<title>`, OpenGraph/Twitter tags, `manifest.webmanifest`, OG image card, Hero demo (`The Lion & the Rabbit`), and the "How Sutradhar works" Read step to lead with reading. Switched the default mode for first-time visitors to Book Page (preserving saved preferences). Added exact name-spelling rules for precached samples and regenerated Hindi/Telugu answers so Panchatantra keeps `భసురక` / `भसुरक` and Idgah keeps `हामिद` consistently. Hardened POST routes to require a matching `Origin` header (`Sec-Fetch-Site` alone is rejected) and added `DEMO_PASSCODE`, `PASSCODE_HMAC_SECRET`, `PER_IP_DAILY_SARVAM_CALL_CAP`, `GLOBAL_CAP_RESERVED_PCT`, `TRUST_CF_HEADER`, `OCR_CACHE_TTL_SEC`, and `RATE_LIMIT_WORD_PER_HOUR` to `.env.example`.
- **Read-along highlighting and "Read the page aloud":** Highlights the spoken sentence in answers and in "What I read" as Bulbul plays, with a soft word highlight timed proportionally by character count (since Bulbul does not return word timestamps). Tapping any sentence plays from there; Prev, Repeat sentence, and Next controls sit in the audio dock. Respects Voice speed, Data saver (turns off read-along audio with a hint), and `prefers-reduced-motion` (sentence highlight only). Added a "Read the page aloud" button that reads the original page text in its own language.
- **Read-aloud coach ("Read it yourself"):** Pick a whole page (up to `120` words) or a sentence range in Book Page mode, read aloud, and Saaras (`saaras:v4`, `mode="verbatim"`) transcribes in the page's language with no translation. Aligns the transcript locally with Unicode-aware token Levenshtein diff (handling English, Hindi, and Telugu), shows accuracy percent, WPM, skipped words in amber, misread words underlined, and gentle encouragement (softer in Kid mode). Tapping a marked word plays it slowly with Bulbul (`pace: 0.75`) and offers "Save word" into My words. Saves the last 5 tries per source with a mini chart in the Reading Trail and counts toward the streak.
- **Bridge mode and transliteration:** Added a "Bridge" toggle inside "What I read" (hidden when the page language matches the output language) showing each original sentence with its output-language translation underneath, batched within Mayura's 1,000-character limit and cached per sentence hash and language. Plays each original and translated sentence back to back using read-along highlighting. Added an optional "English sounds in Telugu letters" toggle via `/api/transliterate` (`POST /transliterate`) shown only for supported English-to-Indic and Indic-to-English pairs.
- **Security hardening and abuse guards:** Changed Vercel client IP lookup to trust only `x-vercel-forwarded-for` (then `x-real-ip`), and ignore `cf-connecting-ip` unless `TRUST_CF_HEADER=true` is set for local tunnels. Every POST route now requires a matching `Origin` header (`Sec-Fetch-Site` alone is rejected) and returns `403` otherwise. Added a per-IP daily cap (`PER_IP_DAILY_SARVAM_CALL_CAP`, default `60`) on top of the global cap, plus a reserved `20%` slice (`GLOBAL_CAP_RESERVED_PCT`) usable only with a valid demo passcode cookie stored as an HMAC token via `/api/unlock`. Verified `savedPageText` against `activeSourceHash` with SHA-256 in `/api/quiz`, capped `/api/translate` at `1,000` characters, counted `/api/word-help` client fallbacks against the per-IP daily cap, and returned friendly client messages while logging raw errors only with a `correlationId`. Kept `lib/quiz-source.ts` browser-safe by injecting the server-side SHA-256 verifier from `/api/quiz`.
- **Bookshelf, precached book samples, and landing reframe:** Reframed the landing hero for the Read More Books track ("Read any page in your language. Then actually remember it.") and added a 3-step reading loop with the Roediger and Karpicke (2006) line plus 4 retention-loop preview cards (Reading receipt, Teach it back, Review deck, Local streak). Added simple SVG and CSS book cards with 3 public-domain Indian Book Page passages (`Gitanjali 35`, `The Lion and the Rabbit`, and `Idgah`, shortened with a subtitle), moved plaques into a smaller "Also works on plaques and signs" row, and added a "My shelf" view in the Reading Trail with an average score. Added `--only` and `--langs` flags to `scripts/precache-samples.ts` and precached all 3 book samples across `en-IN`, `hi-IN`, and `te-IN` (`27` answers and `9` Bulbul MP3s, zero API calls). Fixed the stale `sampleId` race on sample click and cleared stale errors/alerts when switching sources.
- **Reading receipt and Retry what I missed:** After checking quiz answers, shows a receipt card with Got it, Missed, and Mixed up groups (flagging wrong answers that match another real line on the page). Every quote is verified against the real page text and includes a cached "Translate this line" toggle (hidden when the line and output language are both English, with translations shown below the original). Added a "3 things to remember" card via `/api/remember` (one Sarvam 105B call, cached by source hash, language, and level) with a Bulbul Listen button, and saved receipts into the Reading Trail. Added a "Retry what I missed" button that runs a 2-question quiz grounded in server-validated `focusLines` and moves right answers up a Leitner box.
- **Teach it back:** Added a "Teach it back" flow in Book Page mode via voice (existing Talk pipeline, up to 90s) or typing so it works without a mic. Prompts adapt by guide and reading level. One Sarvam 105B call (`/api/teach-back`) scores recall, accuracy, and clarity out of 10, quotes a verified `gotLine` and `missedLine`, gives a short tip, reads feedback with Bulbul, runs Prism eval asynchronously, adds the missed line to the review deck, and saves `"Taught back X/10"` in the Reading Trail (counting toward the streak). Blocks empty, too-short, or off-topic responses without wasting a grading call, clears `gotLine` when `recall < 3`, and adds a "Try again" button that keeps your previous draft.
- **Share card PNG:** Added a browser-drawn `1080×1350` PNG share card in both light and dark themes showing the title, score, 3 things to remember, language, Sutradhar mark, and a QR code to the live site. Supports Web Share API with file fallback to PNG download and Copy as text. Added wrapping, auto-shrinking bullet font sizes, and layout bounds so long Telugu bullets and quotes never clip or overlap the QR box.
- **Paste text source:** Added a "Paste text" modal (`40` to `20,000` characters with an optional title) for notes, Kindle highlights, or excerpts. Skips OCR, hashes with SHA-256 like uploads, strips untrusted tags, and supports explanations, quizzes, word help, receipts, and teach back. Removed the image-only `"material, pigment, or century"` disclaimer for pasted text, PDF text, and book samples.
- **Settings sheet, Tenglish, and Sarvam flow strip:** Added a gear button Settings sheet saved in `localStorage` with Auto-play voice, Quiz length (`3` or `5`), Data saver (text-only, heavier image compression), Easy reading font (self-hosted `Atkinson Hyperlegible`), Show citations, Kid mode (locks Easy level and restores your prior level when turned off), Tenglish code-mix (`te-IN` base, now `13` language modes / `39` combos), and Bulbul voice speed (`pace` clamped to `0.6–1.5`). Added a "Show Sarvam flow" toggle (off by default) showing every real per-turn call (`Document AI`, `Prism`, `105B`, `Bulbul`, `Saaras`, `Translate`) and latency from the trace, and saved `ttsFirstAudioMs` onto message stats.
- **Phase R0 leftovers and OCR fixes:** Gave the global OCR cache its own 7-day TTL (`OCR_CACHE_TTL_SEC`) separate from the 30-minute session TTL, switched word-help examples to verbatim page sentences picked locally, made the word-help popover avoid covering left-rail controls, persisted `readingLevel` on each turn across reloads, deduped the OCR language dropdown by `ttsLanguageCode`, and fixed the first-click Export deck toast.

- **Chat history and Easy grounding:** Stopped prefixing old assistant turns with internal persona/language labels and stripped any leading bracketed prefix on stream. Tightened Easy reading level rules so it keeps who did what exact and never invents a "For example" sentence.
- **Local-day streak, due dates, and review labels:** Switched streak, trail, and Leitner due dates from UTC to local calendar days (so a card missed at 9 PM is due when the next local day begins). Reading Trail now says "N due now" or "N in deck, next due tomorrow" instead of a misleading "N to review", and shows Export deck whenever the deck or My words has items.
- **Word help fixes and dark-mode contrast:** Verified word-help examples strictly against the real page text, loaded page text server-side to prevent shared cache poisoning, checked cache before applying the rate limit (default 40/hr), added a playing state on the speaker button, flipped the popover above when space below is tight, and raised dark-mode contrast across sub-labels and pills.

- **Hidden task prompts & OCR retry:** Quick buttons like "Chapter summary" and "Explain page N" now show clean labels in the chat and keep instructions server-side. Scanned PDF pages retry once automatically on network errors and keep working pages if one fails, with a "Retry page" button. File inputs reset after every pick so re-picking the same PDF reopens the picker, and the PDF grid marks loading state with `aria-busy`.
- **Review deck:** Wrong quiz answers go straight into a local spaced-repetition deck in `localStorage` with zero extra API calls. Cards move across boxes (1 day, 3 days, 7 days, 14 days, then graduate) and reset to box 1 when missed. Adds a "Review (N due)" chip in the header, counts reviews toward the day streak, shows "N to review" on Reading Trail entries, and adds JSON export and import buttons.
- **Reading level:** Added Easy (age 8 to 10), Standard, and Deep (college) in Book Page mode. Chat explanations and recall quizzes follow the selected level, with "Explain simpler" and "Go deeper" buttons under each answer. Reading Trail entries show the level.
- **Word help & My words:** Select up to 4 words in an answer or in "What I read" (works with mobile long-press) to see a one-line meaning in the current language, a page example, and a Bulbul speaker button. Lookups run one short Sarvam 105B call and cache by word, language, and source hash in Upstash and memory. Save words to "My words" in the Reading Trail and turn any word into a review card.

### Dec 26, 2026

- **Hands-free Talk mode:** Added a 64px touch-friendly Talk button next to the composer so you can speak out loud in any supported language and hear the reply back with no typing. Web Audio RMS stops recording automatically after about 1.5s of silence (30s hard cap), Saaras (`saaras:v4`) transcribes and detects the language, Sarvam 105B answers from the active source, and Bulbul (`bulbul:v4-pro`) plays the reply back in the detected language (unless language lock is on).
- **Talk controls and safety:** Added clear visual states (Listening with pulsing ring and live level meter, Transcribing, Thinking, Speaking with waveform), Stop to cancel at any stage, barge-in when tapping Talk while audio plays, Conversation mode (off by default, auto-exits after 2 silent turns, uses Wake Lock on mobile), Pause/Resume buttons, and an Auto-send checkbox that resets off whenever voice mode ends. Errors like mic denied, no speech heard, and STT failure show plain messages with retry.
- **PDF chapters in Book Page mode:** Lazy-loads `pdfjs-dist` with a same-origin worker only when a PDF is picked, renders page thumbnails with page-1-first ordering, and lets you select a range (up to 10 pages, 40,000 characters total) with a Select all/Clear toggle and a range input like `1-8`. Pages with a real text layer extract free in the browser; scanned pages upload one JPEG at a time to Document AI to stay under Vercel's 4.5 MB body limit.
- **Chapter reading and quizzes:** Combines all selected pages into one `[p.N]` source cached by content hash, with per-page progress ("Reading page 3 of 8"). Adds "Chapter summary" (5 bullets max), "Explain page N", and a 5-question chapter quiz where each question shows its page number and tapping a source line jumps to that page in "What I read". Saves the chapter as one entry in the Reading Trail with page range and quiz score.
- **Session sync and book grounding fixes:** Fixed the stale `sessionId` race on the first upload turn by backing state with `sessionIdRef`, clearing reset IDs to `null` so the server mints valid IDs, and adding `sessionFound` to chat meta. Unified the global OCR cache key across Upstash so `/api/chat` and `/api/quiz` recover pages by `activeSourceHash` even after a session miss, returned `409` instead of calling Sarvam when a book page is missing, stripped leaked `<untrusted_...>` tags on stream, persisted `guideMode` across reloads, and made the "New chat" button always visible on cold load.
- **Silence hallucination and live-test fixes:** Tracked `heardSpeech` across every stop path (manual stop, pause/resume, 30s cap) so silence under 400ms never uploads. Added server-side WAV RMS and short-clip checks plus `lowConfidence: true` flagging in `/api/stt` so a low-confidence 1–2 word clip in another language never switches output language or auto-sends. Made quiz checking 100% local and instant with no API call, persisted chapter controls across reloads, fixed Reading Trail titles to skip `[p.N]` markers, added a close button on the mic-denied alert, and fixed the chapter loaded banner style.

### Dec 25, 2026

- **Core architecture and credits protection:** Built the versioned 3-persona engine, controlled router priority (override, lock, explicit request, rules, Prism), untrusted OCR guard, and sequential Bulbul audio queue. Added per-IP hourly rate limits, client-side image compression (max 2000px long edge, under 4 MB), optional Upstash Redis session storage with automatic in-memory fallback, `.env.example`, and `scripts/precache-samples.ts` to serve sample fixtures with zero API calls.
- **More Sarvam products and trace panel:** Added Saaras speech-to-text mic input (`/api/stt`) with recording state and cancel, Mayura translation toggle (`/api/translate`) inside "What I read", explicit Bulbul naming, and a developer trace panel naming all 6 products (`Document AI`, `Prism`, `Sarvam 105B`, `Bulbul`, `Saaras`, `Mayura`) with measured timings.
- **Hero, compare view, mobile, and PWA:** Added an autoplaying muted sample demo in the hero, "Reads it once. Explains it 21 ways." stat, collapsed "How it's built" accordion, friendly voice display names, an "Advanced" disclosure for locks/auto-route, "Compare all 3" side-by-side view, sentence-to-OCR source highlighting, skeletons, camera capture (`capture="environment"`), sticky mobile mini audio player, FAQ accordion, dynamic OG/Twitter images with Indic fonts, manifest, PWA icons, and service worker (no offline API caching).
- **Book Page mode and Sutradhar rebrand:** Added the Plaque/Sign vs Book Page mode switch, 3-question recall quiz, and `localStorage` Reading Trail with day streak counter. Rebranded to **Sutradhar (सूत्रधार)** with **Acharya**, **Mitra**, and **Kathakaar** display names, Indian-script greetings, subtle kolam/sutra motifs, and the live Sarvam AI color token system (`--color-sf`, `sr-indigo`, `sr-green`, `sr-orange`).
- **QA fixes, security, and sharing:** Isolated `/api/quiz` strictly to the active source (never falling back to an older upload), added durable Upstash fixed-window rate limits, the IST daily Sarvam cap (`DAILY_SARVAM_CALL_CAP`), Vercel IP resolution, `camera`/`microphone` `Permissions-Policy`, `robots.txt`, `sitemap.xml`, custom 404, desktop `getUserMedia` camera modal, staged upload progress (`Uploading -> Reading text -> Thinking -> Preparing voice`), per-source dividers, fixed audio status text, Web Share / WhatsApp / MP3 download, exhibit QR deep links (`/?sample=...&persona=...&lang=...`), 5 extra Indic languages (Bengali, Marathi, Gujarati, Odia, Punjabi), MIT `LICENSE`, and `@vercel/analytics`.
- **Inline quiz, drag and drop, theme switcher, and motion:** Moved `BookQuizCard` inline directly below the quiz button with fresh state per run, Fisher-Yates shuffled options, same-type distractors, green/red per-option feedback, quoted source lines, retry-on-error, and `await`ed session persistence on ingest. Added full-page drag-and-drop overlay with file validation shake and clipboard paste (`Ctrl+V`). Added a Light/Dark/System theme switcher with a flash-free head script and dynamic `theme-color`. Added pure CSS motion (upload flight, scan line, weaving sutra thread, shimmer skeletons, quiz glow/shake, score count-up) respecting `prefers-reduced-motion`.

---

## Sarvam AI Products Used

| Product | Model / Endpoint | What It Does | Where in Code |
| --- | --- | --- | --- |
| **Document AI** | `POST /doc-ai/v1/job/parse` | OCR for scanned pages, PDFs, and plaques (cached 7 days by SHA-256) | [lib/sarvam-client.ts](lib/sarvam-client.ts), [app/api/ingest/route.ts](app/api/ingest/route.ts), [lib/visual-context.ts](lib/visual-context.ts) |
| **Prism** | `POST /v2/systemone` (`sarvam-prism`) | Intent routing (with cooldown/thresholds) and async post-turn evaluation | [lib/server-router.ts](lib/server-router.ts), [lib/evaluator.ts](lib/evaluator.ts), [app/api/evaluate/route.ts](app/api/evaluate/route.ts) |
| **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b-conversations`) | Grounded answers, quizzes, 3 things to remember, Teach it back grading, Page Talk, Page says claim check, word help, and Family card | [app/api/chat/route.ts](app/api/chat/route.ts), [app/api/quiz/route.ts](app/api/quiz/route.ts), [app/api/remember/route.ts](app/api/remember/route.ts), [app/api/teach-back/route.ts](app/api/teach-back/route.ts), [app/api/word-help/route.ts](app/api/word-help/route.ts), [app/api/page-talk/route.ts](app/api/page-talk/route.ts), [app/api/page-says/route.ts](app/api/page-says/route.ts), [app/api/family-card/route.ts](app/api/family-card/route.ts) |
| **Bulbul** | `POST /text-to-speech/stream` (`bulbul:v4-pro`) | Ordered Indic speech, dual-voice Page Talk, slow word coaching, and 30s family audio | [app/api/tts/route.ts](app/api/tts/route.ts), [lib/audio-queue.ts](lib/audio-queue.ts) |
| **Saaras** | `POST /speech-to-text` (`saaras:v4`) | Hands-free Talk mode STT and verbatim Read-aloud coach transcription | [app/api/stt/route.ts](app/api/stt/route.ts), [components/ReadAloudCoachCard.tsx](components/ReadAloudCoachCard.tsx) |
| **Mayura** | `POST /translate` (`mayura:v1`) | Batched Bridge translation and cached "Translate this line" quotes | [app/api/translate/route.ts](app/api/translate/route.ts), [components/WhatIReadPanel.tsx](components/WhatIReadPanel.tsx), [components/ReadingReceiptCard.tsx](components/ReadingReceiptCard.tsx) |
| **Transliterate API** | `POST /transliterate` | English-to-Indic and Indic-to-English phonetic script hints in Bridge mode | [app/api/transliterate/route.ts](app/api/transliterate/route.ts), [lib/bridge.ts](lib/bridge.ts) |
| **Voice Agents (Web SDK)** | `@sarvam/voice-agents-sdk/browser` + signed-URL proxy | Optional 3-minute Reading Buddy live oral quiz call (hidden unless configured) | [app/api/voice-agent/[...path]/route.ts](app/api/voice-agent/%5B...path%5D/route.ts), [components/ReadingBuddyCard.tsx](components/ReadingBuddyCard.tsx), [lib/voice-agent.ts](lib/voice-agent.ts) |
| **Voice cloning (Content Studio voice library)** | `POST /voices/clone` | One-shot, consent-gated, memory-only family voice reading for the family card | [app/api/voice-clone/route.ts](app/api/voice-clone/route.ts), [lib/voice-clone.ts](lib/voice-clone.ts), [components/FamilyCardPanel.tsx](components/FamilyCardPanel.tsx) |

---

## Local Setup

```bash
npm install
cp .env.example .env.local
# Fill in SARVAM_API_KEY in .env.local
npm run dev
```

Open `http://localhost:3000`.

### Optional Reading Buddy (Sarvam Voice Agents)

See [docs/reading-buddy-agent.md](docs/reading-buddy-agent.md) for the dashboard prompt and variable list. Set these optional env vars to show the `"Talk to Reading Buddy"` button:

- `SARVAM_VA_ORG_ID`
- `SARVAM_VA_WORKSPACE_ID`
- `SARVAM_VA_APP_ID`
- `SARVAM_VA_API_KEY` (optional; falls back to `SARVAM_API_KEY`)
- `VOICE_AGENT_DAILY_CAP` (default `25`; per-IP cap is `2/day`)

### Rate Limits & Global Daily Cap

Per-IP hourly defaults (durable via Upstash Redis REST when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, in-memory fallback otherwise):

- Chat: `15/hr` · TTS: `30/hr` · Uploads: `15/hr` · Voice input: `25/hr` · Translate: `25/hr` · Quiz: `20/hr` · Word help: `40/hr` · Eval: `20/hr` · Route: `20/hr`
- Per-IP daily cap: `PER_IP_DAILY_SARVAM_CALL_CAP` (default `60` calls per IST day).
- Global daily cap: `DAILY_SARVAM_CALL_CAP` (default `400` outbound Sarvam calls per IST day), with `GLOBAL_CAP_RESERVED_PCT` (default `20`) reserved for requests carrying a valid demo passcode cookie. Pre-cached samples continue working with `0` API calls when the cap is reached.

Vercel client IP resolution reads `x-vercel-forwarded-for`, then `x-real-ip` when `VERCEL` is set, and ignores `cf-connecting-ip` unless `TRUST_CF_HEADER=true`. Every POST route requires a matching `Origin` header (`Sec-Fetch-Site` alone is rejected). To give judges the reserved `20%` daily quota slice, set `DEMO_PASSCODE` and `PASSCODE_HMAC_SECRET` in Vercel and share the passcode so they can enter it in the unlock prompt.

---

### Privacy

- Voice clips recorded for Read it in a family voice stay in memory only and are never stored on disk, Redis, or logs.
- Cloned audio is generated only for card text signed by the server (`POST /api/family-card` HMAC token, 30-min expiry). Free text is rejected with `403`.

## Verification

```bash
npm run typecheck
npm test
npm run build
```

## License

[MIT](./LICENSE)
