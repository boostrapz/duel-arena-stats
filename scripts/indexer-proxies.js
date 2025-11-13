import { ethers } from 'ethers';
import { promises as fs } from 'fs';
import fetch from 'node-fetch';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { 
  getLastSyncedBlock, 
  setLastSyncedBlock, 
  insertBattlesBatch,
  updateBattlesMatchedBatch,
  updateBattleWinnersBatch
} from '../lib/db.js';

const DUEL_ARENA_ADDRESS = '0x5F8aBF7F164fBeD5C51F696Ddf3c2C17bcBC8fBB';
const RPC_URL = 'https://api.mainnet.abs.xyz';
const PROXIES_FILE = 'proxies.txt';
const CHUNK_SIZE = 5000;

const ABI = [{"inputs":[{"internalType":"address","name":"_owner","type":"address"},{"internalType":"address","name":"_judge","type":"address"},{"internalType":"address","name":"_withdrawJudge","type":"address"}],"stateMutability":"nonpayable","type":"constructor"},{"inputs":[],"name":"BattleAlreadyClaimed","type":"error"},{"inputs":[],"name":"BattleAlreadyMatched","type":"error"},{"inputs":[],"name":"BattleAlreadyNullified","type":"error"},{"inputs":[],"name":"BattleNotMatched","type":"error"},{"inputs":[],"name":"BattleSelfForbidden","type":"error"},{"inputs":[],"name":"ClaimFromNonParticipant","type":"error"},{"inputs":[],"name":"EthFeeNumerTooHigh","type":"error"},{"inputs":[],"name":"EthStakeMustMatchMsgValue","type":"error"},{"inputs":[],"name":"EthStakeNotUnique","type":"error"},{"inputs":[],"name":"ExceedsMaximumUniqueStakes","type":"error"},{"inputs":[],"name":"ExistingStakes","type":"error"},{"inputs":[],"name":"FeeTooLow","type":"error"},{"inputs":[],"name":"ForgedSignature","type":"error"},{"inputs":[],"name":"ForgedWithdrawSignature","type":"error"},{"inputs":[],"name":"InvalidShortString","type":"error"},{"inputs":[],"name":"MustHaveStake","type":"error"},{"inputs":[],"name":"NotAllowedParticipant","type":"error"},{"inputs":[],"name":"OnlyInitiatorCanNullify","type":"error"},{"inputs":[{"internalType":"string","name":"str","type":"string"}],"name":"StringTooLong","type":"error"},{"inputs":[],"name":"TransferFailed","type":"error"},{"inputs":[],"name":"UniqueJudge","type":"error"},{"inputs":[],"name":"UserAlreadyWithdrawn","type":"error"},{"inputs":[],"name":"WithdrawFromNonParticipant","type":"error"},{"inputs":[],"name":"ZeroAddressNotAllowed","type":"error"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"uint256","name":"battleId","type":"uint256"},{"indexed":true,"internalType":"address","name":"caller","type":"address"}],"name":"BattleCanceled","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"uint256","name":"battleId","type":"uint256"},{"indexed":true,"internalType":"address","name":"playerOne","type":"address"},{"indexed":true,"internalType":"address","name":"playerTwo","type":"address"},{"indexed":false,"internalType":"uint256[]","name":"assetEnum","type":"uint256[]"},{"indexed":false,"internalType":"address[]","name":"contractAddr","type":"address[]"},{"indexed":false,"internalType":"uint256[]","name":"amtOrTokenId","type":"uint256[]"}],"name":"BattleInitialized","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"uint256","name":"battleId","type":"uint256"},{"indexed":true,"internalType":"address","name":"playerOne","type":"address"},{"indexed":true,"internalType":"address","name":"playerTwo","type":"address"},{"indexed":false,"internalType":"uint256[]","name":"assetEnum","type":"uint256[]"},{"indexed":false,"internalType":"address[]","name":"contractAddr","type":"address[]"},{"indexed":false,"internalType":"uint256[]","name":"amtOrTokenId","type":"uint256[]"}],"name":"BattleJoined","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"uint256","name":"battleId","type":"uint256"},{"indexed":true,"internalType":"address","name":"caller","type":"address"},{"indexed":true,"internalType":"address","name":"counterparty","type":"address"}],"name":"BattleNullified","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"uint256","name":"battleId","type":"uint256"},{"indexed":true,"internalType":"address","name":"winner","type":"address"}],"name":"BattleWon","type":"event"},{"anonymous":false,"inputs":[],"name":"EIP712DomainChanged","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"uint256","name":"ethFeeNumer","type":"uint256"}],"name":"EthFeeNumerChanged","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"uint256","name":"feeChanged","type":"uint256"}],"name":"FeeChanged","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"address","name":"newJudge","type":"address"}],"name":"JudgeChanged","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"address","name":"previousOwner","type":"address"},{"indexed":true,"internalType":"address","name":"newOwner","type":"address"}],"name":"OwnershipTransferred","type":"event"},{"anonymous":false,"inputs":[{"indexed":true,"internalType":"address","name":"newWithdrawJudge","type":"address"}],"name":"WithdrawJudgeChanged","type":"event"}];

