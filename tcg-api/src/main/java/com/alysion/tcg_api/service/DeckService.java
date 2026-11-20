package com.alysion.tcg_api.service;

import com.alysion.tcg_api.dto.DeckCardItemDTO;
import com.alysion.tcg_api.dto.DeckRequestDTO;
import com.alysion.tcg_api.dto.DeckResponseDTO;
import com.alysion.tcg_api.exception.DeckNotFoundException;
import com.alysion.tcg_api.exception.DeckValidationException;
import com.alysion.tcg_api.model.Card;
import com.alysion.tcg_api.model.Deck;
import com.alysion.tcg_api.model.DeckCard;
import com.alysion.tcg_api.model.User;
import com.alysion.tcg_api.repository.CardRepository;
import com.alysion.tcg_api.repository.DeckRepository;
import com.alysion.tcg_api.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class DeckService {

    private static final int DEFAULT_USER_ID = 1;
    private static final int MAX_COPIES_PER_CARD_NUMBER = 4;
    private static final int MAX_DIGI_EGGS = 5;
    private static final int MAX_MAIN_DECK = 50;

    @Autowired
    private DeckRepository deckRepository;

    @Autowired
    private CardRepository cardRepository;

    @Autowired
    private UserRepository userRepository;

    private record ValidatedCardEntry(Card card, int quantity) {
    }

    @Transactional(readOnly = true)
    public List<DeckResponseDTO> getAllDecks() {
        return deckRepository.findByUserIdOrderByUpdatedAtDesc(DEFAULT_USER_ID)
                .stream()
                .map(DeckResponseDTO::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public DeckResponseDTO getDeckById(Integer id) {
        Deck deck = deckRepository.findDetailedById(id)
                .orElseThrow(() -> new DeckNotFoundException("No se encontró ningún mazo con id=" + id + "."));
        return DeckResponseDTO.from(deck);
    }

    @Transactional
    public DeckResponseDTO createDeck(DeckRequestDTO request) {
        String normalizedName = validateDeckName(request);
        Map<Integer, ValidatedCardEntry> validatedCards = validateAndResolveCards(request.cards());

        User defaultUser = userRepository.findById(DEFAULT_USER_ID)
                .orElseThrow(() -> new DeckValidationException(
                        "No existe el usuario por defecto (id=1) en la tabla users. Ejecuta docs/sql/seed_default_user.sql en MySQL."
                ));

        Deck deck = new Deck();
        deck.setUser(defaultUser);
        deck.setName(normalizedName);
        deck.setIsPublic(Boolean.TRUE.equals(request.isPublic()));

        // Guardamos primero el Deck para obtener su id AUTO_INCREMENT antes de enlazar la PK compuesta de deck_cards
        Deck persistedDeck = deckRepository.save(deck);

        for (ValidatedCardEntry entry : validatedCards.values()) {
            persistedDeck.getDeckCards().add(
                    new DeckCard(persistedDeck, entry.card(), entry.quantity())
            );
        }

        Deck savedDeck = deckRepository.save(persistedDeck);
        return DeckResponseDTO.from(savedDeck);
    }

    @Transactional
    public DeckResponseDTO updateDeck(Integer id, DeckRequestDTO request) {
        String normalizedName = validateDeckName(request);
        Map<Integer, ValidatedCardEntry> validatedCards = validateAndResolveCards(request.cards());

        Deck deck = deckRepository.findDetailedById(id)
                .orElseThrow(() -> new DeckNotFoundException("No se encontró ningún mazo con id=" + id + "."));

        deck.setName(normalizedName);
        if (request.isPublic() != null) {
            deck.setIsPublic(request.isPublic());
        }
        deck.setUpdatedAt(LocalDateTime.now());

        // Sincronización in-place para evitar colisiones de PK compuesta en Hibernate:
        // 1) Elimina cartas retiradas (orphanRemoval = true ejecuta DELETE)
        deck.getDeckCards().removeIf(
                existing -> !validatedCards.containsKey(existing.getCard().getId())
        );

        Map<Integer, DeckCard> existingByCardId = deck.getDeckCards()
                .stream()
                .collect(Collectors.toMap(dc -> dc.getCard().getId(), Function.identity()));

        // 2) Actualiza cantidades existentes (UPDATE) y añade cartas nuevas (INSERT)
        for (Map.Entry<Integer, ValidatedCardEntry> mapEntry : validatedCards.entrySet()) {
            Integer cardId = mapEntry.getKey();
            ValidatedCardEntry validated = mapEntry.getValue();
            DeckCard existing = existingByCardId.get(cardId);

            if (existing != null) {
                existing.setQuantity(validated.quantity());
            } else {
                deck.getDeckCards().add(new DeckCard(deck, validated.card(), validated.quantity()));
            }
        }

        Deck updatedDeck = deckRepository.save(deck);
        return DeckResponseDTO.from(updatedDeck);
    }

    @Transactional
    public void deleteDeck(Integer id) {
        Deck deck = deckRepository.findById(id)
                .orElseThrow(() -> new DeckNotFoundException("No se encontró ningún mazo con id=" + id + "."));
        deckRepository.delete(deck);
    }

    private String validateDeckName(DeckRequestDTO request) {
        if (request == null || request.name() == null || request.name().isBlank()) {
            throw new DeckValidationException("El nombre del mazo es obligatorio.");
        }
        String trimmed = request.name().trim();
        if (trimmed.length() > 100) {
            throw new DeckValidationException("El nombre del mazo no puede superar los 100 caracteres.");
        }
        return trimmed;
    }

    private Map<Integer, ValidatedCardEntry> validateAndResolveCards(List<DeckCardItemDTO> items) {
        if (items == null || items.isEmpty()) {
            return Map.of();
        }

        // Agrupa posibles cardId repetidos en el payload
        Map<Integer, Integer> quantitiesByCardId = new LinkedHashMap<>();
        for (DeckCardItemDTO item : items) {
            if (item == null || item.cardId() == null) {
                throw new DeckValidationException("Cada carta del mazo debe incluir un cardId válido.");
            }
            if (item.quantity() == null || item.quantity() <= 0) {
                throw new DeckValidationException(
                        "La cantidad de copias para cardId=" + item.cardId() + " debe ser mayor que 0."
                );
            }
            quantitiesByCardId.merge(item.cardId(), item.quantity(), Integer::sum);
        }

        Map<Integer, Card> cardsById = cardRepository.findAllById(quantitiesByCardId.keySet())
                .stream()
                .collect(Collectors.toMap(Card::getId, Function.identity()));

        Map<Integer, ValidatedCardEntry> validated = new LinkedHashMap<>();
        Map<String, Integer> copiesByCardNumber = new HashMap<>();
        int eggCount = 0;
        int mainCount = 0;

        for (Map.Entry<Integer, Integer> entry : quantitiesByCardId.entrySet()) {
            Integer cardId = entry.getKey();
            int quantity = entry.getValue();

            Card card = cardsById.get(cardId);
            if (card == null) {
                throw new DeckValidationException("No existe ninguna carta en la base de datos con cardId=" + cardId + ".");
            }

            int totalForCardNumber = copiesByCardNumber.merge(card.getCardNumber(), quantity, Integer::sum);
            if (totalForCardNumber > MAX_COPIES_PER_CARD_NUMBER) {
                throw new DeckValidationException(
                        "Máximo " + MAX_COPIES_PER_CARD_NUMBER + " copias por código de carta: "
                                + card.getName() + " (" + card.getCardNumber() + ") tiene " + totalForCardNumber + "."
                );
            }

            if ("Digi-Egg".equalsIgnoreCase(card.getCardType())) {
                eggCount += quantity;
            } else {
                mainCount += quantity;
            }

            validated.put(cardId, new ValidatedCardEntry(card, quantity));
        }

        if (eggCount > MAX_DIGI_EGGS) {
            throw new DeckValidationException(
                    "El mazo de Digi-Eggs no puede superar las " + MAX_DIGI_EGGS + " cartas (enviadas: " + eggCount + ")."
            );
        }

        if (mainCount > MAX_MAIN_DECK) {
            throw new DeckValidationException(
                    "El Main Deck no puede superar las " + MAX_MAIN_DECK + " cartas (enviadas: " + mainCount + ")."
            );
        }

        return validated;
    }
}
