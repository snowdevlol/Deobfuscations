FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /source

COPY MoonsecDeobfuscator.csproj ./
COPY src/ ./src/
RUN dotnet restore MoonsecDeobfuscator.csproj
RUN dotnet publish MoonsecDeobfuscator.csproj -c Release --no-restore -o /out/cli

COPY MoonSec.Web/MoonSec.Web.csproj ./MoonSec.Web/
RUN dotnet restore MoonSec.Web/MoonSec.Web.csproj
COPY MoonSec.Web/ ./MoonSec.Web/
RUN dotnet publish MoonSec.Web/MoonSec.Web.csproj -c Release --no-restore -o /out/web

FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS runtime
WORKDIR /app
COPY --from=build /out/cli ./cli
COPY --from=build /out/web ./web

ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_HTTP_PORTS=10000 \
    MOONSEC_CLI_DLL=/app/cli/MoonsecDeobfuscator.dll
EXPOSE 10000
USER 10001:10001
WORKDIR /app/web
ENTRYPOINT ["dotnet", "MoonSec.Web.dll"]
