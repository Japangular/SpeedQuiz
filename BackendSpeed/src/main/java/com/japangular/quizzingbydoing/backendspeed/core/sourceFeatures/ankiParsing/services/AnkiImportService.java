package com.japangular.quizzingbydoing.backendspeed.core.sourceFeatures.ankiParsing.services;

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

@Service
@RequiredArgsConstructor
public class AnkiImportService {

  private static final Logger log = LoggerFactory.getLogger(AnkiImportService.class);
  private static final String CSV_SEP = "\u001f"; // Constants.CSV_LINE_SEPARATOR
  private final UserDeckSource userDeckSource;
  private final ObjectMapper objectMapper;

  /**
   * Reads notes from an uploaded Anki .db (or the collection.anki21 inside a .apkg),
   * builds a DeckContent, and persists it as a user deck owned by ownerId.
   */
  public void importAnkiDb(Path sqliteFile, String deckName, UUID ownerId) {
    String url = "jdbc:sqlite:" + sqliteFile.toAbsolutePath()
        + "?open_mode=1"; // 1 = SQLITE_OPEN_READONLY

    List<Map<String, String>> cards = new ArrayList<>();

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

        /*

sqlite> SELECT ver FROM col;
18

        sqlite> SELECT ord, name FROM fields WHERE ntid = (select mid from notes limit 1) ORDER BY ord;
0|Note ID
1|Na'vi A
2|IPA A
3|Na'vi B
4|IPA B
5|Tags B
6|Na'vi C
7|IPA C
8|Tags C
9|Reef
10|Remarks
11|_Etymology
12|_References
13|_Opposites
14|_Blurb
15|Classification A
16|Translation A
17|Example A
18|Classification B
19|Translation B
20|Example B
21|Classification C
22|Translation C
23|Example C
24|Classification D
25|Translation D
26|Example D
27|Classification E
28|Translation E
29|Example E
30|Etymology
31|References
32|Derivations
33|Blurb
34|Audio A
35|Audio B
36|Audio C
         */
        
        if (parts.length < 4) continue;
        if (Stream.of(parts[0], parts[1], parts[2], parts[3]).anyMatch(s -> s == null || s.isEmpty())) continue;

        Map<String, String> card = new LinkedHashMap<>();
        card.put("question", parts[1]);
        card.put("reading",  parts[2]);
        card.put("meaning",  parts[3]);
        cards.add(card);
      }
    } catch (SQLException e) {
      throw new IllegalArgumentException("Failed to read Anki SQLite: " + e.getMessage(), e);
    }

    if (cards.isEmpty()) {
      throw new IllegalArgumentException("No notes with at least 4 fields found in this Anki file.");
    }

    Map<String, PropertyType> properties = new LinkedHashMap<>();
    properties.put("question", PropertyType.QUESTION);
    properties.put("reading",  PropertyType.ANSWER);
    properties.put("meaning",  PropertyType.ANSWER);

    try {
      String propsJson = objectMapper.writeValueAsString(properties);
      String cardsJson = objectMapper.writeValueAsString(cards);
      userDeckSource.insertDeck(deckName, ownerId, propsJson, cardsJson);
    } catch (JacksonException e) {
      throw new IllegalArgumentException("Could not serialise deck", e);
    }

    log.info("Imported {} cards from {} into deck '{}' for owner {}",
        cards.size(), sqliteFile.getFileName(), deckName, ownerId);
  }
}