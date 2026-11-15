import {DatePipe} from '@angular/common';
import {Component, computed, inject, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {MatAnchor, MatButton, MatIconButton} from '@angular/material/button';
import {MatCard} from '@angular/material/card';
import {MatCheckbox} from '@angular/material/checkbox';
import {MatExpansionModule} from '@angular/material/expansion';
import {MatIcon} from '@angular/material/icon';
import {MatProgressBar} from '@angular/material/progress-bar';
import {MatSnackBar} from '@angular/material/snack-bar';
import {MatTooltip} from '@angular/material/tooltip';
import {Router, RouterLink} from '@angular/router';
import {catchError, filter, forkJoin, map, Observable, of, switchMap, take} from 'rxjs';

import {DeckInfo} from '../../models/deck.model';
import {DeckStore} from '../../store/deck.store';
import {LocalProfileService} from '../../user-store-management/local-profile.service';
import {DeckShelfService} from '../deck-shelf/deck-shelf.service';
import {LearnArrival} from '../learn/learn-navigation';
import {DeckSource, haveSameFields} from '../study-sets/compose-deck';
import {
  composeLevels,
  deckIdsOf,
  levelKey,
  LevelRef,
  levelsOf,
  LevelSummary,
  StudySet,
  studySetName,
} from '../study-sets/study-set';
import {StudySetService} from '../study-sets/study-set.service';

/** Same key and shape DeckShelfComponent.loadDeck writes; DeckStore restores the quiz's deck from it on reload. */
const LAST_DECK_KEY = 'japangular_last_deck';

type StudyMode = 'learn' | 'quiz';

/** A deck that has levels, with its cards at hand so a selection can be put together without another request. */
interface LeveledDeck extends DeckSource {
  name: string;
  levels: LevelSummary[];
}

interface LoadedDecks {
  decks: LeveledDeck[];
  withoutLevels: number;
  failed: number;
}

interface SetRow {
  set: StudySet;
  cards: number;
  /** False when a deck the set draws on is missing here, or its levels are gone. */
  available: boolean;
}

/**
 * Pick levels out of your decks and study just those.
 *
 * The deck shelf opens a deck as a whole. This page opens a part of one, or
 * parts of several: tick levels, then Learn or Quiz. What is opened is a
 * study set (see study-set.ts): the selection is remembered, so it can be
 * continued later, and the decks themselves are never changed.
 *
 * Quiz and Learn do not know the difference. They get a deck with a name and
 * an id from DeckStore, exactly as they do from the shelf.
 */
@Component({
  selector: 'app-level-picker',
  standalone: true,
  imports: [
    DatePipe, RouterLink,
    MatAnchor, MatButton, MatIconButton, MatCard, MatCheckbox, MatExpansionModule,
    MatIcon, MatProgressBar, MatTooltip,
  ],
  templateUrl: './level-picker.component.html',
  styleUrl: './level-picker.component.css',
})
export class LevelPickerComponent {
  private readonly shelf = inject(DeckShelfService);
  private readonly profiles = inject(LocalProfileService);
  private readonly deckStore = inject(DeckStore);
  private readonly studySets = inject(StudySetService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly decks = signal<LeveledDeck[]>([]);
  /** Decks left off the page, so their absence is explained rather than silent. */
  readonly withoutLevels = signal(0);
  readonly failed = signal(0);

  /** levelKey() of every ticked level. */
  private readonly ticked = signal<ReadonlySet<string>>(new Set());

  /** The ticked levels in page order: decks top to bottom, levels as their deck lists them. */
  readonly selection = computed<LevelRef[]>(() => {
    const ticked = this.ticked();
    return this.decks().flatMap(deck => deck.levels
      .map(({level}) => ({deckId: deck.deckId, level}))
      .filter(ref => ticked.has(levelKey(ref))));
  });

  readonly selectedCards = computed(() => this.cardsIn(this.selection()));

  /** False when the ticked levels come from decks that name their fields differently. */
  readonly combinable = computed(() => this.fieldsMatch(this.selection()));

  readonly canStart = computed(() => this.selection().length > 0 && this.combinable());

  readonly setRows = computed<SetRow[]>(() => this.studySets.sets().map(set => {
    const cards = this.cardsIn(set.levels);
    const decksHere = deckIdsOf(set.levels).every(deckId => this.deckById().has(deckId));
    return {set, cards, available: decksHere && cards > 0 && this.fieldsMatch(set.levels)};
  }));

  private readonly deckById = computed(() => new Map(this.decks().map(deck => [deck.deckId, deck])));

  private readonly cardsByLevel = computed(() => new Map(
    this.decks().flatMap(deck => deck.levels.map(
      ({level, cards}) => [levelKey({deckId: deck.deckId, level}), cards] as const)),
  ));

  constructor() {
    // Same gate as the shelf: no request before there is a profile to send it as.
    this.profiles.profile$.pipe(
      filter(profile => profile != null),
      take(1),
      switchMap(() => this.shelf.getDeckOverview()),
      switchMap(decks => this.loadLeveled(decks.filter(canHaveLevels))),
      takeUntilDestroyed(),
    ).subscribe({
      next: ({decks, withoutLevels, failed}) => {
        this.decks.set(decks);
        this.withoutLevels.set(withoutLevels);
        this.failed.set(failed);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load your decks. Please try again later.');
        this.loading.set(false);
      },
    });
  }

  // ── ticking levels ────────────────────────────────────────────────────────

  isTicked(deckId: string, level: number): boolean {
    return this.ticked().has(levelKey({deckId, level}));
  }

  tickedIn(deck: LeveledDeck): number {
    return deck.levels.filter(({level}) => this.isTicked(deck.deckId, level)).length;
  }

  setTicked(deckId: string, level: number, on: boolean): void {
    const key = levelKey({deckId, level});
    this.changeTicked(keys => {
      if (on) keys.add(key); else keys.delete(key);
    });
  }

  /** Every level of one deck, on or off. */
  setDeckTicked(deck: LeveledDeck, on: boolean): void {
    this.changeTicked(keys => {
      for (const {level} of deck.levels) {
        const key = levelKey({deckId: deck.deckId, level});
        if (on) keys.add(key); else keys.delete(key);
      }
    });
  }

  clear(): void {
    this.ticked.set(new Set());
  }

  /** Ticks a set's levels, as the starting point for a different selection. */
  adjust(set: StudySet): void {
    this.ticked.set(new Set(set.levels.map(levelKey)));
  }

  // ── studying ──────────────────────────────────────────────────────────────

  study(mode: StudyMode): void {
    if (!this.canStart()) return;
    const levels = this.selection();
    this.start(levels, studySetName(levels, deckId => this.deckById().get(deckId)?.name ?? deckId), mode);
  }

  studySet(set: StudySet, mode: StudyMode): void {
    this.start(set.levels, set.name, mode);
  }

  removeSet(set: StudySet): void {
    this.studySets.remove(set.id);
  }

  /**
   * Puts the levels into the quiz the way the shelf puts a deck there, then
   * goes to the quiz or to Learn. Learn finds the deck in DeckStore, as it
   * does when the quiz sends it there.
   */
  private start(levels: readonly LevelRef[], name: string, mode: StudyMode): void {
    const content = composeLevels(levels, this.decks());
    if (content.cards.length === 0) {
      this.snackBar.open('Those levels have no cards.', 'OK', {duration: 4000});
      return;
    }

    const set = this.studySets.remember(levels, name);
    try {
      localStorage.setItem(LAST_DECK_KEY, JSON.stringify({deckId: set.id, deckName: set.name}));
    } catch { /* storage disabled: a reload just won't restore it */ }
    this.deckStore.loadDeck(content, set.name, set.id);

    if (mode === 'quiz') {
      void this.router.navigate(['/quiz']);
    } else {
      const state: LearnArrival = {deckName: set.name};
      void this.router.navigate(['/learn', set.id], {state});
    }
  }

  // ── internals ─────────────────────────────────────────────────────────────

  /**
   * Levels can only be seen in a deck's cards, so every candidate is fetched
   * once. A deck that fails is counted and left out; the rest still show.
   */
  private loadLeveled(candidates: DeckInfo[]): Observable<LoadedDecks> {
    if (candidates.length === 0) return of({decks: [], withoutLevels: 0, failed: 0});

    return forkJoin(candidates.map(info => this.shelf.loadDeck(info.id).pipe(
      map((content): LeveledDeck => ({deckId: info.id, name: info.name, content, levels: levelsOf(content)})),
      catchError(() => of(null)),
    ))).pipe(
      map(results => {
        const loaded = results.filter((deck): deck is LeveledDeck => deck !== null);
        const decks = loaded.filter(deck => deck.levels.length > 0);
        return {decks, withoutLevels: loaded.length - decks.length, failed: results.length - loaded.length};
      }),
    );
  }

  private changeTicked(change: (keys: Set<string>) => void): void {
    const keys = new Set(this.ticked());
    change(keys);
    this.ticked.set(keys);
  }

  private cardsIn(levels: readonly LevelRef[]): number {
    const cardsByLevel = this.cardsByLevel();
    return levels.reduce((sum, ref) => sum + (cardsByLevel.get(levelKey(ref)) ?? 0), 0);
  }

  private fieldsMatch(levels: readonly LevelRef[]): boolean {
    const decks = deckIdsOf(levels)
      .map(deckId => this.deckById().get(deckId))
      .filter((deck): deck is LeveledDeck => deck !== undefined);
    return haveSameFields(decks);
  }
}

/**
 * Levels come from the "Level N" headings of a pasted import, so only decks
 * you created can have them. Asking for those alone keeps the page from
 * downloading every built-in list just to find it has none.
 */
function canHaveLevels(deck: DeckInfo): boolean {
  return deck.attribution === 'user';
}
