package com.oinkoink.domain.housingapplication.applicationrecord.domain.document;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.jspecify.annotations.Nullable;

/**
 * 서류 목록(10)의 출처별 묶음·결정·필요 이유·해당자 서류 대상 유형 규칙(-187, -638, -642).
 *
 * <p>출처는 추출 계약의 {@code acquire_types} 6종이다. 공고의 「주민센터·정부24 발급」과 「학교 발급」은 추출에서
 * 구분되지 않아 {@code EXTERNAL_ISSUE} 한 묶음이다. 표시 이름은 FE가 정한다.
 *
 * <p>필요 여부는 판정 기록이 아니라 추출의 서류 묶음({@code requirement_group})으로 정한다. 그래서 판정을 언제 했는지,
 * 했는지와 상관없이 같은 공고·신청 구분이면 같은 목록이다.
 */
public final class DocumentListRule {

    /** 묶음 순서. 목록에 없는 코드는 맨 뒤다. */
    public static final List<String> ACQUIRE_TYPE_ORDER =
        List.of("NOTICE_FORM", "POST_FORM", "EXTERNAL_ISSUE", "MYMY", "ONLINE_SIGN", "SELF");

    /**
     * 신청 구분의 신청자 모두가 내는 서류 묶음. 공통({@code COMMON}), 자격 증빙({@code ELIGIBILITY}, 신청 구분으로 이미 걸렀다),
     * 당첨 뒤({@code POST_SELECTION}, 단계로 이미 걸렀다). 나머지({@code EXTRA}·없음)는 해당자만 낸다.
     * 자격 증빙은 대상자별 증명서일 수 있어 따로 본다({@link #decide}, -680).
     */
    private static final Set<String> REQUIRED_GROUPS = Set.of("COMMON", "ELIGIBILITY", "POST_SELECTION");

    private static final String ELIGIBILITY = "ELIGIBILITY";

    /** 대상 유형을 정하지 못한 해당자 서류의 묶음 이름. */
    public static final String OTHER_CONDITION_GROUP = "그 밖의 경우";

    /**
     * 사람의 자격 유형 묶음(-680). 자격 증빙이 이 묶음이면 대상자별 증명서로 보고 내 유형일 때만 필수다. 절차(대리 신청·마이데이터
     * 등)·소득 확인·가점 같은 묶음은 신청자 누구나 낼 수 있어 자격 증빙이면 필수로 둔다.
     */
    private static final Set<String> TARGET_GROUPS = Set.of("신혼부부·신생아", "한부모가족", "차상위계층", "수급자", "장애인",
        "국가유공자 등", "아동복지시설 퇴소자", "입주 필요 인정자", "다자녀", "고령자·부양", "청년·대학생");

    /** 원문 조건 「대상자: X로서 …」의 X. 대상 뒤에 붙는 소득 기준 등의 단어로 유형이 잘못 잡히지 않게 먼저 본다(-680). */
    private static final Pattern TARGET_CLAUSE = Pattern.compile("대상자\\s*:\\s*(.+?)(?:으로서|로서|$)", Pattern.DOTALL);

    /**
     * 해당자 서류의 대상 유형과 그 유형을 알아보는 단어(-642). 추출에 대상 유형 칸이 없어 서류 이름과 원문 조건 글로 정한다.
     * 위에서부터 먼저 맞는 유형 하나다. 순서가 곧 화면의 소제목 순서다. 단어는 개발 서버 공고 36개의 해당자 서류에서 모았다.
     */
    private static final List<ConditionGroup> CONDITION_GROUPS = List.of(
        new ConditionGroup("대리 신청", List.of("대리", "위임", "인감", "본인서명")),
        new ConditionGroup("현장 접수", List.of("현장")),
        new ConditionGroup("마이데이터 이용", List.of("마이데이터", "행정정보 제공")),
        new ConditionGroup("미성년 계약자", List.of("미성년")),
        new ConditionGroup("신혼부부·신생아", List.of("신혼", "신생아", "예비신혼", "혼인", "임신", "입양", "출산", "출생", "태아")),
        new ConditionGroup("한부모가족", List.of("한부모")),
        new ConditionGroup("차상위계층", List.of("차상위")),
        new ConditionGroup("수급자", List.of("수급자", "생계", "의료급여")),
        new ConditionGroup("장애인", List.of("장애")),
        new ConditionGroup("국가유공자 등", List.of("국가유공", "보훈", "참전", "위안부", "북한이탈", "군경", "귀환국군포로", "귀환용사")),
        new ConditionGroup("아동복지시설 퇴소자", List.of("아동복지시설", "퇴소")),
        new ConditionGroup("입주 필요 인정자", List.of("입주가 필요하다고 인정", "입주 필요 인정")),
        new ConditionGroup("다자녀", List.of("다자녀")),
        new ConditionGroup("고령자·부양", List.of("고령", "65세", "노부모", "부양")),
        new ConditionGroup("청년·대학생", List.of("청년", "대학생", "재학", "휴학", "취업")),
        new ConditionGroup("직업별 자격", List.of("예술", "산업단지", "중소기업", "제조업", "건설근로자", "병역")),
        new ConditionGroup("소득·직장 확인", List.of("사업자등록", "재직", "근로계약", "국민연금", "소득 근거지", "직장")),
        new ConditionGroup("외국인", List.of("외국인")),
        new ConditionGroup("배우자 관련", List.of("배우자")),
        new ConditionGroup("가점", List.of("가점", "배점", "청약", "통장")),
        new ConditionGroup("감점 배제", List.of("감점", "사망")),
        new ConditionGroup("주소 변동", List.of("세대주 변동", "주소 변동", "주소 또는 세대주")),
        new ConditionGroup("신분증 보완", List.of("여권")));

