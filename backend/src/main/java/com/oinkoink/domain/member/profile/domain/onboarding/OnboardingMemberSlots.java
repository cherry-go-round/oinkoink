package com.oinkoink.domain.member.profile.domain.onboarding;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import com.oinkoink.domain.member.profile.domain.ProfileAnswer;

/**
 * 온보딩 1-4-2 관계별 인원과 온보딩 출처 세대원 행을 맞춘다(-455, ADR 0012). 관계마다 「인원 = 행 수」이고 순서는
 * 1부터 빈틈없다. 저장소를 모르는 계산이며, 저장은 부르는 쪽이 한다.
 *
 * <ul>
 *     <li>인원 ANSWERED: 모자란 순서의 행을 더하고, 인원보다 뒤 순서의 행을 지운다(줄이면 뒤 번호부터)</li>
 *     <li>인원 NOT_APPLICABLE(1-4 아니요, 그 외 사람만 고름): 온보딩 출처 행을 모두 지운다</li>
 *     <li>인원 UNKNOWN·NOT_ANSWERED: 행을 바꾸지 않는다(모르면 있던 행을 그대로 둔다)</li>
 * </ul>
 * 따로 사는 가족(MANUAL) 행은 대상이 아니다.
 */
public final class OnboardingMemberSlots {

    private OnboardingMemberSlots() {
    }

    /**
     * 인원 답에 맞추려면 더하고 지울 행.
     *
     * @param counts {@code co_registered_counts}의 답. ANSWERED면 값이 관계 → 인원이다
     * @param rows 지금 있는 온보딩 출처 행
     */
    public static Change compare(ProfileAnswer counts, Collection<Row> rows) {
        return switch (counts.state()) {
            case NOT_APPLICABLE -> new Change(List.of(), rows.stream().map(Row::personId).toList());
            case UNKNOWN, NOT_ANSWERED -> Change.NONE;
            case ANSWERED -> compareCounts((Map<?, ?>) Objects.requireNonNull(counts.value()), rows);
        };
    }

    private static Change compareCounts(Map<?, ?> counts, Collection<Row> rows) {
        List<Slot> toAdd = new ArrayList<>();
        for (Map.Entry<?, ?> entry : counts.entrySet()) {
            String relation = (String) entry.getKey();
            int people = (Integer) entry.getValue();
            Set<Integer> filled = rows.stream()
                .filter(row -> row.relation().equals(relation))
                .map(Row::slot)
                .collect(Collectors.toSet());
            for (int slot = 1; slot <= people; slot++) {
                if (!filled.contains(slot)) {
                    toAdd.add(new Slot(relation, slot));
                }
            }
        }
        List<Long> toDelete = rows.stream()
            .filter(row -> row.slot() > peopleOf(counts, row.relation()))
            .map(Row::personId)
            .toList();
        return new Change(List.copyOf(toAdd), toDelete);
    }

    // 인원 칸이 없는 관계(그 외 사람 등)의 온보딩 행은 남기지 않는다
    private static int peopleOf(Map<?, ?> counts, String relation) {
        return counts.get(relation) instanceof Integer people ? people : 0;
    }

    /**
     * 지금 있는 온보딩 출처 행 하나.
     *
     * @param slot 관계 안 순서(1부터)
     */
    public record Row(long personId, String relation, int slot) {
    }

    /** 만들 행의 관계와 순서 */
    public record Slot(String relation, int slot) {
    }

    /**
     * 맞추기 결과.
     *
     * @param toAdd 새로 만들 행
     * @param toDelete 지울 행 id
     */
    public record Change(List<Slot> toAdd, List<Long> toDelete) {

        static final Change NONE = new Change(List.of(), List.of());

        public boolean isEmpty() {
            return toAdd.isEmpty() && toDelete.isEmpty();
        }
    }
}
