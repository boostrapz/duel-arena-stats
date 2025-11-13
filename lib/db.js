import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.join(process.cwd(), 'duel-arena.db');
const db = new Database(dbPath);

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS battles (
    battle_id TEXT PRIMARY KEY,
    player_one TEXT NOT NULL,
    player_two TEXT NOT NULL,
    eth_value REAL NOT NULL,
    matched INTEGER DEFAULT 0,
    winner TEXT,
    block_number INTEGER NOT NULL,
    block_time INTEGER,
    created_at INTEGER DEFAULT (strftime('%s', 'now'))
  );

  CREATE INDEX IF NOT EXISTS idx_player_one ON battles(player_one);
  CREATE INDEX IF NOT EXISTS idx_player_two ON battles(player_two);
  CREATE INDEX IF NOT EXISTS idx_winner ON battles(winner);
  CREATE INDEX IF NOT EXISTS idx_block_number ON battles(block_number);
  CREATE INDEX IF NOT EXISTS idx_block_time ON battles(block_time);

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

  CREATE TABLE IF NOT EXISTS sync_progress (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    last_synced_block INTEGER NOT NULL DEFAULT 0,
    last_sync_time INTEGER DEFAULT (strftime('%s', 'now'))
  );

  INSERT OR IGNORE INTO sync_progress (id, last_synced_block) VALUES (1, 0);
`);

export function getLastSyncedBlock() {
  const row = db.prepare('SELECT last_synced_block FROM sync_progress WHERE id = 1').get();
  return row?.last_synced_block || 0;
}

export function setLastSyncedBlock(block) {
  db.prepare('UPDATE sync_progress SET last_synced_block = ?, last_sync_time = ? WHERE id = 1')
    .run(block, Math.floor(Date.now() / 1000));
}

export function insertBattle(battleId, playerOne, playerTwo, ethValue, blockNumber, blockTime) {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO battles (battle_id, player_one, player_two, eth_value, block_number, block_time)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  stmt.run(battleId, playerOne.toLowerCase(), playerTwo.toLowerCase(), ethValue, blockNumber, blockTime);
}

export function insertBattlesBatch(battles) {
  const insert = db.prepare(`
    INSERT OR IGNORE INTO battles (battle_id, player_one, player_two, eth_value, block_number, block_time)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  
  const insertMany = db.transaction((battles) => {
    for (const battle of battles) {
      insert.run(
        battle.battleId,
        battle.playerOne.toLowerCase(),
        battle.playerTwo.toLowerCase(),
        battle.ethValue,
        battle.blockNumber,
        battle.blockTime || null
      );
    }
  });
  
  insertMany(battles);
}

export function updateBattleMatched(battleId) {
  db.prepare('UPDATE battles SET matched = 1 WHERE battle_id = ?').run(battleId);
}

export function updateBattlesMatchedBatch(battleIds) {
  const update = db.prepare('UPDATE battles SET matched = 1 WHERE battle_id = ?');
  
  const updateMany = db.transaction((ids) => {
    for (const id of ids) {
      update.run(id);
    }
  });
  
  updateMany(battleIds);
}

export function updateBattleWinner(battleId, winner) {
  db.prepare('UPDATE battles SET winner = ? WHERE battle_id = ?').run(winner.toLowerCase(), battleId);
}

export function updateBattleWinnersBatch(winners) {
  const update = db.prepare('UPDATE battles SET winner = ? WHERE battle_id = ?');
  
  const updateMany = db.transaction((winners) => {
    for (const w of winners) {
      update.run(w.winner.toLowerCase(), w.battleId);
    }
  });
  
  updateMany(winners);
}

export function insertExcaliburPayoutsBatch(payouts) {
  const insert = db.prepare(`
    INSERT OR IGNORE INTO excalibur_payouts (tx_hash, recipient, amount, block_number, block_time)
    VALUES (?, ?, ?, ?, ?)
  `);
  
  const insertMany = db.transaction((payouts) => {
    for (const p of payouts) {
      insert.run(p.txHash, p.recipient.toLowerCase(), p.amount, p.blockNumber, p.blockTime || null);
    }
  });
  
  insertMany(payouts);
}

