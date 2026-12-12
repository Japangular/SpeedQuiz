package com.japangular.quizzingbydoing.backendspeed.core.sourceFeatures.interfaces;

import java.util.List;
import java.util.Objects;

public record AnkiCard(String front, String back, List<String> tags) {

  public AnkiCard {
    Objects.requireNonNull(front, "front");
    Objects.requireNonNull(back, "back");
    tags = List.copyOf(tags);
  }
}