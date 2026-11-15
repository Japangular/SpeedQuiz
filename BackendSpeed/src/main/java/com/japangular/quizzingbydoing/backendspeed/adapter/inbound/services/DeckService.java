package com.japangular.quizzingbydoing.backendspeed.adapter.inbound.services;

import tools.jackson.databind.ObjectMapper;
import com.japangular.quizzingbydoing.backendspeed.model.DeckCardState;
import com.japangular.quizzingbydoing.backendspeed.model.DeckContent;
import com.japangular.quizzingbydoing.backendspeed.model.DeckInfo;
import com.japangular.quizzingbydoing.backendspeed.model.DeckPage;
import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.persistence.deck.UserDeckSource;
import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.persistence.progress.CardProgress;
import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.persistence.progress.CardProgressService;
import com.japangular.quizzingbydoing.backendspeed.core.quizFeatures.DeckBrowsingService;
import com.japangular.quizzingbydoing.backendspeed.core.quizFeatures.DeckRegistryService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DeckService {

  private final DeckRegistryService deckRegistry;
  private final DeckBrowsingService deckBrowsingService;
  private final CardProgressService cardProgressService;
  private final UserDeckSource userDeckSource;
  private final ObjectMapper objectMapper;

  public List<DeckInfo> listDecks(UUID ownerId) {
    return deckRegistry.listDecks(ownerId);
  }

  public DeckContent loadDeck(String deckId, UUID ownerId) {
    return deckRegistry.loadDeck(deckId, ownerId);
  }

  public DeckPage browseDeck(String deckId, UUID ownerId, Integer limit, Integer offset, String filter) {
    DeckContent content = loadDeck(deckId, ownerId);
    return deckBrowsingService.getPage(content, limit, offset, filter);
  }

  public DeckInfo createDeck(String deckName, UUID ownerId, DeckContent deckContent) {
    try {
      String propertiesJson = objectMapper.writeValueAsString(deckContent.getProperties());
      String cardsJson = objectMapper.writeValueAsString(deckContent.getCards());
      userDeckSource.insertDeck(deckName, ownerId, propertiesJson, cardsJson);
      return deckRegistry.describeUserDeck(deckName);
    } catch (JacksonException e) {
      throw new IllegalArgumentException("Invalid deck content: " + e.getOriginalMessage(), e);
    }
  }

  public void deleteDeck(String deckId, UUID ownerId) {
    deckRegistry.deleteDeck(deckId, ownerId);          // throws DeckNotFoundException (404) if missing/not owned
    cardProgressService.removeAllForDeck(deckId, ownerId);
  }

  public List<DeckCardState> getCardStates(String deckId, UUID ownerId) {
    return cardProgressService.getStates(deckId, ownerId).stream()
        .map(this::toDto)
        .toList();
  }

  public void updateCardStates(String deckId, UUID ownerId, List<DeckCardState> states) {
    List<CardProgress> entities = states.stream()
        .map(dto -> new CardProgress(dto.getDeckId(), dto.getCardId(), dto.getState()))
        .toList();
    cardProgressService.updateStates(deckId, ownerId, entities);
  }

  private DeckCardState toDto(CardProgress entity) {
    DeckCardState dto = new DeckCardState();
    dto.setDeckId(entity.getDeckId());
    dto.setCardId(entity.getCardId());
    dto.setState(entity.getState());
    return dto;
  }

  private CardProgress toEntity(DeckCardState dto) {
    return new CardProgress(dto.getDeckId(), dto.getCardId(), dto.getState());
  }

  public DeckInfo updateDeck(String deckId, UUID ownerId, DeckContent deckContent) {
    try {
      String propertiesJson = objectMapper.writeValueAsString(deckContent.getProperties());
      String cardsJson = objectMapper.writeValueAsString(deckContent.getCards());
      return deckRegistry.updateDeck(deckId, ownerId, propertiesJson, cardsJson);
    } catch (JacksonException e) {
      throw new IllegalArgumentException("Invalid deck content: " + e.getOriginalMessage(), e);
    }
  }
}