import {Injectable} from '@angular/core';
import {PropertyType} from '../../../../generated/api';

/**
 * Kept as it was: only ever matches decks whose fields are called exactly
 * this. It is the one place here that knows a field by name, and it can go
 * once decks keep their own field order when they are saved.
 */
const DEFAULT_PRIORITY = ['reading', 'meaning'];

/** One order per kind of deck. */
const KIND_PREFIX = 'quiz_field_order_kind:';
/** Where orders were kept before: one per deck id. See adoptPerDeckOrders. */
const PER_DECK_PREFIX = 'quiz_field_order:';

/**
 * The order in which a card's answers are asked.
 *
 * An order belongs to a KIND of deck, not to one deck. Two decks are of the
 * same kind when they have the same answer fields, so every level of a
 * series, and every study set cut from it, shares one order: arrange it once
 * and it holds for all of them.
 *
 * First match wins:
 *   1. the order chosen for this kind of deck, by dragging the fields in the
 *      quiz or by confirming the Arrange step of the import
 *   2. the deck's own order, as its properties list the fields
 *
 * No field is put first because of what it holds. Which answer comes first is
 * the deck author's and the user's call, whatever the language.
 */
@Injectable({providedIn: 'root'})
export class FieldOrderService {

  constructor() {
    adoptPerDeckOrders();
  }

  /** The answer fields of a deck, in the order they should be asked. */
  orderedAnswerFields(properties: Record<string, string>): string[] {
    const answerFields = Object.entries(properties)
      .filter(([, type]) => type === PropertyType.Answer || type === PropertyType.Hiragana)
      .map(([key]) => key);

    return this.orderFor(answerFields);
  }

  /**
   * These fields in the order chosen for their kind of deck. Until one has
   * been chosen they stay in the order given, which is the deck's own.
   */
  orderFor(answerFields: readonly string[]): string[] {
    const chosen = readOrder(KIND_PREFIX + kindOf(answerFields));
    if (chosen && isSameFields(chosen, answerFields)) return chosen;

    const prioritized = DEFAULT_PRIORITY.filter(k => answerFields.includes(k));
    const rest = answerFields.filter(k => !prioritized.includes(k));
    return [...prioritized, ...rest];
  }

  /** Makes this the order of every deck that has exactly these answer fields. */
  saveOrder(order: readonly string[]): void {
    if (order.length === 0) return;
    writeOrder(KIND_PREFIX + kindOf(order), order);
  }
}

/** What makes two decks the same kind: their answer field names, in any order. */
function kindOf(answerFields: readonly string[]): string {
  return JSON.stringify([...answerFields].sort());
}

function isSameFields(order: readonly string[], answerFields: readonly string[]): boolean {
  return order.length === answerFields.length && answerFields.every(field => order.includes(field));
}

/**
 * Orders used to be saved per deck. Each of those becomes the order of its
 * kind of deck, so a deck that was already arranged does not have to be
 * arranged again, and its order now reaches the decks that never were. Where
 * decks of one kind disagree, the order most of them use wins.
 *
 * Runs on every start and changes nothing once a kind has an order. The old
 * entries are left where they are.
 */
function adoptPerDeckOrders(): void {
  /** kind -> order (as JSON) -> how many decks use it */
  const votes = new Map<string, Map<string, number>>();

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(PER_DECK_PREFIX)) continue;

      const order = readOrder(key);
      if (!order || order.length === 0) continue;

      const kind = kindOf(order);
      if (readOrder(KIND_PREFIX + kind)) continue;

      const forKind = votes.get(kind) ?? new Map<string, number>();
      const asJson = JSON.stringify(order);
      forKind.set(asJson, (forKind.get(asJson) ?? 0) + 1);
      votes.set(kind, forKind);
    }
  } catch {
    return;   // storage disabled
  }

  for (const [kind, forKind] of votes) {
    // Most decks first; a tie is settled by the text, so the outcome does not depend on storage order.
    const [winner] = [...forKind].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
    writeOrder(KIND_PREFIX + kind, JSON.parse(winner) as string[]);
  }
}

/** Storage can hold anything; only a list of field names is used. */
function readOrder(key: string): string[] | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return Array.isArray(parsed) && parsed.every(field => typeof field === 'string') ? parsed : null;
  } catch {
    return null;
  }
}

function writeOrder(key: string, order: readonly string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(order));
  } catch { /* storage disabled or full: the order just won't persist */
  }
}