    /** 신청자 유형 코드 → 그 유형의 해당자 서류 묶음(-642). 표에 없는 유형(일반 등)은 묶음이 없다. */
    private static final Map<String, String> APPLICANT_TYPE_GROUPS = Map.of(
        "NEWLYWED", "신혼부부·신생아",
        "SINGLE_PARENT", "한부모가족",
        "ELDERLY", "고령자·부양",
        "YOUTH", "청년·대학생",
        "STUDENT", "청년·대학생",
        "JOB_SEEKER", "청년·대학생");

    /**
     * 선정순위 항목 코드 → 묶음(-642). 신청 기록 화면(FE {@code applicationRecord/labels.ts})이 같은 코드로
     * 「1순위 · 수급자」를 붙인다.
     */
    private static final Map<String, String> PRIORITY_ITEM_GROUPS = Map.of(
        "WELFARE_BASIC", "수급자",
        "WELFARE_SINGLE_PARENT", "한부모가족",
        "WELFARE_NEAR_POVERTY", "차상위계층");

    private static final String MYMY = "MYMY";

    private DocumentListRule() {
    }

    /**
     * 서류 하나가 들어갈 묶음. MyMy는 대체 수단이라 다른 출처가 있으면 그 첫 출처에 넣고 MyMy 가능만 표시한다.
     * 출처가 비어 있으면(추출 계약상 없어야 한다) 본인 준비로 둔다.
     */
    public static String findGroup(List<String> acquireTypes) {
        return acquireTypes.stream()
            .filter(type -> !MYMY.equals(type))
            .findFirst()
            .orElse(acquireTypes.isEmpty() ? "SELF" : MYMY);
    }

    public static int findGroupOrder(String acquireType) {
        int index = ACQUIRE_TYPE_ORDER.indexOf(acquireType);
        return index < 0 ? ACQUIRE_TYPE_ORDER.size() : index;
    }

    /**
     * 서류 묶음으로 필수인지 해당자 서류인지 정한다. 자격 증빙이 사람의 자격 유형 묶음이면 내 유형일 때만 필수다(-680). 영구임대처럼
     * 자격 증빙이 「대상자: 북한이탈주민」 등 대상자별 증명서인 공고에서, 다른 유형 증명서까지 필수로 세지 않으려는 것이다.
     *
     * <p>원문 조건에 「대상자: …」가 있는 자격 증빙은 단어표로 유형을 못 정해도(「대상자: 귀환국군포로」 등) 대상자별 서류다. 대상자가
     * 적힌 서류는 모두 내는 서류가 아니어서다(-680 범위 추가).
     *
     * @param requirementGroup 추출의 서류 묶음({@code requirement_group}). 없으면 null이고 해당자 서류로 본다
     * @param conditionGroup 서류의 대상 유형({@link #findConditionGroup})
     * @param targetNamed 원문 조건에 「대상자: …」가 있는지({@link #namesTarget})
     * @param myGroups 신청 기록에 맞는 대상 유형({@link #findMyConditionGroups}). 모르면 빈 목록
     */
    public static DocumentDecision decide(@Nullable String requirementGroup, String conditionGroup,
        boolean targetNamed, List<String> myGroups) {
        if (requirementGroup == null || !REQUIRED_GROUPS.contains(requirementGroup)) {
            return DocumentDecision.CONDITIONAL;
        }
        boolean perTarget = targetNamed || TARGET_GROUPS.contains(conditionGroup);
        if (!ELIGIBILITY.equals(requirementGroup) || !perTarget || myGroups.contains(conditionGroup)) {
            return DocumentDecision.REQUIRED;
        }
        return DocumentDecision.CONDITIONAL;
    }

