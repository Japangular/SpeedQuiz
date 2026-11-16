package com.japangular.quizzingbydoing.backendspeed.adapter.inbound;

import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.kanjidict.dto.KanjiDTO;
import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.kanjidict.services.KanjiImportService;
import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.kanjidict.services.KanjiSearchService;
import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.ParseSentence;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/kanjiDict")
@RequiredArgsConstructor
public class KanjiDictController {
  private final KanjiImportService kanjiImportService;
  private final KanjiSearchService kanjiSearchService;
  private final ParseSentence parseSentence;

  private static final Logger logger = LoggerFactory.getLogger(KanjiDictController.class);

  @GetMapping("/search")
  public ResponseEntity<List<KanjiDTO>> search(@RequestParam String k) throws IOException {
    logger.info("Kanji dict search started: {}", k);
    kanjiImportService.ensureImported();
    return ResponseEntity.ok(kanjiSearchService.getByKanji(k));
  }

  @GetMapping("/jouyou")
  public ResponseEntity<List<KanjiDTO>> jouyou() throws IOException {
    logger.info("Progressing Jouyou Kanji request");
    kanjiImportService.ensureImported();
    return ResponseEntity.ok(kanjiSearchService.getJouyou());
  }

  @GetMapping("/parseMecab")
  public List<TokenResponse> parseMecab(@RequestParam String k) {
    logger.info("Kanji dict parseMecab started: {}", k);
    return parseSentence.parse(k).stream().map(TokenResponse::from).toList();
  }

}
