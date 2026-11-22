package com.alysion.tcg_api.service;

import com.alysion.tcg_api.dto.CardResponse;
import com.alysion.tcg_api.repository.CardRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.Locale;

@Service
public class CardService {

    private static final int MAX_FILTER_LENGTH = 80;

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
        String bounded = normalizeFilterParam(name);
        if (bounded.isEmpty()) {
            return List.of();
        }
        String escaped = bounded
                .toLowerCase(Locale.ROOT)
                .replace("!", "!!")
                .replace("%", "!%")
                .replace("_", "!_");
        return cardRepository.searchByNameEscaped("%" + escaped + "%")
                .stream()
                .map(CardResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CardResponse> getCardsByColor(String color) {
        String bounded = normalizeFilterParam(color);
        if (bounded.isEmpty()) {
            return List.of();
        }
        return cardRepository.findByColorIgnoreCaseOrderByCardNumberAscIsAltArtAscVariantCodeAsc(bounded)
                .stream()
                .map(CardResponse::from)
                .toList();
    }

    private String normalizeFilterParam(String raw) {
        if (raw == null) {
            return "";
        }
        String trimmed = raw.trim();
        return trimmed.length() > MAX_FILTER_LENGTH
                ? trimmed.substring(0, MAX_FILTER_LENGTH)
                : trimmed;
    }
}
