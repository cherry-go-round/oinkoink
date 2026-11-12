package com.oinkoink.domain.housingapplication.applicationrecord.presentation;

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

import com.oinkoink.domain.housingapplication.applicationrecord.application.HousingApplicationFormService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.Field;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.Fields;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.InputMode;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.PriorityCategoryOption;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.SuggestedBasis;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.Track;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeBasicsResponse;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.Region;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.RegionSummary;

/**
 * B9(-241)의 주소·응답 JSON 이름·오류 코드를 본다. DB 없이 웹 계층만 띄운다.
 * 인증 필터는 끄고 인증 결과(회원 id)만 보안 컨텍스트에 넣는다. 토큰 없음 401은 SecurityConfigTest가 본다.
 */
@WebMvcTest(HousingApplicationFormController.class)
@AutoConfigureMockMvc(addFilters = false)
class HousingApplicationFormControllerTest {

    private static final String URL = "/api/me/notices/{noticeId}/housing-application-form";
    private static final long MEMBER_ID = 42L;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private HousingApplicationFormService service;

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
    void formFollowsSpecShape() throws Exception {
        NoticeBasicsResponse notice = new NoticeBasicsResponse("N-M08", "제주 청년 매입임대", "LH",
            new RegionSummary(false, new Region("제주", "제주시"), 0), LocalDate.of(2026, 10, 2));
        when(service.getHousingApplicationForm(MEMBER_ID, "N-M08")).thenReturn(new HousingApplicationFormResponse(
            notice,
            "STANDARD",
            List.of(new Track("AT-M08-youth-general", "YOUTH", "GENERAL")),
            new Fields(
                new Field(InputMode.PREFILLED, "YOUTH", SuggestedBasis.MY_TRACK),
                new Field(InputMode.HIDDEN, null, null),
                new Field(InputMode.SELECT, null, null)),
            List.of(new PriorityCategoryOption("AT-M08-youth-general:R-M08-05", "AT-M08-youth-general", 1,
                "R-M08-05", "WELFARE_BASIC", "수급자 가구", null, null))));

        mockMvc.perform(get(URL, "N-M08"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data.notice.noticeId").value("N-M08"))
            .andExpect(jsonPath("$.data.notice.region.first.district").value("제주시"))
            .andExpect(jsonPath("$.data.notice.noticeDate").value("2026-10-02"))
            .andExpect(jsonPath("$.data.statusFlow").value("STANDARD"))
            .andExpect(jsonPath("$.data.tracks[0].applicantType").value("YOUTH"))
            .andExpect(jsonPath("$.data.fields.applicantType.inputMode").value("PREFILLED"))
            .andExpect(jsonPath("$.data.fields.applicantType.suggested").value("YOUTH"))
            .andExpect(jsonPath("$.data.fields.applicantType.suggestedBasis").value("MY_TRACK"))
            .andExpect(jsonPath("$.data.fields.supplyClass.inputMode").value("HIDDEN"))
            .andExpect(jsonPath("$.data.fields.priorityCategory.inputMode").value("SELECT"))
            .andExpect(jsonPath("$.data.priorityCategoryOptions[0].optionId")
                .value("AT-M08-youth-general:R-M08-05"))
            .andExpect(jsonPath("$.data.priorityCategoryOptions[0].rank").value(1))
            .andExpect(jsonPath("$.data.priorityCategoryOptions[0].conditionId").value("R-M08-05"))
            .andExpect(jsonPath("$.data.priorityCategoryOptions[0].itemCode").value("WELFARE_BASIC"))
            .andExpect(jsonPath("$.data.priorityCategoryOptions[0].sourceLabel").value("수급자 가구"));
    }

    @Test
    void unknownNoticeIsNotFoundWithCode() throws Exception {
        when(service.getHousingApplicationForm(MEMBER_ID, "N-NONE"))
            .thenThrow(new NoticeDetailNotFoundException("N-NONE"));

        mockMvc.perform(get(URL, "N-NONE"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.success").value(false))
            .andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
    }

    @Test
    void malformedNoticeIdIsBadRequest() throws Exception {
        mockMvc.perform(get(URL, "bad id!"))
            .andExpect(status().isBadRequest());
    }
}
