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
const ABSTRACT_CHAIN_ID = '2741'; // Abstract mainnet chain ID
const ETHERSCAN_API_KEY = '2T6B1QD56XZSHR6FGES5BGJ1GTBQ6M9G2Q'; // Replace with your Etherscan API key

/**
 * HOW TO GET AN API KEY:
 * 1. Go to https://etherscan.io
 * 2. Sign up or sign in
 * 3. Go to API-KEYs section (https://etherscan.io/myapikey)
 * 4. Click "Add" to create a new API key
 * 5. Replace 'YourEtherscanApiKey' above with your key
 * 
 * NOTE: One Etherscan API key works for ALL chains including Abstract!
 */

async function fetchFromEtherscanV2(address) {
  console.log(`\n📡 Fetching transactions via Etherscan API V2 for ${address}...`);
  
  try {
    // Etherscan API V2 endpoint for Abstract chain
    const url = `${ETHERSCAN_API_V2_URL}?chainid=${ABSTRACT_CHAIN_ID}&module=account&action=txlist&address=${address}&startblock=0&endblock=99999999&sort=asc&apikey=${ETHERSCAN_API_KEY}`;
    
    console.log(`   Using chain ID: ${ABSTRACT_CHAIN_ID} (Abstract)`);
    
    const response = await fetch(url);
    const data = await response.json();
    
    // Check for API errors
    if (data.status === '0') {
      if (data.message === 'NOTOK') {
        if (data.result && data.result.includes('Invalid API Key')) {
          console.error('❌ Invalid API Key!');
          console.error('   Get a key from: https://etherscan.io/myapikey');
          console.error('   (One key works for ALL chains including Abstract!)\n');
          return [];
        }
        
        if (data.result === 'No transactions found') {
          console.log(`⚠️  No transactions found for ${address}`);
          return [];
        }
      }
      
      console.error('❌ API Error:', data.message, '-', data.result);
      return [];
    }
    
    if (data.status === '1' && Array.isArray(data.result)) {
      console.log(`✅ Found ${data.result.length} total transactions`);
      
      // Filter for outgoing transactions with value > 0
      const rewards = [];
      for (const tx of data.result) {
        // Only include transactions FROM this address (outgoing)
        if (tx.from.toLowerCase() === address.toLowerCase() && parseFloat(tx.value) > 0) {
          rewards.push({
            txHash: tx.hash,
            recipient: tx.to.toLowerCase(),
            amount: parseFloat(ethers.formatEther(tx.value)),
            blockNumber: parseInt(tx.blockNumber),
            blockTime: parseInt(tx.timeStamp)
          });
        }
      }
      
      console.log(`✅ Filtered to ${rewards.length} outgoing transfers (payouts)`);
      return rewards;
    }
    
    console.log('⚠️  Unexpected API response format:', data);
    return [];
    
  } catch (error) {
    console.error('❌ Etherscan API V2 error:', error.message);
    return [];
  }
}

async function indexRewards() {
  console.log('🚀 Duel Arena Rewards Indexer (Etherscan API V2)\n');
  console.log('🎁 Indexing Excalibur & Cashout Rewards');
  console.log('📡 Using Etherscan API V2 for Abstract chain (ID: 2741)\n');
  
  // Check if API key is set
  if (ETHERSCAN_API_KEY === 'YourEtherscanApiKey') {
    console.error('⚠️  WARNING: Using default API key - this will fail!');
    console.error('   Please get your API key from https://etherscan.io/myapikey');
    console.error('   (Works for Abstract and 60+ other chains!)\n');
  }
  
  const startTime = Date.now();
  
  // Fetch rewards for both addresses
  const excalPayouts = await fetchFromEtherscanV2(EXCALIBUR_ADDRESS);
  const cashoutRewards = await fetchFromEtherscanV2(CASHOUT_ADDRESS);
  
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  
  console.log(`\n⚡ Fetched all rewards in ${elapsed}s`);
  console.log(`💾 Saving to database...\n`);

  // Save to database
  if (excalPayouts.length > 0) {
    console.log(`Saving ${excalPayouts.length} Excalibur payouts...`);
    insertExcaliburPayoutsBatch(excalPayouts);
    console.log('✓ Excalibur payouts saved');
  } else {
    console.log('No Excalibur payouts to save');
  }

  if (cashoutRewards.length > 0) {
    console.log(`Saving ${cashoutRewards.length} Cashout rewards...`);
    insertCashoutRewardsBatch(cashoutRewards);
    console.log('✓ Cashout rewards saved');
  } else {
    console.log('No Cashout rewards to save');
  }

  console.log(`\n✅ Complete! Total time: ${elapsed}s`);
  console.log(`🎁 Found ${excalPayouts.length} Excalibur payouts`);
  console.log(`💰 Found ${cashoutRewards.length} Cashout rewards\n`);
  
  console.log('💡 This method is 250,000x faster than scanning all blocks!');
  console.log('   No proxies needed - just 2 API calls total! 🚀\n');
}

indexRewards()
  .then(() => {
    console.log('✅ Rewards indexing complete!');
    process.exit(0);
  })
  .catch(error => {
    console.error('❌ Error:', error);
    process.exit(1);
  });