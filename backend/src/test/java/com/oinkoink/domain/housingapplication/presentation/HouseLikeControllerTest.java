package com.oinkoink.domain.housingapplication.presentation;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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

import com.oinkoink.domain.housingapplication.application.HouseLikeService;
import com.oinkoink.domain.housingapplication.application.dto.response.HouseLikeCountResponse;
import com.oinkoink.domain.housingapplication.application.dto.response.HouseLikesResponse;
import com.oinkoink.domain.housingapplication.application.dto.response.HouseLikesResponse.Like;
import com.oinkoink.domain.housingapplication.application.dto.response.HouseLikesResponse.Range;
import com.oinkoink.domain.housingapplication.application.dto.response.HouseLikesResponse.RentRange;
import com.oinkoink.domain.housingapplication.application.exception.HouseNotFoundException;
import com.oinkoink.domain.housingapplication.domain.CurrentHouses.House;
import com.oinkoink.domain.notice.application.exception.NoticeDetailNotFoundException;

/** 공고별 찜 F1~F3의 HTTP 계약(-534). */
@WebMvcTest(HouseLikeController.class)
@AutoConfigureMockMvc(addFilters = false)
class HouseLikeControllerTest {
    private static final String TRACK = "AT-SH428-1-youth-general";
    private static final String HOUSE_URL = "/api/me/notices/N-SH428/house-likes/RU-c8036b71-B08-2-12/29";
    private static final House HOUSE = new House("RU-c8036b71-B08-2-12", "29");

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private HouseLikeService service;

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
    void listsLikesWithChosenRentOrRange() throws Exception {
        Like chosen = new Like("RU-c8036b71-B08-2-12", "29", "방화스카이포레", "서울특별시 강서구", 29.09,
            new HouseLikesResponse.Rent(72_720_000L, 266_000L), null, false, false,
            OffsetDateTime.parse("2026-11-10T10:00:00+09:00"));
        Like conditional = new Like("RU-c8036b71-B08-5-09", "39", "은뜨락 (서울리츠1호)", "서울특별시 은평구", 39.49, null,
            new RentRange(new Range(91_800_000L, 97_200_000L), new Range(367_000L, 389_000L)), true, true,
            OffsetDateTime.parse("2026-11-10T10:01:00+09:00"));
        when(service.findLikes(7, "N-SH428", TRACK))
            .thenReturn(new HouseLikesResponse("N-SH428", TRACK, 2, List.of(chosen, conditional)));

        mvc.perform(get("/api/me/notices/N-SH428/house-likes").param("trackId", TRACK))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.likeCount").value(2))
            .andExpect(jsonPath("$.data.likes[0].rent.monthlyRent").value(266_000))
            .andExpect(jsonPath("$.data.likes[0].rentRange").isEmpty())
            .andExpect(jsonPath("$.data.likes[1].rent").isEmpty())
            .andExpect(jsonPath("$.data.likes[1].rentRange.deposit.min").value(91_800_000))
            .andExpect(jsonPath("$.data.likes[1].rentConditional").value(true))
            .andExpect(jsonPath("$.data.likes[1].saved").value(true))
            .andExpect(jsonPath("$.data.likes[1].likedAt").value("2026-11-10T10:01:00+09:00"));
    }

    @Test
    void likeAndUnlikeAnswerTheCountForTheAuthenticatedMember() throws Exception {
        when(service.likeHouse(7, "N-SH428", HOUSE, TRACK))
            .thenReturn(new HouseLikeCountResponse("N-SH428", TRACK, 3));
        when(service.unlikeHouse(7, "N-SH428", HOUSE, null))
            .thenReturn(new HouseLikeCountResponse("N-SH428", null, 2));

        mvc.perform(put(HOUSE_URL).param("trackId", TRACK))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.likeCount").value(3))
            .andExpect(jsonPath("$.data.trackId").value(TRACK));
        mvc.perform(delete(HOUSE_URL))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.likeCount").value(2))
            .andExpect(jsonPath("$.data.trackId").isEmpty());
    }

    @Test
    void unknownNoticeAndHouseAreNotFound() throws Exception {
        when(service.findLikes(anyLong(), anyString(), any())).thenThrow(new NoticeDetailNotFoundException("N-NONE"));
        when(service.likeHouse(anyLong(), anyString(), any(), any()))
            .thenThrow(new HouseNotFoundException("N-SH428"));

        mvc.perform(get("/api/me/notices/N-NONE/house-likes"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
        mvc.perform(put(HOUSE_URL))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("HOUSE_NOT_FOUND"));
    }
}
