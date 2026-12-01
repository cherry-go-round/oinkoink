package com.oinkoink.domain.notice.search.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.TransactionAwareDataSourceProxy;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.exception.InvalidNoticeFilterException;
import com.oinkoink.domain.notice.search.application.NoticeCandidate;
import com.oinkoink.domain.notice.search.application.NoticeListService;
import com.oinkoink.domain.notice.search.application.dto.request.NoticeSearchServiceRequest;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.Region;
import com.oinkoink.domain.notice.search.domain.RegionSelection;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class JdbcNoticeListQueryRepositoryTest {

    @Autowired
    private Clock clock;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private JdbcNoticeListQueryRepository reader;

    @Autowired
    private NoticeListService service;

    @Autowired
    private DataSource dataSource;

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtProvider jwtProvider;

    @Test
    void homeApplicationCardsRespectOwnershipCompletionAndOrder() throws Exception {
        long owner = jdbc.sql("""
            insert into housing.member(kakao_subject,sensitive_consent_version,sensitive_consented_at)
            values ('home-card-owner','v1',now()) returning member_id
            """).query(Long.class).single();
        long other = jdbc.sql("""
            insert into housing.member(kakao_subject,sensitive_consent_version,sensitive_consented_at)
            values ('home-card-other','v1',now()) returning member_id
            """).query(Long.class).single();
        jdbc.sql("""
            insert into housing.housing_application_record
                (member_id,registration_kind,manual_notice_name,current_status,is_completed,created_at)
            values (:owner,'MANUAL','이전 신청','UNKNOWN',false,'2026-01-01T00:00:00Z'),
                   (:owner,'MANUAL','계약 신청','CONTRACTED',false,'2026-01-02T00:00:00Z'),
                   (:owner,'MANUAL','종료 신청','CONTRACTED',true,'2026-01-03T00:00:00Z'),
                   (:other,'MANUAL','다른 회원','SUBMITTED',false,'2026-01-04T00:00:00Z')
            """).param("owner", owner).param("other", other).update();
        mvc.perform(get("/api/me/home/applications")
                .header("Authorization", "Bearer " + jwtProvider.issueAccessToken(owner)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items.length()").value(2))
            .andExpect(jsonPath("$.data.items[0].noticeTitle").value("계약 신청"))
            .andExpect(jsonPath("$.data.items[0].status").value("CONTRACTED"))
            .andExpect(jsonPath("$.data.items[1].noticeTitle").value("이전 신청"))
            .andExpect(jsonPath("$.data.items[1].statusFlow").doesNotExist())
            .andExpect(jsonPath("$.data.items[1].nextSchedule").doesNotExist());
        mvc.perform(get("/api/me/home/applications")).andExpect(status().isUnauthorized());
    }

    @Test
    void feRegionNamesResolveWithoutBroadeningLegacyProvinceBoundaries() {
        assertThat(reader.findRegionCodes(List.of("서울", "경기 구리시")))
            .containsExactly("11000", "41310");
        assertThat(reader.findRegionCodes(List.of("광주")))
            .containsExactlyInAnyOrder("12210", "12240", "12270", "12300", "12330");
        assertThat(reader.findRegionCodes(List.of("전남"))).doesNotContain("12000", "12210");
        assertThatThrownBy(() -> reader.findRegionCodes(List.of("알 수 없는 지역")))
            .isInstanceOf(InvalidNoticeFilterException.class);
    }

    @Test
    void actualJwtAndFeQueryReturnContractAndMatchingCount() throws Exception {
        long version = createNotice("{\"recruit_group\":[{\"total_units\":12}]}");
        addUnit(version, "seoul", "{\"sido\":\"서울\",\"sigungu\":\"강남구\"}");
        link(version);
        jdbc.sql("""
                insert into housing.notice_schedule(notice_version_id,rule_revision,natural_key,event,
                    date_status,date_value,end_date_value,payload_json,source_schedule_item_id)
                values (:id,0,'apply','APPLY','FIXED',:start,:end,'{}','S-contract')
                """).param("id", version).param("start", LocalDate.now(clock).minusDays(1))
            .param("end", LocalDate.now(clock).plusDays(7)).update();
        activate(version);
        String token = "Bearer " + jwtProvider.issueAccessToken(987654L);
        mvc.perform(get("/api/notices").header("Authorization", token).header("X-User-Id", "minsu")
                .param("receiptStatus", "OPEN").param("region", "서울 강남구").param("size", "20"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.asOf").isString())
            .andExpect(jsonPath("$.data.totalCount").value(1))
            .andExpect(jsonPath("$.data.items[0].receipt.status").value("OPEN"))
            .andExpect(jsonPath("$.data.items[0].receipt.start.time").isEmpty())
            .andExpect(jsonPath("$.data.items[0].receipt.end.date").value(LocalDate.now(clock).plusDays(7).toString()))
            .andExpect(jsonPath("$.data.items[0].receipt.end.time").isEmpty())
            .andExpect(jsonPath("$.data.items[0].region.first.district").value("강남구"))
            .andExpect(jsonPath("$.data.items[0].totalUnits").value(12))
            .andExpect(jsonPath("$.data.items[0].applicantTypes").isArray())
            .andExpect(jsonPath("$.data.items[0].assessment.assessmentState").value("NOT_EVALUATED"));
        mvc.perform(get("/api/notices/count").header("Authorization", token)
                .param("receiptStatus", "OPEN").param("region", "서울 강남구"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalCount").value(1));
        mvc.perform(get("/api/me/home/notice-counts").header("Authorization", token)
                .param("region", "11680", "11000", "11680"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true))
            .andExpect(jsonPath("$.data.openCount").value(1))
            .andExpect(jsonPath("$.data.upcomingCount").value(0))
            .andExpect(jsonPath("$.data.closedCount").value(0));
        mvc.perform(get("/api/me/home/notice-counts").header("Authorization", token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.openCount").value(1))
            .andExpect(jsonPath("$.data.closedCount").value(0));
        for (String invalid : List.of("서울", "99999", "ALL", "", "1168000000")) {
            mvc.perform(get("/api/me/home/notice-counts").header("Authorization", token)
                    .param("region", invalid))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_NOTICE_FILTER"));
        }
        mvc.perform(get("/api/me/home/notice-counts")).andExpect(status().isUnauthorized());
        // 지운 A12 경로(-480)는 공고 요약 A14의 noticeId로 읽혀 없는 공고가 된다. 예전 앱이 불러도 성공 응답은 없다
        mvc.perform(get("/api/notices/filter-options").header("Authorization", token))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
        mvc.perform(get("/api/notices").param("receiptStatus", "OPEN").param("region", "서울 강남구"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].bookmarked").value(false));
        mvc.perform(get("/api/notices/count")).andExpect(status().isUnauthorized());
    }

    @ParameterizedTest
    @CsvSource({"30,1,false", "31,0,false", "30,1,true", "31,0,true"})
    void homeClosedCountMatchesListAtVisibilityBoundary(int daysAfterEnd, int expected, boolean canceled)
        throws Exception {
        long version = createNotice();
        addUnit(version, "seoul", "{\"sido\":\"서울\",\"sigungu\":\"강남구\"}");
        link(version);
        LocalDate boundary = LocalDate.now(clock).minusDays(daysAfterEnd);
        if (canceled) {
            jdbc.sql("update housing.notice_version set post_status='CANCELLED', notice_date=:date "
                + "where notice_version_id=:id").param("date", boundary).param("id", version).update();
        } else {
            jdbc.sql("""
                    insert into housing.notice_schedule(notice_version_id,rule_revision,natural_key,event,
                        date_status,date_value,end_date_value,end_time_value,payload_json,source_schedule_item_id)
                    values (:id,0,'apply','APPLY','FIXED',:start,:end,time '18:00','{}','S-closed')
                    """).param("id", version).param("start", LocalDate.now(clock).minusDays(40))
                .param("end", boundary).update();
        }
        activate(version);
        String token = "Bearer " + jwtProvider.issueAccessToken(987654L);
        for (String region : List.of("11680", "11000")) {
            mvc.perform(get("/api/me/home/notice-counts").header("Authorization", token).param("region", region))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.closedCount").value(expected))
                .andExpect(jsonPath("$.data.openCount").value(0))
                .andExpect(jsonPath("$.data.upcomingCount").value(0));
            mvc.perform(get("/api/notices").header("Authorization", token)
                    .param("receiptStatus", "CLOSED").param("region", region))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalCount").value(expected));
        }
    }

    @Test
    void hiddenNoticeDisappearsFromHomeCountsAndList() throws Exception {
        long version = createNotice();
        activate(version);
        String token = "Bearer " + jwtProvider.issueAccessToken(987654L);
        mvc.perform(get("/api/me/home/notice-counts").header("Authorization", token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.upcomingCount").value(1));

        jdbc.sql("update housing.notice set hidden_at=now() where service_notice_id='N-list'").update();

        mvc.perform(get("/api/me/home/notice-counts").header("Authorization", token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.upcomingCount").value(0));
        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).isEmpty();
    }

    @Test
    void officialDictionaryResolvesAddressesAndKeepsUnknownSeparate() {
        assertThat(reader.findRegions()).hasSize(284);
        assertThat(resolve("서울특별시 강남구 역삼동 1")).isEqualTo("11680");
        assertThat(resolve("경기 수원시 장안구 조원동 1")).isEqualTo("41111");
        assertThat(resolve("제주특별자치도 제주시 연동 1")).isEqualTo("50110");
        assertThat(resolve("강남구 역삼동 1")).isNull();
        assertThat(resolve("주소 미확인")).isNull();
    }

    @ParameterizedTest
    @CsvSource({
        "전남광주통합특별시 목포시 용당동 1, 12110",
        "전라남도 목포시 용당동 1, 12110",
        "전남 목포시 용당동 1, 12110",
        "전라남도 여수시 학동 1, 12130",
        "전남 여수시 학동 1, 12130",
        "전남광주통합특별시 동구 지산동 1, 12210",
        "광주광역시 동구 지산동 1, 12210",
        "광주 동구 지산동 1, 12210",
        "광주광역시 서구 치평동 1, 12240",
        "광주 서구 치평동 1, 12240",
        "광주광역시 남구 봉선동 1, 12270",
        "광주 남구 봉선동 1, 12270",
        "광주광역시 북구 용봉동 1, 12300",
        "광주 북구 용봉동 1, 12300",
        "광주광역시 광산구 월곡동 1, 12330",
        "광주 광산구 월곡동 1, 12330",
        "경기도 광주시 경안동 1, 41610",
        "경기 광주시 경안동 1, 41610"
    })
    void currentAndLegacyAddressesResolveToCurrentDistrict(String address, String expectedCode) {
        assertThat(resolve(address)).isEqualTo(expectedCode);
    }

    @Test
    void legacyProvinceNamesAloneDoNotExpandToEntireMergedProvince() {
        for (String name : List.of("전라남도", "전남", "광주광역시", "광주")) {
            assertThat(resolve(name)).as(name).isNull();
        }
        assertThat(resolve("전남광주통합특별시")).isEqualTo("12000");
    }

    @Test
    void legacyDistrictsLinkToCurrentCodesAndMatchMergedProvinceFilter() {
        long version = createNotice();
        addUnit(version, "mokpo", "{\"sido\":\"전남\",\"sigungu\":\"목포시\"}");
        addUnit(version, "dong", "{\"sido\":\"광주광역시\",\"sigungu\":\"동구\"}");
        link(version);
        activate(version);

        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).singleElement().satisfies(notice -> {
            List<String> regionCodes = notice.regionCoverage().regions().stream().map(Region::code).toList();
            assertThat(regionCodes).containsExactlyInAnyOrder("12110", "12210");
            assertThat(notice.regionCoverage().regions()).allSatisfy(region ->
                assertThat(region.province()).isEqualTo("전남광주통합특별시"));
            assertThat(RegionSelection.matchesAny(List.of("12000"), regionCodes,
                notice.regionCoverage().nationwide())).isTrue();
            assertThat(notice.regionCoverage().unknownRegion()).isFalse();
        });
        assertThat(service.findNoticeVersionIdsByRegions(List.of(new RegionSelection("12000", null))))
            .containsExactly("NV-list-1");
        assertThat(service.findNoticeVersionIdsByRegions(List.of(new RegionSelection("11000", null))))
            .isEmpty();
    }

    @Test
    void aggregateReadsOneCurrentCardWithManyRegionsSchedulesAndUnknownUnits() {
        long version = createNotice();
        addUnit(version, "A", "{\"sido\":\"서울\",\"sigungu\":\"강남구\"}");
        addUnit(version, "B", "{\"sido\":\"경기\",\"sigungu\":\"구리시\"}");
        addUnit(version, "C", "{}");
        link(version);
        jdbc.sql("""
                insert into housing.notice_schedule (notice_version_id,rule_revision,natural_key,event,
                    date_status,date_value,time_value,end_date_value,end_time_value,payload_json,
                    source_schedule_item_id)
                values (:id,0,'apply','APPLY','FIXED','2026-11-01','09:00','2026-11-10','18:00',
                    '{"source_label":"1순위 청약접수"}','S-list')
                """).param("id", version).update();
        activate(version);
        List<NoticeCandidate> result = reader.findNotices(NoticeSearchServiceRequest.empty());
        assertThat(result).singleElement().satisfies(notice -> {
            assertThat(notice.regionCoverage().regions()).hasSize(2);
            assertThat(notice.regionCoverage().unknownRegion()).isTrue();
            assertThat(notice.regionCoverage().nationwide()).isFalse();
            assertThat(notice.recruitment().periods()).singleElement()
                .satisfies(period -> assertThat(period.label()).isEqualTo("1순위"));
        });
    }

    @Test
    void originalAndCorrectedTitlesFindSameCurrentCard() {
        long version = createNotice();
        jdbc.sql("""
                insert into housing.notice_version (notice_id,version_no,previous_version_id,source_notice_id,
                    notice_date_certainty,schema_version,source_notice_version_id,collect_status,post_status,
                    payload_json)
                select notice_id,2,notice_version_id,'source-list','CONFIRMED','1.5','NV-list-2','COMPLETE','ACTIVE',
                    '{"title":"[정정공고] 수정된 이름"}' from housing.notice_version where notice_version_id=:id
                """).param("id", version).update();
        jdbc.sql("""
                update housing.notice set current_notice_version_id=(select notice_version_id
                    from housing.notice_version where source_notice_version_id='NV-list-2')
                where service_notice_id='N-list'
                """).update();
        for (String keyword : List.of("원래 이름", "수정된 이름")) {
            assertThat(reader.findNotices(search(keyword))).singleElement().satisfies(notice -> {
                assertThat(notice.versionId()).isEqualTo("NV-list-2");
                assertThat(notice.publication().corrected()).isTrue();
            });
        }
    }

    @Test
    void firstVersionMarkedAsRevisionIsCorrected() {
        long version = createNotice();
        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).singleElement()
            .satisfies(notice -> assertThat(notice.publication().corrected()).isFalse());

        // 원공고를 못 찾은 정정 글: AI가 버전 1에 정정 여부를 남긴다(S15P31A303-368)
        jdbc.sql("""
                update housing.notice_version set payload_json = payload_json || '{"is_revision":true}'
                where notice_version_id=:id
                """).param("id", version).update();
        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).singleElement()
            .satisfies(notice -> assertThat(notice.publication().corrected()).isTrue());
    }

    @Test
    void regionalAndNationwideLinksAreIdempotentAndDoNotInventNationwide() {
        long version = createNotice();
        addUnit(version, "nation", "{\"sido\":\"전국\"}");
        addUnit(version, "unknown", "{}");
        link(version);
        link(version);
        activate(version);
        assertThat(jdbc.sql("select count(*) from housing.recruitment_unit_region").query(Long.class).single())
            .isEqualTo(2L);
        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).singleElement().satisfies(notice -> {
            assertThat(notice.regionCoverage().nationwide()).isTrue();
            assertThat(notice.regionCoverage().unknownRegion()).isTrue();
            assertThat(notice.regionCoverage().regions()).isEmpty();
        });
    }

    @Test
    void unknownUnitsTakeComplexDistrictWhenComplexIsSavedBeforeLinking() {
        long version = createNotice();
        addUnit(version, "31A", "{}");
        addUnit(version, "44A", "{}");
        addComplex(version, 0, "강원특별자치도 정선군 사북읍 사북6길 8");
        link(version);
        link(version);
        activate(version);

        assertOnlyRegions(version, "51770");
        assertThat(service.findNoticeVersionIdsByRegions(List.of(new RegionSelection("51000", null))))
            .containsExactly("NV-list-1");
    }

    @Test
    void complexSavedAfterLinkingReplacesUnknownUnitRegions() {
        long version = createNotice();
        addUnit(version, "인천논현2", "{}");
        link(version);
        activate(version);
        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).singleElement()
            .satisfies(notice -> assertThat(notice.regionCoverage().unknownRegion()).isTrue());

        // 배치는 차수를 저장한 뒤 단지를 따로 저장하고, 다시 구할 때 같은 행을 덮어쓴다(505)
        addComplex(version, 0, "인천광역시 남동구 은봉로166번길 27");
        jdbc.sql("update housing.notice_complex set road_address=road_address where notice_version_id=:id")
            .param("id", version).update();

        assertOnlyRegions(version, "28200");
    }

    @Test
    void complexesInSeveralDistrictsLinkEveryDistrictToEveryUnit() {
        long version = createNotice();
        addUnit(version, "안양 관양", "{}");
        addUnit(version, "수원 광교", "{}");
        link(version);
        addComplex(version, 0, "경기도 안양시 동안구 관양로 277");
        addComplex(version, 1, "경기도 수원시 영통구 창룡대로 250");
        activate(version);

        assertOnlyRegions(version, "41117", "41173");
        assertThat(jdbc.sql("select count(*) from housing.recruitment_unit_region").query(Long.class).single())
            .isEqualTo(4L);
    }

    @Test
    void unitsWithOwnRegionKeepUnknownUnits() {
        long own = createNotice();
        addUnit(own, "A", "{\"sido\":\"서울\",\"sigungu\":\"강남구\"}");
        addUnit(own, "B", "{}");
        addComplex(own, 0, "강원특별자치도 정선군 사북읍 사북6길 8");
        link(own);
        activate(own);
        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).singleElement().satisfies(notice -> {
            assertThat(notice.regionCoverage().regions()).extracting(Region::code).containsExactly("11680");
            assertThat(notice.regionCoverage().unknownRegion()).isTrue();
        });

    }

    @Test
    void unresolvableComplexAddressKeepsUnknownUnits() {
        long version = createNotice();
        addUnit(version, "C", "{}");
        addComplex(version, 0, "어딘가 알 수 없는 주소");
        link(version);
        activate(version);
        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).singleElement().satisfies(notice -> {
            assertThat(notice.regionCoverage().regions()).isEmpty();
            assertThat(notice.regionCoverage().unknownRegion()).isTrue();
        });
    }

    @Test
    void nationwideUnitKeepsUnknownUnitsWithoutComplexRegion() {
        long version = createNotice();
        addUnit(version, "nation", "{\"sido\":\"전국\"}");
        addUnit(version, "unknown", "{}");
        addComplex(version, 0, "강원특별자치도 정선군 사북읍 사북6길 8");
        link(version);
        activate(version);

        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).singleElement().satisfies(notice -> {
            assertThat(notice.regionCoverage().nationwide()).isTrue();
            assertThat(notice.regionCoverage().unknownRegion()).isTrue();
            assertThat(notice.regionCoverage().regions()).isEmpty();
        });
    }

    @ParameterizedTest
    @ValueSource(strings = {"%", "_", "' OR 1=1 --"})
    void sqlMetacharactersInKeywordAreTreatedAsLiteralInput(String keyword) {
        createNotice();
        assertThat(reader.findNotices(search(keyword))).isEmpty();
    }

    @Test
    void nationwideWithUnresolvedExclusionsIsNotUnrestrictedNationwide() {
        long version = createNotice();
        addUnit(version, "전국(서울 제외)", "{}");
        link(version);
        activate(version);
        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).singleElement().satisfies(notice -> {
            assertThat(notice.regionCoverage().nationwide()).isFalse();
            assertThat(notice.regionCoverage().unknownRegion()).isTrue();
        });
    }

    @Test
    void continuousRecruitmentInTitleIsPreservedWithoutInventingMissingDeadline() throws Exception {
        long version = createNotice();
        jdbc.sql("update housing.notice_version set payload_json='{\"title\":\"청년 전세임대 수시모집\"}' "
            + "where notice_version_id=:id").param("id", version).update();
        jdbc.sql("""
                insert into housing.notice_schedule (notice_version_id,rule_revision,natural_key,event,
                    date_status,date_value,time_value,payload_json,source_schedule_item_id)
                values (:id,0,'apply','APPLY','FIXED','2026-02-24','10:00',
                    '{"source_label":"접수"}','S-continuous')
                """).param("id", version).update();
        activate(version);
        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).singleElement().satisfies(notice ->
            assertThat(notice.recruitment().periods()).singleElement().satisfies(period -> {
                assertThat(period.continuous()).isTrue();
                assertThat(period.endsAt()).isNull();
            }));
        String token = "Bearer " + jwtProvider.issueAccessToken(987654L);
        mvc.perform(get("/api/me/home/notice-counts").header("Authorization", token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.openCount").value(1))
            .andExpect(jsonPath("$.data.upcomingCount").value(0));
    }

    @Test
    void aggregateStatementCountDoesNotGrowFromOneToTwentyCards() {
        AtomicInteger count = new AtomicInteger();
        DataSource transactionalSource = new TransactionAwareDataSourceProxy(dataSource);
        DataSource countingSource = (DataSource)Proxy.newProxyInstance(DataSource.class.getClassLoader(),
            new Class<?>[] {DataSource.class}, (_, method, args) -> {
                Object value = method.invoke(transactionalSource, args);
                if (value instanceof Connection connection) {
                    return Proxy.newProxyInstance(Connection.class.getClassLoader(),
                        new Class<?>[] {Connection.class}, (_, connectionMethod, connectionArgs) -> {
                            if (connectionMethod.getName().equals("prepareStatement")) {
                                count.incrementAndGet();
                            }
                            return connectionMethod.invoke(connection, connectionArgs);
                        });
                }
                return value;
            });
        JdbcNoticeListQueryRepository countingReader =
            new JdbcNoticeListQueryRepository(JdbcClient.create(countingSource));
        createNotice();
        assertThat(countingReader.findNotices(NoticeSearchServiceRequest.empty())).hasSize(1);
        assertThat(count.get()).isEqualTo(1);
        count.set(0);
        jdbc.sql("""
                insert into housing.notice(agency,original_source_notice_id,title,source_url,service_notice_id)
                select 'LH','count-'||i,'조회 수 검증','https://example.test/count','N-count-'||i
                from generate_series(1,19) i
                """).update();
        assertThat(countingReader.findNotices(NoticeSearchServiceRequest.empty())).hasSize(20);
        assertThat(count.get()).isEqualTo(1);
    }

    private String resolve(String address) {
        return jdbc.sql("select housing.find_region_code(:address)").param("address", address)
            .query(String.class).optional().orElse(null);
    }

    @Test
    void allocationFallbackCountsSharedUnitsOnceWithoutMixingRowAndGroupIds() {
        long version = createNotice();
        long track = jdbc.sql("""
                insert into housing.housing_application_category(notice_version_id,rule_revision,natural_key,
                    source_label,applicant_type,supply_class,criteria_group,apply_unit,payload_json,
                    source_apply_track_id)
                values (:id,0,'track','청년','YOUTH','GENERAL','test','RECRUIT_UNIT','{}','AT-count')
                returning apply_track_id
                """).param("id", version).query(Long.class).single();
        jdbc.sql("""
                insert into housing.supply_allocation(notice_version_id,rule_revision,natural_key,apply_track_id,
                    house_type,units,payload_json,source_supply_allocation_id)
                values (:id,0,'a',:track,'A',10,'{"allocation_group_id":"shared"}','A'),
                       (:id,0,'b',:track,'B',10,'{"allocation_group_id":"shared"}','B'),
                       (:id,0,'c',:track,'C',2,'{}','shared')
                """).param("id", version).param("track", track).update();
        activate(version);
        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).singleElement()
            .extracting(notice -> notice.recruitment().totalUnits()).isEqualTo(12L);
    }

    @Test
    void failedAnalysisWithoutPublishedRevisionIsStillDistinguishable() throws Exception {
        long version = createNotice();
        jdbc.sql("""
                update housing.supply_type_mapping set judgment_enabled=true
                where supply_type_key='LH|PURCHASE|청년매입임대'
                """).update();
        jdbc.sql("""
                update housing.notice set supply_type_mapping_id=(select supply_type_mapping_id
                    from housing.supply_type_mapping where supply_type_key='LH|PURCHASE|청년매입임대')
                where service_notice_id='N-list'
                """).update();
        jdbc.sql("""
                insert into housing.notice_revision(notice_version_id,rule_revision,processing_status,
                    processing_failure_detail,extracted_at,supporting_objects_json)
                values (:id,1,'FAILED','EXTRACT_FAILED',now(),'{}')
                """).param("id", version).update();
        mvc.perform(get("/api/notices").header("Authorization", "Bearer " + jwtProvider.issueAccessToken(987654L))
                .param("receiptStatus", "UPCOMING"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items[0].assessment.assessmentState").value("FAILED"))
            .andExpect(jsonPath("$.data.items[0].assessment.failureReason").value("ANALYSIS_FAILED"))
            .andExpect(jsonPath("$.data.items[0].receipt.dateStatus").isEmpty());
    }

    @Test
    void homeSchedulesMergeMyApplicationOutsideRegionAndRespectStatusAndOwnership() throws Exception {
        long version = createNotice();
        addUnit(version, "seoul", "{\"sido\":\"서울\",\"sigungu\":\"강남구\"}");
        link(version);
        LocalDate today = LocalDate.now(clock);
        jdbc.sql("""
                insert into housing.notice_schedule(notice_version_id,rule_revision,natural_key,event,
                    date_status,date_value,end_date_value,payload_json,source_schedule_item_id)
                values (:id,0,'apply','APPLY','FIXED',:day,:end,'{}','S-apply'),
                       (:id,0,'docs','DOC_SUBMIT','FIXED',:day,null,'{}','S-docs'),
                       (:id,0,'unknown','DOC_SUBMIT','TBD',null,null,'{}','S-unknown')
                """).param("id", version).param("day", today).param("end", today.plusDays(1)).update();
        activate(version);
        long member = jdbc.sql("""
                insert into housing.member(kakao_subject,sensitive_consent_version,sensitive_consented_at)
                values ('home-schedule-test','v1',now()) returning member_id
                """).query(Long.class).single();
        jdbc.sql("""
                insert into housing.housing_application_record(member_id,registration_kind,notice_id,
                    notice_version_id,current_status)
                select :member,'LINKED',notice_id,:version,'UNKNOWN' from housing.notice_version
                where notice_version_id=:version
                """).param("member", member).param("version", version).update();
        String token = "Bearer " + jwtProvider.issueAccessToken(member);
        String path = "/api/me/home/schedules";
        mvc.perform(get(path).header("Authorization", token).param("from", today.toString())
                .param("to", today.plusDays(1).toString()).param("region", "41000"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.events.length()").value(3))
            .andExpect(jsonPath("$.data.events[0].isMyApplication").value(true));
        mvc.perform(get(path).header("Authorization", "Bearer " + jwtProvider.issueAccessToken(987654L))
                .param("from", today.toString()).param("to", today.plusDays(1).toString())
                .param("region", "41000"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.events").isEmpty());
        mvc.perform(get(path).header("Authorization", token).param("from", today.toString())
                .param("to", today.plusDays(1).toString()).param("region", "11680"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.events.length()").value(3));
        jdbc.sql("""
                update housing.housing_application_record set is_completed=true,termination_reason='OTHER'
                where member_id=:member
                """).param("member", member).update();
        mvc.perform(get(path).header("Authorization", token).param("from", today.toString())
                .param("to", today.plusDays(1).toString()).param("region", "11680"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.events.length()").value(2));
        for (String invalid : List.of("", "ALL", "서울", "99999")) {
            mvc.perform(get(path).header("Authorization", token).param("from", today.toString())
                    .param("to", today.toString()).param("region", invalid))
                .andExpect(status().isBadRequest());
        }
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).header("Authorization", token).param("from", "invalid"))
            .andExpect(status().isBadRequest());
        mvc.perform(get(path).header("Authorization", token).param("from", today.toString())
                .param("to", today.plusDays(31).toString())).andExpect(status().isBadRequest());
    }

    private long createNotice() {
        return createNotice("{}");
    }

    private long createNotice(String supportingObjects) {
        jdbc.sql("""
                insert into housing.notice(agency,original_source_notice_id,title,source_url,service_notice_id)
                values ('LH','source-list','원래 이름','https://example.test/list','N-list')
                """).update();
        long version = jdbc.sql("""
                insert into housing.notice_version(notice_id,version_no,source_notice_id,notice_date,
                    notice_date_certainty,schema_version,source_notice_version_id,collect_status,post_status,
                    payload_json)
                select notice_id,1,'source-list','2026-10-01','CONFIRMED','1.5','NV-list-1','COMPLETE','ACTIVE',
                    '{"title":"원래 이름"}' from housing.notice where service_notice_id='N-list'
                returning notice_version_id
                """).query(Long.class).single();
        jdbc.sql("""
                insert into housing.notice_revision(notice_version_id,rule_revision,processing_status,extracted_at,
                    supporting_objects_json) values (:id,0,'COMPLETE',now(),cast(:objects as jsonb))
                """).param("id", version).param("objects", supportingObjects).update();
        jdbc.sql("update housing.notice set current_notice_version_id=:id where service_notice_id='N-list'")
            .param("id", version).update();
        return version;
    }

    private void addUnit(long version, String name, String payload) {
        jdbc.sql("""
                insert into housing.recruitment_unit(notice_version_id,rule_revision,natural_key,name,unit_kind,
                    criteria_group,payload_json,source_recruit_unit_id)
                values (:id,0,:name,:name,'COMPLEX','test',cast(:payload as jsonb),:name)
                """).param("id", version).param("name", name).param("payload", payload).update();
    }

    private void addComplex(long version, int order, String roadAddress) {
        jdbc.sql("""
                insert into housing.notice_complex(notice_version_id,complex_order,name,source_address,road_address,
                    locate_status)
                values (:id,:order,'단지',:address,:address,'NOT_FOUND')
                """).param("id", version).param("order", order).param("address", roadAddress).update();
    }

    private void assertOnlyRegions(long version, String... regionCodes) {
        assertThat(reader.findNotices(NoticeSearchServiceRequest.empty())).singleElement().satisfies(notice -> {
            assertThat(notice.regionCoverage().regions()).extracting(Region::code)
                .containsExactlyInAnyOrder(regionCodes);
            assertThat(notice.regionCoverage().unknownRegion()).isFalse();
        });
        assertThat(jdbc.sql("""
                select count(*) from housing.recruitment_unit_region l
                join housing.recruitment_unit u on u.recruit_unit_id=l.recruit_unit_id
                where u.notice_version_id=:id and l.region_scope='UNKNOWN'
                """).param("id", version).query(Long.class).single()).isZero();
    }

    private void link(long version) {
        jdbc.sql("select housing.link_recruitment_unit_regions(:id,0)").param("id", version).query().singleRow();
    }

    private void activate(long version) {
        jdbc.sql("select housing.activate_notice_revision(:id,0)").param("id", version).query().singleRow();
    }

    private static NoticeSearchServiceRequest search(String keyword) {
        return new NoticeSearchServiceRequest(keyword, List.of(), List.of(), List.of(), List.of(), List.of(), List.of(),
            List.of(), false, 0);
    }
}
