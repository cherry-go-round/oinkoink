package com.oinkoink.domain.notice.detail.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Coordinates;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Nearby;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NearbyCategory;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NearbyPlace;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NoticeComplex;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse.Complex;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;

/**
 * A28(-505): 현재 공고 버전의 단지를 순서대로 옮기고, 좌표·주변 시설이 없는 단지도 그대로 내린다.
 */
class NoticeComplexServiceTest {

    private static final long VERSION_ID = 31L;

    private final NoticeQueryRepository noticeQuery = mock(NoticeQueryRepository.class);
    private final NoticeComplexQueryRepository complexQuery = mock(NoticeComplexQueryRepository.class);
    private final NoticeComplexService service = new NoticeComplexService(noticeQuery, complexQuery);

    @Test
    void mapsCoordinatesAndNearbyOfCurrentVersion() {
        when(noticeQuery.findCurrentVersion("N-LH-1")).thenReturn(Optional.of(version()));
        NearbyPlace station = new NearbyPlace("논현역", 246, 37.40, 126.72);
        Nearby nearby = new Nearby(1000, List.of(new NearbyCategory("SW8", "지하철역", null, 1, List.of(station))));
        when(complexQuery.findComplexes(VERSION_ID)).thenReturn(List.of(
            new NoticeComplex("인천논현3단지", "인천광역시 남동구 논현로 45", new Coordinates(37.4, 126.72), 1094,
                "2006.04", nearby),
            new NoticeComplex("찾지 못한 단지", "부산광역시 사상구 모라동 656-6", null, null, null, null)));

        NoticeComplexesResponse response = service.getComplexes("N-LH-1");

        assertThat(response.noticeId()).isEqualTo("N-LH-1");
        Complex located = response.complexes().get(0);
        assertThat(located.latitude()).isEqualTo(37.4);
        assertThat(located.nearby()).isNotNull();
        assertThat(located.nearby().categories().get(0).places().get(0).distanceM()).isEqualTo(246);
        Complex missing = response.complexes().get(1);
        assertThat(missing.latitude()).isNull();
        assertThat(missing.longitude()).isNull();
        assertThat(missing.nearby()).isNull();
        assertThat(missing.address()).isEqualTo("부산광역시 사상구 모라동 656-6");
    }

    @Test
    void noticeWithoutComplexesIsEmpty() {
        when(noticeQuery.findCurrentVersion("N-LH-2")).thenReturn(Optional.of(version()));
        when(complexQuery.findComplexes(VERSION_ID)).thenReturn(List.of());

        assertThat(service.getComplexes("N-LH-2").complexes()).isEmpty();
    }

    @Test
    void unknownNoticeIsNotFound() {
        when(noticeQuery.findCurrentVersion("N-NONE")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getComplexes("N-NONE"))
            .isInstanceOf(NoticeDetailNotFoundException.class);
    }

    private static NoticeVersion version() {
        return new NoticeVersion(
            1L,
            "N-LH-1",
            "https://apply.lh.or.kr/",
            VERSION_ID,
            "NV-LH-1-1",
            1,
            null,
            0,
            "COMPLETE",
            "ACTIVE",
            "COMPLETE",
            "COMPLEX");
    }
}
