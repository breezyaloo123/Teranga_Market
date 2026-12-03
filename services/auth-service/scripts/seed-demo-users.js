require('dotenv').config();
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const databaseUrl = process.env.SEED_DATABASE_URL || process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('SEED_DATABASE_URL ou DATABASE_URL est obligatoire.');
  process.exit(1);
}

const password = process.env.DEMO_CUSTOMER_PASSWORD || 'DemoCustomer2026!';
const demoUsers = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'customer.a@teranga.local',
    city: 'Dakar',
    state: 'Dakar',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'customer.b@teranga.local',
    city: 'Thiès',
    state: 'Thiès',
  },
];

async function seed() {
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    await client.query('BEGIN');

    await client.query(`
      INSERT INTO auth.roles (role_name)
      VALUES ('customer')
      ON CONFLICT (role_name) DO NOTHING
    `);

    await client.query(`
      INSERT INTO orders.channels (channel_id, channel_name)
      VALUES ('WEB', 'Site web')
      ON CONFLICT (channel_id) DO UPDATE SET channel_name = EXCLUDED.channel_name
    `);

    await client.query(`
      INSERT INTO orders.stores (store_id, store_city, store_state, store_type)
      VALUES ('STORE-01', 'Dakar', 'Dakar', 'online')
      ON CONFLICT (store_id) DO UPDATE SET
        store_city = EXCLUDED.store_city,
        store_state = EXCLUDED.store_state,
        store_type = EXCLUDED.store_type
    `);

    for (const user of demoUsers) {
      await client.query(`
        INSERT INTO auth.users (user_id, email, password_hash, is_active)
        VALUES ($1, $2, $3, true)
        ON CONFLICT (user_id) DO UPDATE SET
          email = EXCLUDED.email,
          password_hash = EXCLUDED.password_hash,
          is_active = true
      `, [user.id, user.email, passwordHash]);

      await client.query(`
        INSERT INTO auth.user_roles (user_id, role_name)
        VALUES ($1, 'customer')
        ON CONFLICT (user_id, role_name) DO NOTHING
      `, [user.id]);

      await client.query(`
        INSERT INTO orders.customers (customer_id, signup_date, city, state, segment, status)
        VALUES ($1, CURRENT_DATE, $2, $3, 'demo', 'active')
        ON CONFLICT (customer_id) DO UPDATE SET
          city = EXCLUDED.city,
          state = EXCLUDED.state,
          segment = EXCLUDED.segment,
          status = EXCLUDED.status
      `, [user.id, user.city, user.state]);
    }

    await client.query('COMMIT');
    console.log('Données [DÉMO] créées ou actualisées :');
    demoUsers.forEach((user) => console.log(`- ${user.email}`));
    console.log(`Mot de passe [DÉMO] : ${password}`);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Échec du seed [DÉMO] :', error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
