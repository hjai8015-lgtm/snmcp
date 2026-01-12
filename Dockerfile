FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy built files
COPY dist ./dist

# Expose port
EXPOSE 3000

# Set environment variables (override at runtime)
ENV PORT=3000
ENV SN_INSTANCE=https://your-instance.service-now.com
ENV SN_USER=admin
ENV SN_PASS=admin

# Run HTTP server
CMD ["node", "dist/http-server.js"]