export function insertCashoutRewardsBatch(rewards) {
  const insert = db.prepare(`
    INSERT OR IGNORE INTO cashout_rewards (tx_hash, recipient, amount, block_number, block_time)
    VALUES (?, ?, ?, ?, ?)
  `);
  
  const insertMany = db.transaction((rewards) => {
    for (const r of rewards) {
      insert.run(r.txHash, r.recipient.toLowerCase(), r.amount, r.blockNumber, r.blockTime || null);
    }
  });
  
  insertMany(rewards);
}

// Updated stats calculation with Excalibur
export function getPlayerStats(address) {
  const addr = address.toLowerCase();
  
  const battles = db.prepare(`
    SELECT * FROM battles 
    WHERE (player_one = ? OR player_two = ?) AND matched = 1
  `).all(addr, addr);

  const excaliburs = db.prepare(`
    SELECT SUM(amount) as total, COUNT(*) as count
    FROM excalibur_payouts
    WHERE recipient = ?
  `).get(addr);

  const cashouts = db.prepare(`
    SELECT SUM(amount) as total
    FROM cashout_rewards
    WHERE recipient = ?
  `).get(addr);

  let totalBattles = 0;
  let smallBattles = 0;
  let largeBattles = 0;
  let wins = 0;
  let losses = 0;
  let ethSpent = 0;
  let ethWonPreFees = 0;
  let totalExcalChance = 0;

  // Assume ETH price ~$3000 for now (we'll improve this later)
  const ETH_USD = 3000;

  for (const battle of battles) {
    totalBattles++;
    ethSpent += battle.eth_value;
    
    if (battle.eth_value < 0.01) {
      smallBattles++;
    } else {
      largeBattles++;
    }

    if (battle.winner) {
      if (battle.winner === addr) {
        wins++;
        ethWonPreFees += battle.eth_value * 2;
      } else {
        losses++;
      }
    }

    // Calculate Excalibur chance for this duel
    const stakeUSD = battle.eth_value * ETH_USD;
    const maxStakeUSD = 5000;
    const stakeFactor = Math.min(stakeUSD / maxStakeUSD, 1);
    
    // Progressive scaling: (2 - 1) * (1 - stakeFactor) + 1
    const scaling = 1 + (1 - stakeFactor);
    
    // Base chance with scaling, capped at 2%
    const excalChance = Math.min((stakeUSD * 0.02 / 3333) * scaling, 0.02);
    totalExcalChance += excalChance;
  }

  const winrate = totalBattles > 0 ? (wins / totalBattles) * 100 : 0;
  const netPreFees = ethWonPreFees - ethSpent;
  const roiPreFees = ethSpent > 0 ? (netPreFees / ethSpent) * 100 : 0;
  
  const ethWonPostFees = ethWonPreFees * 0.95;
  const netPostFees = ethWonPostFees - ethSpent;
  const roiPostFees = ethSpent > 0 ? (netPostFees / ethSpent) * 100 : 0;
  
  const avgExcalChance = totalBattles > 0 ? (totalExcalChance / totalBattles) * 100 : 0;
  const expectedExcaliburs = totalExcalChance;

  const excaliburETH = excaliburs?.total || 0;
  const excaliburPayouts = excaliburs?.count || 0;
  const cashoutETH = cashouts?.total || 0;

  const totalNet = netPostFees + excaliburETH + cashoutETH;
  const totalROI = ethSpent > 0 ? (totalNet / ethSpent) * 100 : 0;

  const expectedWins = totalBattles * 0.5;
  const luckPercentile = totalBattles > 0 ? Math.min(100, Math.max(0, (wins / Math.max(expectedWins, 1)) * 50)) : 50;

  return {
    totalBattles,
    smallBattles,
    largeBattles,
    wins,
    losses,
    winrate,
    luckPercentile,
    ethSpent,
    ethWonPreFees,
    netPreFees,
    roiPreFees,
    ethWonPostFees,
    netPostFees,
    roiPostFees,
    avgExcalChance,
    expectedExcaliburs,
    excaliburPayouts,
    excaliburETH,
    cashoutETH,
    totalNet,
    totalROI
  };
}

export default db;