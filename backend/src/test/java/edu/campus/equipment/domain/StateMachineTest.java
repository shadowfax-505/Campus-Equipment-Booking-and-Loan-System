package edu.campus.equipment.domain;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class StateMachineTest {
    @Test
    void reservationHappyPath() {
        assertThat(ReservationStatus.PENDING.transitionTo(ReservationStatus.APPROVED)).isEqualTo(ReservationStatus.APPROVED);
        assertThat(ReservationStatus.APPROVED.transitionTo(ReservationStatus.FULFILLED)).isEqualTo(ReservationStatus.FULFILLED);
        assertThat(ReservationStatus.WAITLISTED.transitionTo(ReservationStatus.PENDING)).isEqualTo(ReservationStatus.PENDING);
    }

    @Test
    void invalidReservationTransitionsAreRejected() {
        assertThatThrownBy(() -> ReservationStatus.PENDING.transitionTo(ReservationStatus.FULFILLED))
                .isInstanceOf(InvalidStateTransitionException.class);
        assertThatThrownBy(() -> ReservationStatus.REJECTED.transitionTo(ReservationStatus.APPROVED))
                .isInstanceOf(InvalidStateTransitionException.class);
        assertThatThrownBy(() -> ReservationStatus.FULFILLED.transitionTo(ReservationStatus.CANCELLED))
                .isInstanceOf(InvalidStateTransitionException.class);
        assertThatThrownBy(() -> ReservationStatus.EXPIRED.transitionTo(ReservationStatus.APPROVED))
                .isInstanceOf(InvalidStateTransitionException.class);
    }

    @Test
    void closedLoansCannotBeReturnedAgain() {
        assertThat(LoanStatus.ACTIVE.transitionTo(LoanStatus.RETURNED)).isEqualTo(LoanStatus.RETURNED);
        assertThatThrownBy(() -> LoanStatus.RETURNED.transitionTo(LoanStatus.RETURNED)).isInstanceOf(InvalidStateTransitionException.class);
        assertThatThrownBy(() -> LoanStatus.LOST.transitionTo(LoanStatus.RETURNED)).isInstanceOf(InvalidStateTransitionException.class);
    }
}
