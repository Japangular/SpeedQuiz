package com.japangular.quizzingbydoing.backendspeed.core.sourceFeatures.ankiParsing.services;

import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.AnkiImportException;
import com.japangular.quizzingbydoing.backendspeed.core.kanjiSearch.AnkiImportResult;
import tools.jackson.databind.ObjectMapper;
import com.japangular.quizzingbydoing.backendspeed.model.PropertyType;
import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.persistence.deck.UserDeckSource;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;

import java.nio.file.Path;
import java.sql.*;
import java.util.*;
import java.util.stream.Stream;

import org.sqlite.Collation;
import org.sqlite.SQLiteConnection;

@Service
@RequiredArgsConstructor
public class AnkiImportService {

  private static final Logger logger = LoggerFactory.getLogger(AnkiImportService.class);
  private static final String CSV_SEP = "\u001f"; // Constants.CSV_LINE_SEPARATOR
  private final UserDeckSource userDeckSource;
  private final ObjectMapper objectMapper;

  /**
   * Reads notes from an uploaded Anki .db (or the collection.anki21 inside a .apkg),
   * builds a DeckContent, and persists it as a user deck owned by ownerId.
   */
  public AnkiImportResult importAnkiDb(Path sqliteFile, String deckName, UUID ownerId)  {
    UUID importId = UUID.randomUUID(); // Todo: check if needed, if so store in db
    String url = "jdbc:sqlite:" + sqliteFile.toAbsolutePath() + "?open_mode=1";

    List<Map<String, String>> cards = new ArrayList<>();

    String mid = "";

    ArrayList<String> fields = new ArrayList<>();
    try (
    Connection conn = DriverManager.getConnection(url);
    SQLiteConnection sqliteConn = conn.unwrap(SQLiteConnection.class); ){

      Collation.create(sqliteConn, "unicase", new Collation() {
        @Override
        protected int xCompare(String str1, String str2) {
          return str1.compareToIgnoreCase(str2);
        }
      });

      try (PreparedStatement ps = conn.prepareStatement("SELECT ord, name FROM fields WHERE ntid = (select mid from notes limit 1) ORDER BY ord;")) {
        try (ResultSet rs = ps.executeQuery()) {
          while (rs.next()) {
            fields.add(rs.getString("name"));
          }
        }
      }
    } catch (SQLException e) {}

    logger.info("Importing Anki deck " + deckName + " with fields: " + fields);
    int[] fieldCounts = new int[fields.size()];

    try (Connection conn = DriverManager.getConnection(url);
         PreparedStatement ps = conn.prepareStatement("SELECT id, flds FROM notes");
         ResultSet rs = ps.executeQuery()) {

      int numberOfFields = 0;
      while (rs.next()) {
        String flds = rs.getString("flds");
        if (flds == null) continue;
        // Anki separates fields inside `flds` with U+001F, same as your CSV_LINE_SEPARATOR
        String[] parts = flds.split(CSV_SEP, -1);
        if (parts.length > numberOfFields) numberOfFields = parts.length;

        if (parts.length != fields.size()) continue;
        //if (Stream.of(parts[0], parts[1], parts[2], parts[3]).anyMatch(s -> s == null || s.isEmpty())) continue;

        Map<String, String> card = new LinkedHashMap<>();

        for (int i = 0; i < numberOfFields; i++) {
          card.put(fields.get(i), parts[i]);
          if(!parts[i].isEmpty()){
            fieldCounts[i] += 1;
          }
        }
        cards.add(card);
      }
    } catch (SQLException e) {
      throw new AnkiImportException("Failed to read Anki SQLite: " + e.getMessage(), e);
    }

    for(int i = 0; i < fields.size(); i++) {
      double percentage = fieldCounts[i] * 100.0 / cards.size();
      logger.info("{}: {}", fields.get(i), percentage + "%");
    }

    if (cards.isEmpty()) {
      throw new AnkiImportException("No notes with at least 4 fields found in this Anki file.");
    }

    Map<String, PropertyType> properties = new LinkedHashMap<>();
    for (String field : fields) {
      properties.put(field, PropertyType.UNKNOWN);
    }

    try {
      String propsJson = objectMapper.writeValueAsString(properties);
      String cardsJson = objectMapper.writeValueAsString(cards);
      userDeckSource.insertDeck(deckName, ownerId, propsJson, cardsJson);
    } catch (JacksonException e) {
      throw new AnkiImportException("Could not serialise deck", e);
    }

    logger.info("Imported {} cards from {} into deck '{}' for owner {}",
        cards.size(), sqliteFile.getFileName(), deckName, ownerId);

    return new AnkiImportResult(importId, cards.size());
  }
}