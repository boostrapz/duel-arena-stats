import React, { useState } from 'react';
import { Search, Moon, Sun, TrendingUp, TrendingDown, Trophy, Target, DollarSign, Sparkles } from 'lucide-react';

export default function Home() {
  const [address, setAddress] = useState('');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [darkMode, setDarkMode] = useState(true);

  const searchStats = async () => {
    if (!address || address.length !== 42 || !address.startsWith('0x')) {
      setError('Please enter a valid Ethereum address');
      return;
    }

    setLoading(true);
    setError('');
    setStats(null);

    try {
      const response = await fetch(`/api/stats/${address}`);
      
      if (!response.ok) {
        throw new Error('Failed to fetch stats');
      }

      const data = await response.json();
      setStats(data);
    } catch (err) {
      setError('Failed to load stats. Please try again.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      searchStats();
    }
  };

  const StatCard = ({ icon: Icon, label, value, subValue, trend }) => (
    <div className={`p-6 rounded-xl border ${
      darkMode 
        ? 'bg-gray-800 border-gray-700' 
        : 'bg-white border-gray-200'
    } hover:scale-105 transition-transform duration-200`}>
      <div className="flex items-center justify-between mb-3">
        <div className={`p-3 rounded-lg ${
          darkMode ? 'bg-gray-700' : 'bg-gray-100'
        }`}>
          <Icon className={darkMode ? 'text-blue-400' : 'text-blue-600'} size={24} />
        </div>
        {trend && (
          <div className={`flex items-center text-sm ${
            trend > 0 ? 'text-green-500' : 'text-red-500'
          }`}>
            {trend > 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
            <span className="ml-1">{Math.abs(trend).toFixed(1)}%</span>
          </div>
        )}
      </div>
      <div className={`text-sm mb-1 ${darkMode ? 'text-gray-400' : 'text-gray-600'}`}>
        {label}
      </div>
      <div className={`text-2xl font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>
        {value}
      </div>
      {subValue && (
        <div className={`text-sm mt-1 ${darkMode ? 'text-gray-500' : 'text-gray-500'}`}>
          {subValue}
        </div>
      )}
    </div>
  );

  return (
    <div className={`min-h-screen transition-colors duration-300 ${
      darkMode 
        ? 'bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900' 
        : 'bg-gradient-to-br from-gray-50 via-white to-gray-50'
    }`}>
      {/* Header */}
      <div className={`border-b ${darkMode ? 'border-gray-800' : 'border-gray-200'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className={`p-2 rounded-lg ${darkMode ? 'bg-blue-900' : 'bg-blue-100'}`}>
                <Trophy className={darkMode ? 'text-blue-400' : 'text-blue-600'} size={28} />
              </div>
              <div>
                <h1 className={`text-2xl font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                  Duel Arena Stats
                </h1>
                <p className={`text-sm ${darkMode ? 'text-gray-400' : 'text-gray-600'}`}>
                  Track your battle performance on Abstract
                </p>
              </div>
            </div>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`p-3 rounded-lg transition-colors ${
                darkMode 
                  ? 'bg-gray-800 hover:bg-gray-700 text-yellow-400' 
                  : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
              }`}
            >
              {darkMode ? <Sun size={20} /> : <Moon size={20} />}
            </button>
          </div>
        </div>
      </div>

      {/* Search Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="max-w-2xl mx-auto">
          <div className={`p-8 rounded-2xl border ${
            darkMode 
              ? 'bg-gray-800 border-gray-700' 
              : 'bg-white border-gray-200'
          } shadow-xl`}>
            <div className="flex items-center space-x-3 mb-6">
              <Search className={darkMode ? 'text-blue-400' : 'text-blue-600'} size={24} />
              <h2 className={`text-xl font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                Search Player Stats
              </h2>
            </div>
            <div className="flex space-x-3">
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Enter wallet address (0x...)"
                className={`flex-1 px-4 py-3 rounded-lg border ${
                  darkMode 
                    ? 'bg-gray-900 border-gray-700 text-white placeholder-gray-500' 
                    : 'bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-400'
                } focus:outline-none focus:ring-2 focus:ring-blue-500`}
              />
              <button
                onClick={searchStats}
                disabled={loading}
                className={`px-6 py-3 rounded-lg font-medium transition-colors ${
                  darkMode 
                    ? 'bg-blue-600 hover:bg-blue-700 text-white' 
                    : 'bg-blue-500 hover:bg-blue-600 text-white'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {loading ? 'Loading...' : 'Search'}
              </button>
            </div>
            {error && (
              <div className="mt-4 p-3 rounded-lg bg-red-500 bg-opacity-10 border border-red-500 text-red-500 text-sm">
                {error}
              </div>
            )}
          </div>
        </div>

        {/* Stats Display */}
        {stats && (
          <div className="mt-12 space-y-8">
            {/* Basic Stats */}
            <div>
              <h3 className={`text-lg font-semibold mb-4 ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                Battle Performance
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                  icon={Target}
                  label="Total Battles"
                  value={stats.totalBattles}
                  subValue={`${stats.smallBattles} small / ${stats.largeBattles} large`}
                />
                <StatCard
                  icon={Trophy}
                  label="Wins"
                  value={stats.wins}
                  trend={stats.winrate > 50 ? stats.winrate - 50 : null}
                />
                <StatCard
                  icon={Target}
                  label="Losses"
                  value={stats.losses}
                />
                <StatCard
                  icon={TrendingUp}
                  label="Win Rate"
                  value={`${stats.winrate.toFixed(2)}%`}
                  trend={stats.winrate > 50 ? stats.winrate - 50 : -(50 - stats.winrate)}
                />
              </div>
            </div>

            {/* Financial Stats */}
            <div>
              <h3 className={`text-lg font-semibold mb-4 ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                Financial Performance
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                  icon={DollarSign}
                  label="ETH Spent"
                  value={`${stats.ethSpent.toFixed(4)} ETH`}
                />
                <StatCard
                  icon={DollarSign}
                  label="ETH Won (Pre-fees)"
                  value={`${stats.ethWonPreFees.toFixed(4)} ETH`}
                  subValue={`Net: ${stats.netPreFees.toFixed(4)} ETH`}
                />
                <StatCard
                  icon={TrendingUp}
                  label="ROI (Pre-fees)"
                  value={`${stats.roiPreFees.toFixed(2)}%`}
                  trend={stats.roiPreFees}
                />
                <StatCard
                  icon={DollarSign}
                  label="ETH Won (Post-fees)"
                  value={`${stats.ethWonPostFees.toFixed(4)} ETH`}
                  subValue={`Net: ${stats.netPostFees.toFixed(4)} ETH`}
                />
              </div>
            </div>

            {/* Excalibur & Cashout Stats */}
            <div>
              <h3 className={`text-lg font-semibold mb-4 ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                Excalibur & Bonuses
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
                <StatCard
                  icon={Sparkles}
                  label="Avg Excal Chance"
                  value={`${stats.avgExcalChance.toFixed(2)}%`}
                />
                <StatCard
                  icon={Sparkles}
                  label="Expected Excaliburs"
                  value={stats.expectedExcaliburs.toFixed(2)}
                />
                <StatCard
                  icon={Sparkles}
                  label="Excalibur Payouts"
                  value={stats.excaliburPayouts}
                  subValue={`${stats.excaliburETH.toFixed(4)} ETH`}
                />
                <StatCard
                  icon={Trophy}
                  label="Cashout Rewards"
                  value={stats.cashoutETH > 0 ? `${stats.cashoutETH.toFixed(4)} ETH` : '0 ETH'}
                  subValue={stats.cashoutETH > 0 ? 'Pool winnings' : 'No payouts yet'}
                />
                <StatCard
                  icon={DollarSign}
                  label="Total w/ Bonuses"
                  value={`${stats.totalNet.toFixed(4)} ETH`}
                  subValue={`ROI: ${stats.totalROI.toFixed(2)}%`}
                />
              </div>
            </div>

            {/* Luck Percentile */}
            <div className={`p-6 rounded-xl border ${
              darkMode 
                ? 'bg-gray-800 border-gray-700' 
                : 'bg-white border-gray-200'
            }`}>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className={`text-lg font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                    Luck Percentile
                  </h3>
                  <p className={`text-sm mt-1 ${darkMode ? 'text-gray-400' : 'text-gray-600'}`}>
                    How lucky you are compared to expected outcomes
                  </p>
                </div>
                <div className={`text-4xl font-bold ${
                  stats.luckPercentile > 50 ? 'text-green-500' : 'text-red-500'
                }`}>
                  {stats.luckPercentile.toFixed(1)}
                </div>
              </div>
              <div className="mt-4 w-full bg-gray-700 rounded-full h-3">
                <div
                  className={`h-3 rounded-full transition-all duration-500 ${
                    stats.luckPercentile > 50 ? 'bg-green-500' : 'bg-red-500'
                  }`}
                  style={{ width: `${stats.luckPercentile}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!stats && !loading && !error && (
          <div className="mt-24 text-center">
            <div className={`inline-block p-6 rounded-full ${
              darkMode ? 'bg-gray-800' : 'bg-gray-100'
            } mb-6`}>
              <Search className={darkMode ? 'text-gray-600' : 'text-gray-400'} size={48} />
            </div>
            <h3 className={`text-xl font-semibold mb-2 ${darkMode ? 'text-white' : 'text-gray-900'}`}>
              Search for a player
            </h3>
            <p className={darkMode ? 'text-gray-400' : 'text-gray-600'}>
              Enter a wallet address to view detailed battle statistics
            </p>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className={`border-t mt-20 ${darkMode ? 'border-gray-800' : 'border-gray-200'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-center">
          <p className={`text-sm ${darkMode ? 'text-gray-500' : 'text-gray-600'}`}>
            Data from Abstract blockchain • Contract: 0x5F8aBF7F164fBeD5C51F696Ddf3c2C17bcBC8fBB
          </p>
        </div>
      </div>
    </div>
  );
}