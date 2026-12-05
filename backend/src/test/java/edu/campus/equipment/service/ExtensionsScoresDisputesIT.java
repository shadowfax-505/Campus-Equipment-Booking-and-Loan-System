package edu.campus.equipment.service;

import edu.campus.equipment.domain.*;
import edu.campus.equipment.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.*;

class ExtensionsScoresDisputesIT extends IntegrationTestBase {

    @Test
    void extensionCannotOverlapAnotherApprovedBooking() {
        User a = student("a"), b = student("b");
        Loan l = borrow(a, camera, Duration.ofHours(4));
        // b books the item for later today
        Instant bStart = l.getDueAt().plus(Duration.ofHours(2));
        Reservation rb = reservations.request(b, camera.getId(), bStart, bStart.plus(Duration.ofHours(3)), null);
        clock.advance(Duration.ofMinutes(61));
        reservations.approve(staff, rb.getId(), false, null);

        assertThatThrownBy(() -> extensions.request(a, l.getId(), l.getDueAt().plus(Duration.ofHours(3)), "Need more time"))
                .extracting("code").isEqualTo("EXTENSION_CONFLICT");
        // Ending before b's booking is fine
        ExtensionRequest ok = extensions.request(a, l.getId(), l.getDueAt().plus(Duration.ofHours(1)), "Need one more hour");
        Instant originalDue = l.getDueAt();
        extensions.approve(staff, ok.getId(), false, "Fine");
        assertThat(loanRepo.findById(l.getId()).orElseThrow().getDueAt()).isEqualTo(originalDue.plus(Duration.ofHours(1)));
    }

    @Test
    void rejectedExtensionLeavesDueDateAndLateRequestsAreRefused() {
        User a = student("a");
        Loan l = borrow(a, camera, Duration.ofHours(4));
        Instant due = l.getDueAt();
        ExtensionRequest x = extensions.request(a, l.getId(), due.plus(Duration.ofHours(2)), "please");
        extensions.reject(staff, x.getId(), "Item needed for maintenance check");
        assertThat(loanRepo.findById(l.getId()).orElseThrow().getDueAt()).isEqualTo(due);
        clock.set(due.plusSeconds(1));
        assertThatThrownBy(() -> extensions.request(a, l.getId(), due.plus(Duration.ofHours(2)), "late"))
                .extracting("code").isEqualTo("PAST_DUE");
    }

    @Test
    void extensionForStudentWithUnpaidFinesNeedsAuthorisedException() {
        User a = student("a");
        unpaidFine(a);
        // Borrowed before the fine existed: simulate by issuing while clean, then adding a fine through another loan is complex,
        // so give the student a loan via an admin exception path: clear fine, borrow, re-add fine.
        Fine f = fineRepo.findAll().get(0);
        fines.waive(f, "test setup", admin);
        Loan l = borrow(a, camera, Duration.ofHours(6));
        Category cat = categories.findAll().get(0);
        Equipment other = equipment("CAM-7", cat);
        // second loan returned late -> new fine while the first loan is still active
        Reservation r2 = request(a, other, Duration.ofMinutes(10), Duration.ofHours(1));
        clock.advance(Duration.ofMinutes(61));
        reservations.approve(staff, r2.getId(), true, "quick test");
        clock.set(r2.getStartAt().isAfter(clock.instant()) ? r2.getStartAt() : clock.instant());
        Loan l2 = loans.issue(staff, r2.getId(), new LoanService.IssueCommand(EquipmentCondition.GOOD, null, null));
        clock.set(l2.getDueAt().plus(Duration.ofHours(2)));
        giveBack(l2);

        ExtensionRequest x = extensions.request(a, l.getId(), l.getDueAt().plus(Duration.ofHours(2)), "please");
        assertThatThrownBy(() -> extensions.approve(staff, x.getId(), false, null)).extracting("code").isEqualTo("UNPAID_FINES");
        assertThatThrownBy(() -> extensions.approve(staff, x.getId(), true, "Medical")).hasMessageContaining("GRANT_EXCEPTIONS");
        ExtensionRequest approved = extensions.approve(admin, x.getId(), true, "Medical certificate provided");
        assertThat(approved.isExceptionGranted()).isTrue();
    }

    @Test
    void newStudentStartsNeutralAndHistoryIsRecorded() {
        User s = student("new");
        assertThat(scores.currentScore(s)).isEqualTo(70.0);
        assertThat(scores.history(s)).hasSize(1).first().extracting(CreditScoreHistory::getEventType).isEqualTo(ScoreEventType.INITIAL);
    }

