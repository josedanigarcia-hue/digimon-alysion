package com.alysion.tcg_api.service;

import com.alysion.tcg_api.dto.CollectionImportItemDTO;
import com.alysion.tcg_api.dto.CollectionImportMode;
import com.alysion.tcg_api.dto.CollectionImportRequestDTO;
import com.alysion.tcg_api.dto.CollectionImportResponseDTO;
import com.alysion.tcg_api.dto.CollectionItemResponseDTO;
import com.alysion.tcg_api.exception.CardNotFoundException;
import com.alysion.tcg_api.exception.InvalidCredentialsException;
import com.alysion.tcg_api.model.Card;
import com.alysion.tcg_api.model.User;
import com.alysion.tcg_api.model.UserCard;
import com.alysion.tcg_api.repository.CardRepository;
import com.alysion.tcg_api.repository.CollectionRepository;
import com.alysion.tcg_api.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class CollectionService {

    private final CollectionRepository collectionRepository;
    private final CardRepository cardRepository;
    private final UserRepository userRepository;

    public CollectionService(
            CollectionRepository collectionRepository,
            CardRepository cardRepository,
            UserRepository userRepository
    ) {
        this.collectionRepository = collectionRepository;
        this.cardRepository = cardRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<CollectionItemResponseDTO> getUserCollection(Integer userId) {
        return collectionRepository.findByIdUserIdOrderByIdCardIdAsc(userId)
                .stream()
                .map(CollectionItemResponseDTO::from)
                .toList();
    }

    @Transactional
    public CollectionItemResponseDTO upsertCardQuantity(Integer userId, Integer cardId, Integer quantity) {
        Card card = cardRepository.findById(cardId)
                .orElseThrow(() -> new CardNotFoundException("No existe ninguna carta con id=" + cardId + "."));

        if (quantity == 0) {
            collectionRepository.findByIdUserIdAndIdCardId(userId, cardId)
                    .ifPresent(collectionRepository::delete);
            return new CollectionItemResponseDTO(cardId, 0, null);
        }

        UserCard existing = collectionRepository.findByIdUserIdAndIdCardId(userId, cardId)
                .orElse(null);

        if (existing != null) {
            existing.setQuantity(quantity);
            existing.setUpdatedAt(LocalDateTime.now());
            UserCard saved = collectionRepository.save(existing);
            return CollectionItemResponseDTO.from(saved);
        }

        User owner = userRepository.findById(userId)
                .orElseThrow(InvalidCredentialsException::new);

        UserCard created = new UserCard(owner, card, quantity);
        UserCard saved = collectionRepository.save(created);
        return CollectionItemResponseDTO.from(saved);
    }

    @Transactional
    public void deleteCardFromCollection(Integer userId, Integer cardId) {
        if (!cardRepository.existsById(cardId)) {
            throw new CardNotFoundException("No existe ninguna carta con id=" + cardId + ".");
        }

        collectionRepository.findByIdUserIdAndIdCardId(userId, cardId)
                .ifPresent(collectionRepository::delete);
    }

    private static final String DEFAULT_VARIANT_CODE = "NORMAL";

    private record CardVariantKey(String cardNumber, String variantCode) {
    }

    private record ResolvedImportEntry(Card card, int quantity) {
    }

    @Transactional
    public CollectionImportResponseDTO importCollection(
            Integer userId,
            CollectionImportRequestDTO request
    ) {
        // 1) Normaliza (cardNumber, variantCode) aplicando last-write-wins por variante
        //    Backups antiguos sin variantCode se mapean automáticamente a "NORMAL"
        Map<CardVariantKey, Integer> requestedByVariant = new LinkedHashMap<>();
        Set<String> distinctCardNumbers = new LinkedHashSet<>();

        for (CollectionImportItemDTO item : request.items()) {
            String normalizedCode = normalizeCardNumber(item.cardNumber());
            String normalizedVariant = normalizeVariantCode(item.variantCode());
            requestedByVariant.put(new CardVariantKey(normalizedCode, normalizedVariant), item.quantity());
            distinctCardNumbers.add(normalizedCode);
        }

        // 2) Resuelve todas las variantes de esos cardNumber en una sola consulta SQL (evita N+1)
        Map<CardVariantKey, Card> cardsByVariantKey = Map.of();
        if (!distinctCardNumbers.isEmpty()) {
            List<Card> foundCards = cardRepository.findByCardNumberIn(distinctCardNumbers);
            Map<CardVariantKey, Card> index = new HashMap<>(foundCards.size());
            for (Card card : foundCards) {
                if (card.getCardNumber() == null) continue;
                CardVariantKey key = new CardVariantKey(
                        normalizeCardNumber(card.getCardNumber()),
                        normalizeVariantCode(card.getVariantCode())
                );
                index.merge(key, card, (existing, candidate) ->
                        candidate.getId() < existing.getId() ? candidate : existing
                );
            }
            cardsByVariantKey = index;
        }

        Map<Integer, ResolvedImportEntry> resolvedByCardId = new LinkedHashMap<>();
        Set<String> ignoredCardNumbers = new LinkedHashSet<>();

        for (Map.Entry<CardVariantKey, Integer> entry : requestedByVariant.entrySet()) {
            CardVariantKey key = entry.getKey();
            Card card = cardsByVariantKey.get(key);
            if (card == null) {
                String ignoredLabel = DEFAULT_VARIANT_CODE.equals(key.variantCode())
                        ? key.cardNumber()
                        : key.cardNumber() + " (" + key.variantCode() + ")";
                ignoredCardNumbers.add(ignoredLabel);
            } else {
                resolvedByCardId.put(card.getId(), new ResolvedImportEntry(card, entry.getValue()));
            }
        }

        // 3) Carga la colección actual del usuario en una sola consulta
        List<UserCard> existingItems = collectionRepository.findByIdUserIdOrderByIdCardIdAsc(userId);
        Map<Integer, UserCard> existingByCardId = existingItems.stream()
                .collect(Collectors.toMap(item -> item.getId().getCardId(), Function.identity()));

        List<UserCard> toDelete = new ArrayList<>();
        List<UserCard> toSave = new ArrayList<>();
        int importedCount = 0;
        int removedCount = 0;
        User owner = null;
        LocalDateTime now = LocalDateTime.now();

        // 4) Sincronización in-place (conjuntos INSERT y DELETE disjuntos, sin colisiones de PK)
        if (request.mode() == CollectionImportMode.REPLACE) {
            for (UserCard existing : existingItems) {
                Integer cardId = existing.getId().getCardId();
                ResolvedImportEntry target = resolvedByCardId.get(cardId);
                if (target == null || target.quantity() == 0) {
                    toDelete.add(existing);
                    removedCount++;
                }
            }
        }

        for (Map.Entry<Integer, ResolvedImportEntry> entry : resolvedByCardId.entrySet()) {
            Integer cardId = entry.getKey();
            ResolvedImportEntry target = entry.getValue();
            UserCard existing = existingByCardId.get(cardId);

            if (target.quantity() == 0) {
                if (request.mode() == CollectionImportMode.MERGE && existing != null) {
                    toDelete.add(existing);
                    removedCount++;
                }
                continue;
            }

            if (existing != null) {
                existing.setQuantity(target.quantity());
                existing.setUpdatedAt(now);
                toSave.add(existing);
            } else {
                if (owner == null) {
                    owner = userRepository.findById(userId)
                            .orElseThrow(InvalidCredentialsException::new);
                }
                UserCard created = new UserCard(owner, target.card(), target.quantity());
                created.setUpdatedAt(now);
                toSave.add(created);
            }
            importedCount++;
        }

        if (!toDelete.isEmpty()) {
            collectionRepository.deleteAll(toDelete);
        }
        if (!toSave.isEmpty()) {
            collectionRepository.saveAll(toSave);
        }

        // Flush explícito antes de construir la lista final para garantizar updatedAt y orden exacto
        collectionRepository.flush();

        List<CollectionItemResponseDTO> finalCollection = collectionRepository
                .findByIdUserIdOrderByIdCardIdAsc(userId)
                .stream()
                .map(CollectionItemResponseDTO::from)
                .toList();

        return new CollectionImportResponseDTO(
                importedCount,
                removedCount,
                List.copyOf(ignoredCardNumbers),
                finalCollection
        );
    }

    private String normalizeCardNumber(String cardNumber) {
        return cardNumber.trim().toUpperCase(Locale.ROOT);
    }

    private String normalizeVariantCode(String variantCode) {
        if (variantCode == null || variantCode.isBlank()) {
            return DEFAULT_VARIANT_CODE;
        }
        return variantCode.trim().toUpperCase(Locale.ROOT);
    }
}
