import {TestBed} from '@angular/core/testing';
import {provideRouter, Router} from '@angular/router';
import {BehaviorSubject, Observable, of, throwError} from 'rxjs';

import {DeckContent, DeckInfo, PropertyType} from '../../models/deck.model';
import {DeckStore} from '../../store/deck.store';
import {LocalProfileService} from '../../user-store-management/local-profile.service';
import {DeckShelfService} from '../deck-shelf/deck-shelf.service';
import {studySetId} from '../study-sets/study-set';
import {StudySetService} from '../study-sets/study-set.service';
import {LevelPickerComponent} from './level-picker.component';

const STORAGE_KEYS = ['study_sets', 'japangular_last_deck'];

/** Two cards for every level in `levels`. */
function leveled(name: string, levels: number[]): DeckContent {
  return {
    properties: {Kanji: PropertyType.Question, Meaning: PropertyType.Answer, Level: PropertyType.Info},
    cards: levels.flatMap(level => [0, 1].map(i => ({
      Kanji: `${name}-L${level}-${i}`, Meaning: `meaning ${level}-${i}`, Level: String(level),
    }))),
  };
}

const user = (name: string): DeckInfo => ({id: `user:${name}`, name, attribution: 'user'});

class FakeShelf {
  overview: DeckInfo[] = [
    {id: 'jlpt-n5', name: 'JLPT N5 Vocabulary', attribution: 'JLPT study lists by Tanos'},
    user('WK 01-10'),
    user('WK 11-20'),
    user('Notes'),
    user('Vocab'),
  ];
  contents: Record<string, DeckContent> = {
    'user:WK 01-10': leveled('a', [9, 10]),
    'user:WK 11-20': leveled('b', [11, 12, 13]),
    'user:Notes': {
      properties: {front: PropertyType.Question, back: PropertyType.Answer},
      cards: [{front: 'q1', back: 'a1'}, {front: 'q2', back: 'a2'}],
    },
    'user:Vocab': {
      properties: {Word: PropertyType.Question, Reading: PropertyType.Hiragana, Level: PropertyType.Info},
      cards: [{Word: 'w1', Reading: 'r1', Level: '1'}, {Word: 'w2', Reading: 'r2', Level: '1'}],
    },
  };
  requested: string[] = [];

  getDeckOverview(): Observable<DeckInfo[]> {
    return of(this.overview);
  }

  loadDeck(deckId: string): Observable<DeckContent> {
    this.requested.push(deckId);
    const content = this.contents[deckId];
    return content ? of(content) : throwError(() => new Error(`404 ${deckId}`));
  }
}

