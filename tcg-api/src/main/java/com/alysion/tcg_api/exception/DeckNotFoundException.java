package com.alysion.tcg_api.exception;

public class DeckNotFoundException extends RuntimeException {

    public DeckNotFoundException(String message) {
        super(message);
    }
}
