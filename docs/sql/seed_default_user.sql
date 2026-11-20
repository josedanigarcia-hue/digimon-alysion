-- Script no destructivo para asegurar la existencia del usuario por defecto (id = 1)
-- mientras no exista sistema de autenticación (Fase 4 del roadmap).
INSERT IGNORE INTO users (id, username, email, password_hash)
VALUES (1, 'alysion_dev', 'dev@alysion.local', 'TEMP_DEV_PLACEHOLDER');
