package com.alysion.tcg_api.exception;

import java.io.IOException;

public class PayloadTooLargeException extends IOException {

    public PayloadTooLargeException(String message) {
        super(message);
    }
}
