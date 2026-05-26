#!/usr/bin/env bash
# ============================================================
# GenZPlug — Deployment Scripts
# ============================================================
# Usage:
#   chmod +x deploy.sh
#   ./deploy.sh [ec2|railway|render|docker]
#
# Prerequisites:
#   - .env configured in backend/
#   - Docker installed (for ec2/docker targets)
#   - Railway/Render CLI (for those targets)
# ============================================================
set -euo pipefail

PLATFORM="${1:-docker}"
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

GREEN="\033[0;32m"
CYAN="\033[0;36m"
YELLOW="\033[1;33m"
RED="\033[0;31m"
NC="\033[0m"

log()  { echo -e "${CYAN}[GenZPlug]${NC} $*"; }
ok()   { echo -e "${GREEN}✅${NC} $*"; }
warn() { echo -e "${YELLOW}⚠️ ${NC} $*"; }
err()  { echo -e "${RED}❌${NC} $*"; exit 1; }

# ─── Pre-flight checks ────────────────────────────────────────────────────────
check_env() {
  if [[ ! -f "$PROJECT_ROOT/backend/.env" ]]; then
    err "backend/.env not found. Copy backend/.env.example and fill in values."
  fi

  REQUIRED_VARS=(
    MONGODB_URI JWT_SECRET JWT_REFRESH_SECRET
    STRIPE_SECRET_KEY AWS_S3_BUCKET
  )
  for var in "${REQUIRED_VARS[@]}"; do
    if ! grep -q "^${var}=" "$PROJECT_ROOT/backend/.env"; then
      err "Missing required env var: ${var}"
    fi
  done
  ok "Environment validated"
}

# ─── Docker local dev ─────────────────────────────────────────────────────────
deploy_docker() {
  log "Starting GenZPlug with Docker Compose..."
  check_env

  cd "$PROJECT_ROOT"

  log "Pulling latest images..."
  docker-compose pull --ignore-pull-failures 2>/dev/null || true

  log "Building and starting services..."
  docker-compose up -d --build --remove-orphans

  log "Waiting for services to be healthy..."
  sleep 8

  # Health check
  for i in 1 2 3 4 5; do
    if curl -sf http://localhost:5000/health > /dev/null 2>&1; then
      ok "API is healthy at http://localhost:5000"
      break
    fi
    log "Waiting for API... ($i/5)"
    sleep 5
  done

  ok "Frontend:  http://localhost:3000"
  ok "API:       http://localhost:5000"
  ok "MongoDB:   localhost:27017"
  ok "Redis:     localhost:6379"
  echo ""
  log "Run 'docker-compose logs -f' to follow logs"
  log "Run 'docker-compose down' to stop"
}

# ─── EC2 production deploy ────────────────────────────────────────────────────
deploy_ec2() {
  log "Deploying to AWS EC2..."
  check_env

  EC2_HOST="${EC2_HOST:?Set EC2_HOST env var}"
  EC2_USER="${EC2_USER:-ubuntu}"
  EC2_KEY="${EC2_KEY_PATH:-~/.ssh/genzplug.pem}"
  IMAGE_TAG="${IMAGE_TAG:-latest}"
  REGISTRY="${DOCKER_REGISTRY:-ghcr.io/yourorg/genzplug}"

  log "Building Docker images..."
  docker build -t "${REGISTRY}-api:${IMAGE_TAG}"      "$PROJECT_ROOT/backend"
  docker build -t "${REGISTRY}-frontend:${IMAGE_TAG}" "$PROJECT_ROOT/frontend" \
    --build-arg NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL}" \
    --build-arg NEXT_PUBLIC_SOCKET_URL="${NEXT_PUBLIC_SOCKET_URL}" \
    --build-arg NEXT_PUBLIC_STRIPE_KEY="${NEXT_PUBLIC_STRIPE_KEY}"

  log "Pushing to registry..."
  docker push "${REGISTRY}-api:${IMAGE_TAG}"
  docker push "${REGISTRY}-frontend:${IMAGE_TAG}"

  log "Deploying to EC2 at ${EC2_HOST}..."
  ssh -i "$EC2_KEY" -o StrictHostKeyChecking=no "${EC2_USER}@${EC2_HOST}" \
    "cd /opt/genzplug && \
     docker pull ${REGISTRY}-api:${IMAGE_TAG} && \
     docker pull ${REGISTRY}-frontend:${IMAGE_TAG} && \
     API_IMAGE=${REGISTRY}-api:${IMAGE_TAG} FRONT_IMAGE=${REGISTRY}-frontend:${IMAGE_TAG} \
     docker-compose up -d --no-build && \
     echo 'Deploy successful'"

  ok "Deployed to ${EC2_HOST}"
}

