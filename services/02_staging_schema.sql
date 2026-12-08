-- =====================================================================
-- Zone staging : copie fidèle des sept CSV avant nettoyage.
-- Toutes les colonnes métier restent en text pour ne jamais perdre une
-- valeur brute invalide. Les conversions sont réalisées à l'étape suivante.
-- =====================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS staging;

CREATE TABLE IF NOT EXISTS staging.ingestion_runs (
  run_id            bigserial PRIMARY KEY,
  source_directory  text NOT NULL,
  status            text NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
  row_counts        jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at        timestamptz NOT NULL DEFAULT now(),
  completed_at      timestamptz
);

CREATE UNLOGGED TABLE IF NOT EXISTS staging.customer_raw (
  customer_id text,
  signup_date text,
  city        text,
  state       text,
  segment     text,
  status      text,
  loaded_at   timestamptz NOT NULL DEFAULT now()
);

CREATE UNLOGGED TABLE IF NOT EXISTS staging.store_raw (
  store_id    text,
  store_city  text,
  store_state text,
  store_type  text,
  loaded_at   timestamptz NOT NULL DEFAULT now()
);

CREATE UNLOGGED TABLE IF NOT EXISTS staging.channel_raw (
  channel_id   text,
  channel_name text,
  loaded_at    timestamptz NOT NULL DEFAULT now()
);

CREATE UNLOGGED TABLE IF NOT EXISTS staging.promotion_raw (
  promo_id       text,
  promo_type     text,
  start_date     text,
  end_date       text,
  discount_value text,
  loaded_at      timestamptz NOT NULL DEFAULT now()
);

CREATE UNLOGGED TABLE IF NOT EXISTS staging.orders_raw (
  order_id     text,
  customer_id  text,
  order_date   text,
  store_id     text,
  channel_id   text,
  payment_type text,
  year         text,
  week         text,
  loaded_at    timestamptz NOT NULL DEFAULT now()
);

CREATE UNLOGGED TABLE IF NOT EXISTS staging.order_item_raw (
  order_item_id text,
  order_id      text,
  product_id    text,
  promo_id      text,
  quantity      text,
  item_discount text,
  loaded_at     timestamptz NOT NULL DEFAULT now()
);

CREATE UNLOGGED TABLE IF NOT EXISTS staging.price_change_raw (
  product_id text,
  year       text,
  week       text,
  unit_price text,
  loaded_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS staging.items_priced (
  order_item_id       text,
  order_id            text,
  order_date          date,
  product_id          text,
  promo_id            text,
  quantity            integer,
  unit_price_cents    bigint,
  item_discount_cents bigint,
  line_total_cents    bigint,
  price_backfilled    boolean NOT NULL DEFAULT false,
  is_valid            boolean NOT NULL,
  rejection_reason    text,
  transformed_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS staging.order_quality (
  order_id             text,
  order_date           date,
  item_count           integer NOT NULL DEFAULT 0,
  total_cents          bigint,
  discount_cents       bigint,
  is_valid             boolean NOT NULL,
  rejection_reason     text,
  transformed_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_staging_orders_raw_id ON staging.orders_raw (order_id);
CREATE INDEX IF NOT EXISTS idx_staging_items_raw_order ON staging.order_item_raw (order_id);
CREATE INDEX IF NOT EXISTS idx_staging_prices_product_period ON staging.price_change_raw (product_id, year, week);
CREATE INDEX IF NOT EXISTS idx_staging_items_priced_order ON staging.items_priced (order_id);
CREATE INDEX IF NOT EXISTS idx_staging_quality_valid ON staging.order_quality (is_valid, order_id);

COMMIT;
