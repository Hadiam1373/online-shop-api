# Development Dockerfile with all dependencies including devDependencies
FROM node:20-alpine

WORKDIR /app

# Install runtime tools and browser for the product scraper
RUN apk add --no-cache dumb-init curl bash openssl python3 py3-pip chromium nss freetype harfbuzz ca-certificates ttf-freefont
RUN python3 -m pip install --break-system-packages playwright
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PLAYWRIGHT_NODEJS_PATH=/usr/local/bin/node

# Copy package files
COPY package*.json ./

# Install all dependencies (including devDependencies for development)
RUN npm install --verbose && npm cache clean --force

# Copy application code
COPY src ./src
COPY prisma ./prisma

# Generate Prisma client
RUN npx prisma generate

# Create a non-root user
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001

# Expose port
EXPOSE 5000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:5000/api/health || exit 1

# Run the application with nodemon for development
ENTRYPOINT ["dumb-init", "--"]
CMD ["sh", "-c", "npm install --include=dev && npx prisma generate && npm run dev"]