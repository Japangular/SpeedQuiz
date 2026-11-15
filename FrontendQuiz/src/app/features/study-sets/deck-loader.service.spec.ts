import {TestBed} from '@angular/core/testing';
import {firstValueFrom, Observable, of, throwError} from 'rxjs';

import {DeckContent, PropertyType} from '../../models/deck.model';
import {DeckShelfService} from '../deck-shelf/deck-shelf.service';
import {DeckLoaderService} from './deck-loader.service';
import {LevelRef} from './study-set';
import {StudySetService} from './study-set.service';

const STORAGE_KEY = 'study_sets';

function leveledDeck(name: string, levels: number[]): DeckContent {
  return {
    properties: {Kanji: PropertyType.Question, Meaning: PropertyType.Answer, Level: PropertyType.Info},
    cards: levels.map(level => ({Kanji: `${name}-L${level}`, Meaning: `meaning ${level}`, Level: String(level)})),
  };
}

/** The server: two decks, and a count of how often each was fetched. */
class FakeShelf {
  readonly decks: Record<string, DeckContent> = {
    'user:first': leveledDeck('first', [9, 10]),
    'user:second': leveledDeck('second', [11, 12, 13]),
  };
  readonly requested: string[] = [];

  loadDeck(deckId: string): Observable<DeckContent> {
    this.requested.push(deckId);
    const deck = this.decks[deckId];
    return deck ? of(deck) : throwError(() => new Error(`404 ${deckId}`));
  }
}

const ref = (deckId: string, level: number): LevelRef => ({deckId, level});
const kanji = (content: DeckContent) => content.cards.map(card => card['Kanji']);

describe('DeckLoaderService', () => {
  let loader: DeckLoaderService;
  let shelf: FakeShelf;
  let sets: StudySetService;

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    shelf = new FakeShelf();
    TestBed.configureTestingModule({
      providers: [{provide: DeckShelfService, useValue: shelf}],
    });
    loader = TestBed.inject(DeckLoaderService);
    sets = TestBed.inject(StudySetService);
  });

  afterEach(() => localStorage.removeItem(STORAGE_KEY));

  it('hands an ordinary deck id straight to the server', async () => {
    const content = await firstValueFrom(loader.load('user:first'));

    expect(content).toBe(shelf.decks['user:first']);
    expect(shelf.requested).toEqual(['user:first']);
  });

  it('puts a study set together from the decks it names', async () => {
    const set = sets.remember([ref('user:first', 10), ref('user:second', 11), ref('user:second', 12)], 'mixed');

    const content = await firstValueFrom(loader.load(set.id));

    expect(kanji(content)).toEqual(['first-L10', 'second-L11', 'second-L12']);
  });

  it('fetches each deck of a set once', async () => {
    const set = sets.remember([ref('user:second', 11), ref('user:second', 12), ref('user:second', 13)], 'second');

    await firstValueFrom(loader.load(set.id));

    expect(shelf.requested).toEqual(['user:second']);
  });

  it('fails when a deck of the set is gone, like any deck that is gone', async () => {
    const set = sets.remember([ref('user:first', 9), ref('user:deleted', 1)], 'broken');

    await expectAsync(firstValueFrom(loader.load(set.id))).toBeRejected();
  });

  it('asks the server about a set id it has never heard of', async () => {
    await expectAsync(firstValueFrom(loader.load('set:0badc0de'))).toBeRejected();
    expect(shelf.requested).toEqual(['set:0badc0de']);
  });

  it('answers with an empty deck for no levels at all, without asking the server', async () => {
    const content = await firstValueFrom(loader.loadLevels([]));

    expect(content).toEqual({properties: {}, cards: []});
    expect(shelf.requested).toEqual([]);
  });
});
