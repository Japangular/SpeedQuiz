import {PropertyType} from '../../../models/deck.model';
import {FieldOrderService} from './field-order.service';

const KIND_PREFIX = 'quiz_field_order_kind:';
const PER_DECK_PREFIX = 'quiz_field_order:';

/** A kanji deck as it comes back from the server: the meaning is listed before the reading. */
const kanjiDeck = {
  Kanji: PropertyType.Question,
  Level: PropertyType.Info,
  Meaning: PropertyType.Answer,
  Hiragana: PropertyType.Hiragana,
};

/** Another deck of the same kind: other question, same two answer fields, listed the other way round. */
const vocabDeck = {
  Vocab: PropertyType.Question,
  Hiragana: PropertyType.Hiragana,
  Meaning: PropertyType.Answer,
};

describe('FieldOrderService', () => {
  const clearStorage = () => Object.keys(localStorage)
    .filter(key => key.startsWith(KIND_PREFIX) || key.startsWith(PER_DECK_PREFIX))
    .forEach(key => localStorage.removeItem(key));

  /** A fresh service reading whatever is in storage: a reload in miniature. No dependencies, so no TestBed. */
  const boot = () => new FieldOrderService();

  beforeEach(clearStorage);
  afterEach(clearStorage);

  describe('a kind of deck nobody has arranged yet', () => {
    it('keeps the order the deck lists its fields in', () => {
      expect(boot().orderedAnswerFields(kanjiDeck)).toEqual(['Meaning', 'Hiragana']);
      expect(boot().orderedAnswerFields(vocabDeck)).toEqual(['Hiragana', 'Meaning']);
    });

    it('puts no field first because of what it holds', () => {
      const greek = {Word: PropertyType.Question, English: PropertyType.Answer, Kana: PropertyType.Hiragana};
      expect(boot().orderedAnswerFields(greek)).toEqual(['English', 'Kana']);
    });

    it('leaves out fields that are not answered', () => {
      const properties = {...kanjiDeck, Tip: PropertyType.Hint};
      expect(boot().orderedAnswerFields(properties)).toEqual(['Meaning', 'Hiragana']);
    });

    it('still asks a lower-case "reading" before "meaning", as it always did', () => {
      const properties = {question: PropertyType.Question, meaning: PropertyType.Answer, reading: PropertyType.Answer};
      expect(boot().orderedAnswerFields(properties)).toEqual(['reading', 'meaning']);
    });
  });

  describe('an order the user chose', () => {
    it('is used for the deck it was chosen on', () => {
      const service = boot();
      service.saveOrder(['Hiragana', 'Meaning']);

      expect(service.orderedAnswerFields(kanjiDeck)).toEqual(['Hiragana', 'Meaning']);
    });

    it('holds for every deck with the same answer fields', () => {
      const service = boot();
      service.saveOrder(['Meaning', 'Hiragana']);

      expect(service.orderedAnswerFields(kanjiDeck)).toEqual(['Meaning', 'Hiragana']);
      expect(service.orderedAnswerFields(vocabDeck)).toEqual(['Meaning', 'Hiragana']);
    });

    it('does not touch a deck with other answer fields', () => {
      const service = boot();
      service.saveOrder(['Hiragana', 'Meaning']);

      const withExample = {...kanjiDeck, Example: PropertyType.Answer};
      expect(service.orderedAnswerFields(withExample)).toEqual(['Meaning', 'Hiragana', 'Example']);
    });

    it('is replaced by a later choice', () => {
      const service = boot();
      service.saveOrder(['Hiragana', 'Meaning']);
      service.saveOrder(['Meaning', 'Hiragana']);

      expect(service.orderedAnswerFields(vocabDeck)).toEqual(['Meaning', 'Hiragana']);
    });

    it('survives a reload', () => {
      boot().saveOrder(['Hiragana', 'Meaning']);

      expect(boot().orderedAnswerFields(kanjiDeck)).toEqual(['Hiragana', 'Meaning']);
    });

    it('is what the import step starts from for a new deck of that kind', () => {
      const service = boot();
      service.saveOrder(['Hiragana', 'Meaning']);

      expect(service.orderFor(['Meaning', 'Hiragana'])).toEqual(['Hiragana', 'Meaning']);
    });

    it('is ignored when storage holds something else under its key', () => {
      localStorage.setItem(KIND_PREFIX + '["Hiragana","Meaning"]', '["Hiragana","Onyomi"]');
      expect(boot().orderedAnswerFields(kanjiDeck)).toEqual(['Meaning', 'Hiragana']);

      localStorage.setItem(KIND_PREFIX + '["Hiragana","Meaning"]', '{not json');
      expect(boot().orderedAnswerFields(kanjiDeck)).toEqual(['Meaning', 'Hiragana']);
    });

    it('is not saved when there is nothing to order', () => {
      boot().saveOrder([]);
      expect(Object.keys(localStorage).some(key => key.startsWith(KIND_PREFIX))).toBeFalse();
    });
  });

  describe('orders saved per deck by earlier versions', () => {
    const savePerDeck = (deckId: string, order: string[]) =>
      localStorage.setItem(PER_DECK_PREFIX + deckId, JSON.stringify(order));

    it('become the order of their kind of deck, so they reach decks never arranged', () => {
      savePerDeck('user:WK Kanjis 01-10', ['Hiragana', 'Meaning']);

      // A deck of the same kind that was never opened, and a study set that did not exist yet.
      expect(boot().orderedAnswerFields(kanjiDeck)).toEqual(['Hiragana', 'Meaning']);
      expect(boot().orderedAnswerFields(vocabDeck)).toEqual(['Hiragana', 'Meaning']);
    });

    it('go with the order most decks of the kind use when they disagree', () => {
      savePerDeck('user:A', ['Meaning', 'Hiragana']);
      savePerDeck('user:B', ['Hiragana', 'Meaning']);
      savePerDeck('user:C', ['Hiragana', 'Meaning']);

      expect(boot().orderedAnswerFields(kanjiDeck)).toEqual(['Hiragana', 'Meaning']);
    });

    it('do not replace an order already chosen for the kind', () => {
      boot().saveOrder(['Meaning', 'Hiragana']);
      savePerDeck('user:A', ['Hiragana', 'Meaning']);

      expect(boot().orderedAnswerFields(kanjiDeck)).toEqual(['Meaning', 'Hiragana']);
    });

    it('are kept apart by kind', () => {
      savePerDeck('user:Kanji', ['Hiragana', 'Meaning']);
      savePerDeck('user:Other', ['back', 'extra']);

      const service = boot();
      expect(service.orderFor(['Meaning', 'Hiragana'])).toEqual(['Hiragana', 'Meaning']);
      expect(service.orderFor(['extra', 'back'])).toEqual(['back', 'extra']);
    });

    it('are left where they are, and junk among them is skipped', () => {
      savePerDeck('user:A', ['Hiragana', 'Meaning']);
      localStorage.setItem(PER_DECK_PREFIX + 'user:Broken', '{not json');
      localStorage.setItem(PER_DECK_PREFIX + 'user:Empty', '[]');

      expect(boot().orderedAnswerFields(kanjiDeck)).toEqual(['Hiragana', 'Meaning']);
      expect(localStorage.getItem(PER_DECK_PREFIX + 'user:A')).toBe('["Hiragana","Meaning"]');
    });
  });
});
