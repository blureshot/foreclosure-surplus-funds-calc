FROM node:20-alpine
LABEL org.opencontainers.image.source="https://github.com/blureshot/foreclosure-surplus-funds-calc" \
      org.opencontainers.image.description="Foreclosure and sheriff sale proceeds waterfall: liens paid by priority, junior liens wiped out, surplus funds for the former owner. Offline CLI." \
      org.opencontainers.image.licenses="MIT"
WORKDIR /app
COPY package.json LICENSE ./
COPY src ./src
COPY bin ./bin
USER node
# No default CMD: "docker run -i IMAGE < file" reads stdin, "docker run IMAGE" prints the help.
ENTRYPOINT ["node", "/app/bin/surplus-calc.js"]
