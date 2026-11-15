import {Router, Routes} from '@angular/router';
import {DynamicCardCreatorComponent} from './features/dynamic-card-creator/dynamic-card-creator.component';
import {SideNavComponent} from './layout/side-nav/side-nav.component';
import {AboutComponent} from './layout/about/about.component';
import {QuizBoardComponent} from './features/quiz/quiz-board/quiz-board.component';
import {JapaneseDictComponent} from './features/dict/japanese-dict/japanese-dict.component';
import {AnkiTableComponent} from './features/anki-table/anki-table.component';
import {KanjiWallComponent} from './features/kanji-wall/kanji-wall.component';
import {TranscriptionTranslationTableComponent} from './features/transcription-translation/transcription-translation-table.component';
import {ExtractCardsFromUrlComponent} from './features/extract-cards-from-url/extract-cards-from-url.component';
import {AnkiSourceService} from './features/anki-table/anki-source.service';
import {BackendSourceService} from './features/anki-table/backend-source.service';
import {AnkiTableService} from './features/anki-table/anki-table.service';
import {DeckShelfComponent} from './features/deck-shelf/deck-shelf.component';
import {inject} from '@angular/core';
import {AnkiImportComponent} from './features/anki-import/anki-import.component';
import {SettingsComponent} from './features/settings/settings.component';
import {LearnBoardComponent} from './features/learn/learn-board/learn-board.component';
import {LevelPickerComponent} from './features/level-picker/level-picker.component';

export const routes: Routes = [
  {
    path: '',
    component: SideNavComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        canActivate: [() => {
          const router = inject(Router);
          const last = localStorage.getItem('japangular_last_deck');
          return router.createUrlTree([last ? '/quiz' : '/deckShelf']);
        }],
        component: DeckShelfComponent
      },
      {
        path: 'quiz',
        component: QuizBoardComponent,
        data: {label: 'Quiz', icon: 'web'}
      },
      {
        path: 'learn/:deckId',
        component: LearnBoardComponent,
        title: 'Learn',   // no data.label: needs a deck, so it stays out of the side nav
      },
      {
        path: 'deckShelf',
        component: DeckShelfComponent,
        data: {label: 'DeckShelf', icon: 'view_quilt'}
      },
      {
        path: 'level picker',
        component: LevelPickerComponent,
        data: {label: 'Levels', icon: 'layers'}
      },
      {
        path: 'settings',
        component: SettingsComponent,
        title: 'Settings',
        data: {label: 'Settings', bottom: true, icon: 'settings'}
      },
      {
        path: 'extract from url',
        component: ExtractCardsFromUrlComponent,
        data: {label: 'Extract Cards', icon: 'stadium'}
      },
      {
        path: 'kanjiWall',
        component: KanjiWallComponent,
        title: 'Kanji Wall',
        data: {label: 'Kanji Wall', icon: 'grid_view'}
      },
      {
        path: 'cardCreator',
        component: DynamicCardCreatorComponent,
        data: {label: 'Deck Stepper', icon: 'style'}
      },
      {
        path: 'dict',
        component: JapaneseDictComponent,
        title: 'Dict',
        data: {label: 'Dictionary', icon: 'menu_book'}
      },
      {
        path: 'anki',
        component: AnkiTableComponent,
        title: 'Anki',
        data: {label: 'Anki Table', icon: 'view_list'},
        providers: [
          {provide: AnkiSourceService, useClass: BackendSourceService},
          AnkiTableService,
        ]
      },
      {
        path: 'transcriptTable',
        component: TranscriptionTranslationTableComponent,
        data: {label: 'Transcripts', icon: 'translate'}
      },
      {
        path: 'ankiImport',
        component: AnkiImportComponent,
        title: 'Import Anki',
        data: { label: 'Anki Import', icon: 'cloud_upload' }
      },
      {
        path: 'about',
        component: AboutComponent,
        title: 'About',
        data: {label: 'About', bottom: true, icon: 'info'}
      }
    ]
  },
];
