package com.alysion.tcg_api.repository;

import com.alysion.tcg_api.model.Deck;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface DeckRepository extends JpaRepository<Deck, Integer> {

    @EntityGraph(attributePaths = {"user", "deckCards", "deckCards.card"})
    List<Deck> findByUserIdOrderByUpdatedAtDesc(Integer userId);

    @EntityGraph(attributePaths = {"user", "deckCards", "deckCards.card"})
    Optional<Deck> findDetailedByIdAndUserId(Integer id, Integer userId);

    Optional<Deck> findByIdAndUserId(Integer id, Integer userId);

    long countByUserId(Integer userId);

    boolean existsByShareCode(String shareCode);

    // Paginación real en SQL (paso 1: solo IDs ordenados, sin fetch de colecciones en memoria)
    @Query("""
            SELECT d.id
            FROM Deck d
            WHERE d.isPublic = true
              AND (
                :pattern IS NULL
                OR LOWER(d.name) LIKE :pattern ESCAPE '!'
                OR LOWER(d.user.username) LIKE :pattern ESCAPE '!'
              )
            ORDER BY d.updatedAt DESC, d.id DESC
            """)
    List<Integer> findPublicDeckIdsByRecent(@Param("pattern") String escapedPattern, Pageable pageable);

    @Query("""
            SELECT d.id
            FROM Deck d
            LEFT JOIN DeckVote v ON v.id.deckId = d.id
            WHERE d.isPublic = true
              AND (
                :pattern IS NULL
                OR LOWER(d.name) LIKE :pattern ESCAPE '!'
                OR LOWER(d.user.username) LIKE :pattern ESCAPE '!'
              )
            GROUP BY d.id, d.updatedAt
            ORDER BY COUNT(v) DESC, d.updatedAt DESC, d.id DESC
            """)
    List<Integer> findPublicDeckIdsByVotes(@Param("pattern") String escapedPattern, Pageable pageable);

    // Paso 2: hidratación en lote únicamente de los IDs de la página actual
    @EntityGraph(attributePaths = {"user", "deckCards", "deckCards.card"})
    List<Deck> findDetailedByIdIn(Collection<Integer> ids);

    @EntityGraph(attributePaths = {"user", "deckCards", "deckCards.card"})
    Optional<Deck> findDetailedByShareCodeAndIsPublicTrue(String shareCode);

    Optional<Deck> findByShareCodeAndIsPublicTrue(String shareCode);
}
