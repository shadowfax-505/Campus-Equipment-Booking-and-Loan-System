package edu.campus.equipment.service;

import edu.campus.equipment.domain.*;
import edu.campus.equipment.repo.DisputeRepository;
import edu.campus.equipment.repo.FineRepository;
import edu.campus.equipment.repo.LoanRepository;
import edu.campus.equipment.repo.ReservationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EligibilityServiceTest {

    @Mock FineRepository fines;
    @Mock LoanRepository loans;
    @Mock ReservationRepository reservations;
    @Mock DisputeRepository disputes;
    @Mock PolicyService policies;

    private final Instant now = Instant.parse("2026-03-02T12:00:00Z");
    private EligibilityService eligibilityService;
    private BorrowingPolicy defaultPolicy;
    private User student;

    @BeforeEach
    void setUp() {
        eligibilityService = new EligibilityService(fines, loans, reservations, disputes, policies, Clock.fixed(now, ZoneOffset.UTC));
        defaultPolicy = new BorrowingPolicy();
        defaultPolicy.setMaxActiveBookings(3);
        defaultPolicy.setDisputedFinesBlock(true);
        defaultPolicy.setOverdueLoanBlocks(true);

        student = new User();
        student.setId(10L);
        student.setRole(Role.STUDENT);
        student.setStatus(AccountStatus.ACTIVE);

        when(policies.defaultPolicy()).thenReturn(defaultPolicy);
    }

    @Test
    void activeStudentWithNoFinesOrOverdueIsEligible() {
        when(fines.findPayable(10L)).thenReturn(List.of());
        when(loans.findByStudentIdAndStatus(10L, LoanStatus.ACTIVE)).thenReturn(List.of());
        when(reservations.countByStudentIdAndStatusIn(eq(10L), any())).thenReturn(1L);
        when(loans.countByStudentIdAndStatus(10L, LoanStatus.ACTIVE)).thenReturn(0L);

        EligibilityService.Result result = eligibilityService.check(student, EligibilityService.Stage.REQUEST, null);

        assertThat(result.eligible()).isTrue();
        assertThat(result.reasons()).isEmpty();
        assertThat(result.blockingBalance()).isEqualByComparingTo("0");
        assertThat(result.activeCount()).isEqualTo(1L);
    }

    @Test
    void suspendedAccountIsIneligible() {
        student.setStatus(AccountStatus.SUSPENDED);
        when(fines.findPayable(10L)).thenReturn(List.of());
        when(loans.findByStudentIdAndStatus(10L, LoanStatus.ACTIVE)).thenReturn(List.of());
        when(reservations.countByStudentIdAndStatusIn(eq(10L), any())).thenReturn(0L);
        when(loans.countByStudentIdAndStatus(10L, LoanStatus.ACTIVE)).thenReturn(0L);

        EligibilityService.Result result = eligibilityService.check(student, EligibilityService.Stage.REQUEST, null);

        assertThat(result.eligible()).isFalse();
        assertThat(result.reasons()).anyMatch(r -> r.contains("suspended"));
    }

    @Test
    void unpaidFinesBlockBorrowing() {
        Fine fine = new Fine();
        fine.setId(50L);
        fine.setAmount(new BigDecimal("100.00"));
        fine.setPaidAmount(new BigDecimal("25.00"));
        fine.setStatus(FineStatus.PARTIALLY_PAID);
        when(fines.findPayable(10L)).thenReturn(List.of(fine));
        when(loans.findByStudentIdAndStatus(10L, LoanStatus.ACTIVE)).thenReturn(List.of());
        when(reservations.countByStudentIdAndStatusIn(eq(10L), any())).thenReturn(0L);
        when(loans.countByStudentIdAndStatus(10L, LoanStatus.ACTIVE)).thenReturn(0L);

        EligibilityService.Result result = eligibilityService.check(student, EligibilityService.Stage.REQUEST, null);

        assertThat(result.eligible()).isFalse();
        assertThat(result.hasBlockingFines()).isTrue();
        assertThat(result.blockingBalance()).isEqualByComparingTo("75.00");
    }

    @Test
    void disputedFineDoesNotBlockWhenPolicyAllows() {
        defaultPolicy.setDisputedFinesBlock(false);
        Fine fine = new Fine();
        fine.setId(51L);
        fine.setAmount(new BigDecimal("50.00"));
        fine.setStatus(FineStatus.OUTSTANDING);
        when(fines.findPayable(10L)).thenReturn(List.of(fine));
        when(disputes.existsByTypeAndSubjectIdAndStatusIn(eq(DisputeType.FINE), eq(51L), any())).thenReturn(true);

        BigDecimal balance = eligibilityService.blockingBalance(student);

        assertThat(balance).isEqualByComparingTo("0");
    }

    @Test
    void overdueLoanBlocksRequestButNotExtension() {
        Loan overdueLoan = new Loan();
        overdueLoan.setStatus(LoanStatus.ACTIVE);
        overdueLoan.setDueAt(now.minusSeconds(3600));
        when(fines.findPayable(10L)).thenReturn(List.of());
        when(loans.findByStudentIdAndStatus(10L, LoanStatus.ACTIVE)).thenReturn(List.of(overdueLoan));
        when(reservations.countByStudentIdAndStatusIn(eq(10L), any())).thenReturn(0L);
        when(loans.countByStudentIdAndStatus(10L, LoanStatus.ACTIVE)).thenReturn(1L);

        EligibilityService.Result requestResult = eligibilityService.check(student, EligibilityService.Stage.REQUEST, null);
        EligibilityService.Result extensionResult = eligibilityService.check(student, EligibilityService.Stage.EXTENSION, null);

        assertThat(requestResult.eligible()).isFalse();
        assertThat(requestResult.reasons()).anyMatch(r -> r.contains("overdue"));
        assertThat(extensionResult.eligible()).isTrue();
    }
}
