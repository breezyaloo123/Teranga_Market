-- =====================================================================
-- Étape 3 : transforme les sept CSV bruts de staging vers orders.*
--
-- Règles principales :
--   * les conversions invalides deviennent NULL, sans interrompre le lot ;
--   * le prix est le dernier prix connu à la date de commande ;
--   * s'il n'existe aucun prix antérieur, le premier prix futur est utilisé
--     et price_backfilled = true permet de le signaler ;
--   * une commande est entièrement rejetée dès qu'elle ou un de ses articles
--     est invalide ; les valeurs brutes restent dans orders.rejected_records ;
--   * les UPSERT rendent une nouvelle exécution du même lot idempotente.
-- =====================================================================

BEGIN;

SET LOCAL work_mem = '128MB';

CREATE OR REPLACE FUNCTION staging.try_date(input_value text)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  parsed date;
  expected text;
BEGIN
  IF input_value ~ '^\d{4}-\d{2}-\d{2}$' THEN
    parsed := to_date(input_value, 'YYYY-MM-DD');
    expected := to_char(parsed, 'YYYY-MM-DD');
  ELSIF input_value ~ '^\d{2}-\d{2}-\d{4}$' THEN
    parsed := to_date(input_value, 'DD-MM-YYYY');
    expected := to_char(parsed, 'DD-MM-YYYY');
  ELSE
    RETURN NULL;
  END IF;
  RETURN CASE WHEN expected = input_value THEN parsed ELSE NULL END;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION staging.try_integer(input_value text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN btrim(input_value) ~ '^[+-]?\d+$'
      AND btrim(input_value)::numeric BETWEEN -2147483648 AND 2147483647
    THEN btrim(input_value)::integer
    ELSE NULL
  END
$$;

CREATE OR REPLACE FUNCTION staging.try_numeric(input_value text)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN btrim(input_value) ~ '^[+-]?(\d+(\.\d*)?|\.\d+)$'
    THEN btrim(input_value)::numeric
    ELSE NULL
  END
$$;

TRUNCATE staging.items_priced, staging.order_quality;

-- Les rejets du lot courant sont remplacés lors d'une nouvelle transformation.
DELETE FROM orders.rejected_records
WHERE source_file IN (
  'CUSTOMER.csv', 'STORE.csv', 'CHANNEL.csv', 'PROMOTION.csv',
  'ORDER.csv', 'ORDER_ITEM.csv', 'PRICE_CHANGE.csv'
);

-- ---------------------------------------------------------------------
-- Dimensions
-- ---------------------------------------------------------------------
INSERT INTO orders.rejected_records (source_file, reason, raw)
SELECT 'CUSTOMER.csv', 'client invalide', to_jsonb(c)
FROM staging.customer_raw c
WHERE nullif(btrim(customer_id), '') IS NULL
   OR staging.try_date(signup_date) IS NULL
   OR nullif(btrim(city), '') IS NULL
   OR nullif(btrim(state), '') IS NULL
   OR nullif(btrim(segment), '') IS NULL
   OR lower(btrim(status)) NOT IN ('active', 'churned');

INSERT INTO orders.customers (customer_id, signup_date, city, state, segment, status)
SELECT btrim(customer_id), staging.try_date(signup_date), btrim(city), btrim(state),
       btrim(segment), lower(btrim(status))
FROM staging.customer_raw
WHERE nullif(btrim(customer_id), '') IS NOT NULL
  AND staging.try_date(signup_date) IS NOT NULL
  AND nullif(btrim(city), '') IS NOT NULL
  AND nullif(btrim(state), '') IS NOT NULL
  AND nullif(btrim(segment), '') IS NOT NULL
  AND lower(btrim(status)) IN ('active', 'churned')
ON CONFLICT (customer_id) DO UPDATE SET
  signup_date = EXCLUDED.signup_date,
  city = EXCLUDED.city,
  state = EXCLUDED.state,
  segment = EXCLUDED.segment,
  status = EXCLUDED.status;

INSERT INTO orders.rejected_records (source_file, reason, raw)
SELECT 'STORE.csv', 'magasin invalide', to_jsonb(s)
FROM staging.store_raw s
WHERE nullif(btrim(store_id), '') IS NULL
   OR nullif(btrim(store_city), '') IS NULL
   OR nullif(btrim(store_state), '') IS NULL
   OR nullif(btrim(store_type), '') IS NULL;

INSERT INTO orders.stores (store_id, store_city, store_state, store_type)
SELECT btrim(store_id), btrim(store_city), btrim(store_state), btrim(store_type)
FROM staging.store_raw
WHERE nullif(btrim(store_id), '') IS NOT NULL
  AND nullif(btrim(store_city), '') IS NOT NULL
  AND nullif(btrim(store_state), '') IS NOT NULL
  AND nullif(btrim(store_type), '') IS NOT NULL
ON CONFLICT (store_id) DO UPDATE SET
  store_city = EXCLUDED.store_city,
  store_state = EXCLUDED.store_state,
  store_type = EXCLUDED.store_type;

INSERT INTO orders.rejected_records (source_file, reason, raw)
SELECT 'CHANNEL.csv', 'canal invalide', to_jsonb(c)
FROM staging.channel_raw c
WHERE nullif(btrim(channel_id), '') IS NULL
   OR nullif(btrim(channel_name), '') IS NULL;

INSERT INTO orders.channels (channel_id, channel_name)
SELECT btrim(channel_id), btrim(channel_name)
FROM staging.channel_raw
WHERE nullif(btrim(channel_id), '') IS NOT NULL
  AND nullif(btrim(channel_name), '') IS NOT NULL
ON CONFLICT (channel_id) DO UPDATE SET channel_name = EXCLUDED.channel_name;

INSERT INTO orders.rejected_records (source_file, reason, raw)
SELECT 'PROMOTION.csv', 'promotion invalide', to_jsonb(p)
FROM staging.promotion_raw p
WHERE nullif(btrim(promo_id), '') IS NULL
   OR upper(btrim(promo_type)) NOT IN ('PCT_OFF', 'FLAT_OFF', 'BOGO')
   OR staging.try_date(start_date) IS NULL
   OR staging.try_date(end_date) IS NULL
   OR staging.try_date(end_date) < staging.try_date(start_date)
   OR staging.try_numeric(discount_value) IS NULL
   OR staging.try_numeric(discount_value) < 0;

INSERT INTO orders.promotions
  (promo_id, promo_type, start_date, end_date, discount_value)
SELECT btrim(promo_id), upper(btrim(promo_type)), staging.try_date(start_date),
       staging.try_date(end_date), staging.try_numeric(discount_value)
FROM staging.promotion_raw
WHERE nullif(btrim(promo_id), '') IS NOT NULL
  AND upper(btrim(promo_type)) IN ('PCT_OFF', 'FLAT_OFF', 'BOGO')
  AND staging.try_date(start_date) IS NOT NULL
  AND staging.try_date(end_date) >= staging.try_date(start_date)
  AND staging.try_numeric(discount_value) >= 0
ON CONFLICT (promo_id) DO UPDATE SET
  promo_type = EXCLUDED.promo_type,
  start_date = EXCLUDED.start_date,
  end_date = EXCLUDED.end_date,
  discount_value = EXCLUDED.discount_value;

-- ---------------------------------------------------------------------
-- Nettoyage des commandes et articles
-- ---------------------------------------------------------------------
CREATE TEMP TABLE cleaned_orders ON COMMIT DROP AS
SELECT
  btrim(order_id) AS order_id,
  btrim(customer_id) AS customer_id,
  staging.try_date(order_date) AS order_date,
  btrim(store_id) AS store_id,
  btrim(channel_id) AS channel_id,
  btrim(payment_type) AS payment_type,
  COALESCE(staging.try_integer(year),
           extract(isoyear FROM staging.try_date(order_date))::integer) AS order_year,
  COALESCE(staging.try_integer(week),
           extract(week FROM staging.try_date(order_date))::integer) AS order_week,
  count(*) OVER (PARTITION BY btrim(order_id)) AS duplicate_count,
  o.ctid AS src_ctid
FROM staging.orders_raw o;

CREATE TEMP TABLE cleaned_items ON COMMIT DROP AS
SELECT
  btrim(order_item_id) AS order_item_id,
  btrim(order_id) AS order_id,
  btrim(product_id) AS product_id,
  nullif(btrim(promo_id), '') AS promo_id,
  staging.try_integer(quantity) AS quantity,
  round(staging.try_numeric(item_discount) * 100)::bigint AS item_discount_cents,
  count(*) OVER (PARTITION BY btrim(order_item_id)) AS duplicate_count,
  i.ctid AS src_ctid
FROM staging.order_item_raw i;

CREATE TEMP TABLE cleaned_prices ON COMMIT DROP AS
SELECT
  btrim(product_id) AS product_id,
  staging.try_integer(year) * 100 + staging.try_integer(week) AS yw,
  round(staging.try_numeric(unit_price) * 100)::bigint AS unit_price_cents
FROM staging.price_change_raw
WHERE nullif(btrim(product_id), '') IS NOT NULL
  AND staging.try_numeric(unit_price) >= 0
  AND staging.try_integer(year) IS NOT NULL
  AND staging.try_integer(week) BETWEEN 1 AND 53;

CREATE INDEX idx_cleaned_prices_lookup ON cleaned_prices (product_id, yw);
ANALYZE cleaned_prices;

CREATE TEMP TABLE one_order ON COMMIT DROP AS
SELECT DISTINCT ON (order_id) *
FROM cleaned_orders
ORDER BY order_id;

CREATE INDEX idx_one_order_id ON one_order (order_id);
ANALYZE one_order;
ANALYZE cleaned_items;

WITH priced AS (
  SELECT
    i.*,
    o.order_date,
    o.order_year,
    o.order_week,
    (o.order_id IS NOT NULL) AS order_exists,
    p.unit_price_cents,
    COALESCE(p.price_backfilled, false) AS price_backfilled,
    (i.promo_id IS NULL OR promo.promo_id IS NOT NULL) AS promotion_exists
  FROM cleaned_items i
  LEFT JOIN one_order o ON o.order_id = i.order_id
  LEFT JOIN orders.promotions promo ON promo.promo_id = i.promo_id
  LEFT JOIN LATERAL (
    (SELECT pc.unit_price_cents,
            false AS price_backfilled
     FROM cleaned_prices pc
     WHERE pc.product_id = i.product_id
       AND pc.yw <= o.order_year * 100 + o.order_week
     ORDER BY pc.yw DESC
     LIMIT 1)
    UNION ALL
    (SELECT pc.unit_price_cents,
            true
     FROM cleaned_prices pc
     WHERE pc.product_id = i.product_id
       AND pc.yw > o.order_year * 100 + o.order_week
     ORDER BY pc.yw ASC
     LIMIT 1)
    LIMIT 1
  ) p ON true
), validated AS (
  SELECT *,
    CASE
      WHEN nullif(order_item_id, '') IS NULL THEN 'identifiant article manquant'
      WHEN duplicate_count > 1 THEN 'identifiant article dupliqué'
      WHEN NOT order_exists OR order_date IS NULL THEN 'commande parente absente ou date invalide'
      WHEN nullif(product_id, '') IS NULL THEN 'produit manquant'
      WHEN quantity IS NULL OR quantity <= 0 THEN 'quantité invalide'
      WHEN item_discount_cents IS NULL OR item_discount_cents < 0 THEN 'remise invalide'
      WHEN unit_price_cents IS NULL THEN 'prix historique introuvable'
      WHEN NOT promotion_exists THEN 'promotion inconnue'
      WHEN quantity * unit_price_cents - item_discount_cents < 0 THEN 'total de ligne négatif'
      ELSE NULL
    END AS rejection_reason
  FROM priced
)
INSERT INTO staging.items_priced
  (order_item_id, order_id, order_date, product_id, promo_id, quantity,
   unit_price_cents, item_discount_cents, line_total_cents,
   price_backfilled, is_valid, rejection_reason)
SELECT order_item_id, order_id, order_date, product_id, promo_id, quantity,
       unit_price_cents, item_discount_cents,
       CASE WHEN quantity IS NOT NULL AND unit_price_cents IS NOT NULL
                  AND item_discount_cents IS NOT NULL
            THEN quantity * unit_price_cents - item_discount_cents END,
       price_backfilled, rejection_reason IS NULL, rejection_reason
FROM validated;

WITH item_totals AS (
  SELECT order_id, order_date,
         count(*) AS item_count,
         count(*) FILTER (WHERE NOT is_valid) AS invalid_count,
         sum(line_total_cents) AS total_cents,
         sum(item_discount_cents) AS discount_cents
  FROM staging.items_priced
  GROUP BY order_id, order_date
), evaluated AS (
  SELECT o.*,
         COALESCE(i.item_count, 0)::integer AS item_count,
         i.total_cents,
         i.discount_cents,
         CASE
           WHEN nullif(o.order_id, '') IS NULL THEN 'identifiant commande manquant'
           WHEN o.duplicate_count > 1 THEN 'identifiant commande dupliqué'
           WHEN o.order_date IS NULL THEN 'date de commande invalide'
           WHEN o.customer_id IS NULL OR c.customer_id IS NULL THEN 'client inconnu'
           WHEN o.store_id IS NULL OR s.store_id IS NULL THEN 'magasin inconnu'
           WHEN o.channel_id IS NULL OR ch.channel_id IS NULL THEN 'canal inconnu'
           WHEN nullif(o.payment_type, '') IS NULL THEN 'type de paiement manquant'
           WHEN COALESCE(i.item_count, 0) = 0 THEN 'commande sans article'
           WHEN COALESCE(i.invalid_count, 0) > 0 THEN 'commande contenant un article invalide'
           ELSE NULL
         END AS rejection_reason
  FROM cleaned_orders o
  LEFT JOIN orders.customers c ON c.customer_id = o.customer_id
  LEFT JOIN orders.stores s ON s.store_id = o.store_id
  LEFT JOIN orders.channels ch ON ch.channel_id = o.channel_id
  LEFT JOIN item_totals i ON i.order_id = o.order_id AND i.order_date = o.order_date
)
INSERT INTO staging.order_quality
  (order_id, order_date, item_count, total_cents, discount_cents,
   is_valid, rejection_reason)
SELECT order_id, order_date, item_count, total_cents, discount_cents,
       rejection_reason IS NULL, rejection_reason
FROM evaluated;

INSERT INTO orders.rejected_records (source_file, reason, raw)
SELECT 'ORDER.csv', q.rejection_reason, to_jsonb(raw_o)
FROM staging.order_quality q
JOIN cleaned_orders o
  ON (o.order_id = q.order_id OR (o.order_id IS NULL AND q.order_id IS NULL))
 AND (o.order_date = q.order_date OR (o.order_date IS NULL AND q.order_date IS NULL))
JOIN staging.orders_raw raw_o ON raw_o.ctid = o.src_ctid
WHERE NOT q.is_valid;

INSERT INTO orders.rejected_records (source_file, reason, raw)
SELECT 'ORDER_ITEM.csv', p.rejection_reason, to_jsonb(raw_i)
FROM staging.items_priced p
JOIN cleaned_items i
  ON (i.order_item_id = p.order_item_id OR (i.order_item_id IS NULL AND p.order_item_id IS NULL))
 AND (i.order_id = p.order_id OR (i.order_id IS NULL AND p.order_id IS NULL))
JOIN staging.order_item_raw raw_i ON raw_i.ctid = i.src_ctid
WHERE NOT p.is_valid;

-- ---------------------------------------------------------------------
-- Publication atomique dans le schéma métier
-- ---------------------------------------------------------------------
INSERT INTO orders.orders
  (order_id, customer_id, order_date, store_id, channel_id, payment_type,
   status, total_cents, discount_cents)
SELECT o.order_id, o.customer_id, o.order_date, o.store_id, o.channel_id,
       o.payment_type, 'delivered', q.total_cents, q.discount_cents
FROM cleaned_orders o
JOIN staging.order_quality q
  ON q.order_id = o.order_id AND q.order_date = o.order_date
WHERE q.is_valid
ON CONFLICT (order_id, order_date) DO UPDATE SET
  customer_id = EXCLUDED.customer_id,
  store_id = EXCLUDED.store_id,
  channel_id = EXCLUDED.channel_id,
  payment_type = EXCLUDED.payment_type,
  total_cents = EXCLUDED.total_cents,
  discount_cents = EXCLUDED.discount_cents;

INSERT INTO orders.order_items
  (order_item_id, order_id, order_date, product_id, promo_id, quantity,
   unit_price_cents, item_discount_cents)
SELECT p.order_item_id, p.order_id, p.order_date, p.product_id, p.promo_id,
       p.quantity, p.unit_price_cents, p.item_discount_cents
FROM staging.items_priced p
JOIN staging.order_quality q
  ON q.order_id = p.order_id AND q.order_date = p.order_date
WHERE p.is_valid AND q.is_valid
ON CONFLICT (order_item_id, order_date) DO UPDATE SET
  order_id = EXCLUDED.order_id,
  product_id = EXCLUDED.product_id,
  promo_id = EXCLUDED.promo_id,
  quantity = EXCLUDED.quantity,
  unit_price_cents = EXCLUDED.unit_price_cents,
  item_discount_cents = EXCLUDED.item_discount_cents;

COMMIT;

-- Résumé lisible dans psql et dans les journaux CI.
SELECT
  (SELECT count(*) FROM staging.order_quality WHERE is_valid) AS commandes_acceptees,
  (SELECT count(*) FROM staging.order_quality WHERE NOT is_valid) AS commandes_rejetees,
  (SELECT count(*) FROM staging.items_priced WHERE is_valid) AS articles_acceptes,
  (SELECT count(*) FROM staging.items_priced WHERE NOT is_valid) AS articles_rejetes,
  (SELECT count(*) FROM staging.items_priced WHERE price_backfilled) AS prix_backfilles;
