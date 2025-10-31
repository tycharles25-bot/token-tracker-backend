require('dotenv').config();
const express = require('express');
const axios = require('axios');
const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CORS middleware
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
  next();
});

// In-memory store for big movers (in production, use database)
let bigMoversCache = [];
let lastUpdateTime = null;

// Routes
app.get('/', (req, res) => {
  res.json({ 
    status: 'Token Tracker Backend Running',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy',
    uptime: process.uptime()
  });
});

// API endpoint to get big movers
app.get('/api/big-movers', async (req, res) => {
  try {
    const minChange = parseFloat(req.query.minChange) || 0.20; // Default 20%
    const timeWindow = parseInt(req.query.timeWindow) || 30; // Default 30 minutes
    
    // Calculate timestamp for time window
    const windowStart = Date.now() - (timeWindow * 60 * 1000);
    
    // Filter cached results by time window and min change
    const filtered = bigMoversCache.filter(token => {
      const tokenTime = new Date(token.timestamp).getTime();
      const inTimeWindow = tokenTime >= windowStart;
      const meetsMinChange = Math.abs(token.priceChangePercent) >= minChange;
      return inTimeWindow && meetsMinChange;
    });
    
    res.json({ 
      success: true,
      data: filtered,
      count: filtered.length,
      timestamp: new Date().toISOString(),
      filters: {
        minChange: minChange,
        timeWindow: timeWindow
      }
    });
  } catch (error) {
    console.error('Error in /api/big-movers:', error);
    res.status(500).json({ 
      success: false,
      error: error.message,
      data: []
    });
  }
});

// Endpoint for worker to update big movers cache
app.post('/api/update-movers', express.json(), (req, res) => {
  try {
    const { movers } = req.body;
    if (Array.isArray(movers)) {
      bigMoversCache = movers;
      lastUpdateTime = new Date();
      res.json({ 
        success: true, 
        count: movers.length,
        timestamp: lastUpdateTime.toISOString()
      });
    } else {
      res.status(400).json({ success: false, error: 'Invalid data format' });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Server running on port ${PORT}`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
});

