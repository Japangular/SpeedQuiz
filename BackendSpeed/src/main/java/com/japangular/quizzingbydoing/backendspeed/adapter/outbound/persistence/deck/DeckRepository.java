package com.japangular.quizzingbydoing.backendspeed.adapter.outbound.persistence.deck;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import com.japangular.quizzingbydoing.backendspeed.model.PropertyType;
import lombok.RequiredArgsConstructor;
import org.postgresql.util.PSQLException;
import org.postgresql.util.ServerErrorMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.core.JacksonException;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Repository
@RequiredArgsConstructor
public class DeckRepository {
  private final JdbcTemplate jdbcTemplate;
  private static final Logger logger = LoggerFactory.getLogger(DeckRepository.class);
  private final ObjectMapper objectMapper;

  public int insertDeck(DeckModel deckModel) {
    String propertiesJson;
    String cardsJson;
    try {
      propertiesJson = objectMapper.writeValueAsString(deckModel.getProperties());
      cardsJson = objectMapper.writeValueAsString(deckModel.getCards());
    } catch (JacksonException e) {
      logger.error("JSON serialization error for Deck", e);
      return 0;
    }
    String sql = "INSERT INTO deck (deck_name, ownerId, properties, cards) VALUES (?, ?, ?::jsonb, ?::jsonb)";
    try {
      logger.info("Attempting to insert Deck with deckName: {}, username: {}", deckModel.getDeckName(), deckModel.getOwnerId());
      int rowsAffected = jdbcTemplate.update(sql, deckModel.getDeckName(), deckModel.getOwnerId(), propertiesJson, cardsJson);
      logger.info("Successfully inserted Deck with deckName: {}", deckModel.getDeckName());
      return rowsAffected;
    } catch (DuplicateKeyException e) {
      Throwable cause = e.getCause();
      if (cause instanceof PSQLException exception) {
        ServerErrorMessage serverError = exception.getServerErrorMessage();
        if (serverError != null && "unique_deck_content".equals(serverError.getConstraint())) {
          logger.warn("Duplicate deck submission detected for deckName: {} (ignored due to unique_deck_content constraint)", deckModel.getDeckName());
          return 2;
        }
      }
      logger.error("Unexpected duplicate key error for deckName: {}", deckModel.getDeckName(), e);
      throw e;
    } catch (DataAccessException e) {
      logger.error("Database error when inserting Deck with deckName: {}", deckModel.getDeckName(), e);
      return 0;
    }
  }

  public int updateDeck(String deckName, UUID ownerId, String propertiesJson, String cardsJson) {
    String sql = """
        UPDATE deck
        SET properties = ?::jsonb, cards = ?::jsonb
        WHERE owner_id = ? AND deck_name = ?
        """;
    logger.info("Updating deck '{}' for owner {}", deckName, ownerId);
    return jdbcTemplate.update(sql, propertiesJson, cardsJson, ownerId, deckName);
  }

  public List<DeckModel> getSubmissionDecksByDeckName(String deckName) {
    String sql = "SELECT deck_name, username, properties, cards FROM deck WHERE deck_name = ?";
    return jdbcTemplate.query(sql, (rs, rowNum) -> mapRowToDeck(rs),deckName);
  }

  public List<DeckModel> getSubmissionDecksByOwnerId(UUID ownerId) {
    String sql = "SELECT deck_name, owner_id, properties, cards FROM deck WHERE owner_id = ?";
    return jdbcTemplate.query(sql, (rs, rowNum) -> mapRowToDeck(rs),ownerId);
  }

  public Optional<DeckModel> findByOwnerIdAndDeckName(UUID ownerId, String deckName) {
    String sql = "SELECT deck_name, owner_id, properties, cards FROM deck WHERE owner_id = ? AND deck_name = ?";
    List<DeckModel> decks = jdbcTemplate.query(sql, (rs, rowNum) -> mapRowToDeck(rs),ownerId, deckName);
    return decks.isEmpty() ? Optional.empty() : Optional.of(decks.getFirst());
  }

  public int insertDeck(String deckName, UUID ownerId, String propertiesJson, String cardsJson) {
    String sql = "INSERT INTO deck (deck_name, owner_id, properties, cards) VALUES (?, ?, ?::jsonb, ?::jsonb)";
    try {
      logger.info("Inserting deck '{}' for owner {}", deckName, ownerId);
      return jdbcTemplate.update(sql, deckName, ownerId, propertiesJson, cardsJson);
    } catch (DuplicateKeyException e) {
      Throwable cause = e.getCause();
      if (cause instanceof PSQLException psql) {
        ServerErrorMessage err = psql.getServerErrorMessage();
        if (err != null && "unique_deck_per_owner".equals(err.getConstraint())) {
          logger.warn("Owner {} already has a deck named '{}'", ownerId, deckName);
          throw new DuplicateDeckException(deckName);
        }
      }
      throw e;
    }
  }

  public int deleteByOwnerIdAndDeckName(UUID ownerId, String deckName) {
    return jdbcTemplate.update("DELETE FROM deck WHERE owner_id = ? AND deck_name = ?", ownerId, deckName);
  }

  private DeckModel mapRowToDeck(ResultSet rs) throws SQLException {
    DeckModel deck = new DeckModel();
    deck.setDeckName(rs.getString("deck_name"));
    deck.setOwnerId((UUID) rs.getObject("owner_id"));
    try {
      Map<String, PropertyType> properties = objectMapper.readValue(
          rs.getString("properties"), new TypeReference<>() {});
      List<Map<String, String>> cards = objectMapper.readValue(
          rs.getString("cards"), new TypeReference<>() {});
      deck.setProperties(properties);
      deck.setCards(cards);
    } catch (JacksonException e) {
      logger.error("Failed to deserialize deck '{}'", rs.getString("deck_name"), e);
    }
    return deck;
  }
}