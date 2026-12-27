import type { PersonaId } from "./types.ts";

export type AudioPlaybackStatus =
  | "idle"
  | "synthesizing"
  | "playing"
  | "paused"
  | "done"
  | "cancelled"
  | "fallback";

export interface OrderedAudioChunk {
  sequence: number;
  text: string;
  personaId: PersonaId;
  languageCode: string;
  speaker: string;
  audioUrl?: string;
}

export interface AudioQueueCallbacks {
  onStatus?: (state: {
    status: AudioPlaybackStatus;
    currentSequence: number;
    totalChunks: number;
    speaker?: string;
    firstAudioMs?: number;
    error?: string;
  }) => void;
}

export interface AudioPlayerLike {
  play(url: string, signal: AbortSignal): Promise<void>;
  pause(): void;
  resume(): Promise<void>;
  stop(): void;
}

export type ChunkSynthesizer = (
  chunk: OrderedAudioChunk,
  signal: AbortSignal
) => Promise<{ url: string; speaker: string }>;

/**
 * Sequence-numbered, cancellable audio playback controller.
 * Guarantees:
 * - Chunks always play in ascending sequence order (0..N-1).
 * - Persona/voice/language are locked per utterance generation; never switches mid-sentence.
 * - New enqueue, interrupt, or cancel immediately aborts obsolete synthesis and playback.
 * - Any synthesis/decode error cleanly enters text-only fallback without throwing unhandled errors.
 */
export class AudioPlaybackController {
  private generation = 0;
  private abortController: AbortController | null = null;
  private paused = false;
  private currentChunks: OrderedAudioChunk[] = [];
  private activeUrls: string[] = [];
  private activeStatus: AudioPlaybackStatus = "idle";
  private lastGenerationCompleted = false;
  private player: AudioPlayerLike;
  private synthesize: ChunkSynthesizer;
  private onStatus?: AudioQueueCallbacks["onStatus"];
  private revokeUrl: (url: string) => void;

