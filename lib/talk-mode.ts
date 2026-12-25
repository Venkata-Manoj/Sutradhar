export type TalkState =
  | "idle"
  | "listening"
  | "paused"
  | "transcribing"
  | "thinking"
  | "speaking"
  | "error";

export type TalkEvent =
  | "START"
  | "PAUSE"
  | "RESUME"
  | "STOP"
  | "SILENCE"
  | "MAX_DURATION"
  | "TRANSCRIPT_OK"
  | "NO_SPEECH"
  | "SPEAK_START"
  | "DONE"
  | "BARGE_IN"
  | "ERROR"
  | "CANCEL"
  | "RETRY"
  | "RESET";

export const MAX_TALK_DURATION_MS = 30_000;
export const SILENCE_TIMEOUT_MS = 1_500;
export const SILENCE_RMS_THRESHOLD = 0.018;
export const MAX_EMPTY_CONVERSATION_TURNS = 2;

export function transitionTalkState(state: TalkState, event: TalkEvent): TalkState {
  if (event === "CANCEL" || event === "RESET") return "idle";

  switch (state) {
    case "idle":
      if (event === "START") return "listening";
      return state;
    case "listening":
      if (event === "PAUSE") return "paused";
      if (event === "STOP" || event === "SILENCE" || event === "MAX_DURATION") {
        return "transcribing";
      }
      if (event === "ERROR") return "error";
      return state;
    case "paused":
      if (event === "RESUME") return "listening";
      if (event === "STOP") return "transcribing";
      if (event === "ERROR") return "error";
      return state;
    case "transcribing":
      if (event === "TRANSCRIPT_OK") return "thinking";
      if (event === "NO_SPEECH" || event === "ERROR") return "error";
      return state;
    case "thinking":
      if (event === "SPEAK_START") return "speaking";
      if (event === "DONE") return "idle";
      if (event === "ERROR") return "error";
      return state;
    case "speaking":
      if (event === "BARGE_IN") return "listening";
      if (event === "DONE") return "idle";
      if (event === "ERROR") return "error";
      return state;
    case "error":
      if (event === "START" || event === "RETRY") return "listening";
      return state;
  }
}

export function computeRmsLevel(samples: Float32Array | number[]): number {
  if (!samples || samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSq += samples[i] * samples[i];
  }
  return Math.sqrt(sumSq / samples.length);
}