const iface = new ethers.Interface(ABI);

function calculateETHValue(assetEnums, amtOrTokenIds) {
  let totalETH = 0;
  for (let i = 0; i < assetEnums.length; i++) {
    if (assetEnums[i] === 0n || assetEnums[i] === 0) {
      totalETH += parseFloat(ethers.formatEther(amtOrTokenIds[i]));
    }
  }
  return totalETH;
}

async function loadProxies() {
  try {
    const content = await fs.readFile(PROXIES_FILE, 'utf-8');
    const proxies = content
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .map(line => {
        const parts = line.split(':');
        if (parts.length === 4) {
          const [ip, port, username, password] = parts;
          return `http://${username}:${password}@${ip}:${port}`;
        } else if (parts.length === 2) {
          const [ip, port] = parts;
          return `http://${ip}:${port}`;
        }
        return null;
      })
      .filter(proxy => proxy !== null);
    
    console.log(`✅ Loaded ${proxies.length} proxies\n`);
    return proxies;
  } catch (error) {
    console.error('❌ Failed to load proxies.txt:', error.message);
    process.exit(1);
  }
}

async function rpcCallWithProxy(proxy, method, params, timeout = 30000) {
  const agent = new HttpsProxyAgent(proxy);
  
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);
  
  try {
    const response = await fetch(RPC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method,
        params
      }),
      agent,
      signal: controller.signal
    });
    
    clearTimeout(timeoutId);
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    
    const data = await response.json();
    if (data.error) {
      throw new Error(data.error.message);
    }
    return data.result;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

async function fetchLogsWithRetry(proxyList, startProxyIndex, fromBlock, toBlock, topics) {
  const maxRetries = 5;
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const proxyIndex = (startProxyIndex + attempt) % proxyList.length;
    const proxy = proxyList[proxyIndex];
    
    try {
      const logs = await rpcCallWithProxy(proxy, 'eth_getLogs', [{
        address: DUEL_ARENA_ADDRESS,
        fromBlock: `0x${fromBlock.toString(16)}`,
        toBlock: `0x${toBlock.toString(16)}`,
        topics
      }]);
      
      return logs.map(log => ({
        ...log,
        blockNumber: parseInt(log.blockNumber, 16),
        topics: log.topics,
        data: log.data
      }));
    } catch (error) {
      if (attempt < maxRetries - 1) {
        continue;
      } else {
        throw new Error(`All ${maxRetries} proxies failed for blocks ${fromBlock}-${toBlock}`);
      }
    }
  }
  
  return [];
}

async function fetchRangeWithProxy(proxyList, proxyIndex, eventTopic, fromBlock, toBlock, workerId, eventName) {
  const allLogs = [];
  let currentFrom = fromBlock;
  
  while (currentFrom <= toBlock) {
    const currentTo = Math.min(currentFrom + CHUNK_SIZE - 1, toBlock);
    
    try {
      const logs = await fetchLogsWithRetry(proxyList, proxyIndex, currentFrom, currentTo, [eventTopic]);
      allLogs.push(...logs);
      
      const progress = ((currentFrom - fromBlock) / (toBlock - fromBlock) * 100).toFixed(1);
      console.log(`  Worker ${workerId} (${eventName}): ${progress}% [${currentFrom}-${currentTo}] - ${logs.length} events`);
    } catch (error) {
      console.error(`  ❌ Worker ${workerId} FAILED chunk [${currentFrom}-${currentTo}]: ${error.message}`);
    }
    
    currentFrom = currentTo + 1;
  }
  
  return allLogs;
}

