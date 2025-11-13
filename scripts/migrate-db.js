import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.join(process.cwd(), 'duel-arena.db');
const db = new Database(dbPath);

console.log('🔄 Migrating database...\n');

// Check if block_time column exists, if not add it
try {
  db.prepare('SELECT block_time FROM battles LIMIT 1').get();
  console.log('✓ block_time column already exists');
} catch (error) {
  console.log('Adding block_time column to battles table...');
  db.exec('ALTER TABLE battles ADD COLUMN block_time INTEGER');
  console.log('✓ block_time column added');
}

// Add new tables
console.log('\nAdding reward tables...');
db.exec(`
  CREATE TABLE IF NOT EXISTS excalibur_payouts (
    tx_hash TEXT PRIMARY KEY,
    recipient TEXT NOT NULL,
    amount REAL NOT NULL,
    block_number INTEGER NOT NULL,
    block_time INTEGER
  );

  CREATE INDEX IF NOT EXISTS idx_excal_recipient ON excalibur_payouts(recipient);

  CREATE TABLE IF NOT EXISTS cashout_rewards (
    tx_hash TEXT PRIMARY KEY,
    recipient TEXT NOT NULL,
    amount REAL NOT NULL,
    block_number INTEGER NOT NULL,
    block_time INTEGER
  );

  CREATE INDEX IF NOT EXISTS idx_cashout_recipient ON cashout_rewards(recipient);
`);

console.log('✓ Reward tables created\n');
console.log('✅ Database migration complete!\n');