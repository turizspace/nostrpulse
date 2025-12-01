import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
// import rateLimit from 'express-rate-limit';
import { StatisticsService } from '../services/statistics';
import redis from '../database/redis';
import db from '../database/client';
import logger from '../utils/logger';
import config from '../utils/config';

const app = express();
const statisticsService = new StatisticsService();

// Middleware
app.use(helmet());
app.use(compression());
app.use(express.json());

// CORS
app.use(
  cors({
    origin: config.api.cors_origins,
    methods: ['GET', 'HEAD', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept'],
    credentials: false,
    maxAge: 86400, // 24 hours
  })
);

// Rate limiting
// Rate limiting middleware removed

// Request logging
app.use((req: Request, _res: Response, next: NextFunction) => {
  logger.info({ method: req.method, path: req.path, ip: req.ip }, 'API request');
  next();
});

// Health check
app.get('/health', async (_req: Request, res: Response) => {
  const dbHealthy = await db.healthCheck();
  const redisHealthy = await redis.healthCheck();

  const healthy = dbHealthy && redisHealthy;

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    services: {
      database: dbHealthy ? 'up' : 'down',
      redis: redisHealthy ? 'up' : 'down',
    },
  });
});

// API v1 endpoints

// Overview statistics
app.get('/api/v1/stats/overview', async (req: Request, res: Response) => {
  try {
    const timeRange = (req.query.range as string) || '24h';
    const snapshot = await statisticsService.getLatestSnapshot(timeRange);

    if (!snapshot) {
      return res.status(404).json({ error: 'Statistics not available yet' });
    }

    res.json({
      total_relays: snapshot.total_relays,
      active_relays: snapshot.active_relays,
      total_events: snapshot.total_events,
      unique_authors: snapshot.unique_authors,
      avg_latency_ms: snapshot.avg_latency_ms,
      updated_at: snapshot.computed_at,
    });
  } catch (error) {
    logger.error({ error }, 'Failed to get overview stats');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Relay statistics
app.get('/api/v1/stats/relays', async (req: Request, res: Response) => {
  try {
    const timeRange = (req.query.range as string) || '24h';
    const snapshot = await statisticsService.getLatestSnapshot(timeRange);

    if (!snapshot) {
      return res.status(404).json({ error: 'Statistics not available yet' });
    }

    res.json({
      relays: snapshot.relay_stats,
      updated_at: snapshot.computed_at,
    });
  } catch (error) {
    logger.error({ error }, 'Failed to get relay stats');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Event statistics by time range
app.get('/api/v1/stats/events/:range', async (req: Request, res: Response) => {
  try {
    const timeRange = req.params.range;
    const snapshot = await statisticsService.getLatestSnapshot(timeRange);

    if (!snapshot) {
      return res.status(404).json({ error: 'Statistics not available yet' });
    }

    res.json({
      time_range: timeRange,
      total_events: snapshot.total_events,
      distribution: snapshot.event_distribution,
      activity_timeline: snapshot.activity_timeline,
      updated_at: snapshot.computed_at,
    });
  } catch (error) {
    logger.error({ error }, 'Failed to get event stats');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Client statistics
app.get('/api/v1/stats/clients', async (req: Request, res: Response) => {
  try {
    const timeRange = (req.query.range as string) || '24h';
    const snapshot = await statisticsService.getLatestSnapshot(timeRange);

    if (!snapshot) {
      return res.status(404).json({ error: 'Statistics not available yet' });
    }

    res.json({
      clients: snapshot.client_stats,
      updated_at: snapshot.computed_at,
    });
  } catch (error) {
    logger.error({ error }, 'Failed to get client stats');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Top relays
app.get('/api/v1/stats/top-relays', async (req: Request, res: Response) => {
  try {
    const timeRange = (req.query.range as string) || '24h';
    const snapshot = await statisticsService.getLatestSnapshot(timeRange);

    if (!snapshot) {
      return res.status(404).json({ error: 'Statistics not available yet' });
    }

    res.json({
      top_relays: snapshot.top_relays,
      updated_at: snapshot.computed_at,
    });
  } catch (error) {
    logger.error({ error }, 'Failed to get top relays');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// All relays (for relays page)
app.get('/api/v1/relays', async (req: Request, res: Response) => {
  try {
    const result = await db.query(`
      SELECT 
        id,
        url,
        is_active,
        is_discovered,
        last_connected_at,
        avg_latency_ms,
        total_events,
        health_score,
        uptime_percentage,
        nip11_data,
        supported_nips,
        kind_distribution,
        updated_at
      FROM relays
      ORDER BY health_score DESC, total_events DESC
    `);

    const relays = result.rows.map((row: any) => {
      const typedRow = row as any;
      return {
        id: typedRow.id,
        url: typedRow.url,
        status: (typedRow.is_active && typedRow.last_connected_at) ? 'connected' : (typedRow.is_active ? 'pending' : 'failed'),
        connected: (typedRow.is_active && typedRow.last_connected_at) ? true : false,
        events: typedRow.total_events || 0,
        latency: typedRow.avg_latency_ms || 0,
        health_score: typedRow.health_score || 0,
        uptime: typedRow.uptime_percentage || 0,
        nip11: typedRow.nip11_data || null,
        supportedNips: typedRow.supported_nips || [],
        kindDistribution: typedRow.kind_distribution || {},
        updated_at: typedRow.updated_at,
      };
    });

    res.json({
      total: relays.length,
      active: relays.filter((r: any) => r.connected).length,
      relays,
      updated_at: new Date().toISOString(),
    });
  } catch (error) {
    logger.error({ error }, 'Failed to get relays');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Individual relay details
app.get('/api/v1/relays/:relayId', async (req: Request, res: Response) => {
  try {
    const { relayId } = req.params;

    const result = await db.query(
      `
      SELECT 
        r.*,
        COUNT(ea.id) as event_record_count,
        SUM(ea.event_count) as total_events_detailed,
        SUM(ea.unique_authors) as total_authors
      FROM relays r
      LEFT JOIN events_aggregated ea ON r.id = ea.relay_id
      WHERE r.id = $1 OR r.url = $1
      GROUP BY r.id
      `,
      [relayId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Relay not found' });
    }

    const relay = result.rows[0] as any;
    res.json({
      id: relay.id,
      url: relay.url,
      host: relay.host,
      status: (relay.is_active && relay.last_connected_at) ? 'connected' : (relay.is_active ? 'pending' : 'failed'),
      connected: (relay.is_active && relay.last_connected_at) ? true : false,
      events: relay.total_events || 0,
      latency: relay.avg_latency_ms || 0,
      health_score: relay.health_score || 0,
      uptime: relay.uptime_percentage || 0,
      nip11: relay.nip11_data || null,
      supportedNips: relay.supported_nips || [],
      kindDistribution: relay.kind_distribution || {},
      lastConnectedAt: relay.last_connected_at,
      created_at: relay.created_at,
      updated_at: relay.updated_at,
    });
  } catch (error) {
    logger.error({ error }, 'Failed to get relay details');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Activity timeline
app.get('/api/v1/stats/activity', async (req: Request, res: Response) => {
  try {
    const timeRange = (req.query.range as string) || '7d';
    const snapshot = await statisticsService.getLatestSnapshot(timeRange);

    if (!snapshot) {
      return res.status(404).json({ error: 'Statistics not available yet' });
    }

    res.json({
      activity: snapshot.activity_timeline,
      updated_at: snapshot.computed_at,
    });
  } catch (error) {
    logger.error({ error }, 'Failed to get activity timeline');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Full snapshot (for testing)
app.get('/api/v1/stats/full/:range', async (req: Request, res: Response) => {
  try {
    const timeRange = req.params.range;
    const snapshot = await statisticsService.getLatestSnapshot(timeRange);

    if (!snapshot) {
      return res.status(404).json({ error: 'Statistics not available yet' });
    }

    res.json(snapshot);
  } catch (error) {
    logger.error({ error }, 'Failed to get full snapshot');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// API documentation
app.get('/api/v1/docs', (_req: Request, res: Response) => {
  res.json({
    version: '1.0.0',
    endpoints: {
      '/health': 'Health check for all services',
      '/api/v1/stats/overview': 'General network statistics',
      '/api/v1/stats/relays': 'Relay health and performance data',
      '/api/v1/stats/events/:range': 'Event counts by time range (24h, 7d, 30d, 90d)',
      '/api/v1/stats/clients': 'Client distribution statistics',
      '/api/v1/stats/top-relays': 'Top relays by activity',
      '/api/v1/stats/activity': 'Activity timeline',
      '/api/v1/stats/full/:range': 'Complete statistics snapshot',
      '/api/v1/relays': 'All relays with current metrics and NIP-11 data',
      '/api/v1/relays/:relayId': 'Individual relay details by ID or URL',
    },
    query_parameters: {
      range: 'Time range filter (24h, 7d, 30d, 90d, all)',
    },
    rate_limits: {
      window: '15 minutes',
      max_requests: 100,
    },
  });
});

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  logger.error({ err }, 'Unhandled error');
  res.status(500).json({ error: 'Internal server error' });
});

export async function startAPIServer(): Promise<void> {
  await db.initialize();
  await redis.connect();

  app.listen(config.api.port, config.api.host, () => {
    logger.info(
      { host: config.api.host, port: config.api.port },
      'API server started'
    );
  });
}

export default app;
