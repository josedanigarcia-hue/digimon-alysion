package com.alysion.tcg_api.security;

import com.alysion.tcg_api.model.Card;
import com.alysion.tcg_api.model.CardSet;
import com.alysion.tcg_api.model.Deck;
import com.alysion.tcg_api.model.DeckCard;
import com.alysion.tcg_api.model.User;
import com.alysion.tcg_api.repository.CardRepository;
import com.alysion.tcg_api.repository.CollectionRepository;
import com.alysion.tcg_api.repository.DeckRepository;
import com.alysion.tcg_api.repository.DeckVoteRepository;
import com.alysion.tcg_api.repository.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class AbstractSecurityIntegrationTest {

    @Autowired
    protected MockMvc mockMvc;

    @Autowired
    protected JwtService jwtService;

    @Autowired
    protected PasswordEncoder passwordEncoder;

    @Autowired
    protected UserRepository userRepository;

    @Autowired
    protected CardRepository cardRepository;

    @Autowired
    protected DeckRepository deckRepository;

    @Autowired
    protected DeckVoteRepository deckVoteRepository;

    @Autowired
    protected CollectionRepository collectionRepository;

    @Autowired
    protected LoginRateLimiter loginRateLimiter;

    @Autowired
    protected ApiRateLimiter apiRateLimiter;

    @Autowired
    protected TokenRevocationService tokenRevocationService;

    @Autowired
    protected EntityManager entityManager;

    @Autowired
    protected TransactionTemplate transactionTemplate;

    protected CardSet defaultSet;

    @BeforeEach
    void resetSecurityAndDatabaseState() {
        loginRateLimiter.clear();
        apiRateLimiter.clear();
        tokenRevocationService.clear();

        transactionTemplate.executeWithoutResult(status -> {
            deckVoteRepository.deleteAllInBatch();
            collectionRepository.deleteAllInBatch();
            deckRepository.deleteAll();
            deckRepository.flush();
            cardRepository.deleteAllInBatch();
            entityManager.createQuery("DELETE FROM CardSet").executeUpdate();
            userRepository.deleteAllInBatch();

            CardSet set = new CardSet();
            set.setSetCode("BT-01");
            set.setName("New Evolution");
            set.setReleaseDate(LocalDate.of(2020, 5, 15));
            entityManager.persist(set);
            entityManager.flush();
            defaultSet = set;
        });
    }

    protected User createUser(String username, String email, String rawPassword) {
        User user = new User();
        user.setUsername(username);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        return userRepository.save(user);
    }

    protected Cookie authCookieFor(User user) {
        String token = jwtService.generateToken(user);
        return new Cookie(jwtService.getCookieName(), token);
    }

    protected Card createCard(String cardNumber, String variantCode, boolean isAltArt, String name, String cardType) {
        Card card = new Card();
        card.setCardNumber(cardNumber);
        card.setVariantCode(variantCode);
        card.setVariantLabel(isAltArt ? "Alternate Art" : null);
        card.setAltArt(isAltArt);
        card.setCardSet(defaultSet);
        card.setName(name);
        card.setColor("Red");
        card.setCardType(cardType);
        card.setRarity("sr");
        card.setLevel("Digi-Egg".equals(cardType) ? 2 : 6);
        card.setPlayCost("Digi-Egg".equals(cardType) ? null : 12);
        card.setDp("Digi-Egg".equals(cardType) ? null : 11000);
        card.setImageUrl("/images/cards/BT-01/" + cardNumber + (isAltArt ? "_" + variantCode : "") + ".webp");
        return cardRepository.save(card);
    }

    protected Deck createDeckEntity(User owner, String name, boolean isPublic, Card card, int qty) {
        return transactionTemplate.execute(status -> {
            Deck deck = new Deck();
            deck.setUser(owner);
            deck.setName(name);
            deck.setIsPublic(isPublic);
            deck.setShareCode("SC-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
            LocalDateTime now = LocalDateTime.now();
            deck.setCreatedAt(now);
            deck.setUpdatedAt(now);
            Deck persisted = deckRepository.save(deck);
            if (card != null && qty > 0) {
                persisted.getDeckCards().add(new DeckCard(persisted, card, qty));
                persisted = deckRepository.save(persisted);
            }
            return persisted;
        });
    }
}
