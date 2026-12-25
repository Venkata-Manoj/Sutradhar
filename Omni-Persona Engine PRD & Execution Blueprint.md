PRODUCT REQUIREMENTS DOCUMENT & ENGINEERING BLUEPRINT 

# Omni-Persona Engine 

A Unified Multimodal AI Pipeline with Dynamic Persona Switching, Indic Voice Synthesis, and ClosedLoop Evaluation 

|Event|Sarvam AI Year-End<br>Hackathon (Dec 25–30,<br>2026)|Build Sprint|3 Days (Dec 25–28, 2026)|
|---|---|---|---|
|Core Stack|Sarvam Vision, Sarvam 105B,<br>Bulbul v4, Sarvam Prism|Client Stack|Next.js / React Native + API<br>Gateway|
|Intended Use|Zero-to-Submission Spec for<br>AI Coding Agents &<br>Antigravity IDE|Status|Locked Architecture & Scope|



## 1. Executive Summary & Problem Statement 

The Problem: Existing AI wrappers and document tools produce flat, robotic, one-way text summaries. Users who upload a dense book page, a confusing bill, or a personal voice note receive the same generic bulleted response regardless of context, emotional tone, or regional language nuance. 

The Solution: The Omni-Persona Engine is a single, unified multimodal pipeline powered by the full Sarvam AI stack. Instead of building separate single-purpose apps, the engine ingests any mix of images, PDFs, or text, classifies intent in real time, and dynamically switches its reasoning persona, UI theme, and Indic voice style on the fly—acting as a Socratic debater, a fine-print auditor, a productivity coach, or a warm family communicator. 

Target Audience: Students, readers, and everyday Indian-language users who want active, conversational, voice-first engagement in Hinglish, Tanglish, or native Indic scripts rather than passive text walls. 

Hackathon Scoring Alignment: The event is scored 90% on judges' review and 10% on the live leaderboard (Sarvam products: 30 pts, Progress: 25 pts, Share: 20 pts, Build streak: 15 pts, Community: 10 pts). By orchestrating four Sarvam models in one cohesive loop, this project maximizes the 30-point product bonus while standing out as a systems-level architecture rather than a generic single-prompt wrapper. 

## 2. Core Concept: Dynamic Persona Matrix 

The engine routes every incoming user payload through a shared classification step and binds the session to one of five high-impact personas. Each persona maps to a distinct system prompt, output schema, and Bulbul v4 voice preset. 

Page 1 of 9 

Omni-Persona Engine — PRD & Execution Blueprint 

|Persona Mode|Hackathon Track|Typical Input|Core Behavior|Voice & Tone|
|---|---|---|---|---|
|Socratic Debater<br>(Footnote Radio)|Read More Books|Photo/PDF of non-<br>fiction book page or<br>highlights|Extracts core claim<br>and generates a 2-<br>voice<br>Hinglish/Tanglish<br>debate challenging<br>the author's weakest<br>point.|Energetic,<br>analytical (2<br>distinct Bulbul<br>personas)|
|FinePrint Auditor<br>(FinePrint<br>Sniffer)|Save More Money|Scanned bill, rent<br>receipt, or warranty<br>card|Parses line items and<br>flags hidden fees,<br>duplicate SKUs, or<br>return-window traps in<br>plain local language.|Crisp, alert,<br>protective|
|Interrupt Coach<br>(Micro-Interrupt)|Stop<br>Procrastinating|Text rant, task list, or<br>tab/activity log|Classifies drift vs.<br>focus and delivers a<br>sharp 1-line spoken<br>nudge to get back on<br>track.|Direct, concise,<br>motivating|
|Family Bridge<br>(Grandma<br>Dispatch)|Call Family More|Quick code-mixed text<br>or voice note|Transforms brief<br>updates into a warm,<br>respectful native-<br>language audio<br>briefing for elders.|Warm, clear,<br>unhurried|
|Speaking Coach<br>(Shadowing Lab)|Learn a New Skill|Practice phrase or<br>regional-language<br>snippet|Highlights<br>pronunciation or<br>phrasing gaps and<br>replays the target<br>phrase with natural<br>prosody.|Patient, articulate|



## 3. System Architecture & Data Flow 

The system follows a clean, decoupled 7-layer architecture designed for low-latency streaming and rapid 3-day implementation. All Sarvam API keys remain isolated inside the API Gateway. 

Page 2 of 9 

Omni-Persona Engine — PRD & Execution Blueprint 

Omni-Persona Engine Architecture Diagram 



Page 3 of 9 

Omni-Persona Engine — PRD & Execution Blueprint 

