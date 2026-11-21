package com.alysion.tcg_api.repository;

import com.alysion.tcg_api.model.Card;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.Collection;
import java.util.List;

@Repository
public interface CardRepository extends JpaRepository<Card, Integer> {

    @Override
    @EntityGraph(attributePaths = "cardSet")
    List<Card> findAll();

    // Métodos mágicos de Spring: solo por escribir el nombre así, genera el SQL automático
    @EntityGraph(attributePaths = "cardSet")
    List<Card> findByColorIgnoreCase(String color);

    @EntityGraph(attributePaths = "cardSet")
    List<Card> findByNameContainingIgnoreCase(String name);

    List<Card> findByCardNumberIn(Collection<String> cardNumbers);
}