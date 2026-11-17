package com.oinkoink.domain.notice.detail.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.ComplexImage;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.Coordinates;
import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository.NoticeComplex;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RecruitUnit;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.NoticeFloorPlan;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * {@code notice_complex}(-505) 읽기: 기관 목록 순서, 주소 대체, 주변 시설 JSON 옮기기. 받은 이미지 문서(-608).
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class JdbcNoticeComplexQueryRepositoryTest {

    @Autowired
    private NoticeComplexQueryRepository complexQuery;

    @Autowired
    private NoticeQueryRepository noticeQuery;

    @Autowired
    private NoticeEvidenceQueryRepository evidenceQuery;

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
        assertThat(complexes).extracting(NoticeComplex::complexIndex).containsExactly(0, 1);
        NoticeComplex located = complexes.getFirst();
        assertThat(located.address()).isEqualTo("인천광역시 남동구 논현로 45");
        assertThat(located.coordinates()).isEqualTo(new Coordinates(37.4, 126.72));
        assertThat(located.householdCount()).isEqualTo(1094);
        assertThat(located.nearby()).isNotNull();
        assertThat(located.nearby().radiusM()).isEqualTo(1000);
        assertThat(located.nearby().categories().getFirst().count()).isEqualTo(3);
        assertThat(located.nearby().categories().get(0).places().getFirst().distanceM()).isEqualTo(246);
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

    @Test
    void complexImagesAreReceivedLabeledImageFilesInStorageOrder() {
        jdbcClient.sql("""
                insert into housing.notice_document (notice_version_id, document_kind, file_format, source_url,
                    s3_key, processing_status, source_document_id, payload_json)
                values
                    (:versionId, 'OTHER', 'OTHER', 'https://apply.lh.or.kr/a', 'raw/a.jpg', 'COLLECTED', 'DOC-plan',
                     '{"source_category_label":"단지배치도"}'),
                    (:versionId, 'OTHER', 'OTHER', 'https://apply.lh.or.kr/b', 'raw/b.jpg', 'COLLECTED', 'DOC-bird',
                     '{"source_category_label":"단지조감도"}'),
                    (:versionId, 'OTHER', 'OTHER', 'https://apply.lh.or.kr/c', null, 'COLLECTED', 'DOC-missing',
                     '{"source_category_label":"전경사진"}'),
                    (:versionId, 'OTHER', 'PDF', 'https://apply.lh.or.kr/e', 'raw/e.pdf', 'COLLECTED', 'DOC-catalog',
                     '{"source_category_label":"카탈로그"}'),
                    (:versionId, 'OTHER', 'OTHER', 'https://apply.lh.or.kr/f', 'raw/f.jpg', 'COLLECTED', 'DOC-nolabel',
                     '{}'),
                    (:versionId, 'OTHER', 'OTHER', 'https://apply.lh.or.kr/d', 'raw/d.jpg', 'COLLECTED', 'DOC-view',
                     '{"source_category_label":"전경사진"}')
                """)
            .param("versionId", versionId)
            .update();

        List<ComplexImage> images = complexQuery.findComplexImages(versionId);

        assertThat(images).extracting(ComplexImage::fileId)
            .as("받지 않은 파일·이미지가 아닌 파일·분류 이름 없는 행은 뺀다. 고르기는 ComplexPhotoRule")
            .containsExactly("DOC-plan", "DOC-bird", "DOC-view");
        assertThat(images.getLast()).isEqualTo(new ComplexImage("DOC-view", "전경사진", "raw/d.jpg", null));
        assertThat(complexQuery.findComplexImages(-1L)).isEmpty();
    }

    @Test
    void recruitUnitCarriesLinkedComplexIndex() {
        // -784 AI가 적재 때 이은 연결. 제주시 모집단위(900001) → 부산모라(순번 1)
        jdbcClient.sql("""
                insert into housing.recruitment_unit_complex_link (recruit_unit_id, notice_complex_id, match_method,
                    complex_name)
                select 900001, c.notice_complex_id, 'NAME_CORE', c.name
                from housing.notice_complex c
                where c.notice_version_id = :versionId and c.complex_order = 1
                """)
            .param("versionId", versionId)
            .update();

        List<RecruitUnit> units = noticeQuery.findRecruitUnits(versionId, 0);

        assertThat(units).extracting(RecruitUnit::complexIndex).containsExactly(1);
    }

    @Test
    void recruitUnitWithoutLinkHasNoComplexIndex() {
        assertThat(noticeQuery.findRecruitUnits(versionId, 0)).extracting(RecruitUnit::complexIndex)
            .containsOnlyNulls();
    }

    @Test
    void imagesAndFloorPlansCarryComplexNameAndExactNameIndex() {
        jdbcClient.sql("""
                insert into housing.notice_document (notice_version_id, document_kind, file_format, source_url,
                    s3_key, processing_status, source_document_id, payload_json)
                values
                    (:versionId, 'OTHER', 'OTHER', 'https://apply.lh.or.kr/v', 'raw/v.jpg', 'COLLECTED', 'DOC-view',
                     '{"source_category_label":"전경사진","complex_name":"부산모라"}'),
                    (:versionId, 'OTHER', 'OTHER', 'https://apply.lh.or.kr/p', 'raw/p.jpg', 'COLLECTED', 'DOC-plan-1',
                     '{"source_category_label":"평면도","complex_name":"부산모라","house_type":"26A"}'),
                    (:versionId, 'OTHER', 'OTHER', 'https://apply.lh.or.kr/q', 'raw/q.jpg', 'COLLECTED', 'DOC-plan-2',
                     '{"source_category_label":"평면도","complex_name":"부산 모라","house_type":"36A"}')
                """)
            .param("versionId", versionId)
            .update();

        assertThat(complexQuery.findComplexImages(versionId)).extracting(ComplexImage::complexName)
            .contains("부산모라");
        // 단지명이 글자까지 같을 때만 순번을 준다(띄어쓰기가 다르면 null, -785)
        assertThat(evidenceQuery.findFloorPlans(versionId))
            .extracting(NoticeFloorPlan::fileId, NoticeFloorPlan::complexIndex)
            .containsExactlyInAnyOrder(
                tuple("DOC-plan-1", 1),
                tuple("DOC-plan-2", null));
    }
}
