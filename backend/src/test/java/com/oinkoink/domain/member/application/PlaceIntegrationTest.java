package com.oinkoink.domain.member.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.oinkoink.domain.member.infrastructure.persistence.MemberPlaceRepository;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 내 장소(U6~U9)와 출퇴근 경로(A29)를 실제 DB·보안 필터로 확인한다(-508). 테스트 설정은 TMAP 키가 비어 있어 경로 칸은
 * 모두 UNAVAILABLE이다(TMAP 변환은 {@code TmapTransitClientTest}가 본다).
 */
@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PlaceIntegrationTest {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static final String OFFICE = """
        {"label": "직장", "name": "역삼역 2호선", "address": "서울 강남구 강남대로 지하 396",
         "latitude": 37.500622, "longitude": 127.036456}
        """;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtProvider jwtProvider;

    @Autowired
    private JdbcClient jdbcClient;

    @MockitoSpyBean
    private MemberPlaceRepository memberPlaceRepository;

    private long memberId;

    private String accessToken;

    @BeforeEach
    void createMember() {
        memberId = createMemberRow();
        accessToken = jwtProvider.issueAccessToken(memberId);
    }

    @Test
    void placeLifecycle() throws Exception {
        String placeId = createPlace(OFFICE)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.label").value("직장"))
            .andExpect(jsonPath("$.data.address").value("서울 강남구 강남대로 지하 396"))
            .andReturn().getResponse().getContentAsString()
            .transform(PlaceIntegrationTest::readPlaceId);
        createPlace("""
            {"label": "학교", "name": "건국대학교", "latitude": 37.5408, "longitude": 127.0793}
            """).andExpect(status().isOk()).andExpect(jsonPath("$.data.address").isEmpty());

        mockMvc.perform(get("/api/me/places").header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.places.length()").value(2))
            .andExpect(jsonPath("$.data.places[0].placeId").value(placeId));

        mockMvc.perform(put("/api/me/places/" + placeId).header(HttpHeaders.AUTHORIZATION, bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"label": "회사", "name": "판교역", "latitude": 37.3947, "longitude": 127.1112}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.label").value("회사"))
            .andExpect(jsonPath("$.data.address").isEmpty());

        mockMvc.perform(delete("/api/me/places/" + placeId).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk());
        assertThat(placeCount(memberId)).isEqualTo(1);
    }

    @Test
    void duplicatedLabelAndLimitAreConflicts() throws Exception {
        createPlace(OFFICE).andExpect(status().isOk());
        createPlace(OFFICE)
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.error.code").value("PLACE_LABEL_DUPLICATED"));
        for (int i = 2; i <= 5; i++) {
            createPlace(place("장소" + i)).andExpect(status().isOk());
        }

        createPlace(place("장소6"))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.error.code").value("PLACE_LIMIT_EXCEEDED"));
    }

    @Test
    void concurrentPlaceCreation() throws Exception {
        for (int i = 1; i <= 4; i++) {
            createPlace(place("기존" + i)).andExpect(status().isOk());
        }
        CountDownLatch firstCounted = new CountDownLatch(1);
        CountDownLatch releaseFirst = new CountDownLatch(1);
        CountDownLatch secondCounted = new CountDownLatch(1);
        CountDownLatch secondStarted = new CountDownLatch(1);
        AtomicInteger counts = new AtomicInteger();
        doAnswer(invocation -> {
            Object count = invocation.callRealMethod();
            if (counts.incrementAndGet() == 1) {
                firstCounted.countDown();
                if (!releaseFirst.await(10, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("첫 번째 요청 대기 시간 초과");
                }
            } else {
                secondCounted.countDown();
            }
            return count;
        }).when(memberPlaceRepository).countPlaces(anyLong());

        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> createPlace(place("추가1")).andReturn().getResponse());
            try {
                assertThat(firstCounted.await(10, TimeUnit.SECONDS)).isTrue();
                var second = executor.submit(() -> {
                    secondStarted.countDown();
                    return createPlace(place("추가2")).andReturn().getResponse();
                });
                assertThat(secondStarted.await(10, TimeUnit.SECONDS)).isTrue();
                assertThat(secondCounted.await(1, TimeUnit.SECONDS)).isFalse();
                releaseFirst.countDown();
                assertThat(first.get(20, TimeUnit.SECONDS).getStatus()).isEqualTo(200);
                var response = second.get(20, TimeUnit.SECONDS);
                assertThat(response.getStatus()).isEqualTo(409);
                assertThat(MAPPER.readTree(response.getContentAsString()).path("error").path("code").asString())
                    .isEqualTo("PLACE_LIMIT_EXCEEDED");
            } finally {
                releaseFirst.countDown();
            }
        }
        assertThat(placeCount(memberId)).isEqualTo(5);
    }

    @Test
    void invalidPlaceIsValidationFailure() throws Exception {
        createPlace("""
            {"label": "해외", "name": "도쿄역", "latitude": 35.68, "longitude": 139.76}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        createPlace("""
            {"label": "이름이 열 자를 넘는 장소 이름", "name": "역삼역", "latitude": 37.5, "longitude": 127.0}
            """).andExpect(status().isBadRequest());
    }

    @Test
    void othersPlaceIsNotFound() throws Exception {
        long other = createMemberRow();
        long othersPlace = jdbcClient.sql("""
                insert into housing.member_place (member_id, label, name, latitude, longitude)
                values (:id, '직장', '남의 회사', 37.5, 127.0) returning place_id
                """).param("id", other).query(Long.class).single();

        mockMvc.perform(delete("/api/me/places/" + othersPlace).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("PLACE_NOT_FOUND"));
        findCommutes(String.valueOf(othersPlace))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("PLACE_NOT_FOUND"));
        mockMvc.perform(delete("/api/me/places/not-a-number").header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isNotFound());
        assertThat(placeCount(other)).isEqualTo(1);
    }

    @Test
    void commuteWithoutKeyIsUnavailablePerItem() throws Exception {
        String placeId = createPlace(OFFICE).andReturn().getResponse().getContentAsString()
            .transform(PlaceIntegrationTest::readPlaceId);

        findCommutes(placeId)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.provider").value("TMAP"))
            .andExpect(jsonPath("$.data.place.label").value("직장"))
            .andExpect(jsonPath("$.data.items.length()").value(2))
            .andExpect(jsonPath("$.data.items[0].key").value("N-LH-1#0"))
            .andExpect(jsonPath("$.data.items[0].status").value("UNAVAILABLE"))
            .andExpect(jsonPath("$.data.items[0].totalMinutes").isEmpty())
            .andExpect(jsonPath("$.data.items[1].legs.length()").value(0));
    }

    @Test
    void invalidCommuteRequestIsValidationFailure() throws Exception {
        mockMvc.perform(post("/api/me/commutes").header(HttpHeaders.AUTHORIZATION, bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"placeId": "1", "departAt": "25:00", "origins": []}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void searchWithFailingProviderIsUnavailable() throws Exception {
        mockMvc.perform(get("/api/me/places/search").param("query", "역삼역")
                .header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isServiceUnavailable())
            .andExpect(jsonPath("$.error.code").value("PLACE_SEARCH_UNAVAILABLE"));
        mockMvc.perform(get("/api/me/places/search").param("query", " ")
                .header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void placesAreDeletedWithMember() throws Exception {
        createPlace(OFFICE).andExpect(status().isOk());

        jdbcClient.sql("delete from housing.member where member_id = :id").param("id", memberId).update();

        assertThat(placeCount(memberId)).isZero();
    }

    private ResultActions createPlace(String body) throws Exception {
        return mockMvc.perform(post("/api/me/places").header(HttpHeaders.AUTHORIZATION, bearer())
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
    }

    private ResultActions findCommutes(String placeId) throws Exception {
        return mockMvc.perform(post("/api/me/commutes").header(HttpHeaders.AUTHORIZATION, bearer())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"placeId": "%s", "origins": [
                  {"key": "N-LH-1#0", "latitude": 37.4041, "longitude": 126.7084},
                  {"key": "N-LH-1#1", "latitude": 37.5535, "longitude": 127.1806}]}
                """.formatted(placeId)));
    }

    private static String place(String label) {
        return """
            {"label": "%s", "name": "어딘가", "latitude": 37.5, "longitude": 127.0}
            """.formatted(label);
    }

    private static String readPlaceId(String response) {
        JsonNode root = MAPPER.readTree(response);
        return root.path("data").path("placeId").asString();
    }

    private long placeCount(long member) {
        return jdbcClient.sql("select count(*) from housing.member_place where member_id = :id")
            .param("id", member).query(Long.class).single();
    }

    private String bearer() {
        return "Bearer " + accessToken;
    }

    private long createMemberRow() {
        return jdbcClient.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, '2026-11-01', clock_timestamp()) returning member_id
                """)
            .param("subject", "place-" + UUID.randomUUID())
            .query(Long.class).single();
    }
}
