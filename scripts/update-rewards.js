import { ethers } from 'ethers';
import fetch from 'node-fetch';
import { 
  insertExcaliburPayoutsBatch,
  insertCashoutRewardsBatch,
  getLastSyncedBlock,
  setLastSyncedBlock
} from '../lib/db.js';

const EXCALIBUR_ADDRESS = '0x9038231e0fc48f09b913ccca5354e9ec240f0b56';
const CASHOUT_ADDRESS = '0x3CE343bd0251F3e4Fe4AcbA9b351E8156170CB5c';

const ETHERSCAN_API_V2_URL = 'https://api.etherscan.io/v2/api';
const ABSTRACT_CHAIN_ID = '2741';
const ETHERSCAN_API_KEY = '2T6B1QD56XZSHR6FGES5BGJ1GTBQ6M9G2Q';

const RPC_URL = 'https://api.mainnet.abs.xyz';

async function fetchInternalTransactionsRaw(address, fromBlock, toBlock) {
  try {
    const url = `${ETHERSCAN_API_V2_URL}?chainid=${ABSTRACT_CHAIN_ID}&module=account&action=txlistinternal&address=${address}&startblock=${fromBlock}&endblock=${toBlock}&sort=asc&apikey=${ETHERSCAN_API_KEY}`;
    
    const response = await fetch(url);
    const data = await response.json();
    
    if (data.status === '0') {
      if (data.result === 'No transactions found') {
        return [];
      }
      console.error('❌ API Error:', data.message);
      return [];
    }
    
    if (data.status === '1' && Array.isArray(data.result)) {
      return data.result;
    }
    
    return [];
  } catch (error) {
    console.error('❌ API error:', error.message);
    return [];
  }
}

async function indexExcaliburRewards(fromBlock, toBlock) {
  console.log(`\n📊 Indexing Excalibur Rewards (blocks ${fromBlock} → ${toBlock})`);
  
  const txs = await fetchInternalTransactionsRaw(EXCALIBUR_ADDRESS, fromBlock, toBlock);
  console.log(`   Found ${txs.length} internal transactions`);
  
  const rewards = txs
    .filter(tx => 
      tx.from && tx.to &&
      tx.from.toLowerCase() === EXCALIBUR_ADDRESS.toLowerCase() && 
      parseFloat(tx.value) > 0
    )
    .map(tx => ({
      txHash: tx.hash,
      recipient: tx.to.toLowerCase(),
      amount: parseFloat(ethers.formatEther(tx.value)),
      blockNumber: parseInt(tx.blockNumber),
      blockTime: parseInt(tx.timeStamp)
    }));
  
  console.log(`   ✅ Found ${rewards.length} Excalibur payouts`);
  
  if (rewards.length > 0) {
    insertExcaliburPayoutsBatch(rewards);
    console.log(`   💾 Saved to database`);
  }
  
  return rewards.length;
}

async function indexCashoutRewards(fromBlock, toBlock) {
  console.log(`\n📊 Indexing Cashout Rewards (blocks ${fromBlock} → ${toBlock})`);
  
  const allRewards = [];
  const intermediaryAddresses = new Set();
  
  // Step 1: Get transfers from Cashout to intermediaries
  console.log(`   Step 1: Finding intermediaries...`);
  const firstTierTxs = await fetchInternalTransactionsRaw(CASHOUT_ADDRESS, fromBlock, toBlock);
  console.log(`   Found ${firstTierTxs.length} internal transactions`);
  
  const firstTierPayouts = firstTierTxs.filter(tx => 
    tx.from && tx.to &&
    tx.from.toLowerCase() === CASHOUT_ADDRESS.toLowerCase() && 
    parseFloat(tx.value) > 0
  );
  
  for (const tx of firstTierPayouts) {
    intermediaryAddresses.add(tx.to.toLowerCase());
  }
  
  console.log(`   Discovered ${intermediaryAddresses.size} intermediaries`);
  
  // Step 2: Get transfers from intermediaries to winners
  console.log(`   Step 2: Tracking intermediary payouts...`);
  
  for (const intermediaryAddr of intermediaryAddresses) {
    const secondTierTxs = await fetchInternalTransactionsRaw(intermediaryAddr, fromBlock, toBlock);
    
    const secondTierPayouts = secondTierTxs.filter(tx => 
      tx.from && tx.to &&
      tx.from.toLowerCase() === intermediaryAddr.toLowerCase() && 
      parseFloat(tx.value) > 0
    );
    
    console.log(`      ${intermediaryAddr.slice(0, 10)}... → ${secondTierPayouts.length} payouts`);
    
    for (const tx of secondTierPayouts) {
      const recipient = tx.to.toLowerCase();
      
      // Skip system addresses
      if (recipient === '0x0000000000000000000000000000000000008001') {
        continue;
      }
      
      allRewards.push({
        txHash: tx.hash,
        recipient: recipient,
        amount: parseFloat(ethers.formatEther(tx.value)),
        blockNumber: parseInt(tx.blockNumber),
        blockTime: parseInt(tx.timeStamp)
      });
    }
  }
  
  console.log(`   ✅ Found ${allRewards.length} cashout rewards`);
  
  if (allRewards.length > 0) {
    insertCashoutRewardsBatch(allRewards);
    console.log(`   💾 Saved to database`);
  }
  
  return allRewards.length;
}

async function incrementalUpdate() {
  console.log('🚀 Incremental Rewards Indexer\n');
  console.log('💡 Only syncs new blocks since last update\n');
  console.log('═'.repeat(70));
  
  if (ETHERSCAN_API_KEY === 'YourEtherscanApiKey') {
    console.error('⚠️  WARNING: Set your Etherscan API key!\n');
  }
  
  const startTime = Date.now();
  
  // Get current block
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const currentBlock = await provider.getBlockNumber();
  
  // Get last synced block for rewards
  // Note: We use the same sync_progress table as battles
  const lastSynced = getLastSyncedBlock();
  
  console.log(`\n📊 Sync Status:`);
  console.log(`   Last synced block: ${lastSynced}`);
  console.log(`   Current block: ${currentBlock}`);
  console.log(`   Blocks to sync: ${currentBlock - lastSynced}`);
  
  if (lastSynced >= currentBlock) {
    console.log(`\n✅ Already up to date! No new blocks to sync.\n`);
    return;
  }
  
  // Index new rewards
  const excalCount = await indexExcaliburRewards(lastSynced + 1, currentBlock);
  const cashoutCount = await indexCashoutRewards(lastSynced + 1, currentBlock);
  
  // Update sync progress
  setLastSyncedBlock(currentBlock);
  
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  
  console.log(`\n${'═'.repeat(70)}`);
  console.log('✅ COMPLETE');
  console.log(`${'═'.repeat(70)}`);
  console.log(`⚡ Time: ${elapsed}s`);
  console.log(`🎁 New Excalibur payouts: ${excalCount}`);
  console.log(`💰 New Cashout rewards: ${cashoutCount}`);
  console.log(`📦 Synced to block: ${currentBlock}`);
  console.log();
}

console.log('🔄 Duel Arena Incremental Rewards Update\n');

incrementalUpdate()
  .then(() => {
    console.log('✅ Update complete!');
    process.exit(0);
  })
  .catch(error => {
    console.error('❌ Error:', error);
    process.exit(1);
  });