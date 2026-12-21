# Single-origin production image for FlickSeat (Railway / Render / Docker).
# Serves the built React SPA (frontend/dist) + /api/v1/** + /actuator/health from ONE HTTPS origin.

FROM node:22-alpine AS frontend-build
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
# Empty relative API base ("/") so all API calls stay strictly same-origin.
ENV VITE_API_BASE_URL=/
RUN npm run build

FROM eclipse-temurin:21-jdk-alpine AS backend-build
WORKDIR /backend
COPY backend/mvnw backend/pom.xml ./
COPY backend/.mvn .mvn
RUN chmod +x mvnw && ./mvnw -q -DskipTests dependency:go-offline
COPY backend/src src
COPY --from=frontend-build /frontend/dist/ src/main/resources/static/
RUN ./mvnw -q -DskipTests package

FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app
RUN addgroup -S flickseat && adduser -S flickseat -G flickseat
COPY --from=backend-build /backend/target/flickseat-backend-*.jar /app/app.jar
RUN chown flickseat:flickseat /app/app.jar

USER flickseat

ENV SPRING_PROFILES_ACTIVE=prod \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=70.0 -XX:TieredStopAtLevel=1 -XX:+ExitOnOutOfMemoryError"

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
