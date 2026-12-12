package com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch;

import java.io.InputStream;
import java.util.UUID;

public record AnkiImportCommand(UUID ownerId, String deckName, InputStream content) {}
