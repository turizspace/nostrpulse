-- Create role safely
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT FROM pg_roles WHERE rolname = 'nostr'
    ) THEN
        CREATE ROLE nostr WITH LOGIN PASSWORD 'changeme';
    END IF;
END
$$;

-- Create database safely
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT FROM pg_database WHERE datname = 'nostr_analytics'
    ) THEN
        CREATE DATABASE nostr_analytics;
    END IF;
END
$$;

-- Grant privileges
GRANT ALL PRIVILEGES ON DATABASE nostr_analytics TO nostr;
