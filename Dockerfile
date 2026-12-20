# syntax=docker/dockerfile:1
# Multi-stage build for linux/arm64 (Raspberry Pi 5) and linux/amd64.

FROM node:24-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:11.0 AS server
WORKDIR /src
COPY global.json Directory.Build.props MerryRoll.slnx ./
COPY src/MerryRoll.Domain/MerryRoll.Domain.csproj src/MerryRoll.Domain/
COPY src/MerryRoll.Server/MerryRoll.Server.csproj src/MerryRoll.Server/
RUN dotnet restore src/MerryRoll.Server/MerryRoll.Server.csproj
COPY src/ src/
RUN dotnet publish src/MerryRoll.Server/MerryRoll.Server.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS runtime
WORKDIR /app
COPY --from=server /app ./
COPY --from=web /src/web/dist ./wwwroot
COPY content/default ./content/default
COPY content/README.md ./content/README.md
ENV ASPNETCORE_URLS=http://+:8080 \
    ASPNETCORE_HTTP_PORTS= \
    MERRYROLL_DATA_DIR=/data \
    MERRYROLL_CONTENT_DIR=/app/content \
    DOTNET_gcServer=0
RUN mkdir -p /data /app/content/local /app/content/photos && chown -R $APP_UID /data /app/content
USER $APP_UID
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["/bin/bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/8080 && printf 'GET /health HTTP/1.0\\r\\n\\r\\n' >&3 && grep -q '\"ok\"' <&3"]
ENTRYPOINT ["dotnet", "MerryRoll.Server.dll"]
