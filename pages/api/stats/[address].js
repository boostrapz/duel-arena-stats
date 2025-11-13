import { ethers } from 'ethers';
import { getPlayerStats } from '../../../lib/db.js';

export default async function handler(req, res) {
  const { address } = req.query;

  if (!ethers.isAddress(address)) {
    return res.status(400).json({ error: 'Invalid address' });
  }

  try {
    const stats = getPlayerStats(address);
    res.status(200).json(stats);
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: 'Failed to fetch stats', details: error.message });
  }
}