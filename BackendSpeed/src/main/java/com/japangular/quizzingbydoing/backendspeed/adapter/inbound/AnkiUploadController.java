package com.japangular.quizzingbydoing.backendspeed.adapter.inbound;

import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.persistence.session.SessionService;
import com.japangular.quizzingbydoing.backendspeed.core.ankiImport.AnkiImporter;
import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.AnkiImportCommand;
import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.AnkiImportResult;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;


@RestController
@RequestMapping("/anki")
@RequiredArgsConstructor
public class AnkiUploadController {

  /** Same limit as spring.servlet.multipart.max-file-size. */
  private static final long MAX_SIZE = 100L * 1024 * 1024;
  private final AnkiImporter ankiImporter;
  private final SessionService sessionService;

  @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public ResponseEntity<Void> importDeck(
          @RequestHeader(value = "X-Session-Token", required = false) String tokenHeader,
          @RequestParam("deckName") String deckName,
          @RequestPart("file") MultipartFile file) throws IOException {
    if (file.isEmpty() || file.getSize() > MAX_SIZE) {
      return ResponseEntity.badRequest().build();
    }
    UUID ownerId = sessionService.requireOwner(tokenHeader);
    try (InputStream content = file.getInputStream()) {
      AnkiImportResult result = ankiImporter.importDeck(new AnkiImportCommand(ownerId, deckName, content));
      return ResponseEntity.status(HttpStatus.CREATED).build();
    }
  }

}