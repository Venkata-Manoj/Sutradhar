"use client";

import { useMemo, useState } from "react";
import {
  pickWordGameRound,
  shuffleArray,
  WORD_GAME_MIN_WORDS,
} from "@/lib/word-game";
import type { SavedWord } from "@/lib/word-help";
import { CloseIcon } from "./Icons";

const CONFETTI_COLORS = ["#4250d5", "#e96c2f", "#496d21", "#6a88e2", "#f38858"];

export function WordBankGame({
  savedWords,
  onMatchResult,
  onLoadStarterWords,
  onClose,
}: {
  savedWords: SavedWord[];
  onMatchResult: (word: SavedWord, isCorrect: boolean) => void;
  onLoadStarterWords: () => void;
  onClose: () => void;
}) {
  const [roundKey, setRoundKey] = useState(0);
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [missedWords, setMissedWords] = useState<string[]>([]);
  const [shakeId, setShakeId] = useState<string | null>(null);

  const roundWords = useMemo(
    () => pickWordGameRound(savedWords),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [savedWords.length, roundKey]
  );

  const meanings = useMemo(
    () => shuffleArray(roundWords),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roundKey, roundWords.map((w) => w.id).join(",")]
  );

  const done = roundWords.length > 0 && matchedIds.length === roundWords.length;
  const firstTryScore = Math.max(0, roundWords.length - missedWords.length);

  function resetRound() {
    setRoundKey((k) => k + 1);
    setSelectedWordId(null);
    setMatchedIds([]);
    setWrongIds([]);
    setMissedWords([]);
    setShakeId(null);
  }

  function handlePickMeaning(meaningWord: SavedWord) {
    if (!selectedWordId || matchedIds.includes(meaningWord.id)) return;
    const pickedWord = roundWords.find((w) => w.id === selectedWordId);
    if (!pickedWord) return;

    if (pickedWord.id === meaningWord.id) {
      setMatchedIds((prev) => [...prev, pickedWord.id]);
      setSelectedWordId(null);
      setWrongIds((prev) => prev.filter((id) => id !== pickedWord.id));
      onMatchResult(pickedWord, !missedWords.includes(pickedWord.id));
    } else {
      setMissedWords((prev) => (prev.includes(pickedWord.id) ? prev : [...prev, pickedWord.id]));
      setWrongIds((prev) => (prev.includes(meaningWord.id) ? prev : [...prev, meaningWord.id]));
      setShakeId(meaningWord.id);
      onMatchResult(pickedWord, false);
      window.setTimeout(() => {
        setShakeId(null);
        setWrongIds((prev) => prev.filter((id) => id !== meaningWord.id));
      }, 450);
    }
  }

  return (
    <section
      aria-label="Word bank matching game"
      className="paper-card relative space-y-4 overflow-hidden rounded-[16px] border border-[var(--neel-border)] bg-[var(--surface-panel)] p-4 sm:p-5"
    >
      {done && (
        <div aria-hidden="true" className="confetti-layer pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: 18 }).map((_, i) => (
            <span
              key={i}
              className="confetti-piece"
              style={{
                left: `${(i * 19 + 5) % 96}%`,
                backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                animationDelay: `${(i % 6) * 0.08}s`,
              }}
            />
          ))}
        </div>
      )}

      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-[var(--ink-primary)]">
            Word bank game
          </h4>
          <p className="text-xs text-[var(--ink-secondary)]">
            Offline &middot; 0 credits. Tap a word, then tap its meaning. Matches update your review boxes.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close word bank game"
          className="cursor-pointer rounded-full p-1 text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      {savedWords.length < WORD_GAME_MIN_WORDS ? (
        <div className="space-y-3 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4 text-center">
          <p className="text-sm font-medium text-[var(--ink-primary)]">
            Save 4 words to play.
          </p>
          <button
            type="button"
            onClick={onLoadStarterWords}
            className="btn-sutra-primary min-h-[40px] cursor-pointer rounded-full px-4 text-xs font-semibold"
          >
            Load 5 starter words from Idgah
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-[var(--ink-muted)]">Words</p>
              {roundWords.map((w) => {
                const isMatched = matchedIds.includes(w.id);
                const isSelected = selectedWordId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={isMatched}
                    onClick={() => setSelectedWordId(w.id)}
                    className={`min-h-[42px] w-full cursor-pointer rounded-[10px] border px-3 py-2 text-left text-xs font-semibold transition-colors disabled:cursor-default ${
                      isMatched
                        ? "border-[var(--leaf-border)] bg-[var(--leaf-soft)] text-[var(--leaf-text)]"
                        : isSelected
                          ? "border-[var(--sarvam-blue)] bg-[var(--neel-soft)] text-[var(--neel-text)]"
                          : "border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-primary)] hover:border-[var(--sarvam-blue)]"
                    }`}
                  >
                    {w.word}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-[var(--ink-muted)]">Meanings</p>
              {meanings.map((m) => {
                const isMatched = matchedIds.includes(m.id);
                const isWrong = wrongIds.includes(m.id) || shakeId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isMatched || !selectedWordId}
                    onClick={() => handlePickMeaning(m)}
                    className={`min-h-[42px] w-full cursor-pointer rounded-[10px] border px-3 py-2 text-left text-xs leading-snug transition-colors disabled:cursor-default ${
                      isMatched
                        ? "border-[var(--leaf-border)] bg-[var(--leaf-soft)] text-[var(--leaf-text)]"
                        : isWrong
                          ? "animate-shake border-[var(--error-border)] bg-[var(--error-soft)] text-[var(--error-text)]"
                          : "border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:border-[var(--sarvam-blue)] disabled:opacity-65"
                    }`}
                  >
                    {m.meaning}
                  </button>
                );
              })}
            </div>
          </div>

          {done && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--leaf-border)] bg-[var(--leaf-soft)] px-4 py-3">
              <p className="text-xs font-semibold text-[var(--leaf-text)]">
                Score: {firstTryScore}/{roundWords.length} matched on the first try!
              </p>
              <button
                type="button"
                onClick={resetRound}
                className="btn-sutra-primary min-h-[34px] cursor-pointer rounded-full px-4 text-xs font-medium"
              >
                Play again
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
