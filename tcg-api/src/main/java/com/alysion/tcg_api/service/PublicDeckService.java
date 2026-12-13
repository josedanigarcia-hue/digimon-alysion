package com.alysion.tcg_api.service;

import com.alysion.tcg_api.dto.DeckCardResponseDTO;
import com.alysion.tcg_api.dto.DeckResponseDTO;
import com.alysion.tcg_api.dto.DeckVoteResponseDTO;
import com.alysion.tcg_api.dto.PublicDeckDetailDTO;
import com.alysion.tcg_api.dto.PublicDeckSummaryDTO;
import com.alysion.tcg_api.exception.DeckNotFoundException;
import com.alysion.tcg_api.exception.InvalidCredentialsException;
import com.alysion.tcg_api.model.Card;
import com.alysion.tcg_api.model.Deck;
import com.alysion.tcg_api.model.DeckCard;
import com.alysion.tcg_api.model.User;
import com.alysion.tcg_api.repository.DeckRepository;
import com.alysion.tcg_api.repository.DeckVoteRepository;
import com.alysion.tcg_api.repository.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class PublicDeckService {

    private static final int MAX_DECK_NAME_LENGTH = 100;
    private static final int MAX_SEARCH_LENGTH = 80;
    private static final int MAX_PAGE_SIZE = 50;
    private static final String CLONE_PREFIX = "Copia de ";

    private final DeckRepository deckRepository;
    private final DeckVoteRepository deckVoteRepository;
    private final UserRepository userRepository;
    private final DeckService deckService;

    public PublicDeckService(
            DeckRepository deckRepository,
            DeckVoteRepository deckVoteRepository,
            UserRepository userRepository,
            DeckService deckService
    ) {
        this.deckRepository = deckRepository;
        this.deckVoteRepository = deckVoteRepository;
        this.userRepository = userRepository;
        this.deckService = deckService;
    }

    private record DeckMetaSummary(
            int mainCount,
            int eggCount,
            List<String> colors,
            String coverImageUrl
    ) {
    }

    @Transactional(readOnly = true)
    public List<PublicDeckSummaryDTO> listPublicDecks(
            String search,
            String sort,
            int page,
            int size,
            Integer currentUserId
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(MAX_PAGE_SIZE, Math.max(1, size));
        Pageable pageable = PageRequest.of(safePage, safeSize);

        String escapedPattern = buildEscapedLikePattern(search);

        // Paso 1: obtener solo los IDs de la página ya ordenados en SQL (sin paginar colecciones en memoria)
        List<Integer> deckIds = "votes".equalsIgnoreCase(sort)
                ? deckRepository.findPublicDeckIdsByVotes(escapedPattern, pageable)
                : deckRepository.findPublicDeckIdsByRecent(escapedPattern, pageable);

        if (deckIds.isEmpty()) {
            return List.of();
        }

        // Paso 2: hidratar únicamente esa página y reordenar respetando exactamente el orden de deckIds
        Map<Integer, Deck> decksById = deckRepository.findDetailedByIdIn(deckIds)
                .stream()
                .collect(Collectors.toMap(Deck::getId, Function.identity()));

        // Guarda explícita ante lista vacía y consulta agregada sin N+1
        Map<Integer, Long> voteCountsByDeckId = deckVoteRepository.countVotesByDeckIds(deckIds)
                .stream()
                .collect(Collectors.toMap(
                        DeckVoteRepository.DeckVoteCountProjection::getDeckId,
                        DeckVoteRepository.DeckVoteCountProjection::getVoteCount
                ));

        Set<Integer> votedDeckIds = (currentUserId != null)
                ? deckVoteRepository.findVotedDeckIdsByUserIdAndDeckIds(currentUserId, deckIds)
                : Set.of();

        List<PublicDeckSummaryDTO> orderedResults = new ArrayList<>(deckIds.size());
        for (Integer deckId : deckIds) {
            Deck deck = decksById.get(deckId);
            if (deck == null) continue;

            DeckMetaSummary meta = summarizeDeckCards(deck.getDeckCards());
            long voteCount = voteCountsByDeckId.getOrDefault(deckId, 0L);
            boolean votedByMe = votedDeckIds.contains(deckId);
            String authorUsername = deck.getUser() != null
                    ? deck.getUser().getUsername()
                    : "Desconocido";

            orderedResults.add(new PublicDeckSummaryDTO(
                    deck.getShareCode(),
                    deck.getAlysionDeckCode(),
                    deck.getName(),
                    authorUsername,
                    meta.mainCount(),
                    meta.eggCount(),
                    meta.colors(),
                    meta.coverImageUrl(),
                    voteCount,
                    votedByMe,
                    deck.getUpdatedAt()
            ));
        }

        return orderedResults;
    }

    private String buildEscapedLikePattern(String rawSearch) {
        if (rawSearch == null || rawSearch.isBlank()) {
            return null;
        }
        String trimmed = rawSearch.trim();
        if (trimmed.length() > MAX_SEARCH_LENGTH) {
            trimmed = trimmed.substring(0, MAX_SEARCH_LENGTH);
        }
        String escaped = trimmed
                .toLowerCase(Locale.ROOT)
                .replace("!", "!!")
                .replace("%", "!%")
                .replace("_", "!_");
        return "%" + escaped + "%";
    }

    @Transactional(readOnly = true)
    public PublicDeckDetailDTO getPublicDeckDetail(String shareCode, Integer currentUserId) {
        Deck deck = findPublicDeckDetailedOrThrow(shareCode);
        DeckMetaSummary meta = summarizeDeckCards(deck.getDeckCards());
        long voteCount = deckVoteRepository.countByIdDeckId(deck.getId());
        boolean votedByMe = currentUserId != null
                && deckVoteRepository.existsByIdUserIdAndIdDeckId(currentUserId, deck.getId());

        List<DeckCardResponseDTO> cards = deck.getDeckCards() == null
                ? List.of()
                : deck.getDeckCards()
                        .stream()
                        .map(DeckCardResponseDTO::from)
                        .toList();

        String authorUsername = deck.getUser() != null
                ? deck.getUser().getUsername()
                : "Desconocido";

        return new PublicDeckDetailDTO(
                deck.getShareCode(),
                deck.getAlysionDeckCode(),
                deck.getName(),
                authorUsername,
                meta.mainCount(),
                meta.eggCount(),
                meta.colors(),
                meta.coverImageUrl(),
                voteCount,
                votedByMe,
                deck.getCreatedAt(),
                deck.getUpdatedAt(),
                cards
        );
    }

    @Transactional
    public DeckVoteResponseDTO voteDeck(String shareCode, Integer userId) {
        Deck deck = findPublicDeckOrThrow(shareCode);
        deckVoteRepository.insertVoteIgnore(userId, deck.getId());
        long voteCount = deckVoteRepository.countByIdDeckId(deck.getId());
        return new DeckVoteResponseDTO(deck.getShareCode(), voteCount, true);
    }

    @Transactional
    public DeckVoteResponseDTO removeVote(String shareCode, Integer userId) {
        Deck deck = findPublicDeckOrThrow(shareCode);
        deckVoteRepository.deleteVoteByUserIdAndDeckId(userId, deck.getId());
        long voteCount = deckVoteRepository.countByIdDeckId(deck.getId());
        return new DeckVoteResponseDTO(deck.getShareCode(), voteCount, false);
    }

    @Transactional
    public DeckResponseDTO clonePublicDeck(String shareCode, Integer userId) {
        deckService.enforceMaxDecksPerUser(userId);
        Deck sourceDeck = findPublicDeckDetailedOrThrow(shareCode);
        User newOwner = userRepository.findById(userId)
                .orElseThrow(InvalidCredentialsException::new);

        Deck clonedDeck = new Deck();
        clonedDeck.setUser(newOwner);
        clonedDeck.setName(buildClonedDeckName(sourceDeck.getName()));
        clonedDeck.setIsPublic(false);
        clonedDeck.setShareCode(deckService.generateUniqueShareCode());
        clonedDeck.setAlysionDeckCode(sourceDeck.getAlysionDeckCode());
        LocalDateTime now = LocalDateTime.now();
        clonedDeck.setCreatedAt(now);
        clonedDeck.setUpdatedAt(now);

        Deck persistedClone = deckRepository.save(clonedDeck);

        if (sourceDeck.getDeckCards() != null) {
            for (DeckCard sourceCard : sourceDeck.getDeckCards()) {
                persistedClone.getDeckCards().add(
                        new DeckCard(persistedClone, sourceCard.getCard(), sourceCard.getQuantity())
                );
            }
        }

        Deck savedClone = deckRepository.save(persistedClone);
        return DeckResponseDTO.from(savedClone, 0L);
    }

    private Deck findPublicDeckOrThrow(String shareCode) {
        if (shareCode == null || shareCode.isBlank()) {
            throw new DeckNotFoundException("No se encontró ningún mazo público con ese código.");
        }
        return deckRepository.findByShareCodeAndIsPublicTrue(shareCode.trim())
                .orElseThrow(() -> new DeckNotFoundException(
                        "No se encontró ningún mazo público con código=" + shareCode + "."
                ));
    }

    private Deck findPublicDeckDetailedOrThrow(String shareCode) {
        if (shareCode == null || shareCode.isBlank()) {
            throw new DeckNotFoundException("No se encontró ningún mazo público con ese código.");
        }
        return deckRepository.findDetailedByShareCodeAndIsPublicTrue(shareCode.trim())
                .orElseThrow(() -> new DeckNotFoundException(
                        "No se encontró ningún mazo público con código=" + shareCode + "."
                ));
    }

    private String buildClonedDeckName(String originalName) {
        String base = (originalName == null || originalName.isBlank())
                ? "Mazo sin nombre"
                : originalName.trim();
        String combined = CLONE_PREFIX + base;
        if (combined.length() <= MAX_DECK_NAME_LENGTH) {
            return combined;
        }
        return combined.substring(0, MAX_DECK_NAME_LENGTH);
    }

    private DeckMetaSummary summarizeDeckCards(List<DeckCard> deckCards) {
        if (deckCards == null || deckCards.isEmpty()) {
            return new DeckMetaSummary(0, 0, List.of(), null);
        }

        int mainCount = 0;
        int eggCount = 0;
        Map<String, Integer> colorCounts = new LinkedHashMap<>();

        DeckCard bestDigimonCover = null;
        DeckCard fallbackCover = null;

        for (DeckCard dc : deckCards) {
            Card card = dc.getCard();
            if (card == null) continue;
            int qty = dc.getQuantity() != null ? dc.getQuantity() : 0;
            if (qty <= 0) continue;

            boolean isEgg = "Digi-Egg".equalsIgnoreCase(card.getCardType());
            if (isEgg) {
                eggCount += qty;
            } else {
                mainCount += qty;
                if (card.getColor() != null && !card.getColor().isBlank()) {
                    for (String part : card.getColor().split("[/,|]+")) {
                        String trimmed = part.trim();
                        if (!trimmed.isEmpty()) {
                            colorCounts.merge(trimmed, qty, Integer::sum);
                        }
                    }
                }
            }

            boolean hasImage = card.getImageUrl() != null && !card.getImageUrl().isBlank();
            if (hasImage) {
                if ("Digimon".equalsIgnoreCase(card.getCardType())) {
                    if (bestDigimonCover == null || isBetterDigimonCover(dc, bestDigimonCover)) {
                        bestDigimonCover = dc;
                    }
                }
                if (fallbackCover == null || isBetterFallbackCover(dc, fallbackCover)) {
                    fallbackCover = dc;
                }
            }
        }

        List<String> colors = colorCounts.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed()
                        .thenComparing(Map.Entry.comparingByKey()))
                .map(Map.Entry::getKey)
                .toList();

        DeckCard chosenCover = bestDigimonCover != null ? bestDigimonCover : fallbackCover;
        String coverImageUrl = chosenCover != null ? chosenCover.getCard().getImageUrl() : null;

        return new DeckMetaSummary(mainCount, eggCount, colors, coverImageUrl);
    }

    private boolean isBetterDigimonCover(DeckCard candidate, DeckCard current) {
        int candLevel = candidate.getCard().getLevel() != null ? candidate.getCard().getLevel() : -1;
        int currLevel = current.getCard().getLevel() != null ? current.getCard().getLevel() : -1;
        if (candLevel != currLevel) {
            return candLevel > currLevel;
        }
        return isBetterFallbackCover(candidate, current);
    }

    private boolean isBetterFallbackCover(DeckCard candidate, DeckCard current) {
        int candQty = candidate.getQuantity() != null ? candidate.getQuantity() : 0;
        int currQty = current.getQuantity() != null ? current.getQuantity() : 0;
        if (candQty != currQty) {
            return candQty > currQty;
        }
        String candCode = candidate.getCard().getCardNumber() != null ? candidate.getCard().getCardNumber() : "";
        String currCode = current.getCard().getCardNumber() != null ? current.getCard().getCardNumber() : "";
        return candCode.compareTo(currCode) < 0;
    }
}
