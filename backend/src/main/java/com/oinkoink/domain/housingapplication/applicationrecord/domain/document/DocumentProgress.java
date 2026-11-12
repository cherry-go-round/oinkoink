package com.oinkoink.domain.housingapplication.applicationrecord.domain.document;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentCheckState;

/**
 * 서류 준비 진행률(-382). 지금 단계의 체크 대상 중 준비한 수를 전체와 출처별 묶음으로 센다.
 *
 * <p>준비 완료와 MyMy 대체를 준비한 것으로 본다. 대상은 서류 목록(B20)이 펼친 사람별 항목을 받는다. 필수 서류는 늘 세고,
 * 해당자 서류는 준비 전이면 세지 않는다(-638). 해당하는지 모르는 서류까지 세면 끝낼 수 없는 숫자가 되기 때문이다.
 * 대상이 없으면 0/0이며 비율을 계산하지 않는다.
 *
 * @param prepared 준비 완료·MyMy 대체인 대상 수
 * @param total 체크 대상 수
 * @param groups 묶음별 수. 묶음은 대상에서 처음 나온 순서이고, {@code total}의 합이 전체 {@code total}과 같다
 */
public record DocumentProgress(int prepared, int total, List<GroupProgress> groups) {

    public static DocumentProgress count(List<CheckTarget> targets) {
        Map<String, List<CheckTarget>> byGroup = new LinkedHashMap<>();
        targets.stream()
            .filter(CheckTarget::counted)
            .forEach(target -> byGroup.computeIfAbsent(target.group(), group -> new ArrayList<>()).add(target));
        List<GroupProgress> groups = byGroup.entrySet().stream()
            .map(entry -> new GroupProgress(entry.getKey(), countPrepared(entry.getValue()), entry.getValue().size()))
            .toList();
        return new DocumentProgress(
            groups.stream().mapToInt(GroupProgress::prepared).sum(),
            groups.stream().mapToInt(GroupProgress::total).sum(),
            groups);
    }

    private static int countPrepared(List<CheckTarget> targets) {
        return (int) targets.stream().filter(CheckTarget::prepared).count();
    }

    /**
     * 체크 대상 하나.
     *
     * @param group 대상의 서류가 든 출처 묶음({@code acquireType})
     * @param decision 대상의 서류가 필수인지 해당자 서류인지
     * @param state 저장한 체크 값. 저장한 적 없으면 미준비
     */
    public record CheckTarget(String group, DocumentDecision decision, DocumentCheckState state) {
        boolean prepared() {
            return state == DocumentCheckState.PREPARED || state == DocumentCheckState.REPLACED_BY_MYMY;
        }

        boolean counted() {
            return decision == DocumentDecision.REQUIRED || state != DocumentCheckState.UNPREPARED;
        }
    }

    /**
     * @param group 출처 묶음({@code acquireType})
     */
    public record GroupProgress(String group, int prepared, int total) {
    }
}
