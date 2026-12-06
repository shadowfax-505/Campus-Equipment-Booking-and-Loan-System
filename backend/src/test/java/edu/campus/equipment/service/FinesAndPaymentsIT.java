package edu.campus.equipment.service;

import edu.campus.equipment.common.ApiException;
import edu.campus.equipment.domain.*;
import edu.campus.equipment.service.payment.PaymentGateway;
import edu.campus.equipment.service.payment.PaymentService;
import edu.campus.equipment.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;

import static org.assertj.core.api.Assertions.*;

class FinesAndPaymentsIT extends IntegrationTestBase {
    @Autowired PaymentService payments;

    @Test
    void lateReturnIsChargedOnceWithPolicySnapshot() {
        User s = student("s");
        Loan l = borrow(s, camera, Duration.ofHours(24));
        // Policy changes after issue must not affect this loan
        policy.setDailyOverdueRate(new BigDecimal("999.00"));
        policies.save(policy);
        clock.set(l.getDueAt().plus(Duration.ofHours(30))); // 29h after grace -> 2 started days
        var res = giveBack(l);
        Fine f = res.lateFee().orElseThrow();
        assertThat(f.getAmount()).isEqualByComparingTo("100.00");
        // Re-running the assessment (e.g. retried job) never creates a duplicate
        assertThat(fines.assessLateFee(loanRepo.findById(l.getId()).orElseThrow())).isEmpty();
        assertThat(fineRepo.findByLoanId(l.getId())).hasSize(1);
    }

    @Test
    void graceAndCapAreApplied() {
        User s = student("s");
        Loan l = borrow(s, camera, Duration.ofHours(24));
        clock.set(l.getDueAt().plus(Duration.ofMinutes(59)));
        assertThat(giveBack(l).lateFee()).isEmpty();

        User t = student("t");
        Loan l2 = borrow(t, camera, Duration.ofHours(24));
        clock.set(l2.getDueAt().plus(Duration.ofDays(20)));
        assertThat(fines.estimate(l2).amount()).isEqualByComparingTo("300.00"); // accrued estimate while open
        assertThat(giveBack(l2).lateFee().orElseThrow().getAmount()).isEqualByComparingTo("300.00");
    }

    @Test
    void unpaidFinesBlockRequestApprovalAndIssueButNotReturns() {
        User s = student("s");
        Category cat = categories.findAll().get(0);
        Equipment other = equipment("CAM-9", cat);

        // A booking approved before the fine exists
        Reservation future = request(s, other, Duration.ofDays(3), Duration.ofHours(4));
        clock.advance(Duration.ofMinutes(61));
        reservations.approve(staff, future.getId(), false, null);
        Reservation pending = request(s, other, Duration.ofDays(5), Duration.ofHours(4));

        unpaidFine(s);

        // request
        assertThatThrownBy(() -> request(s, camera, Duration.ofDays(1), Duration.ofHours(2)))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("UNPAID_FINES");
        // approval of an older pending request
        clock.advance(Duration.ofMinutes(61));
        assertThatThrownBy(() -> reservations.approve(staff, pending.getId(), false, null))
                .extracting("code").isEqualTo("UNPAID_FINES");
        // existing future booking is flagged, not cancelled
        Reservation flagged = reservationRepo.findById(future.getId()).orElseThrow();
        assertThat(flagged.getStatus()).isEqualTo(ReservationStatus.APPROVED);
        assertThat(flagged.isFlaggedForReview()).isTrue();
        // issue
        clock.set(flagged.getStartAt());
        assertThatThrownBy(() -> loans.issue(staff, flagged.getId(), new LoanService.IssueCommand(EquipmentCondition.GOOD, null, null)))
                .extracting("code").isEqualTo("UNPAID_FINES");
        // a high score never overrides the restriction
        scores.adjust(s, 60, "Test: very high score", admin);
        assertThat(eligibility.check(s, EligibilityService.Stage.REQUEST, null).eligible()).isFalse();
        // cancelling is still allowed
        reservations.cancel(s, pending.getId(), "Not needed");
    }

    @Test
    void partialPaymentKeepsBlockFullPaymentClearsIt() {
        User s = student("s");
        Fine f = unpaidFine(s); // 100.00
        var c1 = payments.startOnline(s, new BigDecimal("40.00"), List.of(f.getId()));
        payments.handleProviderNotification(new PaymentGateway.Notification(c1.payment().getReference(), true, new BigDecimal("40.00"), null));
        Fine after = fineRepo.findById(f.getId()).orElseThrow();
        assertThat(after.getStatus()).isEqualTo(FineStatus.PARTIALLY_PAID);
        assertThat(after.balance()).isEqualByComparingTo("60.00");
        assertThat(eligibility.check(s, EligibilityService.Stage.REQUEST, null).hasBlockingFines()).isTrue();

        var c2 = payments.startOnline(s, new BigDecimal("60.00"), null);
        payments.handleProviderNotification(new PaymentGateway.Notification(c2.payment().getReference(), true, new BigDecimal("60.00"), null));
        assertThat(fineRepo.findById(f.getId()).orElseThrow().getStatus()).isEqualTo(FineStatus.PAID);
        assertThat(eligibility.check(s, EligibilityService.Stage.REQUEST, null).eligible()).isTrue();
    }

