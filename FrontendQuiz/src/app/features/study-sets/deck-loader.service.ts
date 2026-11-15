import {inject, Injectable} from '@angular/core';
import {forkJoin, map, Observable, of} from 'rxjs';

import {DeckContent} from '../../models/deck.model';
import {DeckShelfService} from '../deck-shelf/deck-shelf.service';
import {composeLevels, deckIdsOf, LevelRef} from './study-set';
import {StudySetService} from './study-set.service';

/**
 * Turns an id into cards, for anything the quiz or Learn can be asked to
 * open: a deck on the server, or a study set put together from several.
 *
 * It exists so that nothing that restores a deck from its id (the quiz after
 * a reload, Learn opened by its URL) has to know which of the two the id is.
 */
@Injectable({providedIn: 'root'})
export class DeckLoaderService {
  private readonly shelf = inject(DeckShelfService);
  private readonly studySets = inject(StudySetService);

  load(id: string): Observable<DeckContent> {
    const set = this.studySets.find(id);
    return set ? this.loadLevels(set.levels) : this.shelf.loadDeck(id);
  }

  /** Fetches each deck the levels draw on once, then cuts the levels out. */
  loadLevels(levels: readonly LevelRef[]): Observable<DeckContent> {
    const deckIds = deckIdsOf(levels);
    // forkJoin of nothing completes without a value; an empty deck is the honest answer.
    if (deckIds.length === 0) return of({properties: {}, cards: []});

    return forkJoin(
      deckIds.map(deckId => this.shelf.loadDeck(deckId).pipe(map(content => ({deckId, content})))),
    ).pipe(
      map(sources => composeLevels(levels, sources)),
    );
  }
}
