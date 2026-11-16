package com.japangular.quizzingbydoing.backendspeed.adapter.outbound.kanjidict.client;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
@EnableConfigurationProperties(PythonDictProperties.class)
class PythonDictClientConfig {

    @Bean
    RestClient pythonDictRestClient(RestClient.Builder builder, PythonDictProperties props) {
        var requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(props.connectTimeout());
        requestFactory.setReadTimeout(props.readTimeout());

        return builder
                .baseUrl(props.baseUrl().toString())
                .requestFactory(requestFactory)
                .build();
    }
}
