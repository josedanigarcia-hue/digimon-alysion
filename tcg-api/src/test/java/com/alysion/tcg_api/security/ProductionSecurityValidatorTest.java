package com.alysion.tcg_api.security;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProductionSecurityValidatorTest {

    @Test
    void prodProfileWithCookieSecureFalse_abortsStartup() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("prod");

        ProductionSecurityValidator validator = new ProductionSecurityValidator(env, false);

        assertThatThrownBy(validator::validateProductionSettings)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("cookie-secure");
    }

    @Test
    void prodProfileWithCookieSecureTrue_allowsStartup() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("prod");

        ProductionSecurityValidator validator = new ProductionSecurityValidator(env, true);

        assertThatCode(validator::validateProductionSettings).doesNotThrowAnyException();
    }

    @Test
    void nonProdProfileWithCookieSecureFalse_allowsStartup() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("test");

        ProductionSecurityValidator validator = new ProductionSecurityValidator(env, false);

        assertThatCode(validator::validateProductionSettings).doesNotThrowAnyException();
    }
}