    @Test
    void failedAndRepeatedNotificationsAreSafe() {
        User s = student("s");
        Fine f = unpaidFine(s);
        var failed = payments.startOnline(s, new BigDecimal("100.00"), null);
        payments.handleProviderNotification(new PaymentGateway.Notification(failed.payment().getReference(), false, null, "Card declined"));
        assertThat(fineRepo.findById(f.getId()).orElseThrow().getStatus()).isEqualTo(FineStatus.OUTSTANDING);
        // a late "success" for an already failed payment is ignored
        payments.handleProviderNotification(new PaymentGateway.Notification(failed.payment().getReference(), true, new BigDecimal("100.00"), null));
        assertThat(fineRepo.findById(f.getId()).orElseThrow().getStatus()).isEqualTo(FineStatus.OUTSTANDING);

        var ok = payments.startOnline(s, new BigDecimal("50.00"), null);
        for (int i = 0; i < 3; i++) {
            payments.handleProviderNotification(new PaymentGateway.Notification(ok.payment().getReference(), true, new BigDecimal("50.00"), null));
        }
        assertThat(fineRepo.findById(f.getId()).orElseThrow().getPaidAmount()).isEqualByComparingTo("50.00");
    }

    @Test
    void externalClaimsDoNotClearFinesUntilVerified() {
        User s = student("s");
        Fine f = unpaidFine(s);
        Payment claim = payments.submitExternal(s, new BigDecimal("100.00"), null, "RCPT-77", "Paid at accounts office", "https://example.edu/receipt.png");
        assertThat(fineRepo.findById(f.getId()).orElseThrow().getStatus()).isEqualTo(FineStatus.OUTSTANDING);
        assertThatThrownBy(() -> payments.submitExternal(s, new BigDecimal("100.00"), null, "RCPT-77", null, null))
                .extracting("code").isEqualTo("DUPLICATE_REFERENCE");
        User noPerm = user("np@test.edu", Role.STAFF);
        assertThatThrownBy(() -> payments.verifyExternal(claim.getId(), true, null, noPerm)).hasMessageContaining("VERIFY_PAYMENTS");
        payments.verifyExternal(claim.getId(), true, null, staff);
        assertThat(fineRepo.findById(f.getId()).orElseThrow().getStatus()).isEqualTo(FineStatus.PAID);
        assertThatThrownBy(() -> payments.verifyExternal(claim.getId(), true, null, staff)).extracting("code").isEqualTo("ALREADY_PROCESSED");
    }

    @Test
    void overpaymentIsRejected() {
        User s = student("s");
        unpaidFine(s);
        assertThatThrownBy(() -> payments.startOnline(s, new BigDecimal("500.00"), null)).extracting("code").isEqualTo("OVERPAYMENT");
    }

    @Test
    void waiverAndCorrectionNeedReasonsAndRespectPayments() {
        User s = student("s");
        Fine f = unpaidFine(s);
        var c = payments.startOnline(s, new BigDecimal("30.00"), null);
        payments.handleProviderNotification(new PaymentGateway.Notification(c.payment().getReference(), true, new BigDecimal("30.00"), null));
        Fine paid30 = fineRepo.findById(f.getId()).orElseThrow();
        assertThatThrownBy(() -> fines.correct(paid30, new BigDecimal("20.00"), "too high", admin)).extracting("code").isEqualTo("BELOW_PAID");
        Fine corrected = fines.correct(paid30, new BigDecimal("30.00"), "Recalculated with correct due time", admin);
        assertThat(corrected.getStatus()).isEqualTo(FineStatus.PAID);

        User t = student("t");
        Fine g = unpaidFine(t);
        assertThatThrownBy(() -> fines.waive(g, "", admin)).extracting("code").isEqualTo("REASON_REQUIRED");
        fines.waive(g, "Equipment fault prevented return", admin);
        assertThat(eligibility.check(t, EligibilityService.Stage.REQUEST, null).eligible()).isTrue();
    }

    @Test
    void damageChargesRequireAnAuthorisedAssessment() {
        User s = student("s");
        Loan l = borrow(s, camera, Duration.ofHours(4));
        loans.receiveReturn(staff, l.getId(), new LoanService.ReturnCommand(null, EquipmentCondition.DAMAGED, java.util.Set.of("Battery"),
                true, true, "Cracked screen", List.of()));
        assertThat(equipmentRepo.findById(camera.getId()).orElseThrow().getStatus()).isEqualTo(OperationalStatus.UNDER_MAINTENANCE);
        User noPerm = user("np@test.edu", Role.STAFF);
        noPerm.getManagedLocations().add(lab);
        users.save(noPerm);
        assertThatThrownBy(() -> loans.assessCharge(noPerm, l.getId(), FineType.DAMAGE, new BigDecimal("80"), "Screen")).hasMessageContaining("ASSESS_CHARGES");
        Fine dmg = loans.assessCharge(staff, l.getId(), FineType.DAMAGE, new BigDecimal("80"), "Screen replacement quote #42");
        assertThat(dmg.getAmount()).isEqualByComparingTo("80.00");
        assertThatThrownBy(() -> loans.assessCharge(staff, l.getId(), FineType.DAMAGE, new BigDecimal("80"), "again"))
                .extracting("code").isEqualTo("DUPLICATE_CHARGE");
    }
}
