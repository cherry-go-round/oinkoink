package com.oinkoink.domain.housingapplication.wishlist.presentation;

import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.OffsetDateTime;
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

import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.HouseNotFoundException;
import com.oinkoink.domain.housingapplication.wishlist.application.SavedHouseService;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.NextSchedule;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.SavedHouseResponse;
import com.oinkoink.domain.housingapplication.wishlist.application.dto.response.SavedHousesResponse;
import com.oinkoink.domain.housingapplication.wishlist.domain.CurrentHouses.House;
import com.oinkoink.domain.housingapplication.wishlist.domain.HouseNotLikedException;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;

/** 저장한 주택 F4~F6의 HTTP 계약(-535). */
@WebMvcTest(SavedHouseController.class)
@AutoConfigureMockMvc(addFilters = false)
class SavedHouseControllerTest {
    private static final String SAVE_URL = "/api/me/notices/N-SH428/saved-house/RU-c8036b71-B08-2-12/29";
    private static final House HOUSE = new House("RU-c8036b71-B08-2-12", "29");

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private SavedHouseService service;

    @BeforeEach
    void authenticate() {
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(7L, null, List.of()));
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void savePassesHouseFromPathAndAnswersSavedHouse() throws Exception {
        when(service.saveHouse(7, "N-SH428", HOUSE))
            .thenReturn(new SavedHouseResponse("N-SH428", HOUSE.recruitUnitId(), HOUSE.houseType()));

        mvc.perform(put(SAVE_URL))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.noticeId").value("N-SH428"))
            .andExpect(jsonPath("$.data.recruitUnitId").value("RU-c8036b71-B08-2-12"))
            .andExpect(jsonPath("$.data.houseType").value("29"));
    }

    @Test
    void saveErrorsAreNoticeOrHouseNotFoundAndHouseNotLiked() throws Exception {
        when(service.saveHouse(anyLong(), eq("N-NONE"), eq(HOUSE)))
            .thenThrow(new NoticeDetailNotFoundException("N-NONE"));
        when(service.saveHouse(anyLong(), eq("N-SH428"), eq(new House("RU-NONE", "29"))))
            .thenThrow(new HouseNotFoundException("N-SH428"));
        when(service.saveHouse(anyLong(), eq("N-SH428"), eq(HOUSE))).thenThrow(new HouseNotLikedException());

        mvc.perform(put("/api/me/notices/N-NONE/saved-house/RU-c8036b71-B08-2-12/29"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
        mvc.perform(put("/api/me/notices/N-SH428/saved-house/RU-NONE/29"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("HOUSE_NOT_FOUND"));
        mvc.perform(put(SAVE_URL))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.success").value(false))
            .andExpect(jsonPath("$.error.code").value("HOUSE_NOT_LIKED"))
            .andExpect(jsonPath("$.error.message").value("찜한 주택만 저장할 수 있습니다."));
    }

    @Test
    void clearAnswersEmptySuccessOrNoticeNotFound() throws Exception {
        mvc.perform(delete("/api/me/notices/N-SH428/saved-house"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data").doesNotExist());
        verify(service).clearSavedHouse(7, "N-SH428");

        doThrow(new NoticeDetailNotFoundException("N-NONE")).when(service).clearSavedHouse(anyLong(), anyString());
        mvc.perform(delete("/api/me/notices/N-NONE/saved-house"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
    }

    @Test
    void listKeepsNullScheduleAndKstTimes() throws Exception {
        OffsetDateTime asOf = OffsetDateTime.parse("2026-09-01T09:00:00+09:00");
        var open = new SavedHousesResponse.Item("N-SH428", "SH", "2026년 2차 행복주택 입주자 모집공고", false,
            "RU-c8036b71-B08-2-12", "29", OffsetDateTime.parse("2026-08-31T21:10:00+09:00"),
            new NextSchedule("APPLY", "END", "신청 접수 인터넷", "FIXED", LocalDate.of(2026, 9, 11), null));
        var closed = new SavedHousesResponse.Item("N-M08", null, "제주 청년 매입임대", true, "RU-M08-01", "26",
            OffsetDateTime.parse("2026-08-30T10:00:00+09:00"), null);
        when(service.findSavedHouses(7)).thenReturn(new SavedHousesResponse(asOf, List.of(open, closed)));

        mvc.perform(get("/api/me/saved-houses"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.asOf").value("2026-09-01T09:00:00+09:00"))
            .andExpect(jsonPath("$.data.items[0].savedAt").value("2026-08-31T21:10:00+09:00"))
            .andExpect(jsonPath("$.data.items[0].nextSchedule.event").value("APPLY"))
            .andExpect(jsonPath("$.data.items[0].nextSchedule.date").value("2026-09-11"))
            .andExpect(jsonPath("$.data.items[1].agency").isEmpty())
            .andExpect(jsonPath("$.data.items[1].corrected").value(true))
            .andExpect(jsonPath("$.data.items[1].nextSchedule").isEmpty());
    }
}