describe('LevelPickerComponent', () => {
  let shelf: FakeShelf;
  let store: {loadDeck: jasmine.Spy};
  let navigate: jasmine.Spy;

  function create(): LevelPickerComponent {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {provide: DeckShelfService, useValue: shelf},
        {provide: DeckStore, useValue: store},
        {provide: LocalProfileService, useValue: {profile$: new BehaviorSubject({token: 't', displayName: 'a'})}},
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    // The fakes answer synchronously, so the page is loaded as soon as it exists.
    return TestBed.createComponent(LevelPickerComponent).componentInstance;
  }

  beforeEach(() => {
    STORAGE_KEYS.forEach(key => localStorage.removeItem(key));
    shelf = new FakeShelf();
    store = {loadDeck: jasmine.createSpy('loadDeck')};
  });

  afterEach(() => STORAGE_KEYS.forEach(key => localStorage.removeItem(key)));

  it('lists the decks that have levels, and says how many do not', () => {
    const page = create();

    expect(page.loading()).toBeFalse();
    expect(page.decks().map(deck => deck.name)).toEqual(['WK 01-10', 'WK 11-20', 'Vocab']);
    expect(page.decks()[1].levels).toEqual([{level: 11, cards: 2}, {level: 12, cards: 2}, {level: 13, cards: 2}]);
    expect(page.withoutLevels()).toBe(1);
  });

  it('does not download the built-in decks to look for levels', () => {
    create();
    expect(shelf.requested).not.toContain('jlpt-n5');
  });

  it('leaves out a deck that fails to load and still shows the rest', () => {
    delete shelf.contents['user:WK 01-10'];
    const page = create();

    expect(page.decks().map(deck => deck.name)).toEqual(['WK 11-20', 'Vocab']);
    expect(page.failed()).toBe(1);
    expect(page.error()).toBeNull();
  });

  it('reports an error when the deck list cannot be loaded', () => {
    shelf.getDeckOverview = () => throwError(() => new Error('offline'));
    const page = create();

    expect(page.error()).toContain('Could not load');
    expect(page.loading()).toBeFalse();
  });

  it('keeps the selection in page order, whatever order it was ticked in', () => {
    const page = create();
    page.setTicked('user:WK 11-20', 12, true);
    page.setTicked('user:WK 01-10', 10, true);
    page.setTicked('user:WK 11-20', 11, true);

    expect(page.selection()).toEqual([
      {deckId: 'user:WK 01-10', level: 10},
      {deckId: 'user:WK 11-20', level: 11},
      {deckId: 'user:WK 11-20', level: 12},
    ]);
    expect(page.selectedCards()).toBe(6);
    expect(page.canStart()).toBeTrue();
  });

  it('ticks and clears a whole deck', () => {
    const page = create();
    const deck = page.decks()[1];

    page.setDeckTicked(deck, true);
    expect(page.tickedIn(deck)).toBe(3);

    page.setDeckTicked(deck, false);
    expect(page.selection()).toEqual([]);
    expect(page.canStart()).toBeFalse();
  });

  it('Quiz puts the ticked levels into the quiz as a study set', () => {
    const page = create();
    page.setTicked('user:WK 11-20', 11, true);
    page.setTicked('user:WK 11-20', 12, true);

    page.study('quiz');

    const id = studySetId([{deckId: 'user:WK 11-20', level: 11}, {deckId: 'user:WK 11-20', level: 12}]);
    const [content, name, deckId] = store.loadDeck.calls.mostRecent().args as [DeckContent, string, string];
    expect(content.cards.map(card => card['Kanji'])).toEqual(['b-L11-0', 'b-L11-1', 'b-L12-0', 'b-L12-1']);
    expect(name).toBe('WK 11-20 · Levels 11–12');
    expect(deckId).toBe(id);
    expect(navigate).toHaveBeenCalledWith(['/quiz']);

    // Remembered, so the list shows it and a reload can restore it.
    expect(TestBed.inject(StudySetService).find(id)?.name).toBe(name);
    expect(JSON.parse(localStorage.getItem('japangular_last_deck')!)).toEqual({deckId: id, deckName: name});
  });

  it('Learn opens the same set on the learn route, with its name', () => {
    const page = create();
    page.setTicked('user:WK 01-10', 9, true);

    page.study('learn');

    const id = studySetId([{deckId: 'user:WK 01-10', level: 9}]);
    expect(store.loadDeck).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/learn', id], {state: {deckName: 'WK 01-10 · Level 9'}});
  });

  it('does nothing when no level is ticked', () => {
    const page = create();

    page.study('quiz');

    expect(store.loadDeck).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('will not put decks with different fields into one set', () => {
    const page = create();
    page.setTicked('user:WK 01-10', 9, true);
    page.setTicked('user:Vocab', 1, true);

    expect(page.combinable()).toBeFalse();
    page.study('quiz');
    expect(store.loadDeck).not.toHaveBeenCalled();
  });

  it('opens a listed set again, and ticks its levels on request', () => {
    const levels = [{deckId: 'user:WK 11-20', level: 13}];
    const page = create();
    const set = TestBed.inject(StudySetService).remember(levels, 'Thirteen');

    expect(page.setRows()).toEqual([{set, cards: 2, available: true}]);

    page.studySet(set, 'quiz');
    expect(store.loadDeck.calls.mostRecent().args[1]).toBe('Thirteen');
    expect(store.loadDeck.calls.mostRecent().args[2]).toBe(set.id);

    page.adjust(set);
    expect(page.selection()).toEqual(levels);
  });

  it('marks a set as unavailable when a deck it uses is not there', () => {
    const page = create();
    TestBed.inject(StudySetService).remember([{deckId: 'user:Deleted', level: 1}], 'Gone');

    expect(page.setRows()[0].available).toBeFalse();
    expect(page.setRows()[0].cards).toBe(0);
  });
});
