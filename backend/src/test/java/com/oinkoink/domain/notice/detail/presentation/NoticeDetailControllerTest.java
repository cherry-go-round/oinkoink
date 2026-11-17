package com.oinkoink.domain.notice.detail.presentation;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.domain.notice.detail.application.DepositConversionService;
import com.oinkoink.domain.notice.detail.application.JeonseEstimateService;
import com.oinkoink.domain.notice.detail.application.NoticeComplexService;
import com.oinkoink.domain.notice.detail.application.NoticeDetailService;
import com.oinkoink.domain.notice.detail.application.NoticeSelectionService;
import com.oinkoink.domain.notice.detail.application.dto.response.DepositConversionResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.JeonseEstimateResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.Condition;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.Row;
import com.oinkoink.domain.notice.detail.application.dto.response.SelectionMethodsResponse;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;

/**
 * A14~A17(-299)·A28(-505)의 주소·쿼리 이름·오류 코드·JSON 모양. 웹 계층만 띄운다.
 */
@WebMvcTest(NoticeDetailController.class)
@AutoConfigureMockMvc(addFilters = false)
class NoticeDetailControllerTest {

    private static final long MEMBER_ID = 42L;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private NoticeDetailService service;

    @MockitoBean
    private NoticeSelectionService selectionService;

    @MockitoBean
    private DepositConversionService conversionService;

    @MockitoBean
    private JeonseEstimateService jeonseService;

    @MockitoBean
    private NoticeComplexService complexService;

