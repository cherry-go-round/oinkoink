package com.oinkoink.domain.notification.settings.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.oinkoink.domain.member.session.application.AuthService;
import com.oinkoink.domain.member.session.application.dto.response.TokenResponse;
import com.oinkoink.domain.notification.settings.application.NotificationPreferencesService;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class NotificationPreferencesIntegrationTest {
    private static final String PATH = "/api/me/notification-preferences";
    @Autowired private MockMvc mvc;
    @Autowired private AuthService auth;
    @Autowired private JwtProvider jwt;
    @Autowired private JdbcClient jdbc;
    @Autowired private NotificationPreferencesService service;

    @Test
    void selectionPersistsAndIsIsolatedBetweenMembers() throws Exception {
        TokenResponse first = signup();
        TokenResponse second = signup();
        read(first).andExpect(status().isOk()).andExpect(jsonPath("$.data.selectionCompleted").value(false))
            .andExpect(jsonPath("$.data.applicationSchedule").value(false))
            .andExpect(jsonPath("$.data.documentDeadline").value(false))
            .andExpect(jsonPath("$.data.noticeChange").value(false));
        save(first, "{\"applicationSchedule\":false,\"documentDeadline\":false,\"noticeChange\":false}")
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.selectionCompleted").value(true));
        read(first).andExpect(jsonPath("$.data.selectionCompleted").value(true));
        save(first, "{\"applicationSchedule\":true,\"documentDeadline\":false,\"noticeChange\":true}")
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.applicationSchedule").value(true))
            .andExpect(jsonPath("$.data.documentDeadline").value(false))
            .andExpect(jsonPath("$.data.noticeChange").value(true));
        read(first).andExpect(jsonPath("$.data.applicationSchedule").value(true))
            .andExpect(jsonPath("$.data.noticeChange").value(true));
        read(second).andExpect(jsonPath("$.data.selectionCompleted").value(false));
        save(second, "{\"applicationSchedule\":false,\"documentDeadline\":true,\"noticeChange\":false}")
            .andExpect(status().isOk());
        read(first).andExpect(jsonPath("$.data.documentDeadline").value(false));

        long memberId = jwt.parseMemberId(first.accessToken());
        jdbc.sql("delete from housing.member where member_id = :id").param("id", memberId).update();
        assertThat(count(memberId)).isZero();
        assertThat(count(jwt.parseMemberId(second.accessToken()))).isEqualTo(1);
    }

    @Test
    void rejectsUnauthenticatedAndInvalidRequestsWithoutChangingSettings() throws Exception {
        TokenResponse member = signup();
        mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
        mvc.perform(put(PATH).contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isUnauthorized());
        save(member, "{\"applicationSchedule\":true,\"documentDeadline\":null,\"noticeChange\":true}")
            .andExpect(status().isBadRequest());
        save(member, "{\"applicationSchedule\":true}").andExpect(status().isBadRequest());
        save(member, "{\"applicationSchedule\":[],\"documentDeadline\":true,\"noticeChange\":false}")
            .andExpect(status().isBadRequest());
        read(member).andExpect(jsonPath("$.data.selectionCompleted").value(false));
    }

    @Test
    void concurrentFirstSavesKeepOneCompleteSetting() throws Exception {
        long memberId = jwt.parseMemberId(signup().accessToken());
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> {
                start.await();
                return service.savePreferences(memberId, true, false, true);
            });
            var second = executor.submit(() -> {
                start.await();
                return service.savePreferences(memberId, false, true, false);
            });
            start.countDown();
            first.get();
            second.get();
        }
        assertThat(count(memberId)).isEqualTo(1);
        var result = service.getPreferences(memberId);
        assertThat(result.selectionCompleted()).isTrue();
        assertThat(result.applicationSchedule()).isEqualTo(result.noticeChange());
        assertThat(result.documentDeadline()).isNotEqualTo(result.noticeChange());
    }

    private TokenResponse signup() {
        return auth.signup(jwt.issueSignupToken("preferences-test-" + UUID.randomUUID()),
            List.of("service", "privacy", "sensitive"), null);
    }

    private ResultActions read(TokenResponse token) throws Exception {
        return mvc.perform(get(PATH).header(HttpHeaders.AUTHORIZATION, "Bearer " + token.accessToken()));
    }

    private ResultActions save(TokenResponse token, String body) throws Exception {
        return mvc.perform(put(PATH).header(HttpHeaders.AUTHORIZATION, "Bearer " + token.accessToken())
            .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private int count(long memberId) {
        return jdbc.sql("select count(*) from housing.notification_preference where member_id = :id")
            .param("id", memberId).query(Integer.class).single();
    }
}
