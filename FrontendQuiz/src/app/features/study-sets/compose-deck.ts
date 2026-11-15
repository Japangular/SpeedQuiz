import {DeckContent} from '../../models/deck.model';
import {Card, mapDeck} from '../quiz/model/quiz.model';

/** A deck that cards can be taken from. */
export interface DeckSource {
  deckId: string;
  content: DeckContent;
}

/**
 * Decides, card by card, what goes into a composed deck.
 *
 * It is handed the card as the quiz sees it (mapDeck's Card: level, uid,
 * question, answers), not the raw row. A filter on "level" therefore means
 * the same level the quiz board tints and Learn repeats, and a later filter on
 * progress can look a card up by its uid.
 */
export type CardFilter = (card: Card, source: DeckSource) => boolean;

/**
 * Builds one deck out of parts of others.
 *
 * Pure: nothing is fetched and the sources are not changed. Decks come in the
 * order given, and inside a deck the cards keep their order, so whole levels
 * stay together and the result still has level blocks.
 *
 * The sources are expected to name their fields alike (see haveSameFields).
 * Where they do not, the first deck that contributes a card decides what a
 * shared field name means, and a deck that contributes nothing has no say.
 */
export function composeDeck(sources: readonly DeckSource[], include: CardFilter): DeckContent {
  const properties: DeckContent['properties'] = {};
  const cards: DeckContent['cards'] = [];

  for (const source of sources) {
    const asQuizCards = mapDeck(source.content);
    const picked = source.content.cards.filter((_, index) => include(asQuizCards[index], source));
    if (picked.length === 0) continue;

    for (const [field, role] of Object.entries(source.content.properties)) {
      if (!Object.hasOwn(properties, field)) properties[field] = role;
    }
    cards.push(...picked);
  }

  return {properties, cards};
}

/**
 * True when every source gives the same field names the same roles, in any
 * order. Only then is a composed deck guaranteed to read every card the way
 * its own deck does: mapDeck finds the question and the answers by role, so a
 * card from a deck with other field names would lose them.
 */
export function haveSameFields(sources: readonly DeckSource[]): boolean {
  return new Set(sources.map(source => fieldLayout(source.content))).size <= 1;
}

function fieldLayout(content: DeckContent): string {
  return Object.entries(content.properties)
    .map(([field, role]) => `${field}=${role}`)
    .sort()
    .join('\n');
}
