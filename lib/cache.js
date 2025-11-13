import fs from 'fs';
import path from 'path';

const CACHE_DIR = path.join(process.cwd(), '.cache');
const CACHE_DURATION = 10 * 60 * 1000;

if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

export function getCache(key) {
  try {
    const filePath = path.join(CACHE_DIR, `${key}.json`);
    if (!fs.existsSync(filePath)) return null;
    
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    
    if (Date.now() - data.timestamp < CACHE_DURATION) {
      console.log('✓ Cache hit for:', key);
      return data.stats;
    }
    
    console.log('⚠ Cache expired for:', key);
    return null;
  } catch (error) {
    console.error('Cache read error:', error);
    return null;
  }
}

export function setCache(key, stats) {
  try {
    const filePath = path.join(CACHE_DIR, `${key}.json`);
    const data = {
      stats,
      timestamp: Date.now()
    };
    fs.writeFileSync(filePath, JSON.stringify(data));
    console.log('✓ Cached result for:', key);
  } catch (error) {
    console.error('Cache write error:', error);
  }
}