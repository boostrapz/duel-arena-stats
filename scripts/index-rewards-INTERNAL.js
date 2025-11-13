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

async function fetchInternalTransactionsRaw(address) {
  try {
    const url = `${ETHERSCAN_API_V2_URL}?chainid=${ABSTRACT_CHAIN_ID}&module=account&action=txlistinternal&address=${address}&startblock=0&endblock=99999999&sort=asc&apikey=${ETHERSCAN_API_KEY}`;
    
    const response = await fetch(url);
    const data = await response.json();
    
    if (data.status === '0') {
      if (data.result === 'No transactions found') {
        return [];
      }
      console.error('❌ API Error:', data.message, '-', data.result);
      return [];
    }
    
    if (data.status === '1' && Array.isArray(data.result)) {
      return data.result;
    }
    
    return [];
  } catch (error) {
    console.error('❌ Etherscan API V2 error:', error.message);
    return [];
  }
}

async function fetchInternalTransactions(address) {
  console.log(`\n📡 Fetching INTERNAL transactions for ${address}...`);
  
  const rawTxs = await fetchInternalTransactionsRaw(address);
  
  if (rawTxs.length === 0) {
    console.log(`⚠️  No internal transactions found for ${address}`);
    return [];
  }
  
  console.log(`✅ Found ${rawTxs.length} internal transactions`);
  
  // Filter for outgoing internal transactions with value > 0
  const rewards = [];
  let outgoingCount = 0;
  
  for (const tx of rawTxs) {
    const isOutgoing = tx.from.toLowerCase() === address.toLowerCase();
    const value = parseFloat(tx.value);
    
    if (isOutgoing) {
      outgoingCount++;
      
      if (value > 0) {
        rewards.push({
          txHash: tx.hash,
          recipient: tx.to.toLowerCase(),
          amount: parseFloat(ethers.formatEther(tx.value)),
          blockNumber: parseInt(tx.blockNumber),
          blockTime: parseInt(tx.timeStamp)
        });
      }
    }
  }
  
  console.log(`   Outgoing internal transfers: ${outgoingCount}`);
  console.log(`   With value > 0: ${rewards.length}`);
  
  return rewards;
}

async function fetchAllMethods(address, addressName) {
  console.log(`\n${'═'.repeat(60)}`);
  console.log(`${addressName.toUpperCase()}`);
  console.log(`${'═'.repeat(60)}`);
  
  let allRewards = [];
  
  // Method 1: Internal Transactions (smart contract transfers)
  console.log(`\n📋 Method 1: Internal Transactions`);
  const internalTxs = await fetchInternalTransactions(address);
  allRewards.push(...internalTxs);
  
  // Method 2: Check if there are any direct ETH transfers (unlikely for contracts)
  console.log(`\n📋 Method 2: Direct Transactions (checking for completeness)`);
  try {
    const url = `${ETHERSCAN_API_V2_URL}?chainid=${ABSTRACT_CHAIN_ID}&module=account&action=txlist&address=${address}&startblock=0&endblock=99999999&sort=asc&apikey=${ETHERSCAN_API_KEY}`;
    const response = await fetch(url);
    const data = await response.json();
    
    if (data.status === '1' && Array.isArray(data.result)) {
      const directTxs = data.result.filter(tx => 
        tx.from.toLowerCase() === address.toLowerCase() && 
        parseFloat(tx.value) > 0
      );
      
      console.log(`   Found ${data.result.length} total transactions`);
      console.log(`   Direct outgoing transfers: ${directTxs.length}`);
      
      for (const tx of directTxs) {
        allRewards.push({
          txHash: tx.hash,
          recipient: tx.to.toLowerCase(),
          amount: parseFloat(ethers.formatEther(tx.value)),
          blockNumber: parseInt(tx.blockNumber),
          blockTime: parseInt(tx.timeStamp)
        });
      }
    }
  } catch (error) {
    console.log(`   Error checking direct transactions: ${error.message}`);
  }
  
  // Remove duplicates based on txHash
  const uniqueRewards = Array.from(
    new Map(allRewards.map(r => [r.txHash, r])).values()
  );
  
  console.log(`\n📊 Total unique rewards found: ${uniqueRewards.length}`);
  
  return uniqueRewards;
}

