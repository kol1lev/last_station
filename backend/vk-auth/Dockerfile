FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node core.mjs node.mjs ./
ENV HOST=0.0.0.0 PORT=8080 NODE_ENV=production
USER node
CMD ["node","node.mjs"]
