package com.japangular.quizzingbydoing.backendspeed.core.ankiImport;

import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.AnkiImportCommand;
import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.AnkiImportResult;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.UUID;

public interface AnkiImporter {

  AnkiImportResult importDeck(AnkiImportCommand ankiImportCommand);
}
