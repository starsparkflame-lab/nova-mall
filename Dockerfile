# ---------- 1. 构建前端（TypeScript → JS） ----------
FROM node:20-alpine AS web
WORKDIR /web
COPY web/package.json ./
RUN npm install --no-audit --no-fund --registry=https://registry.npmmirror.com
COPY web/tsconfig.json web/index.html ./
COPY web/src ./src
COPY web/assets ./assets
RUN npx tsc -p tsconfig.json --outDir /web/dist

# ---------- 2. 构建后端 ----------
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY server/pom.xml ./
RUN mvn -B -q dependency:go-offline || true
COPY server/src ./src
COPY --from=web /web/dist ./src/main/resources/static/js
COPY --from=web /web/index.html ./src/main/resources/static/index.html
COPY --from=web /web/assets ./src/main/resources/static/assets
RUN mvn -B -q -DskipTests package

# ---------- 3. 运行 ----------
FROM eclipse-temurin:17-jre
WORKDIR /app
ENV TZ=Asia/Shanghai
COPY --from=build /app/target/nova-mall.jar app.jar
EXPOSE 18081
ENTRYPOINT ["java","-jar","app.jar"]
