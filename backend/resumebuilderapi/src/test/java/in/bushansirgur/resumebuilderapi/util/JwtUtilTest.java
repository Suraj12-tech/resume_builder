package in.bushansirgur.resumebuilderapi.util;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JwtUtilTest {

    @Test
    void rejectsMissingOrWeakSigningKeys() {
        JwtUtil jwtUtil = new JwtUtil();
        ReflectionTestUtils.setField(jwtUtil, "jwtSecret", "short");

        assertThrows(IllegalStateException.class, jwtUtil::validateConfiguration);
    }

    @Test
    void rejectsNonPositiveTokenExpiration() {
        JwtUtil jwtUtil = new JwtUtil();
        ReflectionTestUtils.setField(jwtUtil, "jwtSecret", "this-is-a-test-signing-key-that-is-long-enough");
        ReflectionTestUtils.setField(jwtUtil, "jwtExpiration", 0L);

        assertThrows(IllegalStateException.class, jwtUtil::validateConfiguration);
    }

    @Test
    void validatesSignatureAndRejectsTokensSignedWithAnotherKey() {
        JwtUtil jwtUtil = new JwtUtil();
        ReflectionTestUtils.setField(jwtUtil, "jwtSecret", "this-is-a-test-signing-key-that-is-long-enough");
        ReflectionTestUtils.setField(jwtUtil, "jwtExpiration", 60_000L);
        jwtUtil.validateConfiguration();
        String token = jwtUtil.generateToken("user-1");

        assertTrue(jwtUtil.validateToken(token));
        ReflectionTestUtils.setField(jwtUtil, "jwtSecret", "different-test-signing-key-that-is-long-enough");
        assertFalse(jwtUtil.validateToken(token));
    }

    @Test
    void rejectsExpiredTokens() throws InterruptedException {
        JwtUtil jwtUtil = new JwtUtil();
        ReflectionTestUtils.setField(jwtUtil, "jwtSecret", "this-is-a-test-signing-key-that-is-long-enough");
        ReflectionTestUtils.setField(jwtUtil, "jwtExpiration", 1L);
        String token = jwtUtil.generateToken("user-1");
        Thread.sleep(5);

        assertFalse(jwtUtil.validateToken(token));
        assertTrue(jwtUtil.isTokenExpired(token));
    }
}
