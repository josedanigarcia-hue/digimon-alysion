-- Script idempotente para crear la tabla del Gestor de Colección (Binder)
-- Clave primaria compuesta (user_id, card_id) con integridad referencial y limpieza en cascada
CREATE TABLE IF NOT EXISTS user_collections (
    user_id INT NOT NULL,
    card_id INT NOT NULL,
    quantity INT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, card_id),
    CONSTRAINT fk_user_collections_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_user_collections_card
        FOREIGN KEY (card_id) REFERENCES cards(id) ON DELETE CASCADE,
    CONSTRAINT chk_user_collections_quantity
        CHECK (quantity >= 1 AND quantity <= 999)
);