    @Test
    void jeonsePassesQueriesAndWrapsMissingCriteria() throws Exception {
        when(jeonseService.getEstimate("N-1", "AT-1", "CAPITAL", 1, 50000000L))
            .thenReturn(JeonseEstimateResponse.missing());
        mockMvc.perform(get("/api/notices/N-1/jeonse-estimate")
                .param("trackId", "AT-1").param("regionClass", "CAPITAL")
                .param("householdSize", "1").param("jeonseAmount", "50000000"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.state").value("CRITERIA_MISSING"))
            .andExpect(jsonPath("$.data.supportAmount").doesNotExist());
    }

    @Test
    void jeonseRejectsNonPositiveInput() throws Exception {
        mockMvc.perform(get("/api/notices/N-1/jeonse-estimate")
                .param("trackId", "AT-1").param("regionClass", "CAPITAL")
                .param("householdSize", "0").param("jeonseAmount", "-1"))
            .andExpect(status().isBadRequest());
    }

    @Test
    void conversionPassesIdsAndWrapsResponse() throws Exception {
        when(conversionService.getConversion("N-M08", "RC-1")).thenReturn(
            new DepositConversionResponse("RC-1", "26A",
                LocalDate.of(2026, 10, 2), "NO_RULE", null, List.of(), List.of(), List.of()));
        mockMvc.perform(get("/api/notices/N-M08/rent-conditions/RC-1/conversion"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.state").value("NO_RULE"))
            .andExpect(jsonPath("$.data.steps").isEmpty());
    }

    @Test
    void missingConversionRowReturnsNotFound() throws Exception {
        when(conversionService.getConversion("N-M08", "RC-other")).thenThrow(
            new com.oinkoink.domain.notice.detail.application.exception.RentConditionNotFoundException("RC-other"));
        mockMvc.perform(get("/api/notices/N-M08/rent-conditions/RC-other/conversion"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("RENT_CONDITION_NOT_FOUND"));
    }

    @BeforeEach
    void signIn() {
        SecurityContextHolder.getContext()
            .setAuthentication(new UsernamePasswordAuthenticationToken(MEMBER_ID, null, List.of()));
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void rentConditionsPassQueryAndKeepNullAmounts() throws Exception {
        Row row = new Row("RC-1", "HOUSE_TYPE", "29", null, null, null, new Condition("INCOME=NONE", null, List.of()),
            "DEPOSIT_MONTHLY", "NOT_STATED", null, null, null, null, null, null, null, null, null, null,
            LocalDate.of(2026, 8, 28), null, false, 1);
        when(service.getRentConditions(MEMBER_ID, "N-SH428", "RU-1", "AT-1")).thenReturn(new RentConditionsResponse(
            "N-SH428", LocalDate.of(2026, 8, 28), "RU-1", "AT-1", "COMPLEX", List.of(row), List.of()));

        mockMvc.perform(get("/api/notices/{noticeId}/rent-conditions", "N-SH428")
                .param("recruitUnitId", "RU-1").param("trackId", "AT-1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.rows[0].valueStatus").value("NOT_STATED"))
            .andExpect(jsonPath("$.data.rows[0].deposit").doesNotExist())
            .andExpect(jsonPath("$.data.rows[0].condition.key").value("INCOME=NONE"))
            .andExpect(jsonPath("$.data.rows[0].condition.appliesToMe").doesNotExist())
            .andExpect(jsonPath("$.data.lookupTables").isArray());
    }

    @Test
    void selectionMethodsKeepNullFields() throws Exception {
        when(selectionService.getSelectionMethods("N-M08")).thenReturn(new SelectionMethodsResponse("N-M08", null,
            List.of(new SelectionMethodsResponse.Track("AT-1", List.of("RANK", "LOTTERY"),
                List.of(new SelectionMethodsResponse.RankLevel(1, List.of("1순위"))), null, null, null, null, 2))));

        mockMvc.perform(get("/api/notices/{noticeId}/selection-methods", "N-M08"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.tracks[0].stepCodes[1]").value("LOTTERY"))
            .andExpect(jsonPath("$.data.tracks[0].rankLevels[0].labels[0]").value("1순위"))
            .andExpect(jsonPath("$.data.tracks[0].waitlistValidity").doesNotExist())
            .andExpect(jsonPath("$.data.tracks[0].evidenceCount").value(2));
    }

    @Test
    void complexesKeepNearbyShapeAndOmitMissingCoordinates() throws Exception {
        NoticeComplexesResponse.Place station = new NoticeComplexesResponse.Place("논현역", 246, 37.40, 126.72);
        NoticeComplexesResponse.Nearby nearby = new NoticeComplexesResponse.Nearby(1000,
            List.of(new NoticeComplexesResponse.Category("SW8", "지하철역", null, 1, List.of(station))));
        when(complexService.getComplexes("N-LH-1")).thenReturn(new NoticeComplexesResponse("N-LH-1", List.of(
            new NoticeComplexesResponse.Complex(0, "인천논현3단지", "인천광역시 남동구 논현로 45", 37.4, 126.72, 1094,
                "2006.04", nearby, new NoticeComplexesResponse.Photo("DOC-1", "전경사진", "https://s3/raw/a.jpg", null)),
            new NoticeComplexesResponse.Complex(1, "찾지 못한 단지", null, null, null, null, null, null, null))));

        mockMvc.perform(get("/api/notices/{noticeId}/complexes", "N-LH-1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.complexes[0].latitude").value(37.4))
            .andExpect(jsonPath("$.data.complexes[0].nearby.radiusM").value(1000))
            .andExpect(jsonPath("$.data.complexes[0].nearby.categories[0].places[0].distanceM").value(246))
            .andExpect(jsonPath("$.data.complexes[0].photo.fileId").value("DOC-1"))
            .andExpect(jsonPath("$.data.complexes[0].photo.label").value("전경사진"))
            .andExpect(jsonPath("$.data.complexes[1].latitude").doesNotExist())
            .andExpect(jsonPath("$.data.complexes[1].nearby").doesNotExist())
            .andExpect(jsonPath("$.data.complexes[1].photo").doesNotExist());
    }

    @Test
    void complexesOfUnknownNoticeAreNotFound() throws Exception {
        when(complexService.getComplexes("N-NONE")).thenThrow(new NoticeDetailNotFoundException("N-NONE"));

        mockMvc.perform(get("/api/notices/{noticeId}/complexes", "N-NONE"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
    }

    @Test
    void unknownNoticeIsNotFoundWithCode() throws Exception {
        when(service.getStatus("N-NONE", MEMBER_ID)).thenThrow(new NoticeDetailNotFoundException("N-NONE"));

        mockMvc.perform(get("/api/notices/{noticeId}", "N-NONE"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
    }

    @Test
    void malformedIdsAreBadRequest() throws Exception {
        mockMvc.perform(get("/api/notices/{noticeId}/schedule", "N M08"))
            .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/notices/{noticeId}/recruit-units", "N-M08").param("trackId", "AT 1"))
            .andExpect(status().isBadRequest());
    }
}