Figure 1: Omni-Persona Engine Architecture — Client Interface to API Gateway routing across Sarvam Vision, Sarvam 105B, Bulbul v4, and Sarvam Prism. 

|Layer|Responsibilities & Technical Design|
|---|---|
|1. Client Interface<br>(Next.js / React Native)|Cross-platform UI supporting text input,file/image uploads (PDF, PNG, JPG), and<br>streaming audio playback. Uses schema-driven theming so active persona badges,<br>color accents, and controls adapt immediately upon receiving orchestration<br>directives.|
|2. API Gateway &<br>Orchestrator|Single edge entrypoint handling request validation, rate limiting, per-session context<br>hydration, and Sarvam API key isolation. Exposes REST endpoints for uploads and<br>SSE/WebSockets for streaming text and audio chunks with correlation IDs and<br>graceful fallbacks.|
|3. Sarvam Vision<br>Pipeline|Asynchronous document and image ingestion layer (Sarvam Vision / Vision 2.1,<br>covering 22 Indian languages + English). Handles multi-page PDF chunking, submits<br>parse/extract jobs (create, poll, fetch), and returns reading-order Markdown, tables,<br>and JSON key-value pairs.|
|4. Sarvam 105B<br>Persona Routing|Core reasoning layer(<br>sarvam-105b /<br>sarvam-105b-conversations on<br>/v2<br>Chat Completions, 128K context). Injects the active persona system prompt,<br>cultural/regional context, and Vision output to stream text tokens plus structured UI-<br>adaptation directives.|
|5. Bulbul v4 Audio<br>Synthesis|Low-latency TTS layer (<br>bulbul:v4-flash ,11 languages, 83 voices, 224 styles,<br><250 ms TTFA). Sentence-chunks streamed tokens from Sarvam 105B, maps the<br>active persona and tone to a deterministic voice preset, and streams audio to the<br>client player.|
|6. Sarvam Prism<br>Evaluation Loop|Closed-loop classification and guardrail layer (~44 ms calibrated probability scoring,<br>text-only up to 32,768 tokens). Used both pre-generation (intent/persona routing) and<br>post-generation (evaluating persona adherence, tone alignment, and factual<br>grounding).|
|7. Caching & Storage|Redis for hot session state, active persona configs, and hashed Vision/TTS response<br>caching; PostgreSQL for user profiles, persona templates, and conversation logs;<br>S3/GCS-compatible Object Storage for raw uploads and reusable audio clips with TTL<br>cleanup.|



## 4. Locked Tech Stack & Environment Configuration 

To prevent scope creep during the 3-day sprint, the following stack is locked. Agents should scaffold the project using these exact components. 

Page 4 of 9 

Omni-Persona Engine — PRD & Execution Blueprint 

|Category|Selected Technology|Role in Pipeline|
|---|---|---|
|Visual Ingestion|Sarvam Vision / Vision 2.1|Document AI Parse/Extract for PDFs, bills, book<br>pages, and handwriting.|
|Core Reasoning|Sarvam 105B(<br>/v2 Chat)|Dynamic persona switching, Hinglish/Tanglish<br>dialogue, structured directives.|
|Voice Synthesis|Bulbul v4 Flash(<br>bulbul:v4-<br>flash )|Sub-250 msfirst-audio TTS with distinct persona<br>voices across 11 languages.|
|Classification & Eval|Sarvam Prism|Fast intent routing (~44 ms) and calibrated<br>quality/adherence scoring.|
|Frontend & Gateway|Next.js (App Router) / Node.js|Unified web client and server-side API routes<br>acting as the orchestrator.|
|Persistence (MVP)|Redis + PostgreSQL (or<br>SQLite/Local FS for rapid Day<br>1–2)|Session state, persona presets, evaluation logs,<br>and uploaded artifacts.|



### Required Environment Variables 

SARVAM_API_KEY=<your_indus_api_key> SARVAM_BASE_URL=https://api.sarvam.ai NEXT_PUBLIC_APP_URL=http://localhost:3000 REDIS_URL=<optional_for_mvp_or_local_memory_fallback> DATABASE_URL=<postgres_or_sqlite_connection_string> PRISM_CONFIDENCE_THRESHOLD=0.90 

## 5. Functional & Non-Functional Requirements 

- FR-01 Multimodal Ingestion: Users must be able to submit raw text, upload an image (PNG/JPG), or upload a PDF. Files must be parsed by Sarvam Vision into clean Markdown/JSON before reaching the reasoning layer. 

