package com.alysion.tcg_api.controller;

import com.alysion.tcg_api.dto.CardResponse;
import com.alysion.tcg_api.service.CardService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/cards")
@CrossOrigin(origins = "*")
public class CardController {

    @Autowired
    private CardService cardService;

    // GET http://localhost:8080/api/cards
    @GetMapping
    public List<CardResponse> getAllCards() {
        return cardService.getAllCards();
    }

    // GET http://localhost:8080/api/cards/search?name=Agumon
    @GetMapping("/search")
    public List<CardResponse> searchByName(@RequestParam String name) {
        return cardService.searchCardsByName(name);
    }

    // GET http://localhost:8080/api/cards/color/Red
    @GetMapping("/color/{color}")
    public List<CardResponse> getByColor(@PathVariable String color) {
        return cardService.getCardsByColor(color);
    }
}