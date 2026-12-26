FROM node:24-alpine
WORKDIR /app
COPY server.js VERSION ./
COPY public ./public
RUN mkdir /data && chown node:node /data
ENV DATA_DIR=/data PORT=8080 NODE_ENV=production
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server.js"]
