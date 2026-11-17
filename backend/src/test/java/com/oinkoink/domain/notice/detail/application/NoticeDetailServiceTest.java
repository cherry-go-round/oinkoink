package com.oinkoink.domain.notice.detail.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.dto.response.NoticeStatusResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.RecruitUnitsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.RecruitUnitsResponse.Range;
import com.oinkoink.domain.notice.detail.application.dto.response.RecruitUnitsResponse.Unit;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.Row;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.Units;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.schedule.application.dto.response.ScheduleResponse.AppliesIf;
import com.oinkoink.domain.notice.schedule.application.dto.response.ScheduleResponse.Event;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.DateTime;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 공고 상세 A14~A17(-299)을 샘플 추출 JSON 3건의 실제 적재 결과(notice/sample-notices.sql)로 본다.
 * 제주 청년매입 = 호별형, SH 행복주택 = 단지형, 청년 전세임대 = 물색형. 판정 기록은 없어 appliesToMe는 모두 null이다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class NoticeDetailServiceTest {

    private static final String JEJU = "N-M08";
    private static final String SH = "N-SH428";
    private static final String JEONSE = "N-YJ26";
    private static final String GANGDONG = "RU-SH428-gangdong-11";
    private static final long MEMBER_ID = 1L;

    @Autowired
    private NoticeDetailService service;

    @Autowired
    private JdbcClient jdbc;

    @Test
    void summaryUsesCurrentVersionAndListCalculation() {
        NoticeStatusResponse summary = service.getStatus(JEJU);

        assertThat(summary.noticeDate()).isEqualTo(LocalDate.of(2026, 10, 2));
        assertThat(summary.agency()).isEqualTo("LH");
        assertThat(summary.supplyFrame()).isEqualTo("UNIT");
        assertThat(summary.totalUnits()).isEqualTo(23L);
        assertThat(summary.receipt().start()).isEqualTo(new DateTime(LocalDate.of(2026, 10, 14), "10:00"));
        assertThat(summary.receipt().end()).isEqualTo(new DateTime(LocalDate.of(2026, 10, 15), "16:00"));
        assertThat(summary.canceled()).isFalse();
        assertThat(summary.applyUrl()).contains("panId=2015122300020842");
        assertThat(summary.noticeFileId()).isEqualTo("DOC-b40127b8ea0f0d07");
        assertThatThrownBy(() -> service.getStatus("N-NONE")).isInstanceOf(NoticeDetailNotFoundException.class);
    }

    @Test
    void complexUnitsAggregateAllocationsAndRentRows() {
        RecruitUnitsResponse all = service.getRecruitUnits(SH, null);
        Unit gangdong = all.units().stream().filter(unit -> unit.recruitUnitId().equals(GANGDONG)).findFirst()
            .orElseThrow();

        assertThat(all.totalUnitCount()).isEqualTo(2);
        assertThat(gangdong.regionLabel()).isEqualTo("서울특별시 강동구");
        // 공고가 모집 구분을 나누지 않아(「전체」 하나) null
        assertThat(gangdong.recruitGroup()).isNull();
        assertThat(gangdong.houseCount()).isEqualTo(9);
        // 임대조건 행은 29형이지만 배정은 29S다. 찜(F2)이 받는 배정 주택형을 한 번만 내린다(-560)
        assertThat(gangdong.houseTypes()).containsExactly("29S");
        assertThat(gangdong.depositRange()).isEqualTo(new Range<>(80_240_000L, 89_680_000L));
        assertThat(gangdong.monthlyRentRange()).isEqualTo(new Range<>(321_000L, 359_000L));
        assertThat(gangdong.rentStatus()).isEqualTo("PRESENT");
        // 29형에 소득 있음·없음 행이 따로 있다
        assertThat(gangdong.rentConditional()).isTrue();
        assertThat(gangdong.houseListPublic()).isNull();

        RecruitUnitsResponse elderly = service.getRecruitUnits(SH, "AT-SH428-elderly-general");
        assertThat(elderly.totalUnitCount()).isEqualTo(2);
        assertThat(elderly.units()).extracting(Unit::recruitUnitId).containsExactly(GANGDONG);
        assertThat(elderly.units().getFirst().houseCount()).isEqualTo(5);
        assertThat(elderly.units().getFirst().houseTypes()).containsExactly("29S");
        // 청년 일반은 임대조건 행은 있지만 공급 배정이 없다
        assertThat(service.getRecruitUnits(SH, "AT-SH428-youth-general").units()).isEmpty();
    }

    @Test
    void noticeWithoutAllocationsIsNotFilteredByTrack() {
        removeAllocations(SH);

        // 공급 배정이 하나도 없으면 신청 구분을 골라도 모집단위·임대조건을 거르지 않는다(-685)
        RecruitUnitsResponse youth = service.getRecruitUnits(SH, "AT-SH428-youth-general");
        assertThat(youth.units()).extracting(Unit::recruitUnitId)
            .containsExactlyElementsOf(service.getRecruitUnits(SH, null).units().stream()
                .map(Unit::recruitUnitId).toList());
        // 찜(F2)은 배정이 없으면 임대조건의 (모집단위, 주택형)을 받으므로 주택형도 그 행에서 내린다(-736)
        Unit gangdong = service.getRecruitUnits(SH, null).units().stream()
            .filter(unit -> unit.recruitUnitId().equals(GANGDONG)).findFirst().orElseThrow();
        assertThat(gangdong.houseTypes()).containsExactly("29", "29S");
        assertThat(youth.units()).filteredOn(unit -> unit.recruitUnitId().equals(GANGDONG))
            .singleElement().extracting(Unit::houseTypes).isEqualTo(List.of("29"));
        // 신청 구분이 적힌 행(RC-SH428-04 고령자)은 배정이 없어도 그 신청 구분만이다
        assertThat(service.getRentConditions(MEMBER_ID, SH, GANGDONG, "AT-SH428-youth-general").rows())
            .extracting(Row::rentConditionId)
            .containsExactly("RC-SH428-02", "RC-SH428-03");
    }

    @Test
    void unitAndSearchFramesFillTheirOwnFields() {
        Unit jeju = service.getRecruitUnits(JEJU, null).units().getFirst();
        assertThat(jeju.houseCount()).isEqualTo(23);
        // 공고 단위 임대조건 행(1순위 100만 원·2·3순위 200만 원)이 모집단위에도 적용된다
        assertThat(jeju.depositRange()).isEqualTo(new Range<>(1_000_000L, 2_000_000L));
        assertThat(jeju.houseListPublic()).isFalse();
        assertThat(jeju.supportLimitMax()).isNull();

        RecruitUnitsResponse jeonse = service.getRecruitUnits(JEONSE, "AT-YJ26-youth-rank1");
        // 배정이 공고 단위라 신청 구분으로 걸러도 지역 모집단위가 모두 남는다
        assertThat(jeonse.units()).hasSize(3);
        assertThat(jeonse.units()).allSatisfy(unit -> {
            assertThat(unit.supportLimitMax()).isEqualTo(200_000_000L);
            assertThat(unit.depositRange()).isNull();
            assertThat(unit.houseCount()).isNull();
            // 공고 단위 배정(모집단위 없음)은 찜할 주택이 아니라 주택형도 없다
            assertThat(unit.houseTypes()).isEmpty();
        });
    }

    @Test
    void scheduleKeepsSourceOrderAndDoesNotInventDates() {
        List<Event> jeju = service.getSchedule(JEJU, null).events();
        Event apply = jeju.stream().filter(event -> event.event().equals("APPLY")).findFirst().orElseThrow();
        Event contract = jeju.getLast();

        assertThat(jeju).hasSize(6);
        assertThat(apply.start()).isEqualTo(new DateTime(LocalDate.of(2026, 10, 14), "10:00"));
        assertThat(apply.end()).isEqualTo(new DateTime(LocalDate.of(2026, 10, 15), "16:00"));
        assertThat(contract.dateStatus()).isEqualTo("INDIVIDUAL_NOTICE");
        assertThat(contract.start()).isNull();
        assertThat(contract.sourceLabel()).isEqualTo("계약체결 개별 안내");
        // 날짜 대신 적힌 원문은 날짜가 없는 일정에만 싣는다. 빈 문자열은 null이다(-613)
        assertThat(contract.sourceText()).isEqualTo("개별 안내");
        assertThat(apply.sourceText()).isNull();

        // SH는 방문 접수가 공고 끝(7번째)에 적혀 있다
        List<Event> sh = service.getSchedule(SH, null).events();
        assertThat(sh).extracting(Event::event)
            .containsExactly("NOTICE", "APPLY", "DOC_TARGET_ANNOUNCE", "DOC_SUBMIT", "WINNER_ANNOUNCE", "CONTRACT",
                "APPLY");
        // 신청 방법으로 갈린 접수는 그 구분을 싣고, 모두에게 같은 일정은 빈 목록이다(-617)
        assertThat(sh.get(1).appliesIf()).containsExactly(new AppliesIf("CHANNEL", List.of("ONLINE")));
        assertThat(sh.getLast().appliesIf()).containsExactly(new AppliesIf("CHANNEL", List.of("VISIT")));
        assertThat(apply.appliesIf()).isEmpty();
        assertThat(service.getSchedule(JEONSE, null).events().getLast().start()).isNull();
    }

    @Test
    void rentRowsCarryValueStatusConditionAndUnits() {
        RentConditionsResponse gangdong = service.getRentConditions(MEMBER_ID, SH, GANGDONG, null);

        assertThat(gangdong.rows()).extracting(Row::rentConditionId)
            .containsExactly("RC-SH428-02", "RC-SH428-03", "RC-SH428-04");
        Row incomePresent = gangdong.rows().getFirst();
        assertThat(incomePresent.condition()).isNotNull();
        assertThat(incomePresent.condition().key()).isEqualTo("INCOME=PRESENT");
        assertThat(incomePresent.condition().appliesToMe()).isNull();
        assertThat(incomePresent.deposit()).isEqualTo(84_960_000L);
        assertThat(incomePresent.depositBreakdown()).isNotNull();
        // 임대조건 주택형 「29」와 배정 주택형 「29S」가 달라 잇지 못한다
        assertThat(incomePresent.units()).isNull();
        Row elderly = gangdong.rows().getLast();
        assertThat(elderly.condition()).isNull();
        assertThat(elderly.units()).isEqualTo(new Units(null, 9));
        assertThat(elderly.evidenceCount()).isEqualTo(1);
        assertThat(gangdong.lookupTables()).isEmpty();

        RentConditionsResponse elderlyOnly = service.getRentConditions(MEMBER_ID, SH, GANGDONG,
            "AT-SH428-elderly-general");
        assertThat(elderlyOnly.rows()).extracting(Row::rentConditionId).containsExactly("RC-SH428-04");
        assertThat(elderlyOnly.rows().getFirst().units()).isEqualTo(new Units(5, 9));
    }

    @Test
    void noticeRowsAndSearchTablesFollowTheirFrames() {
        RentConditionsResponse jeju = service.getRentConditions(MEMBER_ID, JEJU, "RU-M08-jeju-si", null);
        assertThat(jeju.rows()).extracting(Row::rentConditionId).containsExactly("RC-M08-rank1", "RC-M08-rank23");
        assertThat(jeju.rows()).allSatisfy(row -> {
            assertThat(row.attachKind()).isEqualTo("NOTICE");
            assertThat(row.monthlyRent()).isNull();
            // 공고 단위 보증금 증액 전환 기준이 있다
            assertThat(row.conversionAvailable()).isTrue();
        });

        RentConditionsResponse jeonse = service.getRentConditions(MEMBER_ID, JEONSE, null, null);
        assertThat(jeonse.rows()).hasSize(3);
        assertThat(jeonse.rows().getFirst().rentStructure()).isEqualTo("SUPPORT_LIMIT");
        assertThat(jeonse.rows().getFirst().evidenceCount()).isEqualTo(3);
        // 판정용 소득 기준표는 빼고 화면용 표만
        assertThat(jeonse.lookupTables()).extracting(RentConditionsResponse.LookupTable::tableKind)
            .containsExactly("SUPPORT_LIMIT", "LEASE_INTEREST_RATE");
        assertThat(jeonse.lookupTables().getFirst().axes()).hasSize(2);
    }

    /**
     * AI가 저장한 주택형 키(-799)를 A15 {@code houseTypeKeys}·A17 {@code houseTypeKey}로 내린다. 임대조건 행이 여러 단지에
     * 이어져 있으면 모집단위가 이어진 단지의 키다. 키가 없는 행은 null이다.
     */
    @Test
    void savedHouseTypeKeysFollowTheUnitComplex() {
        jdbc.sql("""
                insert into housing.notice_complex (notice_version_id, complex_order, name, source_address,
                    locate_status, nearby_json)
                values (900002, 0, '강동리엔파크 11단지', '서울특별시', 'NOT_FOUND', '{}'),
                       (900002, 1, '디에이치 아너힐즈', '서울특별시', 'NOT_FOUND', '{}')
                """)
            .update();
        jdbc.sql("""
                insert into housing.recruitment_unit_complex_link (recruit_unit_id, notice_complex_id, match_method,
                    complex_name)
                select 900003, notice_complex_id, 'FULL_NAME', name from housing.notice_complex
                where notice_version_id = 900002 and complex_order = 0
                """)
            .update();
        jdbc.sql("""
                insert into housing.house_type_complex_link (supply_allocation_id, rent_condition_id,
                    notice_complex_id, house_type_key, match_method)
                select a.supply_allocation_id, null, c.notice_complex_id, '29S', 'SAME_TEXT'
                from housing.supply_allocation a
                join housing.notice_complex c on c.notice_version_id = 900002 and c.complex_order = 0
                where a.recruit_unit_id = 900003
                union all
                select null, 900004, c.notice_complex_id, case c.complex_order when 0 then '29' else '29A' end,
                    'SAME_KEY'
                from housing.notice_complex c where c.notice_version_id = 900002
                """)
            .update();

        Unit gangdong = service.getRecruitUnits(SH, null).units().stream()
            .filter(unit -> unit.recruitUnitId().equals(GANGDONG)).findFirst().orElseThrow();
        assertThat(gangdong.houseTypeKeys()).containsExactly(Map.entry("29S", "29S"));

        RentConditionsResponse rows = service.getRentConditions(MEMBER_ID, SH, GANGDONG, null);
        assertThat(rows.rows()).extracting(Row::rentConditionId, Row::houseTypeKey)
            .containsExactly(
                tuple("RC-SH428-02", "29"),
                tuple("RC-SH428-03", null),
                tuple("RC-SH428-04", null));
        Unit honorHills = service.getRecruitUnits(SH, null).units().stream()
            .filter(unit -> !unit.recruitUnitId().equals(GANGDONG)).findFirst().orElseThrow();
        assertThat(honorHills.houseTypeKeys()).as("키가 없는 모집단위").isEmpty();
    }

    /** 공개 차수 행은 트리거가 막아, 이 테스트 트랜잭션 안에서만 트리거를 끄고 지운다(끝나면 되돌린다). */
    private void removeAllocations(String noticeId) {
        jdbc.sql("SET LOCAL session_replication_role = replica").update();
        jdbc.sql("DELETE FROM housing.supply_allocation WHERE notice_version_id ="
                + " (SELECT current_notice_version_id FROM housing.notice WHERE service_notice_id = ?)")
            .param(noticeId)
            .update();
    }
}
