package com.alysion.tcg_api.service;

import com.alysion.tcg_api.model.Card;
import com.alysion.tcg_api.repository.CardRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.util.List;

@Service
public class CardService {

    @Autowired
    private CardRepository cardRepository;

    public List<Card> getAllCards() {
        return cardRepository.findAll();
    }

    public List<Card> searchCardsByName(String name) {
        return cardRepository.findByNameContainingIgnoreCase(name);
    }

    public List<Card> getCardsByColor(String color) {
        return cardRepository.findByColorIgnoreCase(color);
    }
}