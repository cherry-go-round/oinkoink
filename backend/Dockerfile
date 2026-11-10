# 백엔드 이미지. 빌드 단계(JDK)와 실행 단계(JRE)를 나눠 실행 이미지에는 앱 실행 파일만 담는다.
# 빌드: docker build -t oinkoink-backend backend   (저장소 루트에서)
# Temurin 버전은 Gradle toolchain이 쓰는 25.0.4.1+1과 맞춘다 (latest 등 움직이는 태그를 쓰지 않음)

# ===== 1단계: 빌드 =====
FROM eclipse-temurin:25.0.4.1_1-jdk-noble AS build
WORKDIR /workspace

# Gradle 설정·Wrapper를 소스보다 먼저 복사해 의존성을 받아 둔다.
# Gradle 배포판·의존성은 층이 아니라 빌드끼리 공유하는 캐시(/root/.gradle)에 둔다.
# 층에 두면 bootJar가 못 받은 jar를 매번 새 층으로 다시 받아 배포마다 약 309MB가 쌓였다(S15P31A303-632).
# 두 RUN 모두 같은 캐시를 붙인다. 한쪽만 붙이면 앞 단계가 받은 파일이 마운트에 가려진다
COPY gradlew settings.gradle build.gradle ./
COPY gradle gradle
# Windows에서 받은 파일은 실행 권한이 빠질 수 있어 "Permission denied"를 막는다
RUN --mount=type=cache,target=/root/.gradle \
    chmod +x gradlew && ./gradlew dependencies --no-daemon > /dev/null

COPY src src
# 테스트는 CI(be-test)에서 이미 실행하므로 이미지 빌드에서는 생략한다.
# bootJar만 실행해 build/libs에 실행 jar 하나만 생기므로, 두 개 이상이면 cp가 실패해 바로 알 수 있다.
# 실행 jar는 Spring Boot 계층(의존성·로더·스냅샷 의존성·앱 코드)으로 푼다. jar 하나를 통째로 복사하면 코드만 바뀌어도 약 163MB 층이 새로 생긴다.
# 이 RUN의 결과는 코드가 바뀔 때마다 새 캐시로 남으므로, 같은 RUN 안에서 jar·build/를 지워 푼 결과만 남긴다(약 181MB → 0)
RUN --mount=type=cache,target=/root/.gradle \
    ./gradlew bootJar -x test --no-daemon \
    && cp build/libs/*.jar app.jar \
    && java -Djarmode=tools -jar app.jar extract --layers --launcher --destination extracted \
    && rm -rf build app.jar

# ===== 2단계: 실행 =====
# 실행에는 컴파일러가 필요 없으므로 JDK 대신 JRE만 쓴다. 빌드 도구·소스는 넘어오지 않는다
FROM eclipse-temurin:25.0.4.1_1-jre-noble
WORKDIR /app

# root로 실행하면 컨테이너가 뚫렸을 때 피해가 커지므로 전용 사용자로 실행한다
# uid·gid는 서버에 없는 10001로 고정한다. 자동 배정(999)은 서버의 gitlab-runner와 겹쳐 탈출 시 같은 사용자로 취급된다
RUN groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid app --no-create-home app
# 잘 바뀌지 않는 층부터 복사한다. 코드만 바뀌면 마지막 application 층만 새로 생긴다
COPY --from=build --chown=app:app /workspace/extracted/dependencies/ ./
COPY --from=build --chown=app:app /workspace/extracted/spring-boot-loader/ ./
COPY --from=build --chown=app:app /workspace/extracted/snapshot-dependencies/ ./
COPY --from=build --chown=app:app /workspace/extracted/application/ ./
USER app

# JVM이 서버 전체가 아니라 컨테이너에 할당된 메모리 기준으로 힙을 잡게 한다.
# 서버 하나에 BE·AI·DB·CI Runner가 같이 돌아서 compose에서 컨테이너별 메모리를 제한한다
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75.0"

# 8080: API(Nginx가 넘김) / 8090: actuator 관리 포트(상태 확인·Prometheus 지표, S15P31A303-289)
EXPOSE 8080 8090
# 풀어 둔 계층을 Spring Boot 로더로 실행한다(java -jar와 같은 클래스 경로)
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