# ─── Railway ─────────────────────────────────────────────────────────────────
deploy_railway() {
  log "Deploying to Railway..."
  command -v railway >/dev/null || err "Railway CLI not found. Run: npm install -g @railway/cli"
  check_env

  cd "$PROJECT_ROOT"

  if ! railway whoami &>/dev/null; then
    log "Logging in to Railway..."
    railway login
  fi

  log "Deploying backend..."
  cd backend
  railway up --service genzplug-api

  log "Deploying frontend..."
  cd ../frontend
  railway up --service genzplug-frontend

  ok "Deployed to Railway!"
  log "View your deployment: railway open"
}

# ─── Render ───────────────────────────────────────────────────────────────────
deploy_render() {
  log "Triggering Render deploy via API..."
  RENDER_API_KEY="${RENDER_API_KEY:?Set RENDER_API_KEY env var}"
  RENDER_SERVICE_ID="${RENDER_SERVICE_ID:?Set RENDER_SERVICE_ID env var}"

  curl -s -X POST \
    -H "Authorization: Bearer ${RENDER_API_KEY}" \
    -H "Content-Type: application/json" \
    "https://api.render.com/v1/services/${RENDER_SERVICE_ID}/deploys" | jq .

  ok "Render deploy triggered"
}

# ─── Seed database ────────────────────────────────────────────────────────────
seed_db() {
  log "Seeding database..."
  check_env
  cd "$PROJECT_ROOT/backend"
  node scripts/seed.js --wipe
  ok "Database seeded"
}

# ─── SSL setup (Let's Encrypt) ────────────────────────────────────────────────
setup_ssl() {
  DOMAIN="${DOMAIN:?Set DOMAIN env var (e.g. genzplug.com)}"
  EMAIL="${SSL_EMAIL:?Set SSL_EMAIL env var}"
  log "Setting up SSL for ${DOMAIN}..."

  if ! command -v certbot &>/dev/null; then
    log "Installing certbot..."
    sudo apt-get update -qq && sudo apt-get install -y certbot
  fi

  sudo certbot certonly --standalone \
    -d "$DOMAIN" -d "www.${DOMAIN}" \
    --email "$EMAIL" \
    --agree-tos --no-eff-email

  sudo mkdir -p "$PROJECT_ROOT/nginx/ssl"
  sudo cp "/etc/letsencrypt/live/${DOMAIN}/fullchain.pem" "$PROJECT_ROOT/nginx/ssl/"
  sudo cp "/etc/letsencrypt/live/${DOMAIN}/privkey.pem"   "$PROJECT_ROOT/nginx/ssl/"

  ok "SSL configured for ${DOMAIN}"
  log "Set up auto-renewal: sudo crontab -e"
  log "Add: 0 12 * * * certbot renew --quiet"
}

# ─── Quick status check ───────────────────────────────────────────────────────
status() {
  log "GenZPlug Status"
  echo ""
  echo "Services:"
  docker-compose -f "$PROJECT_ROOT/docker-compose.yml" ps 2>/dev/null || warn "Docker not running locally"
  echo ""
  echo "API Health:"
  curl -sf http://localhost:5000/health | python3 -m json.tool 2>/dev/null || warn "API not reachable"
}

# ─── Router ───────────────────────────────────────────────────────────────────
case "$PLATFORM" in
  docker)   deploy_docker ;;
  ec2)      deploy_ec2 ;;
  railway)  deploy_railway ;;
  render)   deploy_render ;;
  seed)     seed_db ;;
  ssl)      setup_ssl ;;
  status)   status ;;
  *)
    echo "Usage: $0 [docker|ec2|railway|render|seed|ssl|status]"
    echo ""
    echo "  docker   — Start locally with Docker Compose (default)"
    echo "  ec2      — Build, push, and deploy to AWS EC2"
    echo "  railway  — Deploy to Railway"
    echo "  render   — Trigger Render deploy via API"
    echo "  seed     — Seed database with sample data"
    echo "  ssl      — Set up Let's Encrypt SSL (requires DOMAIN env var)"
    echo "  status   — Check local service status"
    exit 1
    ;;
esac
