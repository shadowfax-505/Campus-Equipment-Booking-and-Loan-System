package edu.campus.equipment.service.policy;

import edu.campus.equipment.domain.CreditScoreConfig;
import edu.campus.equipment.service.policy.CreditScoreStrategy.*;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class WeightedCreditScoreStrategyTest {
    private final WeightedCreditScoreStrategy s = new WeightedCreditScoreStrategy();
    private final CreditScoreConfig cfg = new CreditScoreConfig();
    private final Instant now = Instant.parse("2026-03-01T10:00:00Z");

    @Test
    void newStudentGetsNeutralScoreNotZero() {
        Components c = s.compute(new Inputs(List.of(), List.of(), List.of(), 0, now), cfg);
        assertThat(c.score()).isEqualTo(70.0);
        assertThat(c.punctuality()).isEqualTo(70.0);
    }

    @Test
    void onTimeCleanReturnsRaiseTheScore() {
        var loans = List.of(new ClosedLoan(-3600, false, false, false), new ClosedLoan(0, false, false, false));
        Components c = s.compute(new Inputs(loans, List.of(), List.of(ApprovedOutcome.COLLECTED, ApprovedOutcome.COLLECTED), 0, now), cfg);
        assertThat(c.punctuality()).isEqualTo(100);
        assertThat(c.care()).isEqualTo(100);
        assertThat(c.payment()).isEqualTo(100);
        assertThat(c.history()).isEqualTo(76.0); // 70 + 30 * 2/10
        assertThat(c.score()).isGreaterThan(70);
    }

    @Test
    void lateReturnsDamageAndMissedCollectionsLowerTheScore() {
        var loans = List.of(new ClosedLoan(Duration.ofHours(30).getSeconds(), false, true, false));
        Components c = s.compute(new Inputs(loans, List.of(), List.of(ApprovedOutcome.MISSED_COLLECTION), 0, now), cfg);
        assertThat(c.punctuality()).isEqualTo(70);   // 2 started days x 15
        assertThat(c.care()).isEqualTo(0);
        assertThat(c.reliability()).isEqualTo(0);
        assertThat(c.score()).isLessThan(70);
    }

    @Test
    void paymentTimelinessIgnoresNewUnpaidFinesButPenalisesOldOnes() {
        var fresh = new FineRecord(now.minus(Duration.ofDays(2)), null, false);
        var old = new FineRecord(now.minus(Duration.ofDays(10)), null, false);
        var loans = List.of(new ClosedLoan(0, false, false, false));
        assertThat(s.compute(new Inputs(loans, List.of(fresh), List.of(), 0, now), cfg).payment()).isEqualTo(100);
        assertThat(s.compute(new Inputs(loans, List.of(old), List.of(), 0, now), cfg).payment()).isEqualTo(0);
    }

    @Test
    void scoreIsClampedAndIncludesAdjustments() {
        Components c = s.compute(new Inputs(List.of(), List.of(), List.of(), 50, now), cfg);
        assertThat(c.score()).isEqualTo(100);
        c = s.compute(new Inputs(List.of(), List.of(), List.of(), -90, now), cfg);
        assertThat(c.score()).isEqualTo(0);
    }
}
