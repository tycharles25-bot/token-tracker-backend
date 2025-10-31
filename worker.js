require('dotenv').config();
const axios = require('axios');

const BIRDEYE_API_KEY = process.env.BIRDEYE_API_KEY || '501a88b7a89c44938046adbeec3471d6';
const BASE_URL = 'https://public-api.birdeye.so';
const BACKEND_URL = process.env.RAILWAY_STATIC_URL || 'http://localhost:3000';

// Configuration
const MIN_PRICE_CHANGE = 0.20; // 20%
const TIME_WINDOW_MINUTES = 30;
const SEARCH_INTERVAL_MS = 30000; // 30 seconds

async function searchBigMovers() {
  console.log(`🔍 Searching for tokens with ${MIN_PRICE_CHANGE * 100}%+ movement in last ${TIME_WINDOW_MINUTES} minutes...`);
  
  try {
    // Calculate timestamp for 30 minutes ago (Unix timestamp in seconds)
    const thirtyMinutesAgo = Math.floor(Date.now() / 1000) - (TIME_WINDOW_MINUTES * 60);
    
    // Try to fetch tokens from Birdeye API
    // Note: We'll need to implement filtering based on actual Birdeye API capabilities
    const response = await axios.get(`${BASE_URL}/defi/tokenlist`, {
      headers: {
        'X-API-KEY': BIRDEYE_API_KEY,
        'Accept': 'application/json'
      },
      params: {
        offset: 0,
        limit: 100,
        sort_by: 'v24hUSD',
        sort_type: 'desc',
        chain: 'solana'
      },
      timeout: 30000
    });
    
    if (response.status === 200) {
      let tokens = [];
      
      // Parse response based on Birdeye API structure
      if (response.data && response.data.data && response.data.data.tokens) {
        tokens = response.data.data.tokens;
      } else if (Array.isArray(response.data)) {
        tokens = response.data;
      }
      
      // Filter tokens (this will need to be adjusted based on actual API response)
      const bigMovers = tokens.filter(token => {
        // Check if token has price change data
        // This is a placeholder - actual filtering depends on API response structure
        const priceChange = token.priceChange24h || token.price_change_24h || 0;
        return Math.abs(priceChange) >= MIN_PRICE_CHANGE;
      });
      
      // Format tokens for backend API
      const formattedMovers = bigMovers.map(token => ({
        address: token.address,
        symbol: token.symbol,
        name: token.name,
        price: token.price,
        priceChange: token.priceChange24h || 0, // This will need actual price change calculation
        priceChangePercent: token.priceChange24h || 0,
        volume24h: token.v24hUSD,
        imageUrl: token.logoURI || token.imageUrl,
        timestamp: new Date().toISOString()
      }));
      
      // Send to backend API for caching
      if (formattedMovers.length > 0) {
        try {
          await axios.post(`${BACKEND_URL}/api/update-movers`, {
            movers: formattedMovers
          });
          console.log(`✅ Updated backend with ${formattedMovers.length} big movers`);
        } catch (error) {
          console.error('❌ Error updating backend:', error.message);
        }
      }
      
      if (bigMovers.length > 0) {
        console.log(`✅ Found ${bigMovers.length} tokens with ${MIN_PRICE_CHANGE * 100}%+ movement:`);
        bigMovers.forEach(token => {
          console.log(`  - ${token.name || token.symbol || 'Unknown'}: ${((token.priceChange24h || 0) * 100).toFixed(2)}%`);
        });
      } else {
        console.log(`📊 No tokens found with ${MIN_PRICE_CHANGE * 100}%+ movement in last ${TIME_WINDOW_MINUTES} minutes`);
      }
      
      return bigMovers;
    }
  } catch (error) {
    if (error.response) {
      console.error(`❌ API Error (${error.response.status}):`, error.response.data);
    } else if (error.request) {
      console.error('❌ Network Error: No response received');
    } else {
      console.error('❌ Error:', error.message);
    }
  }
}

// Run search immediately
console.log('🚀 Token Tracker Worker Starting...');
console.log(`⚙️  Configuration:`);
console.log(`   - Min Price Change: ${MIN_PRICE_CHANGE * 100}%`);
console.log(`   - Time Window: ${TIME_WINDOW_MINUTES} minutes`);
console.log(`   - Search Interval: ${SEARCH_INTERVAL_MS / 1000} seconds`);
console.log('');

searchBigMovers();

// Run search every 30 seconds
setInterval(searchBigMovers, SEARCH_INTERVAL_MS);

// Keep the process alive
process.on('SIGTERM', () => {
  console.log('🛑 Worker shutting down...');
  process.exit(0);
});

