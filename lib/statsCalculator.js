import { ethers } from 'ethers';

export async function getPlayerStats(
  playerAddress,
  initEvents,
  joinEvents,
  wonEvents,
  canceledEvents,
  nullifiedEvents,
  contract
) {
  const playerLower = playerAddress.toLowerCase();
  
  // Get all battles the player participated in
  const playerBattles = new Map();
  
  // Process initialized battles
  for (const event of initEvents) {
    const battleId = event.args.battleId.toString();
    const ethValue = calculateETHValue(event.args.assetEnum, event.args.contractAddr, event.args.amtOrTokenId);
    
    playerBattles.set(battleId, {
      battleId,
      playerOneAddress: event.args.playerOne.toLowerCase(),
      playerTwoAddress: event.args.playerTwo.toLowerCase(),
      isPlayerOne: event.args.playerOne.toLowerCase() === playerLower,
      ethValue,
      matched: false,
      canceled: false,
      nullified: false,
      winner: null
    });
  }
  
  // Process joined battles
  for (const event of joinEvents) {
    const battleId = event.args.battleId.toString();
    const ethValue = calculateETHValue(event.args.assetEnum, event.args.contractAddr, event.args.amtOrTokenId);
    
    if (playerBattles.has(battleId)) {
      playerBattles.get(battleId).matched = true;
    } else {
      playerBattles.set(battleId, {
        battleId,
        playerOneAddress: event.args.playerOne.toLowerCase(),
        playerTwoAddress: event.args.playerTwo.toLowerCase(),
        isPlayerOne: false,
        ethValue,
        matched: true,
        canceled: false,
        nullified: false,
        winner: null
      });
    }
  }
  
  // Process won battles
  for (const event of wonEvents) {
    const battleId = event.args.battleId.toString();
    if (playerBattles.has(battleId)) {
      playerBattles.get(battleId).winner = event.args.winner.toLowerCase();
    }
  }
  
  // Process canceled battles
  const canceledSet = new Set(canceledEvents.map(e => e.args.battleId.toString()));
  for (const battleId of canceledSet) {
    if (playerBattles.has(battleId)) {
      playerBattles.get(battleId).canceled = true;
    }
  }
  
  // Process nullified battles
  const nullifiedSet = new Set(nullifiedEvents.map(e => e.args.battleId.toString()));
  for (const battleId of nullifiedSet) {
    if (playerBattles.has(battleId)) {
      playerBattles.get(battleId).nullified = true;
    }
  }
  
  // Calculate statistics
  let totalBattles = 0;
  let smallBattles = 0;
  let largeBattles = 0;
  let wins = 0;
  let losses = 0;
  let ethSpent = 0;
  let ethWonPreFees = 0;
  let ethWonPostFees = 0;
  let avgExcalChance = 0;
  let expectedExcaliburs = 0;
  let excaliburPayouts = 0;
  let excaliburETH = 0;
  let cashoutETH = 0;
  
  for (const battle of playerBattles.values()) {
    // Skip canceled or nullified battles
    if (battle.canceled || battle.nullified || !battle.matched) continue;
    
    totalBattles++;
    
    if (battle.ethValue < 0.01) {
      smallBattles++;
    } else {
      largeBattles++;
    }
    
    ethSpent += battle.ethValue;
    
    if (battle.winner === playerLower) {
      wins++;
      // Winner gets 2x the stake minus fees
      const winAmount = battle.ethValue * 2;
      ethWonPreFees += winAmount;
      
      // Approximate 5% fee
      const feeAmount = winAmount * 0.05;
      ethWonPostFees += winAmount - feeAmount;
    } else if (battle.winner) {
      losses++;
    }
    
    // Placeholder for Excalibur logic (you'd need to implement based on game rules)
    // avgExcalChance would be calculated based on the specific game mechanics
  }
  
  const winrate = totalBattles > 0 ? (wins / totalBattles) * 100 : 0;
  const netPreFees = ethWonPreFees - ethSpent;
  const roiPreFees = ethSpent > 0 ? (netPreFees / ethSpent) * 100 : 0;
  const netPostFees = ethWonPostFees - ethSpent;
  const roiPostFees = ethSpent > 0 ? (netPostFees / ethSpent) * 100 : 0;
  const totalNet = netPostFees + excaliburETH + cashoutETH;
  const totalROI = ethSpent > 0 ? (totalNet / ethSpent) * 100 : 0;
  
  // Calculate luck percentile (simplified)
  const expectedWins = totalBattles * 0.5;
  const luckPercentile = totalBattles > 0 ? Math.min(100, Math.max(0, (wins / expectedWins) * 50)) : 50;
  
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

function calculateETHValue(assetEnums, contractAddrs, amtOrTokenIds) {
  let totalETH = 0;
  
  for (let i = 0; i < assetEnums.length; i++) {
    // AssetType enum: 0 = ETH, 1 = ERC20, 2 = ERC721
    if (assetEnums[i] === 0) {
      totalETH += parseFloat(ethers.formatEther(amtOrTokenIds[i]));
    }
    // For ERC20/ERC721, you'd need to fetch values separately
  }
  
  return totalETH;
}