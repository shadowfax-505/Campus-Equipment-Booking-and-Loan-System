package edu.campus.equipment.support;

import java.time.*;

/** Test clock that can be moved forward to simulate overdue returns, expiries and decision windows. */
public class MutableClock extends Clock {
    private Instant now;

    public MutableClock(Instant start) { this.now = start; }

    public void set(Instant t) { now = t; }
    public void advance(Duration d) { now = now.plus(d); }

    @Override public ZoneId getZone() { return ZoneOffset.UTC; }
    @Override public Clock withZone(ZoneId zone) { return this; }
    @Override public Instant instant() { return now; }
}
