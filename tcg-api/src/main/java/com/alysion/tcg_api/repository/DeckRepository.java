package com.alysion.tcg_api.repository;

import com.alysion.tcg_api.model.Deck;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface DeckRepository extends JpaRepository<Deck, Integer> {

    @EntityGraph(attributePaths = { "user", "deckCards", "deckCards.card" })
    List<Deck> findByUserIdOrderByUpdatedAtDesc(Integer userId);

    @EntityGraph(attributePaths = { "user", "deckCards", "deckCards.card" })

    Optional<Deck> findDetailedByIdAndUserId(Integer id, Integer userId);

    Optional<Deck> findByIdAndUserId(Integer id, Integer userId);
}
