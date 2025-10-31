require('dotenv').config();
const axios = require('axios');

const BIRDEYE_API_KEY = process.env.BIRDEYE_API_KEY || '501a88b7a89c44938046adbeec3471d6';
const BASE_URL = 'https://public-api.birdeye.so';
const BACKEND_URL = process.env.RAILWAY_STATIC_URL || process.env.RAILWAY_PUBLIC_DOMAIN || 'http://localhost:3000';

// Configuration
const MIN_PRICE_CHANGE = 0.20; // 20%
const TIME_WINDOW_MINUTES = 30;
const SEARCH_INTERVAL_MS = 30000; // 30 seconds

// In-memory price tracking (in production, use database)
const priceHistory = new Map(); // address -> { price, timestamp }

// Get current price for a token
async function getCurrentPrice(address) {
  try {
    const response = await axios.get(`${BASE_URL}/v1/token/price`, {
      headers: {
        'X-API-KEY': BIRDEYE_API_KEY,
        'Accept': 'application/json'
      },
      params: {
        address: address
      },
      timeout: 10000
    });
    
    if (response.data && response.data.data && response.data.data.value) {
      return parseFloat(response.data.data.value);
    }
    return null;
  } catch (error) {
    return null;
  }
}

// Get token info
async function getTokenInfo(address) {
  try {
    const response = await axios.get(`${BASE_URL}/v1/token/meta`, {
      headers: {
        'X-API-KEY': BIRDEYE_API_KEY,
        'Accept': 'application/json'
      },
      params: {
        address: address
      },
      timeout: 10000
    });
    
    if (response.data && response.data.data) {
      return response.data.data;
    }
    return null;
  } catch (error) {
    return null;
  }
}

async function searchBigMovers() {
  console.log(`🔍 Searching for tokens with ${MIN_PRICE_CHANGE * 100}%+ movement in last ${TIME_WINDOW_MINUTES} minutes...`);
  
  try {
    // Fetch popular/recent tokens from Birdeye
    const response = await axios.get(`${BASE_URL}/defi/tokenlist`, {
      headers: {
        'X-API-KEY': BIRDEYE_API_KEY,
        'Accept': 'application/json'
      },
      params: {
        offset: 0,
        limit: 200, // Check more tokens
        sort_by: 'v24hUSD',
        sort_type: 'desc'
      },
      timeout: 30000
    });
    
    if (response.status === 200) {
      let tokens = [];
      
      // Parse response
      if (response.data && response.data.data && response.data.data.tokens) {
        tokens = response.data.data.tokens;
      } else if (Array.isArray(response.data)) {
        tokens = response.data;
      }
      
      console.log(`📊 Checking ${tokens.length} tokens for price movements...`);
      
      const bigMovers = [];
      const now = Date.now();
      const thirtyMinutesAgo = now - (TIME_WINDOW_MINUTES * 60 * 1000);
      
      // Check each token for 30-minute price change
      for (const token of tokens) {
        const address = token.address || token.mint;
        if (!address) continue;
        
        try {
          // Get current price
          const currentPrice = await getCurrentPrice(address);
          if (!currentPrice || currentPrice <= 0) continue;
          
          // Check if we have price from 30 minutes ago
          const history = priceHistory.get(address);
          let priceChange = 0;
          let priceChangePercent = 0;
          
          if (history && history.timestamp >= thirtyMinutesAgo) {
            // Calculate change from 30 minutes ago
            const oldPrice = history.price;
            if (oldPrice > 0) {
              priceChange = currentPrice - oldPrice;
              priceChangePercent = priceChange / oldPrice;
            }
          } else {
            // No history yet, store current price for next check
            priceHistory.set(address, {
              price: currentPrice,
              timestamp: now
            });
            continue; // Skip this token for now, wait for next cycle
          }
          
          // Check if it meets our criteria
          if (Math.abs(priceChangePercent) >= MIN_PRICE_CHANGE) {
            // Get token metadata
            const tokenInfo = await getTokenInfo(address);
            
            bigMovers.push({
              address: address,
              symbol: tokenInfo?.symbol || token.symbol || 'UNKNOWN',
              name: tokenInfo?.name || token.name || 'Unknown Token',
              price: currentPrice,
              priceChange: priceChange,
              priceChangePercent: priceChangePercent,
              volume24h: token.v24hUSD || token.volume24hUSD || 0,
              imageUrl: tokenInfo?.logoURI || token.logoURI || token.imageUrl || null,
              timestamp: new Date().toISOString()
            });
            
            console.log(`🚀 Found big mover: ${tokenInfo?.symbol || address} - ${(priceChangePercent * 100).toFixed(2)}%`);
          }
          
          // Update price history
          priceHistory.set(address, {
            price: currentPrice,
            timestamp: now
          });
          
          // Small delay to avoid rate limits
          await new Promise(resolve => setTimeout(resolve, 100));
          
        } catch (error) {
          // Skip tokens that error out
          continue;
        }
      }
      
      // Clean old price history (older than 1 hour)
      const oneHourAgo = now - (60 * 60 * 1000);
      for (const [address, history] of priceHistory.entries()) {
        if (history.timestamp < oneHourAgo) {
          priceHistory.delete(address);
        }
      }
      
      // Send to backend API for caching
      if (bigMovers.length > 0) {
        try {
          const fullBackendUrl = BACKEND_URL.startsWith('http') ? BACKEND_URL : `https://${BACKEND_URL}`;
          await axios.post(`${fullBackendUrl}/api/update-movers`, {
            movers: bigMovers
          }, {
            timeout: 10000
          });
          console.log(`✅ Updated backend with ${bigMovers.length} big movers`);
        } catch (error) {
          console.error('❌ Error updating backend:', error.message);
          if (error.response) {
            console.error('   Response:', error.response.status, error.response.data);
          }
        }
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

