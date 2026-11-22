package com.alysion.tcg_api.repository;

import com.alysion.tcg_api.model.DeckVote;
import com.alysion.tcg_api.model.DeckVoteId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.Collection;
import java.util.List;
import java.util.Set;

@Repository
public interface DeckVoteRepository extends JpaRepository<DeckVote, DeckVoteId> {

    interface DeckVoteCountProjection {
        Integer getDeckId();

        long getVoteCount();
    }

    @Query("""
            SELECT v.id.deckId AS deckId, COUNT(v) AS voteCount
            FROM DeckVote v
            WHERE v.id.deckId IN :deckIds
            GROUP BY v.id.deckId
            """)
    List<DeckVoteCountProjection> countVotesByDeckIds(@Param("deckIds") Collection<Integer> deckIds);

    @Query("""
            SELECT v.id.deckId
            FROM DeckVote v
            WHERE v.id.userId = :userId AND v.id.deckId IN :deckIds
            """)
    Set<Integer> findVotedDeckIdsByUserIdAndDeckIds(
            @Param("userId") Integer userId,
            @Param("deckIds") Collection<Integer> deckIds
    );

    long countByIdDeckId(Integer deckId);

    boolean existsByIdUserIdAndIdDeckId(Integer userId, Integer deckId);

    @Modifying
    @Query(
            value = "INSERT IGNORE INTO deck_votes (user_id, deck_id, created_at) VALUES (:userId, :deckId, CURRENT_TIMESTAMP)",
            nativeQuery = true
    )
    void insertVoteIgnore(@Param("userId") Integer userId, @Param("deckId") Integer deckId);

    @Modifying
    @Query(
            value = "DELETE FROM deck_votes WHERE user_id = :userId AND deck_id = :deckId",
            nativeQuery = true
    )
    void deleteVoteByUserIdAndDeckId(@Param("userId") Integer userId, @Param("deckId") Integer deckId);
}
