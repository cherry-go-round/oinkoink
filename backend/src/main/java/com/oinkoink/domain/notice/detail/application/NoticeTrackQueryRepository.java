package com.oinkoink.domain.notice.detail.application;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

/**
 * 공고·현재 버전·신청 구분 조회(-355). 공고 상세 「내 분석」(A1·A2)이 쓴다. 읽기만 한다.
 *
 * <p>ai 스키마 조회 계층 전체(-299)가 생기기 전에 판정에 필요한 만큼만 둔 계약이다. -299에서 이 계약을 키운다.
 */
public interface NoticeTrackQueryRepository {

    /**
     * 공고의 현재 버전. {@code noticeId}는 추출 계약의 공고 id({@code notice.service_notice_id})다.
     */
    Optional<CurrentNoticeVersion> findCurrentVersion(String noticeId);

    /**
     * 추출 계약의 공고 버전 id로 판정에 쓰는 버전 값을 찾는다(-236). 현재 버전인지는 보지 않는다.
     */
    Optional<JudgmentVersion> findJudgmentVersion(String sourceNoticeVersionId);

    /**
     * 여러 공고 버전을 한 번에 읽는다(-280 다건 조회). 받은 id 순서대로 돌려주고, DB에 없는 id는 뺀다.
     */
    List<JudgmentVersion> findJudgmentVersions(List<String> sourceNoticeVersionIds);

    /**
     * 공고 버전·규칙 차수의 신청 구분. 적재 순서(내부 id 순)대로 돌려준다.
     */
    List<NoticeTrack> findTracks(long noticeVersionId, int ruleRevision);

    /**
     * 그 공고 버전의 가장 최근 처리 결과가 분석 실패({@code processing_status = FAILED})인지.
     * 판정 API는 분석 실패도 "공개된 규칙 없음"으로 답해서 화면이 분석 중과 실패를 가르려면 이 값이 필요하다.
     */
    boolean isAnalysisFailed(long noticeVersionId);

    /**
     * 공고 버전의 공고일·정정 여부와, 그 공고의 현재 버전 공고일(-251 A3 `basis`). 없는 버전이면 비어 있다.
     */
    Optional<NoticeVersionDates> findVersionDates(long noticeVersionId);

    /**
     * 공고 버전의 지금 규칙 차수({@code notice_version.rule_revision})에서 신청 구분을 찾는다(A6 -358).
     * 아직 공개한 분석 결과가 없거나(차수 NULL) 그 차수에 없는 id면 비어 있다.
     *
     * @param trackId 추출 계약의 신청 구분 id
     */
    Optional<TrackKey> findCurrentTrack(long noticeVersionId, String trackId);

    /**
     * 같은 공고의 어느 버전·차수에든 그 신청 구분 id가 있었는지(A6 -358). 지금 버전에 없을 때 정정으로 사라진 것인지 가른다.
     */
    boolean hasTrackInNotice(long noticeId, String trackId);

    /**
     * 서류 요건 id → 공고 원문 이름({@code payload_json.source_label}, 없으면 {@code name}). A4 가점 증빙 서류(-275)가
     * 쓴다. 없는 id는 키가 없다.
     *
     * @param docRequirementIds 추출 계약의 서류 요건 id({@code DR-…})
     */
    Map<String, String> findDocRequirementLabels(long noticeVersionId, int ruleRevision,
        List<String> docRequirementIds);

    /**
     * 가점 규칙의 화면 재료(A4 구간, -464). 이름이나 점수가 없는 규칙과 없는 id는 빠진다.
     *
     * @param ruleIds 추출 계약의 규칙 id({@code R-…})
     */
    List<PointsRule> findPointsRules(long noticeVersionId, int ruleRevision, List<String> ruleIds);

