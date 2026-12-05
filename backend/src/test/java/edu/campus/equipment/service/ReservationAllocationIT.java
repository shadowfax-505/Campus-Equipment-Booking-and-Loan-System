package edu.campus.equipment.service;

import edu.campus.equipment.common.ApiException;
import edu.campus.equipment.domain.*;
import edu.campus.equipment.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.*;

class ReservationAllocationIT extends IntegrationTestBase {

    @Test
    void pendingRequestsMayOverlapButApprovedOnesBlock() {
        User a = student("a"), b = student("b"), c = student("c");
        Reservation ra = request(a, camera, Duration.ofHours(3), Duration.ofHours(4));
        Reservation rb = request(b, camera, Duration.ofHours(4), Duration.ofHours(4)); // overlaps a: allowed while pending
        assertThat(rb.getStatus()).isEqualTo(ReservationStatus.PENDING);

        closeDecisionWindow();
        reservations.approve(staff, ra.getId(), false, null);

        assertThatThrownBy(() -> request(c, camera, Duration.ofHours(1), Duration.ofHours(4)))
                .isInstanceOf(ApiException.class).hasMessageContaining("already booked");
        // A non-overlapping period is still available
        assertThat(request(c, camera, Duration.ofHours(12), Duration.ofHours(2)).getStatus()).isEqualTo(ReservationStatus.PENDING);
    }

    @Test
    void highestScoreIsRecommendedAndLosersAreWaitlisted() {
        User strong = student("strong"), weak = student("weak");
        scores.adjust(strong, 10, "Excellent record transferred from previous term", admin);
        scores.adjust(weak, -10, "Prior misconduct", admin);

        Reservation rw = request(weak, camera, Duration.ofHours(3), Duration.ofHours(4));   // submitted first
        Reservation rs = request(strong, camera, Duration.ofHours(3), Duration.ofHours(4));

        var groups = reservations.queue(staff);
        assertThat(groups).hasSize(1);
        assertThat(groups.get(0).entries().get(0).reservation().getId()).isEqualTo(rs.getId());
        assertThat(groups.get(0).decidable()).isFalse();

        // Inside the decision window nobody can be approved without an override
        assertThatThrownBy(() -> reservations.approve(staff, rs.getId(), false, null))
                .hasMessageContaining("still being collected");

        closeDecisionWindow();
        assertThatThrownBy(() -> reservations.approve(staff, rw.getId(), false, null))
                .isInstanceOf(ApiException.class).extracting("code").isEqualTo("NOT_TOP_RANKED");

        reservations.approve(staff, rs.getId(), false, null);
        Reservation loser = reservationRepo.findById(rw.getId()).orElseThrow();
        assertThat(loser.getStatus()).isEqualTo(ReservationStatus.WAITLISTED);
        assertThat(loser.getDecisionReason()).contains("rank 2 of 2").doesNotContain("strong");
    }

    @Test
    void equalScoresGoToTheEarliestRequest() {
        User first = student("first"), second = student("second");
        Reservation r1 = request(first, camera, Duration.ofHours(3), Duration.ofHours(4));
        clock.advance(Duration.ofMinutes(5));
        Reservation r2 = request(second, camera, Duration.ofHours(3), Duration.ofHours(4));
        closeDecisionWindow();
        var entries = reservations.queue(staff).get(0).entries();
        assertThat(entries.get(0).score()).isEqualTo(entries.get(1).score());
        assertThat(entries.get(0).reservation().getId()).isEqualTo(r1.getId());
        assertThatThrownBy(() -> reservations.approve(staff, r2.getId(), false, null)).hasMessageContaining("ranks higher");
    }

    @Test
    void overrideNeedsPermissionAndReasonAndIsAudited() {
        User a = student("a"), b = student("b");
        scores.adjust(a, 5, "bonus", admin);
        request(a, camera, Duration.ofHours(3), Duration.ofHours(4));
        Reservation rb = request(b, camera, Duration.ofHours(3), Duration.ofHours(4));
        closeDecisionWindow();
        assertThatThrownBy(() -> reservations.approve(staff, rb.getId(), true, "Course requirement"))
                .hasMessageContaining("OVERRIDE_ALLOCATION");
        assertThatThrownBy(() -> reservations.approve(admin, rb.getId(), true, " "))
                .hasMessageContaining("reason");
        Reservation approved = reservations.approve(admin, rb.getId(), true, "Final-year project deadline");
        assertThat(approved.getAllocationDecision().isOverride()).isTrue();
        assertThat(jdbc.queryForObject("select count(*) from audit_logs where action = 'ALLOCATION_OVERRIDE'", Integer.class)).isEqualTo(1);
    }

