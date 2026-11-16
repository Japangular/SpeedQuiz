package com.japangular.quizzingbydoing.backendspeed.adapter.inbound;

import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.Features;
import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.Token;

public record TokenResponse(String surface, String partOfSpeech, String rootForm, String reading) {

    static TokenResponse from(Token token) {
        Features f = token.features();
        return new TokenResponse(token.surface(), f.partOfSpeech(), f.rootForm(), f.reading());
    }
}
