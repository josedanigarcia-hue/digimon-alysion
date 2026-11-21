package com.alysion.tcg_api.controller;

import com.alysion.tcg_api.dto.DeckResponseDTO;
import com.alysion.tcg_api.dto.DeckVoteResponseDTO;
import com.alysion.tcg_api.dto.PublicDeckDetailDTO;
import com.alysion.tcg_api.dto.PublicDeckSummaryDTO;
import com.alysion.tcg_api.security.AuthenticatedUser;
import com.alysion.tcg_api.service.PublicDeckService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/public/decks")
public class PublicDeckController {

    private final PublicDeckService publicDeckService;

    public PublicDeckController(PublicDeckService publicDeckService) {
        this.publicDeckService = publicDeckService;
    }

    // GET http://localhost:8080/api/public/decks?search=...&sort=recent|votes
    @GetMapping
    public List<PublicDeckSummaryDTO> listPublicDecks(
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "recent") String sort,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        Integer currentUserId = currentUser != null ? currentUser.id() : null;
        return publicDeckService.listPublicDecks(search, sort, currentUserId);
    }

    // GET http://localhost:8080/api/public/decks/{shareCode}
    @GetMapping("/{shareCode}")
    public PublicDeckDetailDTO getPublicDeckDetail(
            @PathVariable String shareCode,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        Integer currentUserId = currentUser != null ? currentUser.id() : null;
        return publicDeckService.getPublicDeckDetail(shareCode, currentUserId);
    }

    // PUT http://localhost:8080/api/public/decks/{shareCode}/vote
    @PutMapping("/{shareCode}/vote")
    public DeckVoteResponseDTO voteDeck(
            @PathVariable String shareCode,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return publicDeckService.voteDeck(shareCode, currentUser.id());
    }

    // DELETE http://localhost:8080/api/public/decks/{shareCode}/vote
    @DeleteMapping("/{shareCode}/vote")
    public DeckVoteResponseDTO removeVote(
            @PathVariable String shareCode,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return publicDeckService.removeVote(shareCode, currentUser.id());
    }

    // POST http://localhost:8080/api/public/decks/{shareCode}/clone
    @PostMapping("/{shareCode}/clone")
    public ResponseEntity<DeckResponseDTO> clonePublicDeck(
            @PathVariable String shareCode,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        DeckResponseDTO cloned = publicDeckService.clonePublicDeck(shareCode, currentUser.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(cloned);
    }
}
