package com.alysion.tcg_api.repository;

import com.alysion.tcg_api.model.Deck;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface DeckRepository extends JpaRepository<Deck, Integer> {

    @EntityGraph(attributePaths = {"user", "deckCards", "deckCards.card"})
    List<Deck> findByUserIdOrderByUpdatedAtDesc(Integer userId);

    @EntityGraph(attributePaths = {"user", "deckCards", "deckCards.card"})
    Optional<Deck> findDetailedByIdAndUserId(Integer id, Integer userId);

    Optional<Deck> findByIdAndUserId(Integer id, Integer userId);

    boolean existsByShareCode(String shareCode);

    @EntityGraph(attributePaths = {"user", "deckCards", "deckCards.card"})
    @Query("""
            SELECT DISTINCT d
            FROM Deck d
            WHERE d.isPublic = true
              AND (
                :search IS NULL
                OR LOWER(d.name) LIKE LOWER(CONCAT('%', :search, '%'))
                OR LOWER(d.user.username) LIKE LOWER(CONCAT('%', :search, '%'))
              )
            ORDER BY d.updatedAt DESC
            """)
    List<Deck> findPublicDecks(@Param("search") String search);

    @EntityGraph(attributePaths = {"user", "deckCards", "deckCards.card"})
    Optional<Deck> findDetailedByShareCodeAndIsPublicTrue(String shareCode);

    Optional<Deck> findByShareCodeAndIsPublicTrue(String shareCode);
}
