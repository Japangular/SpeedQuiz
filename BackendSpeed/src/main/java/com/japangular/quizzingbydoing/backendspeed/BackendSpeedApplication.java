package com.japangular.quizzingbydoing.backendspeed;

import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.kanjidict.client.PythonDictProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(PythonDictProperties.class)
public class BackendSpeedApplication {
  public static void main(String[] args) {
    SpringApplication.run(BackendSpeedApplication.class, args);
  }
}
