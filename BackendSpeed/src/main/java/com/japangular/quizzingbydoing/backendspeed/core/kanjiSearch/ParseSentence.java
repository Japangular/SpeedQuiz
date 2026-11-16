package com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class ParseSentence {
    private final JapaneseTokenizer tokenizer;

    public List<Token> parse(String sentence) {
        return tokenizer.tokenize(sentence);
    }
}