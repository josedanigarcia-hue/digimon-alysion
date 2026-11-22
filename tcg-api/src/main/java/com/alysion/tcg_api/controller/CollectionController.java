package com.alysion.tcg_api.controller;

import com.alysion.tcg_api.dto.CollectionImportRequestDTO;
import com.alysion.tcg_api.dto.CollectionImportResponseDTO;
import com.alysion.tcg_api.dto.CollectionItemResponseDTO;
import com.alysion.tcg_api.dto.CollectionUpdateRequestDTO;
import com.alysion.tcg_api.security.ApiRateLimiter;
import com.alysion.tcg_api.security.AuthenticatedUser;
import com.alysion.tcg_api.service.CollectionService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/collection")
public class CollectionController {

    private final CollectionService collectionService;
    private final ApiRateLimiter apiRateLimiter;

    public CollectionController(CollectionService collectionService, ApiRateLimiter apiRateLimiter) {
        this.collectionService = collectionService;
        this.apiRateLimiter = apiRateLimiter;
    }

    // GET http://localhost:8080/api/collection
    @GetMapping
    public List<CollectionItemResponseDTO> getMyCollection(
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return collectionService.getUserCollection(currentUser.id());
    }

    // PUT http://localhost:8080/api/collection/{cardId}
    @PutMapping("/{cardId}")
    public ResponseEntity<CollectionItemResponseDTO> updateCardQuantity(
            @PathVariable Integer cardId,
            @Valid @RequestBody CollectionUpdateRequestDTO request,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        CollectionItemResponseDTO result =
                collectionService.upsertCardQuantity(currentUser.id(), cardId, request.quantity());
        return ResponseEntity.ok(result);
    }

    // DELETE http://localhost:8080/api/collection/{cardId}
    @DeleteMapping("/{cardId}")
    public ResponseEntity<Void> deleteCardFromCollection(
            @PathVariable Integer cardId,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        collectionService.deleteCardFromCollection(currentUser.id(), cardId);
        return ResponseEntity.noContent().build();
    }

    // POST http://localhost:8080/api/collection/import
    @PostMapping("/import")
    public ResponseEntity<CollectionImportResponseDTO> importCollection(
            @Valid @RequestBody CollectionImportRequestDTO request,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        apiRateLimiter.checkCollectionImport(currentUser.id());
        CollectionImportResponseDTO result =
                collectionService.importCollection(currentUser.id(), request);
        return ResponseEntity.ok(result);
    }
}
