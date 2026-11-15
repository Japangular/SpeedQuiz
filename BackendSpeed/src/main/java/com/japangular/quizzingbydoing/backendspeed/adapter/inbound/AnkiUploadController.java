package com.japangular.quizzingbydoing.backendspeed.adapter.inbound;

import com.github.luben.zstd.ZstdInputStream;
import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.persistence.session.SessionService;
import com.japangular.quizzingbydoing.backendspeed.core.sourceFeatures.ankiParsing.services.AnkiImportService;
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
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipException;
import java.util.zip.ZipFile;

/**
 * Accepts an Anki export and imports its notes as a user deck owned by the calling session.
 * <p>
 * Supported uploads, detected by their first bytes rather than the file name:
 * <ul>
 *   <li>ZIP: an .apkg / .colpkg package; the newest collection inside is extracted</li>
 *   <li>Zstandard: a raw collection.anki21b (modern format, zstd-compressed SQLite)</li>
 *   <li>SQLite: a raw collection.anki2 / collection.anki21 / .db</li>
 * </ul>
 * Temp files: the upload and any extracted or decompressed copy are deleted before the
 * request returns, on success and on failure.
 */
@RestController
@RequestMapping("/anki")
@RequiredArgsConstructor
public class AnkiUploadController {

  /** Same limit as spring.servlet.multipart.max-file-size. */
  private static final long MAX_SIZE = 100L * 1024 * 1024;

  /**
   * Collection entries inside an .apkg, newest format first.
   * Modern exports keep the real data in the zstd-compressed collection.anki21b;
   * the collection.anki2 next to it is only a placeholder for old clients.
   */
  private static final List<String> COLLECTION_ENTRIES =
          List.of("collection.anki21b", "collection.anki21", "collection.anki2");

  private static final String ZSTD_ENTRY = "collection.anki21b";

  private static final byte[] ZIP_MAGIC = {'P', 'K', 0x03, 0x04};
  private static final byte[] ZSTD_MAGIC = {0x28, (byte) 0xB5, 0x2F, (byte) 0xFD};
  private static final byte[] SQLITE_MAGIC = "SQLite format 3\0".getBytes(StandardCharsets.US_ASCII);

  private enum Format { ZIP, ZSTD, SQLITE, UNKNOWN }

  private final AnkiImportService importService;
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

    Path upload = Files.createTempFile("anki-", ".upload");
    Path sqlite = null;
    try {
      file.transferTo(upload);
      sqlite = toSqliteFile(upload); // returns upload itself if it is already a SQLite file
      importService.importAnkiDb(sqlite, deckName, ownerId);
      return ResponseEntity.status(HttpStatus.CREATED).build();
    } finally {
      Files.deleteIfExists(upload);
      if (sqlite != null && !sqlite.equals(upload)) {
        Files.deleteIfExists(sqlite);
      }
    }
  }

  /** Returns a path to a plain SQLite collection, unpacking the upload if necessary. */
  private Path toSqliteFile(Path upload) throws IOException {
    return switch (sniff(upload)) {
      case SQLITE -> upload;
      case ZSTD -> decompressZstd(upload);
      case ZIP -> extractFromPackage(upload);
      case UNKNOWN -> throw new IllegalArgumentException(
              "Unsupported file. Upload an .apkg or .colpkg, or a collection.anki2 / .anki21 / .anki21b file.");
    };
  }

  /** A raw collection.anki21b: the whole file is one zstd frame around a SQLite database. */
  private Path decompressZstd(Path file) throws IOException {
    try (InputStream raw = Files.newInputStream(file);
         InputStream in = new ZstdInputStream(raw)) {
      return copyToTempDb(in);
    }
  }

  /** An .apkg / .colpkg: a ZIP holding one or more collection files. */
  private Path extractFromPackage(Path file) throws IOException {
    try (ZipFile zip = new ZipFile(file.toFile())) {
      ZipEntry entry = COLLECTION_ENTRIES.stream()
              .map(zip::getEntry)
              .filter(Objects::nonNull)
              .findFirst()
              .orElseThrow(() -> new IllegalArgumentException("No Anki collection inside the package"));

      try (InputStream raw = zip.getInputStream(entry);
           InputStream in = ZSTD_ENTRY.equals(entry.getName()) ? new ZstdInputStream(raw) : raw) {
        return copyToTempDb(in);
      }
    } catch (ZipException e) {
      throw new IllegalArgumentException("Not a valid Anki package: " + e.getMessage(), e);
    }
  }

  /** Copies the stream into a new temp file; removes the half-written file if reading fails. */
  private Path copyToTempDb(InputStream in) throws IOException {
    Path out = Files.createTempFile("anki-extracted-", ".db");
    try {
      Files.copy(in, out, StandardCopyOption.REPLACE_EXISTING);
      return out;
    } catch (IOException e) {
      Files.deleteIfExists(out);
      throw new IllegalArgumentException("Could not read Anki file: " + e.getMessage(), e);
    }
  }

  private Format sniff(Path file) throws IOException {
    byte[] head;
    try (InputStream in = Files.newInputStream(file)) {
      head = in.readNBytes(SQLITE_MAGIC.length);
    }
    if (startsWith(head, ZIP_MAGIC)) return Format.ZIP;
    if (startsWith(head, ZSTD_MAGIC)) return Format.ZSTD;
    if (startsWith(head, SQLITE_MAGIC)) return Format.SQLITE;
    return Format.UNKNOWN;
  }

  private static boolean startsWith(byte[] data, byte[] prefix) {
    return data.length >= prefix.length
            && Arrays.equals(data, 0, prefix.length, prefix, 0, prefix.length);
  }
}