# 백엔드 이미지. 빌드 단계(JDK)와 실행 단계(JRE)를 나눠 실행 이미지에는 jar 하나만 담는다.
# 빌드: docker build -t oinkoink-backend backend   (저장소 루트에서)
# Temurin 버전은 Gradle toolchain이 쓰는 25.0.4.1+1과 맞춘다 (latest 등 움직이는 태그를 쓰지 않음)

# ===== 1단계: 빌드 =====
FROM eclipse-temurin:25.0.4.1_1-jdk-noble AS build
WORKDIR /workspace

# Gradle 설정·Wrapper를 소스보다 먼저 복사해 의존성을 받아 둔다.
# 코드만 바뀌었을 때 이 단계는 캐시를 재사용해서 다시 빌드할 때 의존성을 새로 받지 않는다
COPY gradlew settings.gradle build.gradle ./
COPY gradle gradle
# Windows에서 받은 파일은 실행 권한이 빠질 수 있어 "Permission denied"를 막는다
RUN chmod +x gradlew && ./gradlew dependencies --no-daemon > /dev/null

COPY src src
# 테스트는 CI(be-test)에서 이미 실행하므로 이미지 빌드에서는 생략한다.
# bootJar만 실행해 build/libs에 실행 jar 하나만 생기므로, 두 개 이상이면 cp가 실패해 바로 알 수 있다
RUN ./gradlew bootJar -x test --no-daemon && cp build/libs/*.jar app.jar

# ===== 2단계: 실행 =====
# 실행에는 컴파일러가 필요 없으므로 JDK 대신 JRE만 쓴다. 빌드 도구·소스는 넘어오지 않는다
FROM eclipse-temurin:25.0.4.1_1-jre-noble
WORKDIR /app

# root로 실행하면 컨테이너가 뚫렸을 때 피해가 커지므로 전용 사용자로 실행한다
# uid·gid는 서버에 없는 10001로 고정한다. 자동 배정(999)은 서버의 gitlab-runner와 겹쳐 탈출 시 같은 사용자로 취급된다
RUN groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid app --no-create-home app
COPY --from=build --chown=app:app /workspace/app.jar app.jar
USER app

# JVM이 서버 전체가 아니라 컨테이너에 할당된 메모리 기준으로 힙을 잡게 한다.
# 서버 하나에 BE·AI·DB·CI Runner가 같이 돌아서 compose에서 컨테이너별 메모리를 제한한다
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75.0"

# 8080: API(Nginx가 넘김) / 8090: actuator 관리 포트(상태 확인·Prometheus 지표, S15P31A303-289)
EXPOSE 8080 8090
ENTRYPOINT ["java", "-jar", "app.jar"]
