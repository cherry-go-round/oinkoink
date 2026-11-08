package com.oinkoink.domain.notice.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.application.NoticeComplexQueryRepository;
import com.oinkoink.domain.notice.application.NoticeComplexQueryRepository.Coordinates;
import com.oinkoink.domain.notice.application.NoticeComplexQueryRepository.NoticeComplex;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * {@code notice_complex}(-505) 읽기: 기관 목록 순서, 주소 대체, 주변 시설 JSON 옮기기.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class JdbcNoticeComplexQueryRepositoryTest {

    @Autowired
    private NoticeComplexQueryRepository complexQuery;

    @Autowired
    private JdbcClient jdbcClient;

    private long versionId;

    @BeforeEach
    void insertComplexes() {
        versionId = jdbcClient.sql("""
                select nv.notice_version_id
                from housing.notice_version nv
                join housing.notice n on n.notice_id = nv.notice_id
                where n.service_notice_id = 'N-M08'
                """)
            .query(Long.class)
            .single();
        jdbcClient.sql("""
                insert into housing.notice_complex (notice_version_id, complex_order, name, source_address,
                    source_detail_address, road_address, latitude, longitude, household_count, move_in_month,
                    locate_status, nearby_json)
                values
                    (:versionId, 1, '부산모라', '부산광역시 사상구 모라동', '656-6', null, null, null, null, null,
                     'NOT_FOUND', '{}'),
                    (:versionId, 0, '인천논현3단지', '인천광역시 남동구 논현로 45(논현동)', '', '인천광역시 남동구 논현로 45',
                     37.4, 126.72, 1094, '2006.04', 'LOCATED',
                     '{"radius_m":1000,"categories":[{"code":"SW8","label":"지하철역","count":3,
                       "places":[{"name":"논현역","distance_m":246,"latitude":37.40,"longitude":126.72}]},
                       {"code":"BUS","label":"버스 정류장","radius_m":500,"count":7,
                       "places":[{"name":"인천논현역앞","distance_m":31,"latitude":37.40,"longitude":126.72}]}],
                       "bus_checked":true}')
                """)
            .param("versionId", versionId)
            .update();
    }

    @Test
    void readsInSourceOrderWithNearby() {
        List<NoticeComplex> complexes = complexQuery.findComplexes(versionId);

        assertThat(complexes).extracting(NoticeComplex::name).containsExactly("인천논현3단지", "부산모라");
        NoticeComplex located = complexes.get(0);
        assertThat(located.address()).isEqualTo("인천광역시 남동구 논현로 45");
        assertThat(located.coordinates()).isEqualTo(new Coordinates(37.4, 126.72));
        assertThat(located.householdCount()).isEqualTo(1094);
        assertThat(located.nearby()).isNotNull();
        assertThat(located.nearby().radiusM()).isEqualTo(1000);
        assertThat(located.nearby().categories().get(0).count()).isEqualTo(3);
        assertThat(located.nearby().categories().get(0).places().get(0).distanceM()).isEqualTo(246);
        assertThat(located.nearby().categories().get(0).radiusM()).isNull();
        assertThat(located.nearby().categories().get(1).code()).isEqualTo("BUS");
        assertThat(located.nearby().categories().get(1).radiusM()).isEqualTo(500);
    }

    @Test
    void unlocatedComplexFallsBackToSourceAddress() {
        NoticeComplex missing = complexQuery.findComplexes(versionId).get(1);

        assertThat(missing.address()).isEqualTo("부산광역시 사상구 모라동 656-6");
        assertThat(missing.coordinates()).isNull();
        assertThat(missing.nearby()).isNull();
    }

    @Test
    void versionWithoutComplexesIsEmpty() {
        assertThat(complexQuery.findComplexes(-1L)).isEmpty();
    }
}
