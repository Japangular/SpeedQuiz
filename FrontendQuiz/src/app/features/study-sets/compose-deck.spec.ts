// Pure functions: no TestBed.

import {DeckContent, PropertyType} from '../../models/deck.model';
import {composeDeck, DeckSource, haveSameFields} from './compose-deck';

/** A deck in the shape the paste import produces: one row per [kanji, level]. */
function deck(deckId: string, rows: [kanji: string, level: number][]): DeckSource {
  const content: DeckContent = {
    properties: {
      Kanji: PropertyType.Question,
      Meaning: PropertyType.Answer,
      Level: PropertyType.Info,
    },
    cards: rows.map(([kanji, level]) => ({Kanji: kanji, Meaning: `${kanji}-meaning`, Level: String(level)})),
  };
  return {deckId, content};
}

const kanji = (content: DeckContent) => content.cards.map(card => card['Kanji']);

describe('composeDeck', () => {
  const first = deck('first', [['一', 1], ['二', 1], ['三', 2]]);
  const second = deck('second', [['四', 3], ['五', 3]]);

  it('keeps the cards the filter accepts, in their deck order', () => {
    const composed = composeDeck([first], card => card.question !== '二');
    expect(kanji(composed)).toEqual(['一', '三']);
  });

  it('takes the decks in the order given', () => {
    expect(kanji(composeDeck([second, first], () => true))).toEqual(['四', '五', '一', '二', '三']);
  });

  it('hands the filter the card as the quiz sees it, and the deck it is from', () => {
    const composed = composeDeck([first, second], (card, source) => source.deckId === 'first' && card.level === 1);
    expect(kanji(composed)).toEqual(['一', '二']);
  });

  it('returns the rows unchanged, level column included', () => {
    const composed = composeDeck([first], card => card.level === 2);
    expect(composed.cards).toEqual([{Kanji: '三', Meaning: '三-meaning', Level: '2'}]);
    expect(composed.properties).toEqual(first.content.properties);
  });

  it('does not change the decks it reads from', () => {
    const before = JSON.stringify(first.content);
    composeDeck([first], card => card.level === 1);
    expect(JSON.stringify(first.content)).toBe(before);
  });

  it('is an empty deck when nothing is accepted', () => {
    expect(composeDeck([first, second], () => false)).toEqual({properties: {}, cards: []});
  });

  it('lets the first deck decide what a shared field name means', () => {
    const other: DeckSource = {
      deckId: 'other',
      content: {
        properties: {Kanji: PropertyType.Question, Meaning: PropertyType.Hint, Reading: PropertyType.Hiragana},
        cards: [{Kanji: '六', Meaning: 'six', Reading: 'ろく'}],
      },
    };

    const composed = composeDeck([first, other], () => true);
    expect(composed.properties['Meaning']).toBe(PropertyType.Answer);
    expect(composed.properties['Reading']).toBe(PropertyType.Hiragana);
  });

  it('gives a deck that contributes no card no say over the fields', () => {
    const unused: DeckSource = {
      deckId: 'unused',
      content: {properties: {Meaning: PropertyType.Hint}, cards: [{Meaning: 'x'}]},
    };

    const composed = composeDeck([unused, first], (_, source) => source.deckId === 'first');
    expect(composed.properties['Meaning']).toBe(PropertyType.Answer);
  });
});

describe('haveSameFields', () => {
  const base = deck('a', [['一', 1]]);

  it('is true for no deck and for a single deck', () => {
    expect(haveSameFields([])).toBeTrue();
    expect(haveSameFields([base])).toBeTrue();
  });

  it('is true when the same fields are listed in another order', () => {
    const reordered: DeckSource = {
      deckId: 'b',
      content: {
        properties: {Level: PropertyType.Info, Meaning: PropertyType.Answer, Kanji: PropertyType.Question},
        cards: [],
      },
    };
    expect(haveSameFields([base, reordered])).toBeTrue();
  });

  it('is false when a deck has another field', () => {
    const extra: DeckSource = {
      deckId: 'b',
      content: {properties: {...base.content.properties, Reading: PropertyType.Hiragana}, cards: []},
    };
    expect(haveSameFields([base, extra])).toBeFalse();
  });

  it('is false when a field has another role', () => {
    const otherRole: DeckSource = {
      deckId: 'b',
      content: {properties: {...base.content.properties, Meaning: PropertyType.Hint}, cards: []},
    };
    expect(haveSameFields([base, otherRole])).toBeFalse();
  });
});