    @Test
    void higherScoreDoesNotDisplaceAnApprovedBooking() {
        User low = student("low"), high = student("high");
        scores.adjust(high, 20, "bonus", admin);
        Reservation rl = request(low, camera, Duration.ofHours(3), Duration.ofHours(4));
        closeDecisionWindow();
        reservations.approve(staff, rl.getId(), false, null);
        assertThatThrownBy(() -> request(high, camera, Duration.ofHours(2), Duration.ofHours(4)))
                .extracting("code").isEqualTo("NOT_AVAILABLE");
    }

    @Test
    void cancellationPromotesTheWaitlist() {
        User a = student("a"), b = student("b");
        scores.adjust(a, 5, "bonus", admin);
        Reservation ra = request(a, camera, Duration.ofDays(2), Duration.ofHours(4));
        Reservation rb = request(b, camera, Duration.ofDays(2), Duration.ofHours(4));
        closeDecisionWindow();
        reservations.approve(staff, ra.getId(), false, null);
        assertThat(reservationRepo.findById(rb.getId()).orElseThrow().getStatus()).isEqualTo(ReservationStatus.WAITLISTED);

        Reservation cancelled = reservations.cancel(a, ra.getId(), "No longer needed");
        assertThat(cancelled.isLateCancellation()).isFalse(); // two days ahead is within policy
        assertThat(reservationRepo.findById(rb.getId()).orElseThrow().getStatus()).isEqualTo(ReservationStatus.PENDING);
        reservations.approve(staff, rb.getId(), false, null);
    }

    @Test
    void missedCollectionExpiresAndLowersReliability() {
        User s = student("s");
        Reservation r = request(s, camera, Duration.ofHours(2), Duration.ofHours(4));
        closeDecisionWindow();
        Reservation approved = reservations.approve(staff, r.getId(), false, null);
        double before = scores.currentScore(s);
        clock.set(approved.getCollectionDeadline().plusSeconds(1));
        assertThat(reservations.expireOverdue()).isEqualTo(1);
        assertThat(reservationRepo.findById(r.getId()).orElseThrow().getStatus()).isEqualTo(ReservationStatus.EXPIRED);
        assertThat(scores.currentScore(s)).isLessThan(before);
    }

    @Test
    void bookingLimitsAreEnforced() {
        User s = student("s");
        assertThatThrownBy(() -> request(s, camera, Duration.ofHours(1), Duration.ofHours(100)))
                .extracting("code").isEqualTo("TOO_LONG");
        assertThatThrownBy(() -> request(s, camera, Duration.ofHours(-2), Duration.ofHours(1)))
                .extracting("code").isEqualTo("INVALID_PERIOD");
        Category cat = categories.findAll().get(0);
        request(s, equipment("CAM-2", cat), Duration.ofHours(1), Duration.ofHours(2));
        request(s, equipment("CAM-3", cat), Duration.ofHours(1), Duration.ofHours(2));
        request(s, equipment("CAM-4", cat), Duration.ofHours(1), Duration.ofHours(2));
        assertThatThrownBy(() -> request(s, camera, Duration.ofHours(1), Duration.ofHours(2)))
                .hasMessageContaining("the limit is 3");
    }

    @Test
    void simultaneousApprovalsOfOverlappingRequestsCannotBothSucceed() throws Exception {
        User a = student("a"), b = student("b");
        Reservation ra = request(a, camera, Duration.ofHours(3), Duration.ofHours(4));
        Reservation rb = request(b, camera, Duration.ofHours(3), Duration.ofHours(4));
        closeDecisionWindow();

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Boolean>> results = new ArrayList<>();
        for (Long id : List.of(ra.getId(), rb.getId())) {
            results.add(pool.submit(() -> {
                go.await();
                try {
                    reservations.approve(admin, id, true, "Concurrent approval test");
                    return true;
                } catch (RuntimeException e) {
                    return false;
                }
            }));
        }
        go.countDown();
        int ok = 0;
        for (Future<Boolean> f : results) if (f.get(30, TimeUnit.SECONDS)) ok++;
        pool.shutdown();
        assertThat(ok).isEqualTo(1);
        long approved = reservationRepo.findAll().stream().filter(r -> r.getStatus() == ReservationStatus.APPROVED).count();
        assertThat(approved).isEqualTo(1);
    }

    @Test
    void invalidTransitionsAreRejected() {
        User s = student("s");
        Reservation r = request(s, camera, Duration.ofHours(2), Duration.ofHours(4));
        // cannot issue an unapproved reservation
        assertThatThrownBy(() -> loans.issue(staff, r.getId(), new LoanService.IssueCommand(EquipmentCondition.GOOD, null, null)))
                .isInstanceOf(InvalidStateTransitionException.class);
        reservations.reject(staff, r.getId(), "Equipment reserved for exams");
        assertThatThrownBy(() -> reservations.approve(admin, r.getId(), true, "x")).isInstanceOf(InvalidStateTransitionException.class);
        // cannot return a loan twice
        Loan l = borrow(student("t"), camera, Duration.ofHours(4));
        giveBack(l);
        assertThatThrownBy(() -> giveBack(l)).isInstanceOf(InvalidStateTransitionException.class);
    }
}
