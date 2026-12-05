package edu.campus.equipment.support;

import edu.campus.equipment.domain.*;
import edu.campus.equipment.repo.*;
import edu.campus.equipment.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/** Shared fixtures: a fresh campus with one media lab, a policy, staff, an admin and helper actions. */
@SpringBootTest
@ActiveProfiles("test")
@Import(TestClockConfig.class)
public abstract class IntegrationTestBase {
    @Autowired protected MutableClock clock;
    @Autowired protected UserRepository users;
    @Autowired protected CategoryRepository categories;
    @Autowired protected LocationRepository locations;
    @Autowired protected BorrowingPolicyRepository policies;
    @Autowired protected EquipmentRepository equipmentRepo;
    @Autowired protected ReservationRepository reservationRepo;
    @Autowired protected LoanRepository loanRepo;
    @Autowired protected FineRepository fineRepo;
    @Autowired protected PaymentRepository paymentRepo;
    @Autowired protected CreditScoreConfigRepository scoreConfigRepo;
    @Autowired protected ReservationService reservations;
    @Autowired protected LoanService loans;
    @Autowired protected FineService fines;
    @Autowired protected ExtensionService extensions;
    @Autowired protected CreditScoreService scores;
    @Autowired protected EligibilityService eligibility;
    @Autowired protected DisputeService disputes;
    @Autowired protected PasswordEncoder encoder;
    @Autowired protected JdbcTemplate jdbc;

    protected Instant T0 = Instant.parse("2026-03-02T08:00:00Z");
    protected Location lab;
    protected BorrowingPolicy policy;
    protected Equipment camera;
    protected User staff;
    protected User admin;

    @BeforeEach
    void resetDatabase() {
        clock.set(T0);
        jdbc.execute("SET REFERENTIAL_INTEGRITY FALSE");
        for (String t : jdbc.queryForList("select table_name from information_schema.tables where table_schema = 'public'", String.class)) {
            jdbc.execute("TRUNCATE TABLE " + t + " RESTART IDENTITY");
        }
        jdbc.execute("SET REFERENTIAL_INTEGRITY TRUE");
        scoreConfigRepo.save(new CreditScoreConfig());

        policy = new BorrowingPolicy();
        policy.setName("Standard");
        policy.setDefaultPolicy(true);
        policy.setDailyOverdueRate(new BigDecimal("50.00"));
        policy.setGracePeriodMinutes(60);
        policy.setFineCap(new BigDecimal("300.00"));
        policy.setDecisionWindowMinutes(60);
        policy = policies.save(policy);

        Category c = new Category();
        c.setName("Cameras");
        c = categories.save(c);
        lab = new Location();
        lab.setName("Media Lab");
        lab = locations.save(lab);
        camera = equipment("CAM-1", c);

        staff = user("staff@test.edu", Role.STAFF);
        staff.setManagedLocations(new HashSet<>(List.of(lab)));
        staff.setPermissions(new HashSet<>(List.of(StaffPermission.VERIFY_PAYMENTS, StaffPermission.ASSESS_CHARGES)));
        staff = users.save(staff);
        admin = user("admin@test.edu", Role.ADMIN);
    }

    protected Equipment equipment(String tag, Category c) {
        Equipment e = new Equipment();
        e.setAssetTag(tag);
        e.setName("Camera " + tag);
        e.setCategory(c);
        e.setLocation(lab);
        e.setPolicy(policy);
        e.setAccessories(new ArrayList<>(List.of("Battery", "Charger")));
        return equipmentRepo.save(e);
    }

    protected User user(String email, Role role) {
        User u = new User();
        u.setEmail(email);
        u.setFullName(email.substring(0, email.indexOf('@')));
        u.setPasswordHash(encoder.encode("Password123"));
        u.setRole(role);
        return users.save(u);
    }

    protected User student(String name) {
        User u = user(name + "@student.test.edu", Role.STUDENT);
        scores.profile(u);
        return u;
    }

    /** Request starting in 'startsIn' for 'length'. */
    protected Reservation request(User s, Equipment e, Duration startsIn, Duration length) {
        Instant start = clock.instant().plus(startsIn);
        return reservations.request(s, e.getId(), start, start.plus(length), "coursework");
    }

    protected void closeDecisionWindow() {
        clock.advance(Duration.ofMinutes(61));
    }

    /** request -> approve -> issue, returning the active loan. Clock ends at the booking start. */
    protected Loan borrow(User s, Equipment e, Duration length) {
        Reservation r = request(s, e, Duration.ofHours(2), length);
        closeDecisionWindow();
        reservations.approve(staff, r.getId(), false, null);
        clock.set(r.getStartAt());
        return loans.issue(staff, r.getId(), new LoanService.IssueCommand(EquipmentCondition.GOOD, null, null));
    }

    protected LoanService.ReturnResult giveBack(Loan l) {
        return loans.receiveReturn(staff, l.getId(), new LoanService.ReturnCommand(null, EquipmentCondition.GOOD, null,
                false, false, null, null));
    }

    protected Fine unpaidFine(User s) {
        Loan l = borrow(s, camera, Duration.ofHours(24));
        clock.set(l.getDueAt().plus(Duration.ofHours(30)));
        return giveBack(l).lateFee().orElseThrow();
    }
}
