package com.alysion.tcg_api.controller;

import com.alysion.tcg_api.dto.DeckResponseDTO;
import com.alysion.tcg_api.dto.DeckVoteResponseDTO;
import com.alysion.tcg_api.dto.PublicDeckDetailDTO;
import com.alysion.tcg_api.dto.PublicDeckSummaryDTO;
import com.alysion.tcg_api.security.ApiRateLimiter;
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
    private final ApiRateLimiter apiRateLimiter;

    public PublicDeckController(PublicDeckService publicDeckService, ApiRateLimiter apiRateLimiter) {
        this.publicDeckService = publicDeckService;
        this.apiRateLimiter = apiRateLimiter;
    }

    // GET http://localhost:8080/api/public/decks?search=...&sort=recent|votes&page=0&size=40
    @GetMapping
    public List<PublicDeckSummaryDTO> listPublicDecks(
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "recent") String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "40") int size,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        Integer currentUserId = currentUser != null ? currentUser.id() : null;
        return publicDeckService.listPublicDecks(search, sort, page, size, currentUserId);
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
        apiRateLimiter.checkVoteMutation(currentUser.id());
        return publicDeckService.voteDeck(shareCode, currentUser.id());
    }

    // DELETE http://localhost:8080/api/public/decks/{shareCode}/vote
    @DeleteMapping("/{shareCode}/vote")
    public DeckVoteResponseDTO removeVote(
            @PathVariable String shareCode,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        apiRateLimiter.checkVoteMutation(currentUser.id());
        return publicDeckService.removeVote(shareCode, currentUser.id());
    }

    // POST http://localhost:8080/api/public/decks/{shareCode}/clone
    @PostMapping("/{shareCode}/clone")
    public ResponseEntity<DeckResponseDTO> clonePublicDeck(
            @PathVariable String shareCode,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        apiRateLimiter.checkDeckMutation(currentUser.id());
        DeckResponseDTO cloned = publicDeckService.clonePublicDeck(shareCode, currentUser.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(cloned);
    }
}
