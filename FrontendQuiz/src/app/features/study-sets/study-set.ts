import {DeckContent} from '../../models/deck.model';
import {mapDeck} from '../quiz/model/quiz.model';
import {buildDeck} from '../quiz/utils/quiz-session/deck';
import {CardFilter, composeDeck, DeckSource} from './compose-deck';

const ID_PREFIX = 'set:';

/** The separators card-uid.ts uses: they do not occur in a deck name. */
const FIELD_SEP = '\u241F';
const PART_SEP = '\u241E';

/**
 * A study set is a selection of levels, taken from one or more decks.
 *
 * It holds references, not cards: the decks stay as they were imported, the
 * same level can be part of several sets, and removing a set removes nothing
 * from a deck. The cards are put together when the set is opened
 * (composeLevels).
 */
export interface StudySet {
  id: string;
  name: string;
  levels: LevelRef[];
  lastUsedAt: number;
}

/** One level of one deck. */
export interface LevelRef {
  deckId: string;
  level: number;
}

export interface LevelSummary {
  level: number;
  cards: number;
}

/**
 * The levels of a deck and how many cards each has, in the order the deck
 * first reaches them. Empty for a deck without levels.
 *
 * Built on the quiz's own level blocks rather than on the raw "Level" column,
 * so a deck has levels here exactly when the quiz board shows them.
 */
export function levelsOf(content: DeckContent): LevelSummary[] {
  const deck = buildDeck(mapDeck(content));
  if (!deck.hasLevels) return [];

  const cards = new Map<number, number>();
  for (const block of deck.blocks) {
    cards.set(block.level, (cards.get(block.level) ?? 0) + (block.end - block.start + 1));
  }
  return [...cards].map(([level, count]) => ({level, cards: count}));
}

/** A string that stands for one level of one deck, usable as a Map or Set key. */
export function levelKey(ref: LevelRef): string {
  return `${ref.deckId}${FIELD_SEP}${ref.level}`;
}

export function levelFilter(levels: readonly LevelRef[]): CardFilter {
  const wanted = new Set(levels.map(levelKey));
  return (card, source) => wanted.has(levelKey({deckId: source.deckId, level: card.level}));
}

/**
 * The deck a list of levels stands for.
 *
 * Decks appear in the order `levels` first names them; cards keep their
 * deck's order. A level whose deck is not among `sources` is skipped.
 */
export function composeLevels(levels: readonly LevelRef[], sources: readonly DeckSource[]): DeckContent {
  const byId = new Map(sources.map(source => [source.deckId, source]));
  const named = deckIdsOf(levels)
    .map(deckId => byId.get(deckId))
    .filter((source): source is DeckSource => source !== undefined);

  return composeDeck(named, levelFilter(levels));
}

/** The decks a list of levels draws on, each once, in the order first named. */
export function deckIdsOf(levels: readonly LevelRef[]): string[] {
  return [...new Set(levels.map(ref => ref.deckId))];
}

/**
 * The id a selection of levels is studied under: the key of its saved
 * position, its settings and its best times.
 *
 * Derived from the levels, so the same levels always open the same run,
 * whichever order they were ticked in. A different selection is a different
 * run and starts fresh.
 */
export function studySetId(levels: readonly LevelRef[]): string {
  const key = [...new Set(levels.map(levelKey))].sort().join(PART_SEP);
  return ID_PREFIX + fnv1a(key).toString(16).padStart(8, '0');
}

/** [11, 12, 13, 15] -> "11–13, 15". */
export function formatLevels(levels: readonly number[]): string {
  const sorted = [...new Set(levels)].sort((a, b) => a - b);
  const parts: string[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const first = sorted[i];
    while (i + 1 < sorted.length && sorted[i + 1] === sorted[i] + 1) i++;
    const last = sorted[i];
    parts.push(first === last ? `${first}` : `${first}–${last}`);
  }
  return parts.join(', ');
}

/** "WK Kanjis 11-20 · Levels 11–13", and "A · Level 9 + B · Level 11" across decks. */
export function studySetName(levels: readonly LevelRef[], deckName: (deckId: string) => string): string {
  return deckIdsOf(levels)
    .map(deckId => {
      const numbers = [...new Set(levels.filter(ref => ref.deckId === deckId).map(ref => ref.level))];
      return `${deckName(deckId)} · ${numbers.length === 1 ? 'Level' : 'Levels'} ${formatLevels(numbers)}`;
    })
    .join(' + ');
}

// ── internals ─────────────────────────────────────────────────────────────

/**
 * FNV-1a, 32-bit: the hash card-uid.ts uses for cards. One pass is enough
 * here, because it only has to tell a handful of sets apart.
 */
function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}
