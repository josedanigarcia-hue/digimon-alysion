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
import com.alysion.tcg_api.repository.DeckVoteRepository;
import com.alysion.tcg_api.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class DeckService {

    private static final int MAX_COPIES_PER_CARD_NUMBER = 4;
    private static final int MAX_DIGI_EGGS = 5;
    private static final int MAX_MAIN_DECK = 50;
    private static final int SHARE_CODE_BYTES = 12; // 12 bytes -> 16 caracteres Base64 URL-safe
    private static final int MAX_SHARE_CODE_RETRIES = 5;
    private static final Pattern ALYSION_DECK_CODE_PATTERN = Pattern.compile("^\\d{9}$");

    private final SecureRandom secureRandom = new SecureRandom();

    @Value("${alysion.limits.max-decks-per-user:50}")
    private int maxDecksPerUser = 50;

    @Autowired
    private DeckRepository deckRepository;

    @Autowired
    private DeckVoteRepository deckVoteRepository;

    @Autowired
    private CardRepository cardRepository;

    @Autowired
    private UserRepository userRepository;

    private record ValidatedCardEntry(Card card, int quantity) {
    }

    public String generateUniqueShareCode() {
        byte[] randomBytes = new byte[SHARE_CODE_BYTES];
        for (int attempt = 0; attempt < MAX_SHARE_CODE_RETRIES; attempt++) {
            secureRandom.nextBytes(randomBytes);
            String candidate = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
            if (!deckRepository.existsByShareCode(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("No se pudo generar un shareCode único tras varios intentos.");
    }

    @Transactional(readOnly = true)
    public List<DeckResponseDTO> getAllDecks(Integer userId) {
        List<Deck> decks = deckRepository.findByUserIdOrderByUpdatedAtDesc(userId);
        if (decks.isEmpty()) {
            return List.of();
        }

        List<Integer> deckIds = decks.stream()
                .map(Deck::getId)
                .toList();

        Map<Integer, Long> voteCountsByDeckId = deckVoteRepository.countVotesByDeckIds(deckIds)
                .stream()
                .collect(Collectors.toMap(
                        DeckVoteRepository.DeckVoteCountProjection::getDeckId,
                        DeckVoteRepository.DeckVoteCountProjection::getVoteCount
                ));

        return decks.stream()
                .map(deck -> DeckResponseDTO.from(deck, voteCountsByDeckId.getOrDefault(deck.getId(), 0L)))
                .toList();
    }

    @Transactional(readOnly = true)
    public DeckResponseDTO getDeckById(Integer id, Integer userId) {
        Deck deck = deckRepository.findDetailedByIdAndUserId(id, userId)
                .orElseThrow(() -> new DeckNotFoundException("No se encontró ningún mazo con id=" + id + "."));
        long voteCount = deckVoteRepository.countByIdDeckId(deck.getId());
        return DeckResponseDTO.from(deck, voteCount);
    }

    public void enforceMaxDecksPerUser(Integer userId) {
        long currentDecks = deckRepository.countByUserId(userId);
        if (currentDecks >= maxDecksPerUser) {
            throw new DeckValidationException(
                    "Has alcanzado el límite máximo de " + maxDecksPerUser
                            + " mazos guardados. Elimina alguno antes de crear o clonar otro."
            );
        }
    }

    @Transactional
    public DeckResponseDTO createDeck(DeckRequestDTO request, Integer userId) {
        String normalizedName = validateDeckName(request);
        String normalizedAlysionCode = normalizeAndValidateAlysionDeckCode(request.alysionDeckCode());
        Map<Integer, ValidatedCardEntry> validatedCards = validateAndResolveCards(request.cards());
        enforceMaxDecksPerUser(userId);

        User owner = userRepository.findById(userId)
                .orElseThrow(() -> new DeckValidationException("El usuario autenticado no existe."));

        Deck deck = new Deck();
        deck.setUser(owner);
        deck.setName(normalizedName);
        deck.setIsPublic(Boolean.TRUE.equals(request.isPublic()));
        deck.setShareCode(generateUniqueShareCode());
        deck.setAlysionDeckCode(normalizedAlysionCode);

        // Guardamos primero el Deck para obtener su id AUTO_INCREMENT antes de enlazar
        // la PK compuesta de deck_cards
        Deck persistedDeck = deckRepository.save(deck);

        for (ValidatedCardEntry entry : validatedCards.values()) {
            persistedDeck.getDeckCards().add(
                    new DeckCard(persistedDeck, entry.card(), entry.quantity()));
        }

        Deck savedDeck = deckRepository.save(persistedDeck);
        return DeckResponseDTO.from(savedDeck, 0L);
    }

    @Transactional
    public DeckResponseDTO updateDeck(Integer id, DeckRequestDTO request, Integer userId) {
        String normalizedName = validateDeckName(request);
        String normalizedAlysionCode = normalizeAndValidateAlysionDeckCode(request.alysionDeckCode());
        Map<Integer, ValidatedCardEntry> validatedCards = validateAndResolveCards(request.cards());

        Deck deck = deckRepository.findDetailedByIdAndUserId(id, userId)
                .orElseThrow(() -> new DeckNotFoundException("No se encontró ningún mazo con id=" + id + "."));

        deck.setName(normalizedName);
        deck.setAlysionDeckCode(normalizedAlysionCode);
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
        long voteCount = deckVoteRepository.countByIdDeckId(updatedDeck.getId());
        return DeckResponseDTO.from(updatedDeck, voteCount);
    }

    @Transactional
    public DeckResponseDTO updateDeckVisibility(Integer id, Boolean isPublic, Integer userId) {
        Deck deck = deckRepository.findDetailedByIdAndUserId(id, userId)
                .orElseThrow(() -> new DeckNotFoundException("No se encontró ningún mazo con id=" + id + "."));

        deck.setIsPublic(Boolean.TRUE.equals(isPublic));
        deck.setUpdatedAt(LocalDateTime.now());
        Deck updatedDeck = deckRepository.save(deck);
        long voteCount = deckVoteRepository.countByIdDeckId(updatedDeck.getId());
        return DeckResponseDTO.from(updatedDeck, voteCount);
    }

    @Transactional

    public void deleteDeck(Integer id, Integer userId) {
        Deck deck = deckRepository.findByIdAndUserId(id, userId)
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

    private String normalizeAndValidateAlysionDeckCode(String rawCode) {
        if (rawCode == null || rawCode.isBlank()) {
            return null;
        }
        String trimmed = rawCode.trim();
        if (!ALYSION_DECK_CODE_PATTERN.matcher(trimmed).matches()) {
            throw new DeckValidationException(
                    "El código de mazo de Digimon Alysion debe tener exactamente 9 dígitos numéricos."
            );
        }
        return trimmed;
    }

    private Map<Integer, ValidatedCardEntry> validateAndResolveCards(List<DeckCardItemDTO> items) {
        if (items == null || items.isEmpty()) {
            return Map.of();
        }

        // Agrupa posibles cardId repetidos en el payload protegiendo frente a desbordamiento de enteros
        Map<Integer, Integer> quantitiesByCardId = new LinkedHashMap<>();
        for (DeckCardItemDTO item : items) {
            if (item == null || item.cardId() == null || item.cardId() <= 0) {
                throw new DeckValidationException("Cada carta del mazo debe incluir un cardId válido.");
            }
            if (item.quantity() == null || item.quantity() <= 0 || item.quantity() > MAX_COPIES_PER_CARD_NUMBER) {
                throw new DeckValidationException(
                        "La cantidad de copias para cardId=" + item.cardId()
                                + " debe estar entre 1 y " + MAX_COPIES_PER_CARD_NUMBER + ".");
            }
            int previousQty = quantitiesByCardId.getOrDefault(item.cardId(), 0);
            int nextQty = safeAddBounded(
                    previousQty,
                    item.quantity(),
                    MAX_COPIES_PER_CARD_NUMBER,
                    "Máximo " + MAX_COPIES_PER_CARD_NUMBER + " copias por carta (cardId=" + item.cardId() + ")."
            );
            quantitiesByCardId.put(item.cardId(), nextQty);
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
                throw new DeckValidationException(
                        "No existe ninguna carta en la base de datos con cardId=" + cardId + ".");
            }

            // Regla oficial de Digimon TCG: máximo 4 copias por card_number sumando NORMAL y Alternate Arts
            String normalizedCardNumber = card.getCardNumber().trim().toUpperCase(Locale.ROOT);
            int previousForCode = copiesByCardNumber.getOrDefault(normalizedCardNumber, 0);
            int totalForCardNumber = safeAddBounded(
                    previousForCode,
                    quantity,
                    MAX_COPIES_PER_CARD_NUMBER,
                    "Máximo " + MAX_COPIES_PER_CARD_NUMBER
                            + " copias por código de carta (incluyendo variantes/Alternate Arts): "
                            + card.getName() + " (" + normalizedCardNumber + ")."
            );
            copiesByCardNumber.put(normalizedCardNumber, totalForCardNumber);

            if ("Digi-Egg".equalsIgnoreCase(card.getCardType())) {
                eggCount = safeAddBounded(
                        eggCount,
                        quantity,
                        MAX_DIGI_EGGS,
                        "El mazo de Digi-Eggs no puede superar las " + MAX_DIGI_EGGS + " cartas."
                );
            } else {
                mainCount = safeAddBounded(
                        mainCount,
                        quantity,
                        MAX_MAIN_DECK,
                        "El Main Deck no puede superar las " + MAX_MAIN_DECK + " cartas."
                );
            }

            validated.put(cardId, new ValidatedCardEntry(card, quantity));
        }

        return validated;
    }

    private int safeAddBounded(int current, int delta, int maxAllowed, String errorMessage) {
        final int sum;
        try {
            sum = Math.addExact(current, delta);
        } catch (ArithmeticException ex) {
            throw new DeckValidationException(errorMessage);
        }
        if (sum > maxAllowed) {
            throw new DeckValidationException(errorMessage);
        }
        return sum;
    }
}
