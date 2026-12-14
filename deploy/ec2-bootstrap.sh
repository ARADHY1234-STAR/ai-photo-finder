#!/usr/bin/env bash
set -euo pipefail

# Bootstrap script for Ubuntu 24.04 / 22.04 EC2 instance
# Installs Docker + Docker Compose plugin, generates production .env, and starts the stack.

if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker..."
  sudo apt-get update -y
  sudo apt-get install -y ca-certificates curl gnupg openssl python3
  sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  sudo chmod a+r /etc/apt/keyrings/docker.gpg
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" | \
    sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  sudo usermod -aG docker "$USER" || true
fi

# Detect EC2 public IP (IMDSv2 first, then external fallback)
TOKEN=$(curl -s -m 2 -X PUT "http://169.254.169.254/latest/api/token" -H "X-aws-ec2-metadata-token-ttl-seconds: 60" || true)
if [ -n "${TOKEN}" ]; then
  PUBLIC_IP=$(curl -s -m 2 -H "X-aws-ec2-metadata-token: ${TOKEN}" http://169.254.169.254/latest/meta-data/public-ipv4 || true)
fi
if [ -z "${PUBLIC_IP:-}" ]; then
  PUBLIC_IP=$(curl -s -m 5 https://checkip.amazonaws.com | tr -d '[:space:]')
fi

DOMAIN="${1:-${PUBLIC_IP}.sslip.io}"
BASE_URL="https://${DOMAIN}"

if [ ! -f .env ]; then
  echo "Generating production .env for ${BASE_URL}..."
  SECRET_KEY=$(openssl rand -hex 32)
  POSTGRES_PASSWORD=$(openssl rand -hex 16)
  TOKEN_ENCRYPTION_KEY=$(python3 -c "import os, base64; print(base64.urlsafe_b64encode(os.urandom(32)).decode())")

  cat > .env <<EOF
APP_NAME="AI Photo Finder & Group Sorter"
APP_ENV=production
DEBUG=false
LOG_LEVEL=INFO
API_V1_PREFIX=/api/v1

SECRET_KEY=${SECRET_KEY}
TOKEN_ENCRYPTION_KEY=${TOKEN_ENCRYPTION_KEY}

POSTGRES_USER=postgres
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
POSTGRES_DB=ai_photo_finder

DOMAIN=${DOMAIN}
NEXT_PUBLIC_API_URL=/api/v1
CORS_ORIGINS=["${BASE_URL}"]
FRONTEND_URL=${BASE_URL}
SESSION_TTL_HOURS=24
CACHE_TTL_MINUTES=60
RATE_LIMIT_ENABLED=true

# Optional: add Google / Microsoft OAuth credentials below and restart backend + celery_worker
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=${BASE_URL}/api/v1/auth/google/callback
GOOGLE_API_KEY=

MICROSOFT_CLIENT_ID=
MICROSOFT_CLIENT_SECRET=
MICROSOFT_TENANT_ID=common
MICROSOFT_REDIRECT_URI=${BASE_URL}/api/v1/auth/microsoft/callback
EOF
else
  echo ".env already exists; keeping existing configuration."
fi

echo "Building and starting containers (first build downloads AI/Python/Node dependencies and may take 5-10 minutes)..."
sudo docker compose -f docker-compose.prod.yml up -d --build

echo ""
echo "Deployment complete!"
echo "App URL: ${BASE_URL}"
echo "Health check: ${BASE_URL}/api/v1/health"
