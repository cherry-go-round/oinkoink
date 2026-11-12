package com.oinkoink.domain.member.profile.domain.onboarding;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.oinkoink.domain.member.profile.domain.ChildProfile;

/**
 * 온보딩 4단계 자녀 목록을 다시 저장할 때 행을 유지하며 맞춘다(-455 D3). 요청에는 행 id가 없어 생년월일로 짝짓는다.
 * 같은 생년월일(쌍둥이)은 등록 순서대로 짝짓는다. 짝이 있으면 행을 남기고(같은 세대 칸만 고침), 남는 새 자녀는 더하고,
 * 남는 옛 자녀 행은 지운다. 생년월일을 고치면 다른 자녀로 본다.
 *
 * @param toUpdate 행을 남기되 같은 세대 칸이 바뀐 자녀(행 id → 새 값)
 * @param toAdd 새로 더할 자녀
 * @param toDelete 지울 자녀 행 id
 */
public record ChildListChange(Map<Long, ChildProfile> toUpdate, List<ChildProfile> toAdd, List<Long> toDelete) {

    /**
     * @param stored 지금 저장된 자녀(행 id → 자녀), 등록 순서
     * @param updated 새 자녀 목록
     */
    public static ChildListChange compare(Map<Long, ChildProfile> stored, List<ChildProfile> updated) {
        Map<Long, ChildProfile> unmatched = new LinkedHashMap<>(stored);
        Map<Long, ChildProfile> toUpdate = new LinkedHashMap<>();
        List<ChildProfile> toAdd = new ArrayList<>();
        for (ChildProfile child : updated) {
            Long personId = unmatched.entrySet().stream()
                .filter(entry -> entry.getValue().birthDate().equals(child.birthDate()))
                .map(Map.Entry::getKey)
                .findFirst()
                .orElse(null);
            if (personId == null) {
                toAdd.add(child);
                continue;
            }
            if (!child.equals(unmatched.remove(personId))) {
                toUpdate.put(personId, child);
            }
        }
        return new ChildListChange(toUpdate, List.copyOf(toAdd), List.copyOf(unmatched.keySet()));
    }

    public boolean isEmpty() {
        return toUpdate.isEmpty() && toAdd.isEmpty() && toDelete.isEmpty();
    }
}
