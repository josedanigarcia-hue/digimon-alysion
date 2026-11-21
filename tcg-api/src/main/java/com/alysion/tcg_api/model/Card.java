package com.alysion.tcg_api.model;

import jakarta.persistence.*;
import lombok.Data;

@Data // Magia de Lombok: te genera automáticamente todos los Getters, Setters y constructores invisibles
@Entity // Le avisa a Spring Boot que esta clase es una tabla de base de datos
@Table(
        name = "cards",
        uniqueConstraints = @UniqueConstraint(
                name = "uq_cards_number_variant",
                columnNames = {"card_number", "variant_code"}
        )
)
public class Card {

    @Id // Indica que es la Clave Primaria (PK)
    @GeneratedValue(strategy = GenerationType.IDENTITY) // Equivalente al AUTO_INCREMENT de MySQL
    private Integer id;

    // En Java usamos camelCase (cardNumber) pero en MySQL usamos snake_case (card_number).
    // La unicidad es compuesta junto a variant_code para soportar Alternate Arts.
    @Column(name = "card_number", nullable = false, length = 32)
    private String cardNumber;

    @Column(name = "variant_code", nullable = false, length = 32)
    private String variantCode = "NORMAL";

    @Column(name = "variant_label", length = 64)
    private String variantLabel;

    @Column(name = "is_alt_art", nullable = false)
    private boolean isAltArt = false;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "set_id", nullable = false)
    private CardSet cardSet;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String color;

    @Column(name = "color2", length = 32)
    private String color2;

    @Column(name = "card_type", nullable = false)
    private String cardType;

    @Column(nullable = false)
    private String rarity;

    private Integer level;

    @Column(name = "play_cost")
    private Integer playCost;

    private Integer dp;

    @Column(name = "evolution_cost")
    private Integer evolutionCost;

    @Column(name = "evolution_level")
    private Integer evolutionLevel;

    @Column(name = "evolution_color", length = 64)
    private String evolutionColor;

    @Column(name = "form", length = 40)
    private String form;

    @Column(name = "attribute", length = 40)
    private String attribute;

    @Column(name = "traits", length = 120)
    private String traits;
    
    @Column(columnDefinition = "TEXT")
    private String effect;

    @Column(name = "inherited_effect", columnDefinition = "TEXT")
    private String inheritedEffect;

    @Column(name = "image_url")
    private String imageUrl;

    @PrePersist
    private void ensureDefaultVariantCode() {
        if (this.variantCode == null || this.variantCode.isBlank()) {
            this.variantCode = "NORMAL";
        }
    }
}