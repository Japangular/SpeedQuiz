package com.japangular.quizzingbydoing.backendspeed.adapter.outbound.kanjidict.services;

import tools.jackson.databind.JsonNode;
import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.kanjidict.entity.Kanji;
import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.kanjidict.repository.KanjiRepository;
import com.japangular.quizzingbydoing.backendspeed.core.utils.JsonBatchImporter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

@Service
@RequiredArgsConstructor
public class KanjiImportService {
  private final KanjiRepository kanjiRepo;
  private final AtomicBoolean imported = new AtomicBoolean(false);

  public void ensureImported() throws IOException {
    if (imported.get()) return;
    synchronized (this) {
      if (!imported.get() && kanjiRepo.count() < 1) {
        importJson();
        imported.set(true);
      }
    }
  }

  /* TODO check if this is better
  @PostConstruct
public void init() throws IOException {
    if (kanjiRepo.count() < 1) {
        importJson();
    }
}
   */

  public Long getKanjiRepoCount() {
    return kanjiRepo.count();
  }

  public void importJson() throws IOException {
    for (String path : new String[]{"KANJIDIC_english/kanji_bank_1.json", "KANJIDIC_english/kanji_bank_2.json"}) {
      try (var in = getClass().getClassLoader().getResourceAsStream(path)) {
        if (in == null) {
          throw new IOException("Resource not found: " + path);
        }
        JsonBatchImporter.importJson(
            in,
            this::mapKanji,
            kanjiRepo::saveAll
        );
      }
    }
  }

  private Kanji mapKanji(JsonNode node) {

    String character = node.get(0).asString();
    String onyomiRaw = node.get(1).asString();
    String kunyomiRaw = node.get(2).asString();
    String tag = node.get(3).asString();

    List<String> meanings = new ArrayList<>();
    for (JsonNode m : node.get(4)) {
      meanings.add(m.asString());
    }

    Kanji k = new Kanji();
    k.setKanji(character);
    k.setOnyomi(Arrays.asList(onyomiRaw.split(" ")));
    k.setKunyomi(Arrays.asList(kunyomiRaw.split(" ")));
    k.setMeanings(meanings);

    if (!tag.isEmpty()) {
      k.setTags(List.of(tag));
    }

    return k;
  }
}
