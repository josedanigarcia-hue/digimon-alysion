package com.alysion.tcg_api.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;

/**
 * Endpoint mínimo de estado para healthchecks de contenedor (sin consultas a MySQL).
 */
@RestController
@RequestMapping("/api/health")
public class HealthController {

    private static final Map<String, String> OK_RESPONSE = Map.of("status", "ok");

    @GetMapping
    public ResponseEntity<Map<String, String>> health() {
        return ResponseEntity.ok(OK_RESPONSE);
    }
}