async function sync() {
  const proxies = await loadProxies();
  
  if (proxies.length < 10) {
    console.error('❌ Need at least 10 working proxies');
    process.exit(1);
  }
  
  const directProvider = new ethers.JsonRpcProvider(RPC_URL);
  const currentBlock = await directProvider.getBlockNumber();
  const lastSynced = getLastSyncedBlock();

  console.log(`🔄 Syncing blocks ${lastSynced} → ${currentBlock}`);
  console.log(`🚀 Using ${proxies.length} parallel workers\n`);

  const totalBlocks = currentBlock - lastSynced;
  const blocksPerProxy = Math.ceil(totalBlocks / proxies.length);
  
  const startTime = Date.now();
  
  const initTopic = ethers.id('BattleInitialized(uint256,address,address,uint256[],address[],uint256[])');
  const joinTopic = ethers.id('BattleJoined(uint256,address,address,uint256[],address[],uint256[])');
  const wonTopic = ethers.id('BattleWon(uint256,address)');
  
  const initTasks = [];
  const joinTasks = [];
  const wonTasks = [];
  
  for (let i = 0; i < proxies.length; i++) {
    const rangeStart = lastSynced + 1 + (i * blocksPerProxy);
    const rangeEnd = Math.min(rangeStart + blocksPerProxy - 1, currentBlock);
    
    if (rangeStart > currentBlock) break;
    
    initTasks.push(fetchRangeWithProxy(proxies, i, initTopic, rangeStart, rangeEnd, i + 1, 'Init'));
    joinTasks.push(fetchRangeWithProxy(proxies, i, joinTopic, rangeStart, rangeEnd, i + 1, 'Join'));
    wonTasks.push(fetchRangeWithProxy(proxies, i, wonTopic, rangeStart, rangeEnd, i + 1, 'Won'));
  }
  
  console.log('📥 Fetching BattleInitialized events...\n');
  const initResults = await Promise.all(initTasks);
  const initLogs = initResults.flat();
  
  console.log('\n📥 Fetching BattleJoined events...\n');
  const joinResults = await Promise.all(joinTasks);
  const joinLogs = joinResults.flat();
  
  console.log('\n📥 Fetching BattleWon events...\n');
  const wonResults = await Promise.all(wonTasks);
  const wonLogs = wonResults.flat();
  
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n⚡ Fetched ${initLogs.length + joinLogs.length + wonLogs.length} events in ${elapsed}s`);
  console.log('💾 Parsing and saving to database...\n');

  // Parse init events into batch
  console.log('Processing BattleInitialized events...');
  const battlesBatch = [];
  for (const log of initLogs) {
    try {
      const parsed = iface.parseLog({ topics: log.topics, data: log.data });
      battlesBatch.push({
        battleId: parsed.args.battleId.toString(),
        playerOne: parsed.args.playerOne,
        playerTwo: parsed.args.playerTwo,
        ethValue: calculateETHValue(parsed.args.assetEnum, parsed.args.amtOrTokenId),
        blockNumber: log.blockNumber
      });
    } catch (e) {}
  }

  console.log(`Saving ${battlesBatch.length} battles...`);
  insertBattlesBatch(battlesBatch);

  // Parse join events into batch
  console.log('Processing BattleJoined events...');
  const matchedBattleIds = [];
  for (const log of joinLogs) {
    try {
      const parsed = iface.parseLog({ topics: log.topics, data: log.data });
      matchedBattleIds.push(parsed.args.battleId.toString());
    } catch (e) {}
  }

  console.log(`Updating ${matchedBattleIds.length} matched battles...`);
  updateBattlesMatchedBatch(matchedBattleIds);

  // Parse won events into batch
  console.log('Processing BattleWon events...');
  const winnersBatch = [];
  for (const log of wonLogs) {
    try {
      const parsed = iface.parseLog({ topics: log.topics, data: log.data });
      winnersBatch.push({
        battleId: parsed.args.battleId.toString(),
        winner: parsed.args.winner
      });
    } catch (e) {}
  }

  console.log(`Updating ${winnersBatch.length} winners...`);
  updateBattleWinnersBatch(winnersBatch);

  setLastSyncedBlock(currentBlock);
  console.log(`\n✅ Complete! Synced to block ${currentBlock}`);
  console.log(`🔥 Total time: ${elapsed}s with ${proxies.length} workers\n`);
}

console.log('🚀 Duel Arena Ultra-Fast Proxy Indexer\n');

sync()
  .then(() => {
    console.log('✅ Indexing complete! You can now delete proxies.txt');
    process.exit(0);
  })
  .catch(error => {
    console.error('❌ Error:', error);
    process.exit(1);
  });