FR-02 Automatic Persona Routing: The orchestrator must pass the extracted text to Sarvam Prism to classify intent and select the matching persona automatically, while still allowing manual persona override in the UI. 

FR-03 Dynamic Reasoning & UI Directives: Sarvam 105B must return both the conversational response and a lightweight metadata header <mark>( active_persona</mark> , <mark>language , voice_preset</mark> ) so the client updates its theme and badge live. 

- FR-04 Streaming Voice Output: Responses must be sentence-chunked and synthesized via Bulbul v4 Flash, with a clean text-only fallback if audio generation fails or is muted by the user. 

- FR-05 Closed-Loop Quality Scoring: Every completed turn must be scored asynchronously by Sarvam Prism across three dimensions: Persona Adherence, Tone Alignment, and Factual Grounding. Outputs below the <mark>0.90</mark> confidence threshold must be flagged in the UI evaluation panel. 

Page 5 of 9 

Omni-Persona Engine — PRD & Execution Blueprint 

- NFR-01 Latency Targets: Prism routing < 100 ms; Bulbul v4 Flash time-to-first-audio < 250 ms; graceful loading states for asynchronous Vision jobs. 

- NFR-02 Security & Reliability: Zero client-side exposure of <mark>SARVAM_API_KEY</mark> ; exponential backoff on transient API errors; strict file size validation (max 10 MB per upload). 

## 6. 3-Day Execution Plan: Phases, Steps & Verification Gates 

Because classes resume after December 28, all engineering must complete within 72 hours (Dec 25– 28). Do not advance to the next phase until the current Verification Gate passes. 

Phase 0: Pre-Kickoff & Workspace Setup (Before Dec 25, 12:00 AM IST) 

1. Register on Luma via the Sarvam Events Calendar and join the Sarvam AI Discord server. 

2. Generate your unified <mark>SARVAM_API_KEY</mark> on the Indus portal. 

3. Initialize the repository (Next.js + TypeScript) and configure <mark>.env.local</mark> with your API key. 

4. Prepare 3 real test fixtures: (a) a photo of a non-fiction book page, (b) a restaurant/utility bill, and (c) a Hinglish/Tanglish procrastination rant. 

VERIFICATION GATE 0 — ENVIRONMENT READINESS 

- <mark>npm run dev</mark> boots cleanly with zero TypeScript or build errors. 

- A smoke-test script confirms HTTP 200 authentication against the Sarvam API using <mark>SARVAM_API_KEY</mark> . 

All 3 test fixtures are saved in <mark>/tests/fixtures/ .</mark> 

### Phase 1 (Day 1): Ingestion, Gateway & Intent Classification 

1. Build the single-page Client Interface with a unified composer (text box + drag-and-drop image/PDF uploader + manual persona selector). 

2. Implement <mark>POST /api/ingest</mark> in the API Gateway to accept uploads, call Sarvam Vision (create/poll/fetch), and return normalized Markdown/JSON. 

3. Implement <mark>POST /api/route-persona</mark> using Sarvam Prism to classify the normalized text into one of the 5 personas and return the selected persona ID with its confidence score. 

4. Display the extracted Vision text and detected persona badge in the UI. 

#### VERIFICATION GATE 1 — INGESTION & ROUTING VERIFIED 

- Uploading the book-page fixture extracts readable Markdown via Sarvam Vision and routes to Socratic Debater. 

- Uploading the bill fixture extracts line items and routes to FinePrint Auditor. 

- Submitting the text rant routes to Interrupt Coach with Prism classification latency under 200 ms end-to-end. 

Page 6 of 9 

Omni-Persona Engine — PRD & Execution Blueprint 

### Phase 2 (Day 2): Dynamic Persona Reasoning & Voice Rendering 

1. Create <mark>/config/personas.ts</mark> defining each persona's system prompt, UI accent color, language rules, and Bulbul v4 voice/style preset. 

2. Implement <mark>POST /api/chat</mark> connecting to Sarvam 105B ( <mark>/v2</mark> Chat Completions) with streaming enabled and session history hydration. 

3. Implement <mark>POST /api/tts</mark> (or inline sentence-chunking stream) calling <mark>bulbul:v4-flash</mark> using the active persona's voice preset. 

4. Wire the frontend audio player to auto-play streamed chunks, with a toggle for text-only fallback mode and error recovery for long inputs. 

VERIFICATION GATE 2 — END-TO-END VOICE & PERSONA LOOP 

- Switching inputs dynamically updates the UI accent/badge, persona tone, and Bulbul voice without reloading the page. 

- Socratic Debater outputs a lively Hinglish/Tanglish critique; FinePrint Auditor outputs a clear local-language breakdown. 

