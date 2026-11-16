package com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch;

import java.util.List;

public interface JapaneseTokenizer {
    List<Token> tokenize(String text);
}