    /**
     * @param label 규칙 원문 이름({@code payload_json.subject_label})
     * @param points 배점. 감점 규칙은 음수다
     * @param exclusiveGroup 하나만 인정하는 항목 묶음. 없으면 null
     */
    record PointsRule(String ruleId, String label, int points, @Nullable String exclusiveGroup) {
    }

    /**
     * 공고 버전·규칙 차수의 모집단위 지역(-309 추가 질문의 공고 지역 조건·문구). 전국 모집단위가 있거나 지역을 모르면
     * 빈 목록이다(공고 지역을 특정할 수 없음).
     */
    List<NoticeRegion> findRegions(long noticeVersionId, int ruleRevision);

    /**
     * @param noticeId 공고 내부 id
     * @param noticeVersionId 공고 버전 내부 id
     * @param sourceNoticeVersionId 추출 계약의 공고 버전 id(판정 요청에 쓰는 값)
     */
    record CurrentNoticeVersion(long noticeId, long noticeVersionId, String sourceNoticeVersionId) {
    }

    /**
     * 판정 기록·재사용 판단에 쓰는 공고 버전 값. 판정 개방 여부는 공고의 공급 유형 매핑 값이고, 매핑이 없는 공고는
     * 열리지 않은 것으로 본다(DDL 기본값 false와 같다).
     *
     * @param ruleRevision 활성 규칙 차수. 아직 공개된 규칙이 없으면 null
     * @param judgmentEnabledAt 지금 판정 개방 설정이 적용된 시각. 기록하지 않았으면 null
     */
    record JudgmentVersion(
        long noticeVersionId,
        long noticeId,
        String sourceNoticeVersionId,
        @Nullable Integer ruleRevision,
        String schemaVersion,
        boolean judgmentEnabled,
        @Nullable OffsetDateTime judgmentEnabledAt) {
    }

    /**
     * @param noticeDate 그 버전의 공고일. 원문에서 못 찾았으면 null
     * @param corrected 정정 버전인지(버전 번호 2 이상)
     * @param current 공고의 현재 버전인지
     * @param currentNoticeDate 공고 현재 버전의 공고일. 모르면 null
     */
    record NoticeVersionDates(
        @Nullable LocalDate noticeDate,
        boolean corrected,
        boolean current,
        @Nullable LocalDate currentNoticeDate) {
    }

    /**
     * @param trackId 추출 계약의 신청 구분 id(판정 응답의 apply_track_id)
     * @param allocation 공급 배정 합계. 배정이 없으면 null
     */
    record NoticeTrack(
        String trackId,
        String applicantType,
        String supplyClass,
        String applyUnit,
        @Nullable TrackAllocation allocation) {
    }

    /**
     * @param targetKind 신청 단위(apply_unit)
     * @param targetCount 공급 배정 행 수(주택·모집단위 수)
     * @param units 공급 호수 합계
     */
    record TrackAllocation(String targetKind, int targetCount, int units) {
    }

    /**
     * 공고별 응답이 신청 구분을 참조할 때 쓰는 키. DB는 공고 버전·규칙 차수·내부 id를 함께 참조한다.
     *
     * @param ruleRevision 신청 구분이 속한 규칙 차수
     * @param applyTrackId 신청 구분의 내부 id. 추출 계약의 신청 구분 id와 다르다
     */
    record TrackKey(int ruleRevision, long applyTrackId) {
    }

    /**
     * 공고 지역 하나({@code housing.region}).
     *
     * @param regionCode 5자리 지역 코드
     * @param provinceCode 그 시·도 코드
     * @param parentCode 일반구면 상위 시 코드, 시·도 전체면 null
     * @param fullName 전체 이름(「경기도 의정부시」)
     * @param provinceFullName 시·도 전체 이름(「경기도」)
     * @param districtName 시·군·구 이름. 시·도 전체면 null
     */
    record NoticeRegion(
        String regionCode,
        String provinceCode,
        @Nullable String parentCode,
        String fullName,
        String provinceFullName,
        @Nullable String districtName) {
    }
}
