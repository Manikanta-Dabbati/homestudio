# syntax=docker/dockerfile:1

FROM eclipse-temurin:21-jdk-jammy AS builder
WORKDIR /build

COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN sed -i 's/\r$//' mvnw && chmod +x mvnw && ./mvnw -B dependency:go-offline

COPY src src
RUN ./mvnw -B -DskipTests package

FROM eclipse-temurin:21-jre-jammy AS runtime
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --system homestudio \
  && useradd --system --gid homestudio --create-home homestudio \
  && mkdir -p /app /data/assets \
  && chown -R homestudio:homestudio /app /data

WORKDIR /app
COPY --from=builder --chown=homestudio:homestudio /build/target/*.jar /app/app.jar

USER homestudio
EXPOSE 8081
ENV SERVER_PORT=8081 \
    HOMESTUDIO_ASSET_DIR=/data/assets

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
