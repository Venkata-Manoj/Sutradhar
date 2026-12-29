

# Sutradhar

Read any book page, PDF or photo in 13 Indian languages, then remember it.

Snap a page, upload a PDF or paste notes.
Sarvam Vision reads the text once.
Sutradhar explains it as a Teacher, Friend or Storyteller in your language.
Bulbul reads it aloud with sentence highlights.
Then you take a short quiz built only from that page. It never answers from outside the page.

Links:

- Live app: <https://sutradhar-alpha.vercel.app>
- Listen mode demo: <https://sutradhar-alpha.vercel.app/listen?s=sample_sample-premchand&lang=en-IN&lv=easy>
- Real user test video(s) (Drive): [Real User Test Videos](https://drive.google.com/drive/folders/19wM6DlWQi4EY9Fgkjq-bJk4t97QpRgM1?usp=sharing)
- Promo video: https://github.com/user-attachments/assets/bcece665-45b1-4490-978d-090b407ba042


![Dark theme](public/dark.png)

## Index

- [Try it in 60 seconds](#try-it-in-60-seconds)
- [What it does](#what-it-does)
- [Coming next: for blind and low-vision readers](#coming-next-for-blind-and-low-vision-readers)
- [Sarvam products used](#sarvam-products-used)
- [How it works](#how-it-works)
- [Testing and feedback](#testing-and-feedback)
- [Day by day build log](#day-by-day-build-log)
  - [Dec 29, 2026](#dec-29-2026)
  - [Dec 28, 2026](#dec-28-2026)
  - [Dec 27, 2026](#dec-27-2026)
  - [Dec 26, 2026](#dec-26-2026)
  - [Dec 25, 2026](#dec-25-2026)
- [Known limits](#known-limits)
- [Run it locally](#run-it-locally)
- [Privacy and security](#privacy-and-security)
- [Credits](#credits)

## Try it in 60 seconds

1. Click **Try Idgah** on the home screen. It opens a saved copy right away with 0 API calls.
2. **Read**: tap Play to hear it with sentence highlights, or check the original page beside the explanation.
3. **Ask**: type a question, use Ask by voice, or switch between Teacher, Friend and Storyteller without losing the page.
4. **Practise**: take the 3-question quiz, read your score card, and try any question you missed.

Add `?dev=1` to the URL (or turn on **Settings > Show how it works (for developers)**) to see routing, model names, and timings.

## What it does

- Reads book pages, PDF chapters (up to 10 pages, with page selection and text review before loading), photos, signs, and pasted notes.
- Explains the same page in 3 styles (**Acharya / Teacher**, **Mitra / Friend**, **Kathakaar / Storyteller**) across 13 language modes (39 voice and language pairs).
- Reads answers and original pages aloud with sentence highlights and Prev / Repeat / Next controls.
- Shows two languages side by side (with optional sound hints in your own script) so you can follow along.
- Lets you ask by typing, **Ask by voice**, or **Hands-free conversation** with silence checks.
- Checks every answer against the page. Off-page questions get a plain localized refusal, and PDF page questions stay scoped to the page you asked about.
- Gives you a 3-question or 5-question quiz only from that page, then shows **Got it**, **Missed**, and **Mixed up** lines you can open back on the page.
- Adds missed quiz questions to a local **Revise later** deck (days 1, 3, 7, 14) with streak tracking in your browser.
- Includes **Explain it in your words**, **Practice reading aloud**, **Two friends talk about this page**, **Word help**, a **Word bank game**, **For family** cards, and shareable **Challenge a friend** links.
- Ships with saved stories (Idgah, The Lion and the Rabbit, Gitanjali 35) and plaques so anyone can test without using credits.

## Coming next: for blind and low-vision readers

This part is not finished yet. It is an early demo.

I want Sutradhar to work for people who can't see the page. Listen mode is the first small demo of that. A helper sets up the page and sends a link. The reader opens it and everything works by voice and big buttons: it reads the page aloud, they can ask questions by voice, and do the quiz by voice. It hasn't been tested with blind users yet. Next I want to test it with screen reader users, add full TalkBack and VoiceOver support, and make it work without a helper.

Demo link: [Try Listen mode on Idgah](https://sutradhar-alpha.vercel.app/listen?s=sample_sample-premchand&lang=en-IN&lv=easy)

## Sarvam products used

### Inside the app

Only what the code actually calls:

| Product | Model / Endpoint | What it does | Where in code |
| --- | --- | --- | --- |
| **Sarvam Vision (Document AI)** | `POST /doc-ai/v1/job/parse` | Reads scanned pages, PDFs, and photos (cached 7 days by SHA-256) | `lib/sarvam-client.ts`, `app/api/ingest/route.ts` |
| **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b-conversations`) | Page-grounded answers, quizzes, 3 things to remember, Teach it back, Page Talk, Page says checks, word help, and family cards | `app/api/chat/route.ts`, `app/api/quiz/route.ts`, `app/api/remember/route.ts`, `app/api/teach-back/route.ts`, `app/api/word-help/route.ts`, `app/api/page-talk/route.ts`, `app/api/page-says/route.ts`, `app/api/family-card/route.ts` |
| **Prism routing** | `POST /v2/systemone` (`sarvam-prism`) | Routes style switches (with locks, cooldowns, and confidence thresholds) and post-turn checks | `lib/server-router.ts`, `lib/evaluator.ts`, `app/api/evaluate/route.ts` |
| **Bulbul** | `POST /text-to-speech/stream` (`bulbul:v4-pro`) | Reads answers, pages, slow word hints, Page Talk, Listen mode, and family cards aloud | `app/api/tts/route.ts`, `lib/audio-queue.ts` |
| **Saaras** | `POST /speech-to-text` (`saaras:v4`) | Speech-to-text for Ask by voice, Hands-free conversation, Listen mode, and Read-aloud coach | `app/api/stt/route.ts`, `components/ReadAloudCoachCard.tsx` |
| **Mayura** | `POST /translate` (`mayura:v1`) | Side-by-side translation and "Translate this line" quotes | `app/api/translate/route.ts`, `components/WhatIReadPanel.tsx`, `components/ReadingReceiptCard.tsx` |
| **Embeddings** | `POST /v2/embeddings` (`embeddinggemma-2`) | Shelf search vectors stored only in the browser | `app/api/embed/route.ts`, `lib/embeddings.ts` |
| **Transliterate API** | `POST /transliterate` | Sound hints in your script for side-by-side reading | `app/api/transliterate/route.ts`, `lib/bridge.ts` |
| **Dictate** | `POST /v2/dictate` | Short voice answers (30 s or less) in Teach it back with key terms | `app/api/dictate/route.ts` |
| **Voice cloning** | `POST /voices/clone` | Optional consent-gated family voice reading on the family card (memory only, signed text only) | `app/api/voice-clone/route.ts`, `lib/voice-clone.ts` |
| **Voice Agents** | `@sarvam/voice-agents-sdk/browser` | Reading Buddy call code is in the repo, hidden while `NEXT_PUBLIC_READING_BUDDY` is off | `app/api/voice-agent/[...path]/route.ts`, `components/ReadingBuddyCard.tsx` |

### Used while building

- **Cowork** for searching ideas, brainstorming and gathering data from the web.
- **Dictate** for translating text on the PDFs I tested with.
- **Token Factory** for running LLMs and open source models that helped write the code.

## How it works

1. **Read once**: Text PDFs extract right in the browser after you review them. Photos and scanned pages go to Sarvam Vision, which marks each page as `[p.1]`, `[p.2]`, and so on. Everything is cached by file hash.
2. **Keep it safe**: Extracted text is treated as untrusted data inside clear fences so text on a page cannot change system rules.
3. **Pick the style**: Explicit requests, locks, and cooldown rules run first. When needed, Prism decides between Teacher, Friend, and Storyteller.
4. **Answer from the page**: Sarvam 105B answers only from the active page (or only `[p.N]` if you ask about page N). If a page wasn't loaded, it tells you right away with 0 model calls. If a question is off-page, it returns a localized refusal and strips trailing refusal lines after real answers.
5. **Speak cleanly**: Bulbul reads short, cleaned sentence chunks in order with highlights and stops old audio before starting new audio.
6. **Remember it**: Quizzes check options and quotes strictly, grade right in your browser, save misses to your local deck, and let you review later.

## Testing and feedback

Real testers' quotes go here, word for word, first name only, only with their OK:

Tester 1:
`what i loved: Challenge a friend feature, i can easily host a real time shareable link
where i got stuck: mostly on the UI itself, since there are a lot of features, its quite hard to navigate through the website`

Tester 2:
`The retrival isn't good when indexing the page numbers!`


## Day by day build log

### Dec 29, 2026

- Ran a full stress test and fixed what broke.
- Off-page questions now get a clear "the page doesn't say this" in every language.
- Listen mode works fully by voice.
- Share links use random IDs and expire after 7 days.
- The child's name on the family card stays on the phone.
- Simpler first screen with Read, Ask, Practise.
- PDF page questions now answer from the right page, and it tells you if that page wasn't loaded.

### Dec 28, 2026

### Listen mode (blind and low-vision readers)

- **Who it is for:** Blind and low-vision readers who want to hear a printed page, ask questions by voice, and take a spoken quiz without needing to look at the screen.
- **How helper and reader split the work:** A sighted helper scans or loads a page, PDF chapter, or sample, checks and fixes any OCR mistakes in **Share > Make a listening link** (saved for 7 days in Redis/memory, max `6,000` chars, `20` saves/IP/day), and shares the `/listen?s=<hash>&lang=<lang>&lv=<level>` link or QR code. The reader opens `/listen` — a plain, high-contrast page with three huge stacked buttons (**Play / Pause**, **Ask a question**, **Quiz me**), no hold or double-tap gestures (so TalkBack and VoiceOver work normally), keyboard shortcuts (`Space`, `A`, `Q`, `R`, `Esc`), spoken intro + photo disclaimer, `aria-live` state announcements, WebAudio sound cues, and vibration feedback.
- **Sarvam products used:** **Document AI** (reads the page once for the helper), **Saaras** (transcribes spoken questions and quiz answers with silence guards), **Sarvam 105B** (page-only grounded answers capped to 3 sentences and 3-question quizzes), and **Bulbul** (reads sentences, answers, options, and scores aloud).
- **Skip link & accessibility pass:** Added `"Skip to Listen mode"` on the home page, focus traps and focus restore on modals, and strict single-audio playback so two clips never overlap.
- **Roadmap (planned, not yet tested with blind users):** phone-call mode with no smartphone needed, chapter memory across days, describing pictures on the page, and usability testing with a blind school or NAB centre.

- **Small UX polish (Reading Buddy diagnostics, dedupe, neutral notices, plain settings, SW navigation guard):** Keyed `ReadingBuddyCard` by source hash and open counter so opening before a quiz always shows the quiz-first hint + `"Quiz me"` button freshly and clears stale alerts. Added microphone permission state checks, full WebSocket close code/reason telemetry logging to console and `?dev=1`, and `"Microphone is off. Allow it in your browser and try again."` for denied/missing mics. Deduplicated repeated hero clicks inside `setMessages` and removed the duplicate `"Change page"` button from the empty state. Switched `"New page loaded. Your quiz for ... is saved in My shelf."` from warning styling to a neutral info notice (`--neel-soft`). Simplified Reading settings copy (`"Read answers aloud when ready."`, `"Voice speed"`, and `"Show how it works (for developers)"` hiding developer details until enabled). Hardened `public/sw.js` (`sutradhar-v4`) so precache and navigation handlers validate non-empty `text/html` HTTP `200` responses and never reject `event.respondWith` during updates or `skipWaiting` races.
- **UX fixes (hero sample loading, tab isolation, picker sheet, Reading Buddy timeout, Challenge link, SW 206 guard):** Queued hero story clicks dispatched before hydration, awaited `/cache/samples.json` before fallback, fixed `submitTurn` to use `effectiveSampleId`/`effectiveLangId`, and replaced the 120 ms scroll delay with a `MutationObserver` waiting up to 3 s for `[data-sample-source]`. Isolated `Read`, `Ask`, `Practice`, and `Share` tabs with persistent CSS `hidden` panels so state never unmounts (keeping `Page Talk` in `Read`, question box/Talk/Compare/past Q&A in `Ask`, quiz/teach-back/read-aloud/Reading Buddy in `Practice`, and Family card/QR in `Share`). Removed the duplicate 6-sample list and extra camera/paste/drop controls from the guide in favor of a portaled `ChangePageModal` picker sheet (with the 3 plaques under `"More samples"`). Moved `FirstVisitTips` inside the hero above `HeroLauncher` so it is visible without scrolling at 390 px and 1280 px. Updated `ReadingBuddyCard` with a quiz-first hint + `"Quiz me"` button, a 15 s connect timeout calling `agent.stop()`, an `"Allow the microphone to talk"` state, and SDK dev logs under `?dev=1`. Moved **Challenge a friend** right under `Score: X / Y` with one-click link generation and added a `hashchange` listener on `/c`. Replaced remaining technical tooltips (`"Ask by voice"`, `"Start a 3-minute voice quiz"`), added `"Try again"` to `BookQuizCard` to bring back `"Check answers"`, stacked toasts above the `Install app` chip, and hardened `public/sw.js` (`sutradhar-v3`) to cache only HTTP `200` responses with `.catch(() => {})` so `206` MP3 range responses never reject `cache.put`.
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

## Known limits

- Reading Buddy (Sarvam Voice Agents) is hidden for now while `NEXT_PUBLIC_READING_BUDDY` is off.
- Offline use needs one online visit first so the service worker can cache the app shell and saved sample files.
- `npm audit` still has open items in dependencies.
- Low-vision support (Listen mode) is an early demo and has not been tested with blind or screen reader users yet.
- Automated checks cover routes, state, and unit tests. Physical TalkBack, VoiceOver, and full mobile browser sweeps still need human testing.

## Run it locally

```bash
npm install
cp .env.example .env.local
# Fill in SARVAM_API_KEY in .env.local
npm run dev
```

Open `http://localhost:3000`.

Checks:

```bash
npm test
npx tsc --noEmit
npm run build
```

Optional environment settings (documented in `.env.example`):

- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for shared sessions, 7-day Listen links, and durable rate limits (in-memory fallback if unset).
- `DAILY_SARVAM_CALL_CAP` (default `400`), `PER_IP_DAILY_SARVAM_CALL_CAP` (default `60`), and `GLOBAL_CAP_RESERVED_PCT` (default `20`).
- `DEMO_PASSCODE` and `PASSCODE_HMAC_SECRET` to let judges use the reserved daily slice.
- `SARVAM_VA_ORG_ID`, `SARVAM_VA_WORKSPACE_ID`, `SARVAM_VA_APP_ID`, `SARVAM_VA_API_KEY`, and `NEXT_PUBLIC_READING_BUDDY=on` only if enabling Reading Buddy.

## Privacy and security

- Your Sarvam API key stays on the server and is never sent to the browser.
- Every POST route checks the `Origin` header (`Sec-Fetch-Site` alone is rejected), per-IP hourly and daily limits, and the global IST daily cap.
- Client IP lookup trusts `x-vercel-forwarded-for` (then `x-real-ip`) on Vercel and ignores spoofed `cf-connecting-ip` unless `TRUST_CF_HEADER=true`.
- Extracted page text is fenced as untrusted data. Streamed replies strip leaked internal tags and any sentence mentioning "untrusted" before display and speech.
- The child's name on the family card stays on the phone and is not sent to the server.
- Voice clips for the optional family voice stay in memory only and never get saved to disk, Redis, or logs. Cloned audio only accepts server-signed card text (30-minute HMAC expiry).
- Custom Listen mode share links use random UUIDs and expire after 7 days.
- Saved reading trail, quiz scores, words, and revise-later cards stay in your browser unless you choose to share a link.
- Read more: [Privacy Policy](https://sutradhar-alpha.vercel.app/privacy), [Terms & Conditions](https://sutradhar-alpha.vercel.app/terms), [AI Ethics & Limitations](https://sutradhar-alpha.vercel.app/ai-ethics).

## Credits

- Built for the Sarvam AI Year-End Hackathon (Track: Read More Books).
- Built with Next.js, React, TypeScript, Tailwind CSS, `pdfjs-dist`, and Sarvam AI APIs.
- Saved public-domain passages: *Idgah* (Munshi Premchand), *The Lion and the Rabbit* (Panchatantra), and *Gitanjali 35* (Rabindranath Tagore).
- Inspired by retrieval practice research (Roediger and Karpicke, 2006).
- License: [MIT](./LICENSE)
