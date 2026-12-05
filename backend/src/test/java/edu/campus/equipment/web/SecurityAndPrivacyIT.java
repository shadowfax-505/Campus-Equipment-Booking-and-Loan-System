package edu.campus.equipment.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.campus.equipment.domain.*;
import edu.campus.equipment.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc
class SecurityAndPrivacyIT extends IntegrationTestBase {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    private String token(String email) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"Password123\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(body).get("accessToken").asText();
    }

    @Test
    void unauthenticatedRequestsAreRejected() throws Exception {
        mvc.perform(get("/api/equipment")).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        mvc.perform(get("/api/equipment").header("Authorization", "Bearer not-a-token")).andExpect(status().isUnauthorized());
    }

    @Test
    void wrongPasswordGivesConsistentError() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"admin@test.edu\",\"password\":\"nope\"}"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("BAD_CREDENTIALS"));
    }

    @Test
    void studentsCannotReachStaffOrAdminEndpoints() throws Exception {
        student("s");
        String t = token("s@student.test.edu");
        mvc.perform(get("/api/staff/requests").header("Authorization", t)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/users").header("Authorization", t)).andExpect(status().isForbidden());
        String st = token("staff@test.edu");
        mvc.perform(get("/api/admin/users").header("Authorization", st)).andExpect(status().isForbidden());
        mvc.perform(get("/api/staff/requests").header("Authorization", st)).andExpect(status().isOk());
    }

    @Test
    void studentsSeeOnlyTheirOwnRecords() throws Exception {
        User a = student("a"), b = student("b");
        Reservation rb = request(b, camera, Duration.ofHours(3), Duration.ofHours(4));
        String ta = token("a@student.test.edu");
        mvc.perform(get("/api/reservations/" + rb.getId()).header("Authorization", ta)).andExpect(status().isForbidden());
        mvc.perform(post("/api/reservations/" + rb.getId() + "/cancel").header("Authorization", ta)).andExpect(status().isForbidden());
        String list = mvc.perform(get("/api/reservations").header("Authorization", ta)).andReturn().getResponse().getContentAsString();
        assertThat(json.readTree(list)).isEmpty();
    }

    @Test
    void availabilityHidesWhoHoldsTheItemFromStudents() throws Exception {
        User a = student("a");
        student("b");
        Reservation r = request(a, camera, Duration.ofHours(3), Duration.ofHours(4));
        closeDecisionWindow();
        reservations.approve(staff, r.getId(), false, null);
        String body = mvc.perform(get("/api/equipment/" + camera.getId() + "/availability").header("Authorization", token("b@student.test.edu")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode blocks = json.readTree(body);
        assertThat(blocks).hasSize(1);
        assertThat(blocks.get(0).get("type").asText()).isEqualTo("RESERVED");
        assertThat(blocks.get(0).get("reservationId").isNull()).isTrue();
    }

    @Test
    void unpaidFineBlockIsEnforcedByTheApiNotJustTheUi() throws Exception {
        User s = student("s");
        unpaidFine(s);
        String t = token("s@student.test.edu");
        String start = clock.instant().plus(Duration.ofDays(1)).toString();
        String end = clock.instant().plus(Duration.ofDays(1)).plus(Duration.ofHours(2)).toString();
        mvc.perform(post("/api/reservations").header("Authorization", t).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"equipmentId\":" + camera.getId() + ",\"startAt\":\"" + start + "\",\"endAt\":\"" + end + "\"}"))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.code").value("UNPAID_FINES"));
    }

    @Test
    void validationErrorsHaveAConsistentShape() throws Exception {
        student("s");
        mvc.perform(post("/api/reservations").header("Authorization", token("s@student.test.edu")).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fields.equipmentId").exists());
    }

    @Test
    void refreshTokensRotateAndReuseRevokesSessions() throws Exception {
        student("s");
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"s@student.test.edu\",\"password\":\"Password123\"}")).andReturn().getResponse().getContentAsString();
        String r1 = json.readTree(body).get("refreshToken").asText();
        String body2 = mvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON).content("{\"refreshToken\":\"" + r1 + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String r2 = json.readTree(body2).get("refreshToken").asText();
        // reuse of the old token -> rejected and all sessions revoked
        mvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON).content("{\"refreshToken\":\"" + r1 + "\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/refresh").contentType(MediaType.APPLICATION_JSON).content("{\"refreshToken\":\"" + r2 + "\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void paymentWebhookRequiresTheProviderSecret() throws Exception {
        mvc.perform(post("/api/payments/webhook/mock").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reference\":\"MOCK-x\",\"status\":\"SUCCEEDED\"}"))
                .andExpect(status().isUnauthorized());
    }
}
