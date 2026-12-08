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

// Comptes [DÉMO] de l'équipe Market : un par rôle de la matrice RBAC de l'énoncé.
// Clients ≠ utilisateurs : ces comptes n'ont pas de ligne dans orders.customers.
const staffPassword = process.env.DEMO_STAFF_PASSWORD || password;
const demoStaff = [
  { id: '33333333-3333-4333-8333-333333333333', email: 'admin@teranga.local', role: 'admin' },
  { id: '44444444-4444-4444-8444-444444444444', email: 'catalog@teranga.local', role: 'catalog_manager' },
  { id: '55555555-5555-4555-8555-555555555555', email: 'analyst@teranga.local', role: 'analyst' },
  { id: '66666666-6666-4666-8666-666666666666', email: 'logistics@teranga.local', role: 'logistics' },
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

    const staffPasswordHash = await bcrypt.hash(staffPassword, 10);
    for (const staff of demoStaff) {
      await client.query(`
        INSERT INTO auth.roles (role_name)
        VALUES ($1)
        ON CONFLICT (role_name) DO NOTHING
      `, [staff.role]);

      await client.query(`
        INSERT INTO auth.users (user_id, email, password_hash, is_active)
        VALUES ($1, $2, $3, true)
        ON CONFLICT (user_id) DO UPDATE SET
          email = EXCLUDED.email,
          password_hash = EXCLUDED.password_hash,
          is_active = true
      `, [staff.id, staff.email, staffPasswordHash]);

      await client.query(`
        INSERT INTO auth.user_roles (user_id, role_name)
        VALUES ($1, $2)
        ON CONFLICT (user_id, role_name) DO NOTHING
      `, [staff.id, staff.role]);
    }

    await client.query('COMMIT');
    console.log('Données [DÉMO] créées ou actualisées :');
    demoUsers.forEach((user) => console.log(`- ${user.email} (customer)`));
    demoStaff.forEach((staff) => console.log(`- ${staff.email} (${staff.role})`));
    console.log('Mots de passe : variables DEMO_CUSTOMER_PASSWORD et DEMO_STAFF_PASSWORD (par défaut, le mot de passe client [DÉMO]).');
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
