package in.bushansirgur.resumebuilderapi.service;

import in.bushansirgur.resumebuilderapi.document.User;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.dto.LoginRequest;
import in.bushansirgur.resumebuilderapi.dto.RegisterRequest;
import in.bushansirgur.resumebuilderapi.exception.AuthenticationException;
import in.bushansirgur.resumebuilderapi.exception.ExternalServiceException;
import in.bushansirgur.resumebuilderapi.exception.ResourceExistsException;
import in.bushansirgur.resumebuilderapi.repository.UserRepository;
import in.bushansirgur.resumebuilderapi.util.JwtUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

import java.time.LocalDateTime;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuthService {

    private final UserRepository userRepository;
    private final EmailService emailService;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    @Value("${app.base.url:http://localhost:8080}")
    private String appBaseUrl;

    @Value("${app.email.verification.enabled:true}")
    private boolean emailVerificationEnabled;

    public AuthResponse register(RegisterRequest request) {
        log.info("Registering user");

        if (userRepository.existsByEmail(request.getEmail())) {
            throw new ResourceExistsException("User already exists with this email");
        }

        User newUser = toDocument(request);

        if (!emailVerificationEnabled) {
            newUser.setEmailVerified(true);
            newUser.setVerificationToken(null);
            newUser.setVerificationExpires(null);
        }

        User savedUser = userRepository.save(newUser);
        if (emailVerificationEnabled) {
            try {
                sendVerificationEmail(savedUser);
            } catch (ExternalServiceException ex) {
                log.warn("Verification email could not be sent. The account is retained for resend attempts.");
            }
        }

        return toResponse(savedUser);
    }

    private void sendVerificationEmail(User newUser) {
        log.info("Sending verification email");
        try {
            String link = appBaseUrl + "/api/auth/verify-email?token=" + newUser.getVerificationToken();
            String escapedLink = HtmlUtils.htmlEscape(link);
            String html = "<div style='font-family:sans-serif'>" +
                    "<h2>Verify your email</h2>" +
                    "<p>Hi " + HtmlUtils.htmlEscape(newUser.getName())
                    + ", please confirm your email to activate your account.</p>" +
                    "<p><a href='" + escapedLink
                    + "' style='display:inline-block;padding:10px 16px;background:#6366f1;color:#fff;border-radius:6px;text-decoration:none'>Verify Email</a></p>"
                    +
                    "<p>Or copy this link: " + escapedLink + "</p>" +
                    "<p>This link expires in 24 hours.</p>" +
                    "</div>";
            emailService.sendHtmlEmail(newUser.getEmail(), "Verify your email", html);
        }catch (Exception e) {
            log.error("Verification email delivery failed");
            throw new ExternalServiceException(
                    "We could not send the verification email. Please try again later.", e);
        }
    }

    private AuthResponse toResponse(User newUser) {
        return AuthResponse.builder()
                .id(newUser.getId())
                .name(newUser.getName())
                .email(newUser.getEmail())
                .profileImageUrl(newUser.getProfileImageUrl())
                .emailVerified(newUser.isEmailVerified())
                .subscriptionPlan(newUser.getSubscriptionPlan())
                .createdAt(newUser.getCreatedAt())
                .updatedAt(newUser.getUpdatedAt())
                .build();
    }

    private User toDocument(RegisterRequest request) {
        return User.builder()
                .name(request.getName())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .profileImageUrl(request.getProfileImageUrl())
                .subscriptionPlan("Basic")
                .emailVerified(!emailVerificationEnabled)
                .verificationToken(emailVerificationEnabled ? UUID.randomUUID().toString() : null)
                .verificationExpires(emailVerificationEnabled ? LocalDateTime.now().plusHours(24) : null)
                .build();
    }

    public void verifyEmail(String token) {
        User user = userRepository.findByVerificationToken(token)
                .orElseThrow(() -> new RuntimeException("Invalid or expired verification token"));

        if (user.getVerificationExpires() == null || !user.getVerificationExpires().isAfter(LocalDateTime.now())) {
            throw new RuntimeException("Verification token has expired. Please request new one.");
        }

        user.setEmailVerified(true);
        user.setVerificationToken(null);
        user.setVerificationExpires(null);
        userRepository.save(user);
    }

    public AuthResponse login(LoginRequest request) {
        User existingUser = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new AuthenticationException("Invalid email or password"));

        String storedPassword = existingUser.getPassword();
        boolean passwordMatches;
        if (isBCryptHash(storedPassword)) {
            passwordMatches = passwordEncoder.matches(request.getPassword(), storedPassword);
        } else {
            passwordMatches = storedPassword != null && MessageDigest.isEqual(
                    request.getPassword().getBytes(StandardCharsets.UTF_8),
                    storedPassword.getBytes(StandardCharsets.UTF_8)
            );
            if (passwordMatches) {
                existingUser.setPassword(passwordEncoder.encode(request.getPassword()));
                userRepository.save(existingUser);
            }
        }

        if (!passwordMatches) {
            throw new AuthenticationException("Invalid email or password");
        }

        if (emailVerificationEnabled && !existingUser.isEmailVerified()) {
            throw new AuthenticationException("Please verify your email before logging in.");
        }

        String token = jwtUtil.generateToken(existingUser.getId());

        AuthResponse response = toResponse(existingUser);
        response.setToken(token);
        return response;

    }

    private boolean isBCryptHash(String password) {
        return password != null &&
                (password.startsWith("$2a$") || password.startsWith("$2b$") || password.startsWith("$2y$"));
    }

    public void resendVerification(String email) {
        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null || user.isEmailVerified()) return;

        user.setVerificationToken(UUID.randomUUID().toString());
        user.setVerificationExpires(LocalDateTime.now().plusHours(24));
        userRepository.save(user);
        try {
            sendVerificationEmail(user);
        } catch (ExternalServiceException ex) {
            log.warn("Verification email resend failed");
        }
    }

    public AuthResponse getProfile(Object principalObject) {
        User existingUser = (User) principalObject;
        return toResponse(existingUser);
    }
}
