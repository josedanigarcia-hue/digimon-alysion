package com.alysion.tcg_api.repository;

import com.alysion.tcg_api.model.Card;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface CardRepository extends JpaRepository<Card, Integer> {
    
    // Métodos mágicos de Spring: solo por escribir el nombre así, genera el SQL automático
    List<Card> findByColorIgnoreCase(String color);
    List<Card> findByNameContainingIgnoreCase(String name);
}