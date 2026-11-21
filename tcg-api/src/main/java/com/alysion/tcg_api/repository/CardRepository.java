package com.alysion.tcg_api.repository;

import com.alysion.tcg_api.model.Card;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CardRepository extends JpaRepository<Card, Integer> {

    @Override
    @EntityGraph(attributePaths = "cardSet")
    List<Card> findAll();

    // Orden determinista: arte base (isAltArt = false) siempre antes que variantes alternativas
    @EntityGraph(attributePaths = "cardSet")
    List<Card> findAllByOrderByCardNumberAscIsAltArtAscVariantCodeAsc();

    // Métodos mágicos de Spring: solo por escribir el nombre así, genera el SQL automático
    @EntityGraph(attributePaths = "cardSet")
    List<Card> findByColorIgnoreCaseOrderByCardNumberAscIsAltArtAscVariantCodeAsc(String color);

    @EntityGraph(attributePaths = "cardSet")
    List<Card> findByNameContainingIgnoreCaseOrderByCardNumberAscIsAltArtAscVariantCodeAsc(String name);

    Optional<Card> findByCardNumberAndVariantCode(String cardNumber, String variantCode);

    List<Card> findByCardNumberIn(Collection<String> cardNumbers);
}