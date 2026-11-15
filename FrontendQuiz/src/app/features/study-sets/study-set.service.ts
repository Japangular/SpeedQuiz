import {Injectable, signal} from '@angular/core';

import {LevelRef, StudySet, studySetId} from './study-set';

const STORAGE_KEY = 'study_sets';
const MAX_SETS = 20;

/**
 * The study sets this browser has opened, newest first.
 *
 * A set gets onto the list by being studied; there is no separate "save"
 * step. The list is what lets a set be opened again by its id alone: after a
 * reload the quiz knows only the id, and the id is a hash that cannot be
 * turned back into levels.
 *
 * Storage is localStorage, like the run clock's records, so the list does not
 * travel between devices. Progress is not kept here: it is stored under the
 * set's id like any deck's, and the id depends only on the levels.
 */
@Injectable({providedIn: 'root'})
export class StudySetService {
  private readonly stored = signal<StudySet[]>(read());

  /** Most recently used first. */
  readonly sets = this.stored.asReadonly();

  find(id: string): StudySet | undefined {
    return this.stored().find(set => set.id === id);
  }

  /**
   * Puts these levels at the top of the list and returns their set. Picking
   * levels that are already a set reuses it: same id, so same progress.
   */
  remember(levels: readonly LevelRef[], name: string): StudySet {
    const set: StudySet = {
      id: studySetId(levels),
      name,
      levels: levels.map(ref => ({deckId: ref.deckId, level: ref.level})),
      lastUsedAt: Date.now(),
    };
    this.save([set, ...this.stored().filter(other => other.id !== set.id)].slice(0, MAX_SETS));
    return set;
  }

  /**
   * Takes a set off the list. Its progress is left alone, so picking the same
   * levels again continues where it stopped.
   */
  remove(id: string): void {
    this.save(this.stored().filter(set => set.id !== id));
  }

  private save(sets: StudySet[]): void {
    this.stored.set(sets);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sets));
    } catch { /* storage disabled or full: the list lasts until the tab closes */ }
  }
}

function read(): StudySet[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isStudySet) : [];
  } catch {
    return [];
  }
}

/** Storage can hold anything: an older shape, a hand-edited value. Only what fits is used. */
function isStudySet(value: unknown): value is StudySet {
  const set = value as Partial<StudySet> | null;
  return typeof set?.id === 'string'
    && typeof set.name === 'string'
    && typeof set.lastUsedAt === 'number'
    && Array.isArray(set.levels)
    && set.levels.every(ref => typeof ref?.deckId === 'string' && typeof ref.level === 'number');
}
