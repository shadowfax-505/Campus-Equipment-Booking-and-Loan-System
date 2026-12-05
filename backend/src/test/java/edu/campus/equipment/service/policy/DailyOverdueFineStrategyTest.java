package edu.campus.equipment.service.policy;

import edu.campus.equipment.service.policy.FineCalculationStrategy.LateFeeTerms;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class DailyOverdueFineStrategyTest {
    private final DailyOverdueFineStrategy s = new DailyOverdueFineStrategy();
    private final Instant due = Instant.parse("2026-03-01T12:00:00Z");
    private final LateFeeTerms terms = new LateFeeTerms(new BigDecimal("50.00"), 60, new BigDecimal("120.00"));

    private BigDecimal fee(Duration late, LateFeeTerms t) {
        return s.lateFee(due, due.plus(late), t).amount();
    }

    @Test
    void onTimeAndWithinGraceAreFree() {
        assertThat(fee(Duration.ofHours(-3), terms)).isEqualByComparingTo("0");
        assertThat(fee(Duration.ZERO, terms)).isEqualByComparingTo("0");
        assertThat(fee(Duration.ofMinutes(60), terms)).isEqualByComparingTo("0");
    }

    @Test
    void anyStartedDayAfterGraceIsCharged() {
        assertThat(fee(Duration.ofMinutes(61), terms)).isEqualByComparingTo("50");
        assertThat(fee(Duration.ofHours(25), terms)).isEqualByComparingTo("50");     // exactly 24h after grace
        assertThat(fee(Duration.ofHours(25).plusSeconds(1), terms)).isEqualByComparingTo("100");
    }

    @Test
    void capLimitsTheFee() {
        var q = s.lateFee(due, due.plus(Duration.ofDays(10)), terms);
        assertThat(q.amount()).isEqualByComparingTo("120");
        assertThat(q.capped()).isTrue();
        assertThat(q.chargeableDays()).isEqualTo(10);
    }

    @Test
    void noCapMeansLinearGrowth() {
        var noCap = new LateFeeTerms(new BigDecimal("50.00"), 0, null);
        assertThat(fee(Duration.ofDays(10), noCap)).isEqualByComparingTo("500");
    }
}
