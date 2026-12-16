import {Injectable, WritableSignal, effect, signal} from '@angular/core';
import {RewindRule} from './utils/quiz-session';
// Straight from the file, not the barrel: these are runtime values, and the
// barrel also re-exports SessionSyncService, which imports this service.
import {CardOrderMode, DEFAULT_CARD_ORDER, isCardOrderMode} from './utils/quiz-session/sort-strategy';

/**
 * Quiz settings: global defaults + per-deck overrides.
 *
 * - Each setting is a persisted WritableSignal (global default,
 *   effectively "last used").
 * - When a deck is attached, its stored overrides are applied to the
 *   signals; while a deck is attached, every change is ALSO written to
 *   that deck's override record.
 * - So settings behave per-deck automatically, and a deck you've never
 *   touched starts from your last-used values.
 *
 * Wire-up: call attachDeck(deckId) where quiz-board already detects deck
 * changes (the lastDeckId check), BEFORE building slots.
 */

const DECK_KEY_PREFIX = 'quiz_settings_deck:';

@Injectable({providedIn: 'root'})
export class QuizSettingsService {

  readonly popoutZoom = this.persisted('quiz_popout_zoom', 1);
  readonly questionPosition = this.persisted<'above' | 'inline'>('quiz_question_position', 'above');
  readonly hintAutoCloseSeconds = this.persisted('quiz_hint_autoclose_s', 5);
  readonly hiraganaDebounceMs = this.persisted('quiz_hiragana_debounce_ms', 300);

  /**
   * How long a WRONG attempt stays in an answer field before the field empties
   * itself, so the next guess can be typed straight away. 0 switches it off.
   *
   * Deliberately separate from hiraganaDebounceMs: that one decides when typing
   * counts as "finished" and gets checked; this one starts counting only after
   * that check has come back wrong. Total time from last keystroke to empty
   * field is therefore debounce + this.
   */
  readonly wrongAnswerClearMs = this.persisted('quiz_wrong_clear_ms', 1500);

  readonly rewindRule = this.persisted<RewindRule>('quiz_rewind_rule', 'toAnchor');
  readonly historyNewestFirst = this.persisted('quiz_history_newest_first', false);

  /**
   * Card order of the attached deck. NOT a persisted global like the others:
   * "last used" is the wrong default here — shuffling deck A should not mean a
   * brand-new deck B opens shuffled. It lives only in the per-deck record, and
   * a deck that has never been touched starts in its original order.
   *
   * Change it through QuizEngine.setCardOrder(), which also re-lays the deck;
   * setting the signal alone only records the preference.
   */
  readonly cardOrder = signal<CardOrderMode>(DEFAULT_CARD_ORDER);

  /** Last size of the floating window (inner px). null: derive from zoom. Global, not per deck. */
  readonly popoutSize = this.persisted<{width: number; height: number} | null>('quiz_popout_size', null);

  private deckId: string | null = null;

  constructor() {
    // Mirror current values into the attached deck's override record.
    effect(() => {
      const snapshot: PerDeckSettings = {
        popoutZoom: this.popoutZoom(),
        questionPosition: this.questionPosition(),
        rewindRule: this.rewindRule(),
        hintAutoCloseSeconds: this.hintAutoCloseSeconds(),
        hiraganaDebounceMs: this.hiraganaDebounceMs(),
        wrongAnswerClearMs: this.wrongAnswerClearMs(),
        historyNewestFirst: this.historyNewestFirst(),
        cardOrder: this.cardOrder(),
      };
      if (this.deckId) {
        this.write(DECK_KEY_PREFIX + this.deckId, snapshot);
      }
    });
  }

  /**
   * How long the quiz sits idle before flushing progress to the server.
   * Was a hardcoded 5000 in SessionSyncService. Lower means less lost on a
   * hard crash and more requests; higher means the opposite. Below ~1000 the
   * request rate starts to matter on a fast typist's answer streak.
   */
  readonly sessionSyncDebounceMs = this.persisted('quiz_sync_debounce_ms', 5_000);

  /** Apply a deck's stored overrides (falls back to current globals). */
  attachDeck(deckId: string | null | undefined): void {
    this.deckId = null;            // pause mirroring while applying
    if (deckId) {
      const o = this.read<PerDeckSettings>(DECK_KEY_PREFIX + deckId);
      if (o?.popoutZoom != null) this.popoutZoom.set(o.popoutZoom);
      if (o?.questionPosition) this.questionPosition.set(o.questionPosition);
      if (o?.rewindRule) this.rewindRule.set(o.rewindRule);
      if (o?.hintAutoCloseSeconds != null) this.hintAutoCloseSeconds.set(o.hintAutoCloseSeconds);
      if (o?.hiraganaDebounceMs != null) this.hiraganaDebounceMs.set(o.hiraganaDebounceMs);
      if (o?.wrongAnswerClearMs != null) this.wrongAnswerClearMs.set(o.wrongAnswerClearMs);
      if (o?.historyNewestFirst != null) this.historyNewestFirst.set(o.historyNewestFirst);
      // No "keep the current value" branch: see the note on cardOrder.
      this.cardOrder.set(isCardOrderMode(o?.cardOrder) ? o.cardOrder : DEFAULT_CARD_ORDER);
    } else {
      this.cardOrder.set(DEFAULT_CARD_ORDER);
    }
    this.deckId = deckId ? deckId : null;
  }

  /** For deck export: the settings that travel with this deck. */
  snapshotForDeck(deckId: string): PerDeckSettings | null {
    return this.read<PerDeckSettings>(DECK_KEY_PREFIX + deckId);
  }

  /** For deck import: pre-seed settings for a deck. */
  storeForDeck(deckId: string, settings: PerDeckSettings): void {
    this.write(DECK_KEY_PREFIX + deckId, settings);
  }

  // ── internals ────────────────────────────────────────────────

  private persisted<T>(key: string, defaultValue: T): WritableSignal<T> {
    const s = signal<T>(this.read<T>(key) ?? defaultValue);
    effect(() => this.write(key, s()));
    return s;
  }

  private read<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? null : JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  private write(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch { /* storage disabled */ }
  }
}

export interface PerDeckSettings {
  popoutZoom?: number;
  questionPosition?: 'above' | 'inline';
  rewindRule?: RewindRule;
  hintAutoCloseSeconds?: number;
  hiraganaDebounceMs?: number;
  wrongAnswerClearMs?: number;
  historyNewestFirst?: boolean;
  cardOrder?: CardOrderMode;
}

