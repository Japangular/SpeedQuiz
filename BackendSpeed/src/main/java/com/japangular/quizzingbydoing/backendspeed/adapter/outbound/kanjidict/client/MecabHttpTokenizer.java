package com.japangular.quizzingbydoing.backendspeed.adapter.outbound.kanjidict.client;

import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.kanjidict.exception.MorphologyUnavailableException;
import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.JapaneseTokenizer;
import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.Token;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.List;

@Component
@RequiredArgsConstructor
class MecabHttpTokenizer implements JapaneseTokenizer {
    private final RestClient pythonDictRestClient;

    private record ParseRequest(String text) {}
    private record ParseResponse(List<Token> parsed) {}

    @Override
    public List<Token> tokenize(String text) {
        try {
            ParseResponse response = pythonDictRestClient.post()
                    .uri("/parse")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new ParseRequest(text))
                    .retrieve()
                    .body(ParseResponse.class);
            return response == null ? List.of() : response.parsed();
        } catch (RestClientException e) {
            throw new MorphologyUnavailableException("MeCab service call failed", e);
        }
    }
}