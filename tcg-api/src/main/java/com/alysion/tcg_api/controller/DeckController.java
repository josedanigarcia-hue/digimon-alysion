package com.alysion.tcg_api.controller;

import com.alysion.tcg_api.dto.DeckRequestDTO;
import com.alysion.tcg_api.dto.DeckResponseDTO;
import com.alysion.tcg_api.dto.DeckVisibilityRequestDTO;
import com.alysion.tcg_api.security.ApiRateLimiter;
import com.alysion.tcg_api.security.AuthenticatedUser;
import com.alysion.tcg_api.service.DeckService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/decks")
public class DeckController {

    private final DeckService deckService;
    private final ApiRateLimiter apiRateLimiter;

    public DeckController(DeckService deckService, ApiRateLimiter apiRateLimiter) {
        this.deckService = deckService;
        this.apiRateLimiter = apiRateLimiter;
    }

    // GET http://localhost:8080/api/decks
    @GetMapping
    public List<DeckResponseDTO> getAllDecks(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return deckService.getAllDecks(currentUser.id());
    }

    // GET http://localhost:8080/api/decks/{id}
    @GetMapping("/{id}")
    public DeckResponseDTO getDeckById(
            @PathVariable Integer id,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return deckService.getDeckById(id, currentUser.id());
    }

    // POST http://localhost:8080/api/decks
    @PostMapping
    public ResponseEntity<DeckResponseDTO> createDeck(
            @Valid @RequestBody DeckRequestDTO request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        apiRateLimiter.checkDeckMutation(currentUser.id());
        DeckResponseDTO created = deckService.createDeck(request, currentUser.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    // PUT http://localhost:8080/api/decks/{id}
    @PutMapping("/{id}")
    public DeckResponseDTO updateDeck(
            @PathVariable Integer id,
            @Valid @RequestBody DeckRequestDTO request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        apiRateLimiter.checkDeckMutation(currentUser.id());
        return deckService.updateDeck(id, request, currentUser.id());
    }

    // PUT http://localhost:8080/api/decks/{id}/visibility
    @PutMapping("/{id}/visibility")
    public DeckResponseDTO updateDeckVisibility(
            @PathVariable Integer id,
            @Valid @RequestBody DeckVisibilityRequestDTO request,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        apiRateLimiter.checkDeckMutation(currentUser.id());
        return deckService.updateDeckVisibility(id, request.isPublic(), currentUser.id());
    }

    // DELETE http://localhost:8080/api/decks/{id}
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteDeck(
            @PathVariable Integer id,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        apiRateLimiter.checkDeckMutation(currentUser.id());
        deckService.deleteDeck(id, currentUser.id());
        return ResponseEntity.noContent().build();
    }
}
