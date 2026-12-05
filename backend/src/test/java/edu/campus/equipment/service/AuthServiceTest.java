package edu.campus.equipment.service;

import edu.campus.equipment.common.ApiException;
import edu.campus.equipment.config.AppProperties;
import edu.campus.equipment.domain.AccountStatus;
import edu.campus.equipment.domain.RefreshToken;
import edu.campus.equipment.domain.Role;
import edu.campus.equipment.domain.User;
import edu.campus.equipment.repo.RefreshTokenRepository;
import edu.campus.equipment.repo.UserRepository;
import edu.campus.equipment.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock UserRepository users;
    @Mock RefreshTokenRepository refreshTokens;
    @Mock PasswordEncoder encoder;
    @Mock JwtService jwt;
    @Mock CreditScoreService scores;
    @Mock AuditService audit;

    private final Instant now = Instant.parse("2026-03-02T10:00:00Z");
    private AuthService authService;

    @BeforeEach
    void setUp() {
        AppProperties props = new AppProperties(
                "UTC",
                new AppProperties.Jwt("secret-key-at-least-32-bytes-long-for-tests", Duration.ofMinutes(15), Duration.ofDays(7), "campus-equipment"),
                new AppProperties.Mail("log", "desk@campus.edu"),
                new AppProperties.Payments("mock", "webhook-secret", "USD"),
                new AppProperties.Jobs(Duration.ofHours(24)),
                false,
                "http://localhost:3000"
        );
        authService = new AuthService(users, refreshTokens, encoder, jwt, props, scores, audit, Clock.fixed(now, ZoneOffset.UTC));
    }

    @Test
    void registerEncodesPasswordCreatesStudentProfileAndIssuesTokens() {
        when(users.existsByEmailIgnoreCase("alice@student.edu")).thenReturn(false);
        when(users.existsByInstitutionId("2207001")).thenReturn(false);
        when(encoder.encode("Secure123")).thenReturn("$2a$12$hashed");
        when(users.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(42L);
            return u;
        });
        when(jwt.createAccessToken(any(User.class))).thenReturn("access-jwt");
        when(jwt.accessTtlSeconds()).thenReturn(900L);

        AuthService.Tokens tokens = authService.register(" Alice@Student.edu ", "Secure123", "Alice Smith", "2207001", "CSE", "555-0100");

        assertThat(tokens.accessToken()).isEqualTo("access-jwt");
        assertThat(tokens.refreshToken()).isNotBlank();
        assertThat(tokens.expiresIn()).isEqualTo(900L);
        assertThat(tokens.user().getEmail()).isEqualTo("alice@student.edu");
        assertThat(tokens.user().getRole()).isEqualTo(Role.STUDENT);
        assertThat(tokens.user().getPasswordHash()).isEqualTo("$2a$12$hashed");

        verify(scores).profile(tokens.user());
        ArgumentCaptor<RefreshToken> savedToken = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokens).save(savedToken.capture());
        assertThat(savedToken.getValue().getTokenHash()).isEqualTo(JwtService.sha256(tokens.refreshToken()));
        assertThat(savedToken.getValue().getExpiresAt()).isEqualTo(now.plus(Duration.ofDays(7)));
    }

    @Test
    void registerRejectsDuplicateEmail() {
        when(users.existsByEmailIgnoreCase("alice@student.edu")).thenReturn(true);

        assertThatThrownBy(() -> authService.register("alice@student.edu", "Secure123", "Alice", null, null, null))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException api = (ApiException) ex;
                    assertThat(api.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(api.getCode()).isEqualTo("EMAIL_TAKEN");
                });
        verify(users, never()).save(any());
    }

    @Test
    void registerRejectsDuplicateInstitutionId() {
        when(users.existsByEmailIgnoreCase("bob@student.edu")).thenReturn(false);
        when(users.existsByInstitutionId("2207002")).thenReturn(true);

        assertThatThrownBy(() -> authService.register("bob@student.edu", "Secure123", "Bob", "2207002", "EEE", null))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("ID_TAKEN"));
        verify(users, never()).save(any());
    }

    @Test
    void registerRejectsWeakPassword() {
        when(users.existsByEmailIgnoreCase("weak@student.edu")).thenReturn(false);

        assertThatThrownBy(() -> authService.register("weak@student.edu", "short", "Weak", null, null, null))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException api = (ApiException) ex;
                    assertThat(api.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(api.getCode()).isEqualTo("WEAK_PASSWORD");
                });
        verify(users, never()).save(any());
    }

    @Test
    void loginRejectsInvalidPassword() {
        User u = new User();
        u.setId(1L);
        u.setEmail("alice@student.edu");
        u.setPasswordHash("$2a$12$hashed");
        when(users.findByEmailIgnoreCase("alice@student.edu")).thenReturn(Optional.of(u));
        when(encoder.matches("wrongpass", "$2a$12$hashed")).thenReturn(false);

        assertThatThrownBy(() -> authService.login("alice@student.edu", "wrongpass"))
                .isInstanceOf(BadCredentialsException.class);
        verify(refreshTokens, never()).save(any());
    }

    @Test
    void loginRejectsSuspendedAccount() {
        User u = new User();
        u.setId(2L);
        u.setEmail("suspended@student.edu");
        u.setPasswordHash("$2a$12$hashed");
        u.setStatus(AccountStatus.SUSPENDED);
        when(users.findByEmailIgnoreCase("suspended@student.edu")).thenReturn(Optional.of(u));
        when(encoder.matches("Password123", "$2a$12$hashed")).thenReturn(true);

        assertThatThrownBy(() -> authService.login("suspended@student.edu", "Password123"))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void refreshDetectsRevokedTokenReuseAndRevokesAllUserSessions() {
        User u = new User();
        u.setId(9L);
        u.setEmail("victim@student.edu");
        RefreshToken reused = new RefreshToken();
        reused.setUser(u);
        reused.setRevokedAt(now.minusSeconds(60));
        reused.setExpiresAt(now.plusSeconds(3600));

        String raw = "stolen-raw-token";
        when(refreshTokens.findByTokenHash(JwtService.sha256(raw))).thenReturn(Optional.of(reused));

        assertThatThrownBy(() -> authService.refresh(raw))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED));

        verify(refreshTokens).revokeAllForUser(9L, now);
        verify(audit).record(eq(u), eq("REFRESH_TOKEN_REUSE"), eq("User"), eq(9L), any());
    }
}