async function fetchCashoutTwoTier(cashoutAddress) {
  console.log(`\n${'═'.repeat(60)}`);
  console.log(`CASHOUT (TWO-TIER TRACKING)`);
  console.log(`${'═'.repeat(60)}`);
  console.log(`💡 Cashout uses intermediaries to batch distribute rewards\n`);
  
  const allRewards = [];
  const intermediaryAddresses = new Set();
  
  // STEP 1: Get first-tier transfers FROM Cashout contract to intermediaries
  console.log(`📊 Step 1: First-Tier (Cashout → Intermediaries)`);
  console.log(`─`.repeat(60));
  
  console.log(`📡 Fetching INTERNAL transactions for ${cashoutAddress}...`);
  const firstTierTxs = await fetchInternalTransactionsRaw(cashoutAddress);
  console.log(`✅ Found ${firstTierTxs.length} internal transactions`);
  
  const firstTierPayouts = firstTierTxs.filter(tx => 
    tx.from && tx.to && 
    tx.from.toLowerCase() === cashoutAddress.toLowerCase() && 
    parseFloat(tx.value) > 0
  );
  
  console.log(`   Found ${firstTierPayouts.length} transfers to intermediaries`);
  
  // Collect intermediary addresses
  for (const tx of firstTierPayouts) {
    intermediaryAddresses.add(tx.to.toLowerCase());
  }
  
  console.log(`   Discovered ${intermediaryAddresses.size} intermediary addresses\n`);
  
  // STEP 2: Get second-tier transfers FROM intermediaries to final recipients
  console.log(`📊 Step 2: Second-Tier (Intermediaries → Winners)`);
  console.log(`─`.repeat(60));
  
  let totalSecondTier = 0;
  
  for (const intermediaryAddr of intermediaryAddresses) {
    console.log(`   Checking intermediary ${intermediaryAddr.slice(0, 10)}...`);
    
    const secondTierTxs = await fetchInternalTransactionsRaw(intermediaryAddr);
    
    const secondTierPayouts = secondTierTxs.filter(tx => 
      tx.from && tx.to &&
      tx.from.toLowerCase() === intermediaryAddr.toLowerCase() && 
      parseFloat(tx.value) > 0
    );
    
    console.log(`      → ${secondTierPayouts.length} payouts to winners`);
    totalSecondTier += secondTierPayouts.length;
    
    // Add to rewards
    for (const tx of secondTierPayouts) {
      allRewards.push({
        txHash: tx.hash,
        recipient: tx.to.toLowerCase(),
        amount: parseFloat(ethers.formatEther(tx.value)),
        blockNumber: parseInt(tx.blockNumber),
        blockTime: parseInt(tx.timeStamp)
      });
    }
  }
  
  console.log(`\n📊 Cashout Summary:`);
  console.log(`   First-tier transfers: ${firstTierPayouts.length}`);
  console.log(`   Intermediary addresses: ${intermediaryAddresses.size}`);
  console.log(`   Second-tier payouts: ${totalSecondTier}`);
  console.log(`   Total unique rewards: ${allRewards.length}`);
  
  return allRewards;
}

async function indexRewards() {
  console.log('🚀 Duel Arena Rewards Indexer (Internal Transactions)\n');
  console.log('💡 Smart contracts use INTERNAL transactions to send ETH!');
  console.log('   (Not visible in regular transaction lists)\n');
  
  if (ETHERSCAN_API_KEY === 'YourEtherscanApiKey') {
    console.error('⚠️  WARNING: Using default API key - get yours at https://etherscan.io/myapikey\n');
  }
  
  const startTime = Date.now();
  
  // Fetch Excalibur rewards (simple direct payouts)
  const excalPayouts = await fetchAllMethods(EXCALIBUR_ADDRESS, 'Excalibur');
  
  // Fetch Cashout rewards (two-tier: Cashout → Intermediaries → Winners)
  const cashoutRewards = await fetchCashoutTwoTier(CASHOUT_ADDRESS);
  
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  
  console.log(`\n${'═'.repeat(60)}`);
  console.log('RESULTS');
  console.log(`${'═'.repeat(60)}`);
  console.log(`⚡ Fetched all rewards in ${elapsed}s`);
  console.log(`💾 Saving to database...\n`);

  // Save to database
  if (excalPayouts.length > 0) {
    console.log(`Saving ${excalPayouts.length} Excalibur payouts...`);
    insertExcaliburPayoutsBatch(excalPayouts);
    console.log('✓ Excalibur payouts saved');
  } else {
    console.log('⚠️  No Excalibur payouts found');
  }

  if (cashoutRewards.length > 0) {
    console.log(`Saving ${cashoutRewards.length} Cashout rewards...`);
    insertCashoutRewardsBatch(cashoutRewards);
    console.log('✓ Cashout rewards saved');
  } else {
    console.log('⚠️  No Cashout rewards found');
  }

  console.log(`\n✅ Complete! Total time: ${elapsed}s`);
  console.log(`🎁 Excalibur payouts: ${excalPayouts.length}`);
  console.log(`💰 Cashout rewards: ${cashoutRewards.length}`);
  
  // Show statistics
  if (cashoutRewards.length > 0) {
    const totalAmount = cashoutRewards.reduce((sum, r) => sum + r.amount, 0);
    const avgAmount = totalAmount / cashoutRewards.length;
    const uniqueRecipients = new Set(cashoutRewards.map(r => r.recipient)).size;
    
    console.log(`\n📈 Cashout Statistics:`);
    console.log(`   Total distributed: ${totalAmount.toFixed(4)} ETH`);
    console.log(`   Average per payout: ${avgAmount.toFixed(4)} ETH`);
    console.log(`   Unique recipients: ${uniqueRecipients}`);
  }
  
  console.log();
  
  if (excalPayouts.length === 0 && cashoutRewards.length === 0) {
    console.log('💡 If you expected to see rewards, these contracts might:');
    console.log('   1. Transfer tokens (not ETH) - use action=tokentx');
    console.log('   2. Use a different mechanism');
    console.log('   3. Not have sent any ETH yet\n');
  }
}

indexRewards()
  .then(() => {
    console.log('✅ Indexing complete!');
    process.exit(0);
  })
  .catch(error => {
    console.error('❌ Error:', error);
    process.exit(1);
  });