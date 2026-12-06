package edu.campus.equipment.service;

import edu.campus.equipment.common.ApiException;
import edu.campus.equipment.domain.*;
import edu.campus.equipment.repo.FineRepository;
import edu.campus.equipment.repo.ReservationRepository;
import edu.campus.equipment.service.notify.NotificationService;
import edu.campus.equipment.service.policy.FineCalculationStrategy;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FineServiceTest {

    @Mock FineRepository fines;
    @Mock ReservationRepository reservations;
    @Mock FineCalculationStrategy calculator;
    @Mock EligibilityService eligibility;
    @Mock NotificationService notifications;
    @Mock AuditService audit;
    @Mock ApplicationEventPublisher events;

    private final Instant now = Instant.parse("2026-03-05T10:00:00Z");
    private FineService fineService;

    @BeforeEach
    void setUp() {
        fineService = new FineService(fines, reservations, calculator, eligibility, notifications, audit, events,
                Clock.fixed(now, ZoneOffset.UTC));
    }

    @Test
    void assessLateFeeSkipsWhenDedupeKeyAlreadyExists() {
        Loan loan = new Loan();
        loan.setId(77L);
        loan.setDueAt(now.minusSeconds(86400));
        loan.setReturnedAt(now);
        loan.setAppliedDailyRate(new BigDecimal("50.00"));
        loan.setAppliedGraceMinutes(60);

        when(calculator.lateFee(any(), any(), any()))
                .thenReturn(new FineCalculationStrategy.FineQuote(new BigDecimal("50.00"), 1L, false, "1 day late"));
        when(fines.existsByDedupeKey("LATE_RETURN:loan:77")).thenReturn(true);

        Optional<Fine> result = fineService.assessLateFee(loan);

        assertThat(result).isEmpty();
        verify(fines, never()).save(any());
    }

    @Test
    void assessChargeRejectsStaffWithoutAssessChargesPermission() {
        User staff = new User();
        staff.setId(2L);
        staff.setRole(Role.STAFF);
        staff.setPermissions(Set.of(StaffPermission.VERIFY_PAYMENTS));

        Loan loan = new Loan();
        loan.setId(15L);

        assertThatThrownBy(() -> fineService.assessCharge(loan, FineType.DAMAGE, new BigDecimal("80.00"), "Cracked lens", staff))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
        verify(fines, never()).save(any());
    }

    @Test
    void assessChargeRejectsLateReturnType() {
        User admin = new User();
        admin.setId(1L);
        admin.setRole(Role.ADMIN);

        Loan loan = new Loan();
        loan.setId(16L);

        assertThatThrownBy(() -> fineService.assessCharge(loan, FineType.LATE_RETURN, new BigDecimal("50.00"), "Manual", admin))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_TYPE"));
    }

    @Test
    void waiveMarksFineWaivedClearsFlagsAndPublishesEvent() {
        User student = new User();
        student.setId(5L);
        User admin = new User();
        admin.setId(1L);
        admin.setRole(Role.ADMIN);

        Fine fine = new Fine();
        fine.setId(99L);
        fine.setStudent(student);
        fine.setAmount(new BigDecimal("100.00"));
        fine.setStatus(FineStatus.OUTSTANDING);

        when(fines.findById(99L)).thenReturn(Optional.of(fine));
        when(eligibility.blockingBalance(student)).thenReturn(BigDecimal.ZERO);
        when(reservations.findByStudentIdAndStatusAndStartAtAfter(eq(5L), eq(ReservationStatus.APPROVED), any()))
                .thenReturn(List.of());

        Fine waived = fineService.waive(fine, "First-time exception", admin);

        assertThat(waived.getStatus()).isEqualTo(FineStatus.WAIVED);
        assertThat(waived.getSettledAt()).isEqualTo(now);
        assertThat(waived.getAdjustmentReason()).isEqualTo("First-time exception");
        verify(audit).record(eq(admin), eq("FINE_WAIVED"), eq("Fine"), eq(99L), any());
        verify(events).publishEvent(any(StudentActivityEvent.class));
    }

    @Test
    void correctRejectsAmountBelowAlreadyPaid() {
        User admin = new User();
        admin.setId(1L);
        admin.setRole(Role.ADMIN);

        Fine fine = new Fine();
        fine.setId(101L);
        fine.setAmount(new BigDecimal("100.00"));
        fine.setPaidAmount(new BigDecimal("60.00"));
        fine.setStatus(FineStatus.PARTIALLY_PAID);

        when(fines.findById(101L)).thenReturn(Optional.of(fine));

        assertThatThrownBy(() -> fineService.correct(fine, new BigDecimal("40.00"), "Lowered", admin))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException api = (ApiException) ex;
                    assertThat(api.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
                    assertThat(api.getCode()).isEqualTo("BELOW_PAID");
                });
    }
}
