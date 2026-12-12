package com.japangular.quizzingbydoing.backendspeed.core.ankiImport;

import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.AnkiImportCommand;
import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.AnkiImportResult;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;

import java.util.UUID;

public class PythonAnkiImporter implements AnkiImporter {

  @Override
  public AnkiImportResult importDeck(AnkiImportCommand ankiImportCommand) {
    return null;
  }
}
