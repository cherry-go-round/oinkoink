package com.oinkoink.domain.judgment.infrastructure.profile;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import com.oinkoink.domain.judgment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.infrastructure.client.NoticeAnswers;
import com.oinkoink.domain.judgment.infrastructure.client.ProfileSnapshot;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeContext;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Person;

import tools.jackson.databind.json.JsonMapper;

/**
 * 개발용 프로필 저장소(임시, -176 1차). 사용자·프로필 테이블이 생기면 그 저장소로 바꾼다.
 *
 * <p>{@code classpath:dev/profiles/<userId>.json}에서 판정 요청 모양(snake_case)의 사람 스냅샷과
 * 공고 버전 id별 답을 읽는다. 파일이 없으면 프로필이 없는 사용자다.
 */
@Component
public class DevProfileStore {

    private static final String PROFILE_DIR = "dev/profiles/";

    private final JsonMapper mapper = JudgmentJsonMapper.create();

    /**
     * userId는 컨트롤러가 영문·숫자·하이픈·밑줄로 검사한 값이다. 경로를 벗어나는 값은 들어오지 않는다.
     */
    public Optional<DevProfile> findProfile(String userId) {
        ClassPathResource resource = new ClassPathResource(PROFILE_DIR + userId + ".json");
        if (!resource.exists()) {
            return Optional.empty();
        }
        try (InputStream input = resource.getInputStream()) {
            return Optional.of(mapper.readValue(input, DevProfile.class));
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    /**
     * 파일 한 개의 모양.
     *
     * @param person 판정 요청의 person 칸과 같은 모양
     * @param notices 공고 버전 id별 이 공고에서 고른 값·답한 값
     */
    public record DevProfile(Person person, Map<String, DevNoticeAnswers> notices) {

        public ProfileSnapshot toProfileSnapshot() {
            return new ProfileSnapshot(
                person.profileVersion(),
                orEmpty(person.facts()),
                new LinkedHashSet<>(orEmpty(person.unknownFields())),
                orEmpty(person.members()),
                person.history());
        }

        public DevNoticeAnswers findNoticeAnswers(String noticeVersionId) {
            if (notices == null || !notices.containsKey(noticeVersionId)) {
                return DevNoticeAnswers.empty();
            }
            return notices.get(noticeVersionId);
        }

    }

    /**
     * 공고 하나에서 고른 값({@link NoticeContext} 칸)과 답한 사실값({@link NoticeAnswers} 칸).
     */
    public record DevNoticeAnswers(
        String myApplyTrackId,
        String applicationStatus,
        List<String> submittedDocStages,
        List<String> pointsSelected,
        Map<String, String> selected,
        Map<String, String> selfCheckAnswers,
        Map<String, Object> facts,
        Set<String> unknownFields) {

        static DevNoticeAnswers empty() {
            return new DevNoticeAnswers(null, null, null, null, null, null, null, null);
        }

        public NoticeContext toNoticeContext(String noticeVersionId) {
            return new NoticeContext(
                noticeVersionId,
                myApplyTrackId,
                applicationStatus,
                orEmpty(submittedDocStages),
                orEmpty(pointsSelected),
                orEmpty(selected),
                orEmpty(selfCheckAnswers));
        }

        public NoticeAnswers toNoticeAnswers() {
            return new NoticeAnswers(orEmpty(facts), unknownFields == null ? Set.of() : unknownFields);
        }

    }

    private static <T> List<T> orEmpty(List<T> values) {
        return values == null ? List.of() : values;
    }

    private static <K, V> Map<K, V> orEmpty(Map<K, V> values) {
        return values == null ? Map.of() : values;
    }

}
