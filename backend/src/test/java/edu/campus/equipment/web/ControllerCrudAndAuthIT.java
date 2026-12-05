package edu.campus.equipment.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.campus.equipment.support.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc
@AutoConfigureObservability
class ControllerCrudAndAuthIT extends IntegrationTestBase {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    private String loginAs(String email) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"Password123\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(body).get("accessToken").asText();
    }

    @Test
    void registerLoginMeAndLogoutFlow() throws Exception {
        String regBody = mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"newstudent@student.test.edu","password":"Password123","fullName":"New Student","institutionId":"2207999","department":"CSE"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").isNotEmpty())
                .andExpect(jsonPath("$.user.role").value("STUDENT"))
                .andReturn().getResponse().getContentAsString();

        JsonNode reg = json.readTree(regBody);
        String access = "Bearer " + reg.get("accessToken").asText();
        String refresh = reg.get("refreshToken").asText();

        mvc.perform(get("/api/auth/me").header("Authorization", access))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("newstudent@student.test.edu"));

        mvc.perform(post("/api/auth/logout").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refresh + "\"}"))
                .andExpect(status().isNoContent());
    }

    @Test
    void categoryFullCrudLifecycle() throws Exception {
        String adminToken = loginAs("admin@test.edu");

        String created = mvc.perform(post("/api/admin/categories").header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Audio Gear\",\"description\":\"Microphones and recorders\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Audio Gear"))
                .andReturn().getResponse().getContentAsString();
        long id = json.readTree(created).get("id").asLong();

        mvc.perform(get("/api/categories").header("Authorization", adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + id + ")].name").value("Audio Gear"));

        mvc.perform(put("/api/admin/categories/" + id).header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Studio Audio\",\"description\":\"Updated description\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Studio Audio"));

        mvc.perform(delete("/api/admin/categories/" + id).header("Authorization", adminToken))
                .andExpect(status().isNoContent());

        mvc.perform(delete("/api/admin/categories/" + id).header("Authorization", adminToken))
                .andExpect(status().isNotFound());
    }

    @Test
    void locationFullCrudLifecycle() throws Exception {
        String adminToken = loginAs("admin@test.edu");

        String created = mvc.perform(post("/api/admin/locations").header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Robotics Lab\",\"department\":\"CSE\",\"room\":\"304\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Robotics Lab"))
                .andReturn().getResponse().getContentAsString();
        long id = json.readTree(created).get("id").asLong();

        mvc.perform(get("/api/locations").header("Authorization", adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + id + ")].room").value("304"));

        mvc.perform(put("/api/admin/locations/" + id).header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Robotics Studio\",\"department\":\"CSE\",\"room\":\"305\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Robotics Studio"));

        mvc.perform(delete("/api/admin/locations/" + id).header("Authorization", adminToken))
                .andExpect(status().isNoContent());
    }

    @Test
    void policyFullCrudLifecycleAndDefaultDeleteGuard() throws Exception {
        String adminToken = loginAs("admin@test.edu");

        String created = mvc.perform(post("/api/admin/policies").header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Short Term","defaultPolicy":false,"maxLoanHours":24,"minLoanMinutes":30,
                                 "maxAdvanceDays":14,"maxActiveBookings":2,"dailyOverdueRate":25.00,
                                 "gracePeriodMinutes":30,"fineCap":150.00,"decisionWindowMinutes":30,
                                 "collectionWindowHours":2,"earlyCollectionMinutes":30,"cancellationCutoffHours":6,
                                 "maxExtensions":1,"waitlistUnsuccessful":true,"disputedFinesBlock":true,"overdueLoanBlocks":true}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Short Term"))
                .andReturn().getResponse().getContentAsString();
        long id = json.readTree(created).get("id").asLong();

        mvc.perform(get("/api/admin/policies").header("Authorization", adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + id + ")].maxLoanHours").value(24));

        mvc.perform(put("/api/admin/policies/" + id).header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Short Term Updated","defaultPolicy":false,"maxLoanHours":48,"minLoanMinutes":30,
                                 "maxAdvanceDays":14,"maxActiveBookings":2,"dailyOverdueRate":30.00,
                                 "gracePeriodMinutes":30,"fineCap":150.00,"decisionWindowMinutes":30,
                                 "collectionWindowHours":2,"earlyCollectionMinutes":30,"cancellationCutoffHours":6,
                                 "maxExtensions":1,"waitlistUnsuccessful":true,"disputedFinesBlock":true,"overdueLoanBlocks":true}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maxLoanHours").value(48));

        mvc.perform(delete("/api/admin/policies/" + id).header("Authorization", adminToken))
                .andExpect(status().isNoContent());

        // Deleting the default policy must be blocked with 409 Conflict
        mvc.perform(delete("/api/admin/policies/" + policy.getId()).header("Authorization", adminToken))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DEFAULT_POLICY"));
    }

    @Test
    void equipmentCreateUpdateAndCatalogSearch() throws Exception {
        String adminToken = loginAs("admin@test.edu");

        String created = mvc.perform(post("/api/admin/equipment").header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assetTag\":\"OSC-99\",\"name\":\"Tektronix Oscilloscope\",\"categoryId\":"
                                + camera.getCategory().getId() + ",\"locationId\":" + lab.getId()
                                + ",\"policyId\":" + policy.getId() + "}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.assetTag").value("OSC-99"))
                .andReturn().getResponse().getContentAsString();
        long id = json.readTree(created).get("id").asLong();

        mvc.perform(get("/api/equipment").param("q", "oscilloscope").header("Authorization", adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id));

        mvc.perform(put("/api/admin/equipment/" + id).header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Tektronix Oscilloscope Pro\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Tektronix Oscilloscope Pro"));
    }

    @Test
    void studentCannotCallAdminDeleteEndpoints() throws Exception {
        student("alice");
        String studentToken = loginAs("alice@student.test.edu");

        mvc.perform(delete("/api/admin/categories/" + camera.getCategory().getId()).header("Authorization", studentToken))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/admin/locations/" + lab.getId()).header("Authorization", studentToken))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/admin/policies/" + policy.getId()).header("Authorization", studentToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void actuatorHealthAndPrometheusEndpointsReturnOk() throws Exception {
        mvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        String metrics = mvc.perform(get("/actuator/prometheus"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(metrics).contains("jvm_memory_used_bytes");
    }
}