    @Test
    void scoresRecalculateAfterVerifiedEventsWithReasons() {
        User s = student("s");
        Loan l = borrow(s, camera, Duration.ofHours(4));
        clock.set(l.getDueAt().minus(Duration.ofMinutes(10)));
        giveBack(l);
        double onTime = scores.currentScore(s);
        assertThat(onTime).isGreaterThan(70.0);

        Loan late = borrow(s, camera, Duration.ofHours(4));
        clock.set(late.getDueAt().plus(Duration.ofDays(2)));
        giveBack(late);
        assertThat(scores.currentScore(s)).isLessThan(onTime);
        assertThat(scores.history(s)).anySatisfy(h -> {
            assertThat(h.getEventType()).isEqualTo(ScoreEventType.RETURN_COMPLETED);
            assertThat(h.getReason()).isEqualTo("Late return");
            assertThat(h.getLoanId()).isEqualTo(late.getId());
        });
    }

    @Test
    void oldMistakesFallOutOfTheRecentHistoryPeriod() {
        User s = student("s");
        Loan late = borrow(s, camera, Duration.ofHours(4));
        clock.set(late.getDueAt().plus(Duration.ofDays(3)));
        giveBack(late);
        Fine f = fineRepo.findAll().get(0);
        fines.waive(f, "test", admin);
        double punctualityAfterLateReturn = scores.factors(s).components().punctuality();
        assertThat(punctualityAfterLateReturn).isEqualTo(55.0); // 3 started days x 15
        clock.advance(Duration.ofDays(200)); // beyond the 180-day period
        scores.recalculateAll(ScoreEventType.RECALCULATION, "nightly");
        assertThat(scores.factors(s).components().punctuality()).isEqualTo(70.0); // back to neutral
        assertThat(scores.currentScore(s)).isEqualTo(70.0);
    }

    @Test
    void manualAdjustmentRequiresReasonAndCanBeDisputed() {
        User s = student("s");
        assertThatThrownBy(() -> scores.adjust(s, -10, "", admin)).extracting("code").isEqualTo("REASON_REQUIRED");
        scores.adjust(s, -10, "Reported misuse", admin);
        assertThat(scores.currentScore(s)).isEqualTo(60.0);
        CreditScoreHistory adj = scores.history(s).stream().filter(h -> h.getEventType() == ScoreEventType.MANUAL_ADJUSTMENT).findFirst().orElseThrow();

        User other = student("other");
        assertThatThrownBy(() -> disputes.open(other, DisputeType.SCORE, adj.getId(), "not mine")).hasMessageContaining("your own");

        Dispute d = disputes.open(s, DisputeType.SCORE, adj.getId(), "The misuse report was about someone else");
        assertThatThrownBy(() -> disputes.open(s, DisputeType.SCORE, adj.getId(), "again")).extracting("code").isEqualTo("ALREADY_DISPUTED");
        disputes.resolve(admin, d.getId(), new DisputeService.Resolution(true, "Report was misattributed", null, false));
        assertThat(scores.currentScore(s)).isEqualTo(70.0);
    }

    @Test
    void upheldFineDisputeCorrectsTheFineAndDismissalLeavesIt() {
        User s = student("s");
        Fine f = unpaidFine(s);
        Dispute d = disputes.open(s, DisputeType.FINE, f.getId(), "The lab was closed when I tried to return");
        // Default policy: a disputed fine still blocks until resolved
        assertThat(eligibility.check(s, EligibilityService.Stage.REQUEST, null).hasBlockingFines()).isTrue();
        disputes.resolve(admin, d.getId(), new DisputeService.Resolution(true, "Lab closure confirmed", new BigDecimal("50.00"), false));
        assertThat(fineRepo.findById(f.getId()).orElseThrow().getAmount()).isEqualByComparingTo("50.00");

        User t = student("t");
        Fine g = unpaidFine(t);
        Dispute d2 = disputes.open(t, DisputeType.FINE, g.getId(), "unfair");
        disputes.resolve(admin, d2.getId(), new DisputeService.Resolution(false, "Return log confirms lateness", null, false));
        assertThat(fineRepo.findById(g.getId()).orElseThrow().getStatus()).isEqualTo(FineStatus.OUTSTANDING);
    }

    @Test
    void upheldConditionDisputeRestoresCareScoreAndWaivesDamage() {
        User s = student("s");
        Loan l = borrow(s, camera, Duration.ofHours(4));
        var res = loans.receiveReturn(staff, l.getId(), new LoanService.ReturnCommand(null, EquipmentCondition.WORN, null,
                true, false, "Scratches", null));
        loans.assessCharge(staff, l.getId(), FineType.DAMAGE, new BigDecimal("40"), "Scratched lens");
        double damaged = scores.currentScore(s);
        Dispute d = disputes.open(s, DisputeType.CONDITION_REPORT, res.report().getId(), "Scratches were there at issue");
        disputes.resolve(admin, d.getId(), new DisputeService.Resolution(true, "Issue photos show existing scratches", null, true));
        assertThat(scores.currentScore(s)).isGreaterThan(damaged);
        assertThat(fineRepo.findByLoanId(l.getId())).allSatisfy(f -> assertThat(f.getStatus()).isNotEqualTo(FineStatus.OUTSTANDING));
    }
}
