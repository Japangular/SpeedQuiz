// Pure functions: no TestBed.

import {DeckContent, PropertyType} from '../../models/deck.model';
import {mapDeck} from '../quiz/model/quiz.model';
import {buildDeck} from '../quiz/utils/quiz-session/deck';
import {DeckSource} from './compose-deck';
import {
  composeLevels,
  deckIdsOf,
  formatLevels,
  levelsOf,
  LevelRef,
  studySetId,
  studySetName,
} from './study-set';

/** `cardsPerLevel` cards for every level in `levels`, in that order. */
function leveledDeck(deckId: string, levels: number[], cardsPerLevel = 2): DeckSource {
  const cards = levels.flatMap(level =>
    Array.from({length: cardsPerLevel}, (_, i) => ({
      Kanji: `${deckId}-L${level}-${i}`,
      Meaning: `meaning of ${deckId}-L${level}-${i}`,
      Level: String(level),
    })));

  return {
    deckId,
    content: {
      properties: {Kanji: PropertyType.Question, Meaning: PropertyType.Answer, Level: PropertyType.Info},
      cards,
    },
  };
}

const ref = (deckId: string, level: number): LevelRef => ({deckId, level});
const kanji = (content: DeckContent) => content.cards.map(card => card['Kanji']);

describe('levelsOf', () => {
  it('lists each level with its card count, in deck order', () => {
    const content = leveledDeck('wk', [11, 12, 13], 3).content;
    expect(levelsOf(content)).toEqual([
      {level: 11, cards: 3},
      {level: 12, cards: 3},
      {level: 13, cards: 3},
    ]);
  });

  it('counts a level once when its cards are not all in one run', () => {
    const content = leveledDeck('wk', [1, 2, 1]).content;
    expect(levelsOf(content)).toEqual([{level: 1, cards: 4}, {level: 2, cards: 2}]);
  });

  it('is empty for a deck without a level column', () => {
    const content: DeckContent = {
      properties: {front: PropertyType.Question, back: PropertyType.Answer},
      cards: [{front: 'a', back: 'b'}, {front: 'c', back: 'd'}],
    };
    expect(levelsOf(content)).toEqual([]);
  });

  it('is empty for an empty deck', () => {
    expect(levelsOf({properties: {}, cards: []})).toEqual([]);
  });
});

describe('composeLevels', () => {
  const first = leveledDeck('first', [9, 10]);
  const second = leveledDeck('second', [11, 12, 13]);

  it('takes exactly the named levels', () => {
    const composed = composeLevels([ref('second', 11), ref('second', 13)], [first, second]);
    expect(kanji(composed)).toEqual(['second-L11-0', 'second-L11-1', 'second-L13-0', 'second-L13-1']);
  });

  it('leaves out a deck that is not named, even if it has that level', () => {
    const twin = leveledDeck('twin', [11]);
    const composed = composeLevels([ref('twin', 11)], [second, twin]);
    expect(kanji(composed)).toEqual(['twin-L11-0', 'twin-L11-1']);
  });

  it('takes a level only from the deck it is named for', () => {
    // Two decks that number their levels alike, as a kanji and a vocabulary deck do.
    const left = leveledDeck('left', [1, 2]);
    const right = leveledDeck('right', [1, 2]);

    const composed = composeLevels([ref('left', 1), ref('right', 2)], [left, right]);

    expect(kanji(composed)).toEqual(['left-L1-0', 'left-L1-1', 'right-L2-0', 'right-L2-1']);
  });

  it('puts the decks in the order the levels first name them', () => {
    const composed = composeLevels([ref('second', 11), ref('first', 10)], [first, second]);
    expect(kanji(composed)).toEqual(['second-L11-0', 'second-L11-1', 'first-L10-0', 'first-L10-1']);
  });

  it('keeps a deck in its own order whatever order its levels are named in', () => {
    const composed = composeLevels([ref('second', 13), ref('second', 11)], [second]);
    expect(kanji(composed)).toEqual(['second-L11-0', 'second-L11-1', 'second-L13-0', 'second-L13-1']);
  });

  it('skips a level whose deck is not there', () => {
    const composed = composeLevels([ref('gone', 1), ref('first', 9)], [first]);
    expect(kanji(composed)).toEqual(['first-L9-0', 'first-L9-1']);
  });

  it('gives the quiz a deck that still has its level blocks', () => {
    const composed = composeLevels([ref('first', 10), ref('second', 11), ref('second', 12)], [first, second]);
    const deck = buildDeck(mapDeck(composed));

    expect(deck.hasLevels).toBeTrue();
    expect(deck.blocks.map(block => block.level)).toEqual([10, 11, 12]);
  });
});

describe('deckIdsOf', () => {
  it('names each deck once, in the order first met', () => {
    expect(deckIdsOf([ref('b', 1), ref('a', 1), ref('b', 2)])).toEqual(['b', 'a']);
  });
});

describe('studySetId', () => {
  it('is the same for the same levels in any order', () => {
    const forwards = studySetId([ref('wk', 11), ref('wk', 12), ref('wk', 13)]);
    const backwards = studySetId([ref('wk', 13), ref('wk', 12), ref('wk', 11)]);
    expect(forwards).toBe(backwards);
  });

  it('ignores a level named twice', () => {
    expect(studySetId([ref('wk', 11), ref('wk', 11)])).toBe(studySetId([ref('wk', 11)]));
  });

  it('differs when a level is added', () => {
    expect(studySetId([ref('wk', 11), ref('wk', 12)])).not.toBe(studySetId([ref('wk', 11)]));
  });

  it('differs for the same level number in another deck', () => {
    expect(studySetId([ref('kanji', 11)])).not.toBe(studySetId([ref('vocab', 11)]));
  });

  it('cannot be mistaken for the id of a deck on the server', () => {
    expect(studySetId([ref('user:WK Kanjis 11-20', 11)])).toMatch(/^set:[0-9a-f]{8}$/);
  });
});

describe('formatLevels', () => {
  it('writes a run of levels as a range', () => {
    expect(formatLevels([11, 12, 13])).toBe('11–13');
  });

  it('lists what does not form a run', () => {
    expect(formatLevels([11, 12, 13, 15, 17, 18])).toBe('11–13, 15, 17–18');
  });

  it('sorts first and drops repeats', () => {
    expect(formatLevels([3, 1, 2, 2])).toBe('1–3');
  });

  it('handles one level and none', () => {
    expect(formatLevels([7])).toBe('7');
    expect(formatLevels([])).toBe('');
  });
});

describe('studySetName', () => {
  const names: Record<string, string> = {a: 'WK Kanjis 01-10', b: 'WK Kanjis 11-20'};
  const nameOf = (deckId: string) => names[deckId] ?? deckId;

  it('names the deck and its levels', () => {
    expect(studySetName([ref('b', 11), ref('b', 12), ref('b', 13)], nameOf)).toBe('WK Kanjis 11-20 · Levels 11–13');
  });

  it('says "Level" for a single one', () => {
    expect(studySetName([ref('b', 11)], nameOf)).toBe('WK Kanjis 11-20 · Level 11');
  });

  it('joins several decks', () => {
    expect(studySetName([ref('a', 9), ref('a', 10), ref('b', 11)], nameOf))
      .toBe('WK Kanjis 01-10 · Levels 9–10 + WK Kanjis 11-20 · Level 11');
  });
});
