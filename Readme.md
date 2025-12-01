This is the source behind [nostr.info](https://nostr.info).

If you have suggestions, please create pull requests.

If you see issues, please [report them](https://github.com/Giszmo/nostr.info/issues/new).

## Development

This project consists of two parts: **Frontend** (Jekyll static site) and **Backend** (Node.js TypeScript service). Both are required for full functionality.

### Prerequisites

**Frontend:**
* Install [Ruby](https://www.ruby-lang.org/en/downloads/) (required for Jekyll)
* Install [Node.js](https://nodejs.org/en/learn/getting-started/how-to-install-nodejs)

**Backend:**
* Node.js 18+
* [Docker](https://docs.docker.com/install/) & [Docker Compose](https://docs.docker.com/compose/install/)
* 2GB+ RAM available

### Frontend Setup Steps

1. **Install Ruby dependencies:**
   ```bash
   gem install bundler
   bundle install
   ```

2. **Install Node.js dependencies:**
   ```bash
   npm install
   ```

3. **Build the React charts bundle:**
   ```bash
   npm run build:charts
   ```

### Backend Setup Steps

1. **Navigate to backend directory:**
   ```bash
   cd backend
   ```

2. **Create environment configuration (optional):**
   ```bash
   cp .env.example .env  # If .env.example exists, otherwise defaults are used
   ```

3. **Start all backend services (PostgreSQL, Redis, Collector, API):**
   ```bash
   docker-compose up -d
   ```

4. **Verify backend is running:**
   ```bash
   # Check all containers are healthy
   docker-compose ps
   
   # Test API health endpoint
   curl http://localhost:3000/health
   
   # Get stats overview
   curl http://localhost:3000/api/v1/stats/overview
   ```

The backend API will be available at `http://localhost:3000/api/v1/`

### Running the Full Stack

**Terminal 1 - Backend:**
```bash
cd backend
docker-compose up -d
```

**Terminal 2 - Frontend:**
```bash
bundle exec jekyll serve
```

The site will be available at `http://localhost:4000` with real-time statistics powered by the backend API running on `localhost:3000`.

### Available npm scripts (Frontend)

* `npm run build:charts` - Build React charts bundle with Webpack (production mode)
* `npm run watch` - Watch for changes in source files during development

### Backend Services

The backend consists of:

- **PostgreSQL Database** - Stores relay events and metadata
- **Redis Cache** - Caches recent statistics for fast API responses
- **Collector Service** - Monitors 1,688+ Nostr relays and collects event data
- **API Server** - Provides REST endpoints for frontend statistics queries

**Backend Quick Commands:**
```bash
# View logs from all services
docker-compose logs -f

# View collector logs only
docker-compose logs -f collector

# View API logs only
docker-compose logs -f api

# Stop all services
docker-compose down

# Restart a specific service
docker-compose restart collector
docker-compose restart api

# Access PostgreSQL
docker-compose exec postgres psql -U nostr -d nostr_analytics

# Access Redis CLI
docker-compose exec redis redis-cli
```

**For more backend details, see:** `backend/QUICK_START.md`, `backend/README.md`, and `backend/IMPLEMENTATION.md`

### Architecture

The frontend polls the backend API every 60 seconds for aggregated statistics:

```
Backend Collector (monitors 1,688 relays)
         ↓
    PostgreSQL + Redis cache
         ↓
    API Server (/api/v1/stats/*)
         ↓
    Frontend polls every 60s
         ↓
    Display in statistics.js
```
