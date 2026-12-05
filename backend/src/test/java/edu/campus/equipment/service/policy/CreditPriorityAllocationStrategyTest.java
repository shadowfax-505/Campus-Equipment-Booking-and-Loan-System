package edu.campus.equipment.service.policy;

import edu.campus.equipment.service.policy.AllocationStrategy.Candidate;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class CreditPriorityAllocationStrategyTest {
    private final CreditPriorityAllocationStrategy s = new CreditPriorityAllocationStrategy();
    private final Instant t = Instant.parse("2026-03-01T10:00:00Z");

    @Test
    void highestScoreWinsThenEarliestSubmission() {
        var ranked = s.rank(List.of(
                new Candidate(1L, 11L, 80, t.plusSeconds(10), true, null),
                new Candidate(2L, 12L, 90, t.plusSeconds(30), true, null),
                new Candidate(3L, 13L, 80, t, true, null)));
        assertThat(ranked).extracting(r -> r.candidate().reservationId()).containsExactly(2L, 3L, 1L);
        assertThat(ranked).extracting(AllocationStrategy.Ranked::rank).containsExactly(1, 2, 3);
    }

    @Test
    void ineligibleRequestsAreNeverRankedEvenWithTopScore() {
        var ranked = s.rank(List.of(
                new Candidate(1L, 11L, 99, t, false, "Unpaid fines"),
                new Candidate(2L, 12L, 50, t, true, null)));
        assertThat(ranked.get(0).candidate().reservationId()).isEqualTo(2L);
        assertThat(ranked.get(0).rank()).isEqualTo(1);
        assertThat(ranked.get(1).rank()).isNull();
    }
}