Audio playback begins smoothly on desktop and mobile browsers, and text-only fallback works if TTS is disabled. 

### Phase 3 (Day 3): Closed-Loop Evaluation, QA & Submission Polish 

1. Implement <mark>POST /api/evaluate</mark> using Sarvam Prism (choice, yes/no, and score questions) to grade each response on Persona Adherence, Tone Alignment, and Factual Grounding. 

2. Add a collapsible Prism Eval Drawer in the UI showing live calibrated probabilities and highlighting any response below the <mark>0.90</mark> confidence threshold. 

3. Run end-to-end latency profiling across the full Vision → Prism → 105B → Bulbul v4 → Prism loop and fix any edge-case timeouts. 

4. Record a crisp 2–3 minute backup demo video showing all 3 test fixtures, the architecture diagram, and the live Prism evaluation panel. 

5. Deploy to Vercel (or similar), push clean README documentation, and post progress updates in Discord to capture leaderboard points. 

#### VERIFICATION GATE 3 — SUBMISSION READY 

- Full pipeline runs end-to-end on the deployed URL with zero console errors or exposed secrets. 

- Prism Eval Drawer accurately displays scores and flags low-confidence outputs. 

- Demo video, GitHub repository, live URL, and Discord submission form are verified and ready before Dec 28 night. 

Page 7 of 9 

Omni-Persona Engine — PRD & Execution Blueprint 

## 7. Agent & Antigravity IDE Implementation Directives 

When handing this PRD to an AI coding agent or Antigravity IDE, enforce the following repository layout, contracts, and scope boundaries. 

Recommended Repository Structure 

omni-persona-engine/ ├── app/ │ ├── page.tsx                  # Unified multimodal UI & dynamic theme wrapper │ └── api/ │ ├── ingest/route.ts       # Sarvam Vision parse/extract orchestration │ ├── route-persona/route.ts# Sarvam Prism intent classifier │ ├── chat/route.ts         # Sarvam 105B streaming persona reasoning │ ├── tts/route.ts          # Bulbul v4 Flash audio synthesis │ └── evaluate/route.ts     # Sarvam Prism post-turn scoring harness ├── config/ │ └── personas.ts               # System prompts, UI themes, Bulbul voice presets ├── lib/ │ ├── sarvam-client.ts          # Typed fetch wrapper with retry/backoff │ └── session-store.ts          # Redis or in-memory Map fallback for MVP └── tests/ └── fixtures/                 # Sample book page, bill, and text rant 

Core API Contract (Orchestrator Response) 

{ "sessionId": "sess_01", "persona": { "id": "socratic_debater", "label": "Socratic Debater", "accentColor": "#1d4ed8", "voicePreset": "bulbul_v4_flash_debater_a" }, "extractedText": "...normalized Markdown from Sarvam Vision...", "replyText": "...streamed response from Sarvam 105B...", "audioUrl": "/api/tts?chunkId=...", "evaluation": { "personaAdherence": 0.96, "toneAlignment": 0.94, "factualGrounding": 0.92, "flagged": false } } 

Page 8 of 9 

Omni-Persona Engine — PRD & Execution Blueprint 

Strict Scope Guardrails (What to Skip for the 3-Day Build) 

- Skip custom user authentication/OAuth flows — use anonymous session IDs stored in local storage/cookies. 

- Skip real-time WebRTC/LiveKit bidirectional voice streaming — use clean upload/text-tostreaming-audio. 

- Skip vector databases or multi-document RAG — pass Vision-extracted Markdown directly into Sarvam 105B's 128K context window. 

- Skip building separate mobile binaries — ship a responsive Next.js web app first so judges can test via one link. 

## 8. Final Submission & Demo Video Checklist 

|Deliverable|Requirement & Judge Talking Point|
|---|---|
|Live Deployed App|Public URL with workingfile upload, persona switching, audio playback, and<br>Prism eval drawer.|
|Demo Video (2–3 min)|0:00–0:30 Problem & Architecture Diagram; 0:30–1:45 Live demo of Book Page<br>→Bill→Text Rant switching personas & voices; 1:45–2:30 Live Prism Eval<br>Drawer & latency highlights.|
|GitHub Repository|Clean README with architecture image, setup instructions, and clear attribution<br>of all 4 Sarvam APIs.|
|Discord & Leaderboard|Post daily build-streak updates (Dec 25, 26, 27, 28) in the Sarvam AI Discord to<br>secure streak, progress, and share points.|



Page 9 of 9 

Omni-Persona Engine — PRD & Execution Blueprint 

