package com.alysion.tcg_api.service;

import com.alysion.tcg_api.dto.CardResponse;
import com.alysion.tcg_api.repository.CardRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service
public class CardService {

    @Autowired
    private CardRepository cardRepository;

    @Transactional(readOnly = true)
    public List<CardResponse> getAllCards() {
        return cardRepository.findAllByOrderByCardNumberAscIsAltArtAscVariantCodeAsc()
                .stream()
                .map(CardResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CardResponse> searchCardsByName(String name) {
        return cardRepository.findByNameContainingIgnoreCaseOrderByCardNumberAscIsAltArtAscVariantCodeAsc(name)
                .stream()
                .map(CardResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CardResponse> getCardsByColor(String color) {
        return cardRepository.findByColorIgnoreCaseOrderByCardNumberAscIsAltArtAscVariantCodeAsc(color)
                .stream()
                .map(CardResponse::from)
                .toList();
    }
}