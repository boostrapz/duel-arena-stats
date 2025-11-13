import { ethers } from 'ethers';
import fetch from 'node-fetch';
import { 
  insertExcaliburPayoutsBatch,
  insertCashoutRewardsBatch
} from '../lib/db.js';

const EXCALIBUR_ADDRESS = '0x9038231e0fc48f09b913ccca5354e9ec240f0b56';
const CASHOUT_ADDRESS = '0x3CE343bd0251F3e4Fe4AcbA9b351E8156170CB5c';

// Etherscan API V2 configuration
const ETHERSCAN_API_V2_URL = 'https://api.etherscan.io/v2/api';
const ABSTRACT_CHAIN_ID = '2741';
const ETHERSCAN_API_KEY = '2T6B1QD56XZSHR6FGES5BGJ1GTBQ6M9G2Q';

async function fetchFromEtherscanV2(address) {
  console.log(`\n📡 Fetching transactions via Etherscan API V2 for ${address}...`);
  
  try {
    const url = `${ETHERSCAN_API_V2_URL}?chainid=${ABSTRACT_CHAIN_ID}&module=account&action=txlist&address=${address}&startblock=0&endblock=99999999&sort=asc&apikey=${ETHERSCAN_API_KEY}`;
    
    console.log(`   Using chain ID: ${ABSTRACT_CHAIN_ID} (Abstract)`);
    
    const response = await fetch(url);
    const data = await response.json();
    
    if (data.status === '0') {
      console.error('❌ API Error:', data.message, '-', data.result);
      return [];
    }
    
    if (data.status === '1' && Array.isArray(data.result)) {
      console.log(`✅ Found ${data.result.length} total transactions`);
      
      // DEBUG: Show first few transactions
      console.log('\n🔍 DEBUG - Showing first 3 transactions:');
      for (let i = 0; i < Math.min(3, data.result.length); i++) {
        const tx = data.result[i];
        console.log(`\nTransaction ${i + 1}:`);
        console.log(`  Hash: ${tx.hash}`);
        console.log(`  From: ${tx.from}`);
        console.log(`  To: ${tx.to}`);
        console.log(`  Value: ${tx.value} wei (${ethers.formatEther(tx.value)} ETH)`);
        console.log(`  Block: ${tx.blockNumber}`);
        console.log(`  isError: ${tx.isError}`);
        console.log(`  txreceipt_status: ${tx.txreceipt_status}`);
      }
      
      // Check address comparison
      console.log(`\n🔍 Address Check:`);
      console.log(`  Query address: ${address}`);
      console.log(`  Query address (lower): ${address.toLowerCase()}`);
      if (data.result.length > 0) {
        console.log(`  First tx.from: ${data.result[0].from}`);
        console.log(`  First tx.from (lower): ${data.result[0].from.toLowerCase()}`);
        console.log(`  Match? ${data.result[0].from.toLowerCase() === address.toLowerCase()}`);
      }
      
      // Filter for outgoing transactions with value > 0
      const rewards = [];
      let incomingCount = 0;
      let outgoingCount = 0;
      let zeroValueCount = 0;
      
      for (const tx of data.result) {
        const isOutgoing = tx.from.toLowerCase() === address.toLowerCase();
        const isIncoming = tx.to.toLowerCase() === address.toLowerCase();
        const value = parseFloat(tx.value);
        
        if (isOutgoing) outgoingCount++;
        if (isIncoming) incomingCount++;
        if (value === 0) zeroValueCount++;
        
        // Only include transactions FROM this address (outgoing) with value > 0
        if (isOutgoing && value > 0) {
          rewards.push({
            txHash: tx.hash,
            recipient: tx.to.toLowerCase(),
            amount: parseFloat(ethers.formatEther(tx.value)),
            blockNumber: parseInt(tx.blockNumber),
            blockTime: parseInt(tx.timeStamp)
          });
        }
      }
      
      console.log(`\n📊 Transaction Breakdown:`);
      console.log(`  Total: ${data.result.length}`);
      console.log(`  Outgoing (from ${address}): ${outgoingCount}`);
      console.log(`  Incoming (to ${address}): ${incomingCount}`);
      console.log(`  Zero value: ${zeroValueCount}`);
      console.log(`  Outgoing with value > 0: ${rewards.length}`);
      
      return rewards;
    }
    
    console.log('⚠️  Unexpected API response format');
    return [];
    
  } catch (error) {
    console.error('❌ Etherscan API V2 error:', error.message);
    return [];
  }
}

async function indexRewards() {
  console.log('🚀 Duel Arena Rewards Indexer (DEBUG VERSION)\n');
  console.log('🔍 This version shows detailed transaction data to debug the filtering\n');
  
  const startTime = Date.now();
  
  // Fetch rewards for both addresses
  console.log('═══════════════════════════════════════════════════');
  console.log('EXCALIBUR ADDRESS');
  console.log('═══════════════════════════════════════════════════');
  const excalPayouts = await fetchFromEtherscanV2(EXCALIBUR_ADDRESS);
  
  console.log('\n═══════════════════════════════════════════════════');
  console.log('CASHOUT ADDRESS');
  console.log('═══════════════════════════════════════════════════');
  const cashoutRewards = await fetchFromEtherscanV2(CASHOUT_ADDRESS);
  
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  
  console.log('\n═══════════════════════════════════════════════════');
  console.log('RESULTS');
  console.log('═══════════════════════════════════════════════════');
  console.log(`⚡ Fetched all rewards in ${elapsed}s`);
  console.log(`🎁 Excalibur payouts found: ${excalPayouts.length}`);
  console.log(`💰 Cashout rewards found: ${cashoutRewards.length}`);
  
  if (excalPayouts.length > 0) {
    console.log(`\n📋 Sample Excalibur payout:`);
    console.log(excalPayouts[0]);
  }
  
  if (cashoutRewards.length > 0) {
    console.log(`\n📋 Sample Cashout reward:`);
    console.log(cashoutRewards[0]);
  }
  
  console.log(`\n💾 Saving to database...`);

  // Save to database
  if (excalPayouts.length > 0) {
    console.log(`Saving ${excalPayouts.length} Excalibur payouts...`);
    insertExcaliburPayoutsBatch(excalPayouts);
    console.log('✓ Excalibur payouts saved');
  } else {
    console.log('⚠️  No Excalibur payouts to save (this might be wrong!)');
  }

  if (cashoutRewards.length > 0) {
    console.log(`Saving ${cashoutRewards.length} Cashout rewards...`);
    insertCashoutRewardsBatch(cashoutRewards);
    console.log('✓ Cashout rewards saved');
  } else {
    console.log('⚠️  No Cashout rewards to save (this might be wrong!)');
  }

  console.log(`\n✅ Complete! Total time: ${elapsed}s\n`);
}

indexRewards()
  .then(() => {
    console.log('✅ Debug run complete!');
    process.exit(0);
  })
  .catch(error => {
    console.error('❌ Error:', error);
    process.exit(1);
  });