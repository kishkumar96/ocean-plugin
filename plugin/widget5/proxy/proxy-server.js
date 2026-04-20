/**
 * CORS Proxy for THREDDS Zarr Data Access
 * 
 * This proxy server adds CORS headers to THREDDS requests,
 * allowing browser applications to access Zarr data stores.
 * 
 * Usage:
 *   npm install
 *   npm start
 * 
 * Then in your app:
 *   zarrStoreUrl: 'http://localhost:3001/thredds/fileServer/...'
 */

const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3001;
const THREDDS_SERVER = process.env.THREDDS_SERVER || 'https://gemthreddshpc.spc.int';

// Enable CORS for all requests
app.use(cors({
  origin: '*',
  methods: ['GET', 'HEAD', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Range', 'Accept'],
  exposedHeaders: ['Content-Length', 'Content-Range', 'Content-Type'],
}));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    proxy: THREDDS_SERVER,
    timestamp: new Date().toISOString(),
  });
});

// Proxy THREDDS requests
app.use('/thredds', createProxyMiddleware({
  target: THREDDS_SERVER,
  changeOrigin: true,
  pathRewrite: {
    '^/thredds': '/thredds'
  },
  onProxyReq: (proxyReq, req, res) => {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${req.method} ${req.url}`);
  },
  onProxyRes: (proxyRes, req, res) => {
    // Ensure CORS headers are present
    proxyRes.headers['Access-Control-Allow-Origin'] = '*';
    proxyRes.headers['Access-Control-Allow-Methods'] = 'GET, HEAD, OPTIONS';
    proxyRes.headers['Access-Control-Allow-Headers'] = 'Content-Type, Range, Accept';
  },
  onError: (err, req, res) => {
    console.error('Proxy error:', err);
    res.status(500).json({
      error: 'Proxy error',
      message: err.message,
    });
  },
}));

// Start server
app.listen(PORT, () => {
  console.log('');
  console.log('🌊 THREDDS Zarr CORS Proxy Server');
  console.log('═════════════════════════════════════════════');
  console.log(`✅ Proxy running on: http://localhost:${PORT}`);
  console.log(`🔗 Proxying to: ${THREDDS_SERVER}`);
  console.log('');
  console.log('Example usage in your app:');
  console.log('  const loader = new OceanFlowZarrLoader({');
  console.log(`    zarrStoreUrl: 'http://localhost:${PORT}/thredds/fileServer/POP/model/.../data.zarr',`);
  console.log('  });');
  console.log('');
  console.log('Health check: http://localhost:' + PORT + '/health');
  console.log('═════════════════════════════════════════════');
  console.log('');
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down proxy server...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n👋 Shutting down proxy server...');
  process.exit(0);
});
