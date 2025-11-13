import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.join(process.cwd(), 'duel-arena.db');
const db = new Database(dbPath);

// Test wallet address - replace with the one you're checking
const TEST_ADDRESS = '0x25343A2c3a562034D22310f92341350E9Fe5a28e'; // PUT THE WALLET YOU'RE TESTING HERE

console.log('🔍 Database Debug - Checking Cashout Rewards\n');
console.log('═'.repeat(70));

// Check total cashout rewards in database
const totalCashouts = db.prepare(`
  SELECT COUNT(*) as count, SUM(amount) as total
  FROM cashout_rewards
`).get();

console.log(`\n📊 Total Cashout Rewards in Database:`);
console.log(`   Records: ${totalCashouts.count}`);
console.log(`   Total ETH: ${totalCashouts.total}`);

// Check for the test address
const testAddr = TEST_ADDRESS.toLowerCase();
const addressCashouts = db.prepare(`
  SELECT COUNT(*) as count, SUM(amount) as total
  FROM cashout_rewards
  WHERE recipient = ?
`).get(testAddr);

console.log(`\n📊 Cashout Rewards for ${TEST_ADDRESS}:`);
console.log(`   Records: ${addressCashouts.count || 0}`);
console.log(`   Total ETH: ${addressCashouts.total || 0}`);

// Show sample records
console.log(`\n📋 Sample Cashout Records (first 10):`);
const samples = db.prepare(`
  SELECT * FROM cashout_rewards
  LIMIT 10
`).all();

for (const record of samples) {
  console.log(`   ${record.recipient}: ${record.amount} ETH (tx: ${record.tx_hash.slice(0, 10)}...)`);
}

// Check if address exists in any form
console.log(`\n🔍 Checking for address variations:`);
const variations = [
  TEST_ADDRESS,
  TEST_ADDRESS.toLowerCase(),
  TEST_ADDRESS.toUpperCase()
];

for (const variant of variations) {
  const check = db.prepare(`
    SELECT COUNT(*) as count
    FROM cashout_rewards
    WHERE recipient = ?
  `).get(variant);
  
  console.log(`   ${variant}: ${check.count} records`);
}

// Show top 10 recipients
console.log(`\n🏆 Top 10 Cashout Recipients:`);
const topRecipients = db.prepare(`
  SELECT recipient, COUNT(*) as count, SUM(amount) as total
  FROM cashout_rewards
  GROUP BY recipient
  ORDER BY total DESC
  LIMIT 10
`).all();

for (const r of topRecipients) {
  console.log(`   ${r.recipient}: ${r.total.toFixed(4)} ETH (${r.count} payouts)`);
}

// Check Excalibur rewards too for comparison
console.log(`\n📊 Excalibur Rewards (for comparison):`);
const totalExcal = db.prepare(`
  SELECT COUNT(*) as count, SUM(amount) as total
  FROM excalibur_payouts
`).get();

console.log(`   Total records: ${totalExcal.count}`);
console.log(`   Total ETH: ${totalExcal.total}`);

const addressExcal = db.prepare(`
  SELECT COUNT(*) as count, SUM(amount) as total
  FROM excalibur_payouts
  WHERE recipient = ?
`).get(testAddr);

console.log(`   For ${TEST_ADDRESS}: ${addressExcal.count || 0} payouts, ${addressExcal.total || 0} ETH`);

console.log('\n' + '═'.repeat(70));
console.log('\n✅ Debug complete!\n');

db.close();