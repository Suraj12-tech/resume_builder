package in.bushansirgur.resumebuilderapi.service;

import in.bushansirgur.resumebuilderapi.document.User;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.dto.LoginRequest;
import in.bushansirgur.resumebuilderapi.dto.RegisterRequest;
import in.bushansirgur.resumebuilderapi.exception.AuthenticationException;
import in.bushansirgur.resumebuilderapi.repository.UserRepository;
import in.bushansirgur.resumebuilderapi.util.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServicePasswordTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private EmailService emailService;

    @Mock
    private JwtUtil jwtUtil;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private AuthService authService;

    @BeforeEach
    void disableEmailVerificationForTests() {
        authService = new AuthService(userRepository, emailService, passwordEncoder, jwtUtil);
        ReflectionTestUtils.setField(authService, "emailVerificationEnabled", false);
    }

    @Test
    void registrationStoresBcryptPasswordInsteadOfPlaintext() {
        String rawPassword = "sample-password";
        when(userRepository.existsByEmail("person@example.com")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        authService.register(RegisterRequest.builder()
                .name("Sample User")
                .email("person@example.com")
                .password(rawPassword)
                .build());

        var userCaptor = org.mockito.ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(userCaptor.capture());
        String storedPassword = userCaptor.getValue().getPassword();
        assertNotEquals(rawPassword, storedPassword);
        assertTrue(passwordEncoder.matches(rawPassword, storedPassword));
    }

    @Test
    void verificationEmailEscapesMaliciousDisplayName() throws Exception {
        ReflectionTestUtils.setField(authService, "emailVerificationEnabled", true);
        ReflectionTestUtils.setField(authService, "appBaseUrl", "https://resume.example");
        when(userRepository.existsByEmail("person@example.com")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        String maliciousName = "<img src=x onerror=alert(1)>";

        authService.register(RegisterRequest.builder()
                .name(maliciousName)
                .email("person@example.com")
                .password("secure-pass")
                .build());

        var message = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(emailService).sendHtmlEmail(eq("person@example.com"), eq("Verify your email"), message.capture());
        assertTrue(message.getValue().contains("&lt;img"));
        assertFalse(message.getValue().contains("<img"));
    }

    @Test
    void verificationEmailPreservesNormalNamesAndEscapesHtmlSpecialCharacters() throws Exception {
        ReflectionTestUtils.setField(authService, "emailVerificationEnabled", true);
        when(userRepository.existsByEmail("person@example.com")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        authService.register(RegisterRequest.builder()
                .name("Zoë O'Neil & Co.")
                .email("person@example.com")
                .password("secure-pass")
                .build());

        var message = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(emailService).sendHtmlEmail(eq("person@example.com"), eq("Verify your email"), message.capture());
        assertTrue(org.springframework.web.util.HtmlUtils.htmlUnescape(message.getValue())
                .contains("Zoë O'Neil & Co."));
        assertTrue(message.getValue().contains("&amp;"));
        assertFalse(message.getValue().contains("<script"));
    }

    @Test
    void successfulLoginMigratesLegacyPlaintextPasswordToBcrypt() {
        String rawPassword = "legacy-password";
        User user = User.builder()
                .id("user-1")
                .email("person@example.com")
                .password(rawPassword)
                .emailVerified(true)
                .build();
        when(userRepository.findByEmail(user.getEmail())).thenReturn(Optional.of(user));
        when(userRepository.save(user)).thenReturn(user);
        when(jwtUtil.generateToken(user.getId())).thenReturn("test-token");

        authService.login(LoginRequest.builder()
                .email(user.getEmail())
                .password(rawPassword)
                .build());

        assertNotEquals(rawPassword, user.getPassword());
        assertTrue(passwordEncoder.matches(rawPassword, user.getPassword()));
        verify(userRepository).save(user);
    }

    @Test
    void unverifiedAccountCannotLogInWhenVerificationIsEnabled() {
        ReflectionTestUtils.setField(authService, "emailVerificationEnabled", true);
        String rawPassword = "valid-password";
        User user = User.builder()
                .id("pending-user")
                .email("pending@example.com")
                .password(passwordEncoder.encode(rawPassword))
                .emailVerified(false)
                .build();
        when(userRepository.findByEmail(user.getEmail())).thenReturn(Optional.of(user));

        assertThrows(AuthenticationException.class, () -> authService.login(LoginRequest.builder()
                .email(user.getEmail())
                .password(rawPassword)
                .build()));
        verify(jwtUtil, never()).generateToken(anyString());
    }

    @Test
    void resendForUnknownAddressDoesNotRevealWhetherAccountExists() throws Exception {
        when(userRepository.findByEmail("unknown@example.com")).thenReturn(Optional.empty());

        authService.resendVerification("unknown@example.com");

        verify(userRepository, never()).save(any(User.class));
        verify(emailService, never()).sendHtmlEmail(anyString(), anyString(), anyString());
    }

    @Test
    void resendRotatesExpiredVerificationTokenAndSendsNewLink() throws Exception {
        ReflectionTestUtils.setField(authService, "appBaseUrl", "https://resume.example");
        User user = User.builder()
                .id("pending-user")
                .email("pending@example.com")
                .name("Normal User")
                .emailVerified(false)
                .verificationToken("expired-token")
                .verificationExpires(LocalDateTime.now().minusMinutes(1))
                .build();
        when(userRepository.findByEmail(user.getEmail())).thenReturn(Optional.of(user));
        when(userRepository.save(user)).thenReturn(user);

        authService.resendVerification(user.getEmail());

        assertNotEquals("expired-token", user.getVerificationToken());
        assertTrue(user.getVerificationExpires().isAfter(LocalDateTime.now()));
        verify(userRepository).save(user);
        verify(emailService).sendHtmlEmail(eq(user.getEmail()), eq("Verify your email"), anyString());
    }

    @Test
    void successfulLoginKeepsExistingBcryptPassword() {
        String rawPassword = "hashed-password";
        User user = User.builder()
                .id("user-2")
                .email("hashed@example.com")
                .password(passwordEncoder.encode(rawPassword))
                .emailVerified(true)
                .build();
        when(userRepository.findByEmail(user.getEmail())).thenReturn(Optional.of(user));
        when(jwtUtil.generateToken(user.getId())).thenReturn("test-token");

        authService.login(LoginRequest.builder()
                .email(user.getEmail())
                .password(rawPassword)
                .build());

        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void verificationRejectsUnknownToken() {
        ReflectionTestUtils.setField(authService, "emailVerificationEnabled", true);
        when(userRepository.findByVerificationToken("unknown"))
                .thenReturn(Optional.empty());

        assertThrows(RuntimeException.class, () -> authService.verifyEmail("unknown"));
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void verificationRejectsExpiredToken() {
        ReflectionTestUtils.setField(authService, "emailVerificationEnabled", true);
        User user = User.builder()
                .verificationToken("expired")
                .verificationExpires(LocalDateTime.now().minusMinutes(1))
                .build();
        when(userRepository.findByVerificationToken("expired")).thenReturn(Optional.of(user));

        assertThrows(RuntimeException.class, () -> authService.verifyEmail("expired"));
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void verificationRejectsTokenWithoutExpiration() {
        ReflectionTestUtils.setField(authService, "emailVerificationEnabled", true);
        User user = User.builder().verificationToken("missing-expiration").build();
        when(userRepository.findByVerificationToken("missing-expiration")).thenReturn(Optional.of(user));

        assertThrows(RuntimeException.class, () -> authService.verifyEmail("missing-expiration"));
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void successfulVerificationMarksUserVerifiedAndClearsToken() {
        ReflectionTestUtils.setField(authService, "emailVerificationEnabled", true);
        String rawPassword = "verified-user-password";
        User user = User.builder()
                .id("verified-user")
                .email("verified@example.com")
                .password(passwordEncoder.encode(rawPassword))
                .emailVerified(false)
                .verificationToken("valid")
                .verificationExpires(LocalDateTime.now().plusHours(1))
                .build();
        when(userRepository.findByVerificationToken("valid")).thenReturn(Optional.of(user));
        when(userRepository.findByEmail(user.getEmail())).thenReturn(Optional.of(user));
        when(jwtUtil.generateToken(user.getId())).thenReturn("login-token");

        authService.verifyEmail("valid");

        assertTrue(user.isEmailVerified());
        org.junit.jupiter.api.Assertions.assertNull(user.getVerificationToken());
        org.junit.jupiter.api.Assertions.assertNull(user.getVerificationExpires());
        verify(userRepository).save(user);

        AuthResponse response = authService.login(LoginRequest.builder()
                .email(user.getEmail())
                .password(rawPassword)
                .build());
        org.junit.jupiter.api.Assertions.assertEquals("login-token", response.getToken());
    }
}
