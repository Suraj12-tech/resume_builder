package in.bushansirgur.resumebuilderapi.config;

import in.bushansirgur.resumebuilderapi.security.JwtAuthenticationFilter;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;

class SecurityConfigurationTest {

    @Test
    void emailVerificationCannotBeDisabledWithoutLocalOrTestProfile() {
        SecurityConfig configuration = configuration(new MockEnvironment());
        ReflectionTestUtils.setField(configuration, "emailVerificationEnabled", false);

        assertThrows(IllegalStateException.class, configuration::validateSecurityConfiguration);
    }

    @Test
    void emailVerificationCannotBeDisabledInProduction() {
        SecurityConfig configuration = configuration(environment("prod"));
        ReflectionTestUtils.setField(configuration, "emailVerificationEnabled", false);
        ReflectionTestUtils.setField(configuration, "allowedOrigins", List.of("https://resume.example"));

        assertThrows(IllegalStateException.class, configuration::validateSecurityConfiguration);
    }

    @Test
    void productionRequiresExplicitNonLocalCorsOrigins() {
        SecurityConfig configuration = configuration(environment("production"));
        ReflectionTestUtils.setField(configuration, "emailVerificationEnabled", true);
        ReflectionTestUtils.setField(configuration, "allowedOrigins", List.of("http://localhost:5173"));

        assertThrows(IllegalStateException.class, configuration::validateSecurityConfiguration);
    }

    @Test
    void productionRejectsNonHttpsCorsOrigins() {
        SecurityConfig configuration = configuration(environment("prod"));
        ReflectionTestUtils.setField(configuration, "emailVerificationEnabled", true);
        ReflectionTestUtils.setField(configuration, "allowedOrigins", List.of("http://resume.example"));

        assertThrows(IllegalStateException.class, configuration::validateSecurityConfiguration);
    }

    @Test
    void explicitLocalAndProductionSettingsAreAccepted() {
        SecurityConfig local = configuration(environment("local"));
        ReflectionTestUtils.setField(local, "emailVerificationEnabled", false);
        ReflectionTestUtils.setField(local, "allowedOrigins", List.of("http://localhost:5173"));

        SecurityConfig production = configuration(environment("prod"));
        ReflectionTestUtils.setField(production, "emailVerificationEnabled", true);
        ReflectionTestUtils.setField(production, "allowedOrigins", List.of("https://resume.example"));

        assertDoesNotThrow(local::validateSecurityConfiguration);
        assertDoesNotThrow(production::validateSecurityConfiguration);
    }

    private SecurityConfig configuration(MockEnvironment environment) {
        return new SecurityConfig(mock(JwtAuthenticationFilter.class), environment);
    }

    private MockEnvironment environment(String profile) {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles(profile);
        return environment;
    }
}
