package com.japangular.quizzingbydoing.backendspeed.adapter.outbound.persistence.deck;

public class DuplicateDeckException extends RuntimeException {
  public DuplicateDeckException(String deckName) {
    super("You already have a deck named '" + deckName + "'");
  }
}