    /**
     * 원문 조건이 「대상자: …」로 대상을 적었는지(-680).
     *
     * @param reasonText 원문 조건 문구({@code reason_text}). 없으면 null
     */
    public static boolean namesTarget(@Nullable String reasonText) {
        return reasonText != null && TARGET_CLAUSE.matcher(reasonText).find();
    }

    /**
     * 필요 이유 한 줄. 공고 원문의 조건 문구가 있으면 그대로 쓰고, 없으면 결정별 안내 문구다.
     *
     * @param sourceText 추출한 원문 조건 문구({@code reason_text})
     */
    public static String describeReason(@Nullable String sourceText, DocumentDecision decision) {
        if (sourceText != null && !sourceText.isBlank()) {
            return sourceText;
        }
        return switch (decision) {
            case REQUIRED -> "공고에서 제출하도록 한 서류예요.";
            case CONDITIONAL -> "해당하는 경우에만 내는 서류예요. 공고문에서 조건을 확인해 주세요.";
        };
    }

    /**
     * 해당자 서류의 대상 유형 이름(-642). 서류 이름과 원문 조건 글에 유형 단어가 있으면 그 유형, 아니면 「그 밖의 경우」다.
     * 원문 조건이 「대상자: X로서 …」 모양이면 X로 먼저 찾는다(-680). 예: 「대상자: 만65세이상의 직계존속을 부양하는 자로서
     * 생계·의료급여수급자 선정기준…」은 「수급자」가 아니라 「고령자·부양」이다.
     *
     * @param name 공고 원문의 서류 이름
     * @param reasonText 원문 조건 문구({@code reason_text}). 없으면 null
     */
    public static String findConditionGroup(String name, @Nullable String reasonText) {
        if (reasonText != null) {
            Matcher target = TARGET_CLAUSE.matcher(reasonText);
            if (target.find()) {
                String group = findGroupByWords(target.group(1));
                if (!OTHER_CONDITION_GROUP.equals(group)) {
                    return group;
                }
            }
        }
        return findGroupByWords(reasonText == null ? name : name + " " + reasonText);
    }

    private static String findGroupByWords(String text) {
        return CONDITION_GROUPS.stream()
            .filter(group -> group.words().stream().anyMatch(text::contains))
            .map(ConditionGroup::label)
            .findFirst()
            .orElse(OTHER_CONDITION_GROUP);
    }

    /**
     * 신청 기록에 맞는 대상 유형 묶음(-642). 화면이 이 묶음을 맨 위에 펼친다. 선정순위에서 정한 유형을 먼저,
     * 신청자 유형에서 정한 유형을 그다음에 둔다. 정하지 못한 것과 「그 밖의 경우」는 넣지 않는다.
     *
     * <p>선정순위는 항목 코드를 먼저 본다. 신청 기록 화면이 「1순위 · 수급자」의 「수급자」를 이 코드로 만들어서, 회원이 본
     * 그대로 묶음을 정하려는 것이다. 코드가 표에 없으면 규칙 원문 이름의 단어로 정한다.
     *
     * @param applicantType 신청자 유형 코드({@code NEWLYWED} 등). 모르면 null
     * @param priorityItemCode 고른 선정순위 규칙의 항목 코드({@code WELFARE_BASIC} 등, B9 {@code itemCode}). 없으면 null
     * @param priorityLabel 고른 선정순위 규칙의 원문 이름(「생계·의료급여 수급자」 등). 고르지 않았으면 null
     */
    public static List<String> findMyConditionGroups(@Nullable String applicantType,
        @Nullable String priorityItemCode, @Nullable String priorityLabel) {
        List<String> groups = new ArrayList<>();
        if (priorityItemCode != null && PRIORITY_ITEM_GROUPS.containsKey(priorityItemCode)) {
            groups.add(PRIORITY_ITEM_GROUPS.get(priorityItemCode));
        } else if (priorityLabel != null) {
            groups.add(findConditionGroup(priorityLabel, null));
        }
        if (applicantType != null && APPLICANT_TYPE_GROUPS.containsKey(applicantType)) {
            groups.add(APPLICANT_TYPE_GROUPS.get(applicantType));
        }
        return groups.stream().filter(group -> !OTHER_CONDITION_GROUP.equals(group)).distinct().toList();
    }

    private record ConditionGroup(String label, List<String> words) {
    }
}
