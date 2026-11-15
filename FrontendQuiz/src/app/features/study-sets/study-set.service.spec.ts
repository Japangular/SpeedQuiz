import {TestBed} from '@angular/core/testing';

import {LevelRef, studySetId} from './study-set';
import {StudySetService} from './study-set.service';

const STORAGE_KEY = 'study_sets';

const ref = (deckId: string, level: number): LevelRef => ({deckId, level});

describe('StudySetService', () => {
  /** A fresh service reading whatever is in storage: a reload in miniature. */
  function boot(): StudySetService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    return TestBed.inject(StudySetService);
  }

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 10, 12, 12, 0, 0));
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    localStorage.removeItem(STORAGE_KEY);
  });

  it('starts empty', () => {
    expect(boot().sets()).toEqual([]);
  });

  it('remembers a set under the id of its levels', () => {
    const service = boot();
    const levels = [ref('wk', 11), ref('wk', 12)];

    const set = service.remember(levels, 'WK · Levels 11–12');

    expect(set.id).toBe(studySetId(levels));
    expect(set.lastUsedAt).toBe(Date.now());
    expect(service.sets()).toEqual([set]);
    expect(service.find(set.id)).toEqual(set);
  });

  it('lists the most recently used set first', () => {
    const service = boot();
    const older = service.remember([ref('wk', 1)], 'one');
    jasmine.clock().tick(1000);
    const newer = service.remember([ref('wk', 2)], 'two');

    expect(service.sets().map(set => set.id)).toEqual([newer.id, older.id]);
  });

  it('reuses the set when the same levels are picked again, and moves it to the top', () => {
    const service = boot();
    const first = service.remember([ref('wk', 1), ref('wk', 2)], 'one');
    service.remember([ref('wk', 3)], 'other');
    jasmine.clock().tick(1000);

    const again = service.remember([ref('wk', 2), ref('wk', 1)], 'one');

    expect(again.id).toBe(first.id);
    expect(service.sets().length).toBe(2);
    expect(service.sets()[0].id).toBe(first.id);
    expect(service.sets()[0].lastUsedAt).toBe(Date.now());
  });

  it('does not keep hold of the array it was given', () => {
    const service = boot();
    const levels = [ref('wk', 1)];
    const set = service.remember(levels, 'one');

    levels[0].level = 99;
    levels.push(ref('wk', 2));

    expect(service.find(set.id)?.levels).toEqual([ref('wk', 1)]);
  });

  it('survives a reload', () => {
    const set = boot().remember([ref('wk', 11)], 'eleven');

    expect(boot().find(set.id)).toEqual(set);
  });

  it('removes a set from the list, and from storage', () => {
    const service = boot();
    const gone = service.remember([ref('wk', 1)], 'one');
    const kept = service.remember([ref('wk', 2)], 'two');

    service.remove(gone.id);

    expect(service.sets()).toEqual([kept]);
    expect(boot().find(gone.id)).toBeUndefined();
  });

  it('keeps only the twenty most recent sets', () => {
    const service = boot();
    for (let level = 1; level <= 25; level++) {
      service.remember([ref('wk', level)], `level ${level}`);
      jasmine.clock().tick(1000);
    }

    expect(service.sets().length).toBe(20);
    expect(service.sets()[0].name).toBe('level 25');
    expect(service.find(studySetId([ref('wk', 1)]))).toBeUndefined();
  });

  it('starts empty when storage holds something unreadable', () => {
    localStorage.setItem(STORAGE_KEY, '{not json');
    expect(boot().sets()).toEqual([]);
  });

  it('drops entries that are not study sets', () => {
    const good = {id: 'set:1', name: 'ok', levels: [{deckId: 'wk', level: 1}], lastUsedAt: 1};
    localStorage.setItem(STORAGE_KEY, JSON.stringify([
      good,
      null,
      {id: 'set:2', name: 'no levels', lastUsedAt: 1},
      {id: 'set:3', name: 'bad level', levels: [{deckId: 'wk', level: '1'}], lastUsedAt: 1},
    ]));

    expect(boot().sets()).toEqual([good]);
  });
});