  constructor(options: {
    player: AudioPlayerLike;
    synthesize: ChunkSynthesizer;
    revokeUrl?: (url: string) => void;
    onStatus?: AudioQueueCallbacks["onStatus"];
  }) {
    this.player = options.player;
    this.synthesize = options.synthesize;
    this.onStatus = options.onStatus;
    this.revokeUrl =
      options.revokeUrl ??
      ((url: string) => {
        if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
          URL.revokeObjectURL(url);
        }
      });
  }

  getGeneration(): number {
    return this.generation;
  }

  getStatus(): AudioPlaybackStatus {
    return this.activeStatus;
  }

  canReplay(): boolean {
    return (
      this.currentChunks.length > 0 &&
      (this.lastGenerationCompleted ||
        this.activeStatus === "done" ||
        this.activeStatus === "cancelled" ||
        this.activeStatus === "fallback")
    );
  }

  private emit(
    status: AudioPlaybackStatus,
    extra: {
      currentSequence?: number;
      totalChunks?: number;
      speaker?: string;
      firstAudioMs?: number;
      error?: string;
    } = {}
  ) {
    this.activeStatus = status;
    this.onStatus?.({
      status,
      currentSequence: extra.currentSequence ?? 0,
      totalChunks: extra.totalChunks ?? this.currentChunks.length,
      speaker: extra.speaker,
      firstAudioMs: extra.firstAudioMs,
      error: extra.error,
    });
  }

  private cleanupUrls() {
    for (const url of this.activeUrls) {
      this.revokeUrl(url);
    }
    this.activeUrls = [];
    for (const chunk of this.currentChunks) {
      chunk.audioUrl = undefined;
    }
  }

  cancel(nextStatus: AudioPlaybackStatus = "cancelled"): void {
    this.generation += 1;
    this.paused = false;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.player.stop();
    this.emit(nextStatus, { currentSequence: 0, totalChunks: this.currentChunks.length });
  }

  dispose(): void {
    this.cancel("idle");
    this.cleanupUrls();
    this.currentChunks = [];
  }

  pause(): void {
    if (this.activeStatus === "playing" && !this.paused) {
      this.paused = true;
      this.player.pause();
      this.emit("paused");
    }
  }

  async resume(): Promise<void> {
    if (this.activeStatus === "paused" && this.paused) {
      this.paused = false;
      this.emit("playing");
      try {
        await this.player.resume();
      } catch (err) {
        this.paused = true;
        const message = err instanceof Error ? err.message : "Playback resume was blocked by the browser.";
        this.emit("paused", {
          error: `Could not resume audio: ${message}`,
        });
      }
    }
  }

  async start(params: {
    chunks: string[];
    personaId: PersonaId;
    personaIds?: PersonaId[];
    languageCode: string;
    languageCodes?: string[];
    speaker: string;
    speakers?: string[];
  }): Promise<boolean> {
    this.cancel("cancelled");
    this.cleanupUrls();

    const ordered: OrderedAudioChunk[] = params.chunks
      .map((text) => text.trim())
      .filter(Boolean)
      .map((text, sequence) => ({
        sequence,
        text,
        personaId: params.personaIds?.[sequence] || params.personaId,
        languageCode: params.languageCodes?.[sequence] || params.languageCode,
        speaker: params.speakers?.[sequence] || params.speaker,
      }));

    this.currentChunks = ordered;
    this.lastGenerationCompleted = false;

    if (ordered.length === 0) {
      this.emit("fallback", {
        totalChunks: 0,
        error: "No speakable text remained after sanitization. Showing text-only response.",
      });
      return false;
    }

    return this.playOrdered(ordered, false);
  }

  async replay(): Promise<boolean> {
    if (this.currentChunks.length === 0) return false;
    this.cancel("cancelled");
    return this.playOrdered(this.currentChunks, true);
  }

  private async playOrdered(
    ordered: OrderedAudioChunk[],
    reuseCachedUrls: boolean
  ): Promise<boolean> {
    const gen = this.generation;
    const controller = new AbortController();
    this.abortController = controller;
    const startedAt = Date.now();
    let firstAudioMs: number | undefined;

    try {
      for (let i = 0; i < ordered.length; i++) {
        if (gen !== this.generation || controller.signal.aborted) return false;

        const chunk = ordered[i];
        let url = reuseCachedUrls ? chunk.audioUrl : undefined;
        let speaker = chunk.speaker;

        if (!url) {
          this.emit("synthesizing", {
            currentSequence: chunk.sequence + 1,
            totalChunks: ordered.length,
            speaker,
          });
          const synth = await this.synthesize(chunk, controller.signal);
          if (gen !== this.generation || controller.signal.aborted) {
            this.revokeUrl(synth.url);
            return false;
          }
          url = synth.url;
          speaker = synth.speaker;
          chunk.audioUrl = url;
          chunk.speaker = speaker;
          this.activeUrls.push(url);
        }

        if (firstAudioMs === undefined) {
          firstAudioMs = Date.now() - startedAt;
        }

        this.emit("playing", {
          currentSequence: chunk.sequence + 1,
          totalChunks: ordered.length,
          speaker,
          firstAudioMs,
        });

        await this.player.play(url, controller.signal);
      }

      if (gen === this.generation && !controller.signal.aborted) {
        this.lastGenerationCompleted = true;
        this.emit("done", {
          currentSequence: ordered.length,
          totalChunks: ordered.length,
          firstAudioMs,
        });
        return true;
      }
      return false;
    } catch (err) {
      if (gen !== this.generation || controller.signal.aborted) {
        return false;
      }
      if (err instanceof Error && err.name === "AbortError") {
        return false;
      }
      const message = err instanceof Error ? err.message : "Audio playback failed.";
      this.emit("fallback", {
        totalChunks: ordered.length,
        firstAudioMs,
        error: `Text-only fallback active: ${message}`,
      });
      return false;
    }
  }
}
