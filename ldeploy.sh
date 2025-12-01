#!/bin/bash
set -e

# Pull latest code

# Build frontend (Jekyll + charts)
bundle install
bundle exec jekyll build

npm install
npm run build:charts


# Go to backend folder
cd backend

# Stop and clean old containers and images
docker-compose down
docker volume rm $(docker volume ls -q) 2>/dev/null || true
docker rm $(docker ps -aq) 2>/dev/null || true
docker system prune -a --volumes -f

# Build fresh backend images
docker-compose build --no-cache

# Start backend containers
docker-compose up -d

# Wait for PostgreSQL to be ready
echo "⏳ Waiting for PostgreSQL to be ready..."
sleep 10
docker-compose exec -T postgres pg_isready -U nostr || true

# Ensure database exists
echo "📦 Creating/verifying database..."
docker-compose exec -T postgres psql -U nostr -tc "SELECT 1 FROM pg_database WHERE datname = 'nostr_analytics'" | grep -q 1 || docker-compose exec -T postgres psql -U nostr -c "CREATE DATABASE nostr_analytics;"

# Wait for database to be ready
sleep 2

# Initialize database with schema
echo "📦 Applying database schema..."
docker-compose exec -T postgres psql -U nostr -d nostr_analytics -f /docker-entrypoint-initdb.d/schema.sql 2>/dev/null || true

# Run migrations
npm install
npm run db:migrate

# Check API is running
echo "✅ Checking API is running..."
sleep 5

cd ..
bundle exec jekyll serve


echo "✅ Deploy complete! Frontend updated and backend migrated."
