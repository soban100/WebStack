import 'dotenv/config';
import pg from 'pg';

const pool = new pg.Pool({
  host: process.env.PGHOST || 'localhost',
  user: process.env.PGUSER || 'postgres',
  database: process.env.PGDATABASE || 'ghost_portal',
  port: Number(process.env.PGPORT) || 5432,
  password: String(process.env.DB_PASSWORD)
});

pool.query(`
  SELECT column_name, data_type, column_default, is_nullable
  FROM information_schema.columns
  WHERE table_name = 'users'
  ORDER BY ordinal_position
`).then(r => {
  console.log('Users columns:', JSON.stringify(r.rows, null, 2));
  pool.end();
}).catch(e => { console.error(e); pool.end(); });
