package com.alysion.tcg_api.service;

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
import java.util.List;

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
}
