package edu.campus.equipment.service;

import edu.campus.equipment.common.ApiException;
import edu.campus.equipment.domain.*;
import edu.campus.equipment.repo.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminServiceTest {

    @Mock UserRepository users;
    @Mock RefreshTokenRepository refreshTokens;
    @Mock EquipmentRepository equipment;
    @Mock CategoryRepository categories;
    @Mock LocationRepository locations;
    @Mock BorrowingPolicyRepository policies;
    @Mock CreditScoreConfigRepository scoreConfigs;
    @Mock CreditScoreService scores;
    @Mock PasswordEncoder encoder;
    @Mock AuditService audit;

    private final Instant now = Instant.parse("2026-03-02T10:00:00Z");
    private AdminService adminService;
    private User admin;

    @BeforeEach
    void setUp() {
        adminService = new AdminService(users, refreshTokens, equipment, categories, locations, policies,
                scoreConfigs, scores, encoder, audit, Clock.fixed(now, ZoneOffset.UTC));
        admin = new User();
        admin.setId(1L);
        admin.setEmail("admin@campus.edu");
        admin.setRole(Role.ADMIN);
        admin.setStatus(AccountStatus.ACTIVE);
    }

    @Test
    void updateUserPreventsAdminSelfLockout() {
        when(users.findById(1L)).thenReturn(Optional.of(admin));
        AdminService.UserCommand demoteSelf = new AdminService.UserCommand(
                null, null, null, null, null, null, Role.STUDENT, null, null, null);

        assertThatThrownBy(() -> adminService.updateUser(admin, 1L, demoteSelf))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException api = (ApiException) ex;
                    assertThat(api.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(api.getCode()).isEqualTo("SELF_LOCKOUT");
                });
    }

    @Test
    void savePolicyRejectsNonPositiveLimits() {
        BorrowingPolicy invalid = new BorrowingPolicy();
        invalid.setName("Broken");
        invalid.setMaxLoanHours(0);
        invalid.setMaxActiveBookings(2);
        invalid.setDailyOverdueRate(new BigDecimal("10.00"));

        assertThatThrownBy(() -> adminService.savePolicy(admin, null, invalid))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_POLICY"));
        verify(policies, never()).save(any());
    }

    @Test
    void saveScoreConfigRejectsWeightsNotSummingToOne() {
        CreditScoreConfig invalid = new CreditScoreConfig();
        invalid.setWeightPunctuality(0.50);
        invalid.setWeightCare(0.50);
        invalid.setWeightPayment(0.20);
        invalid.setWeightReliability(0.10);
        invalid.setWeightHistory(0.10);

        assertThatThrownBy(() -> adminService.saveScoreConfig(admin, invalid))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_WEIGHTS"));
        verify(scoreConfigs, never()).save(any());
    }

    @Test
    void deleteCategoryRejectsCategoryReferencedByEquipment() {
        Category category = new Category();
        category.setId(5L);
        category.setName("Cameras");
        when(categories.findById(5L)).thenReturn(Optional.of(category));
        when(equipment.existsByCategoryId(5L)).thenReturn(true);

        assertThatThrownBy(() -> adminService.deleteCategory(admin, 5L))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException api = (ApiException) ex;
                    assertThat(api.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(api.getCode()).isEqualTo("CATEGORY_IN_USE");
                });
        verify(categories, never()).delete(any());
    }
}
