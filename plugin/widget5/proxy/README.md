# THREDDS Zarr CORS Proxy

Simple proxy server that adds CORS headers to THREDDS requests, enabling browser access to Zarr data stores.

## Quick Start

```bash
cd proxy
npm install
npm start
```

Server runs on `http://localhost:3001`

## Usage in Your App

```javascript
// src/components/ForecastApp.jsx

const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: 'http://localhost:3001/thredds/fileServer/POP/model/country/spc/forecast/hourly/COK/SWAN_UGRID.zarr',
  cacheSize: 20,
  prefetchCount: 3,
});
```

## Configuration

Environment variables:

```bash
PORT=3001                                          # Proxy server port
THREDDS_SERVER=https://gemthreddshpc.spc.int      # THREDDS server URL
```

## Health Check

```bash
curl http://localhost:3001/health
```

## Example Requests

```bash
# Fetch Zarr metadata
curl http://localhost:3001/thredds/fileServer/POP/model/country/spc/forecast/hourly/COK/SWAN_UGRID.zarr/.zattrs

# Fetch variable metadata
curl http://localhost:3001/thredds/fileServer/POP/model/country/spc/forecast/hourly/COK/SWAN_UGRID.zarr/u10/.zarray
```

## Production Deployment

**This proxy is for development only.** For production:

1. Enable CORS on THREDDS server (see [THREDDS-ZARR-ACCESS.md](../docs/THREDDS-ZARR-ACCESS.md))
2. Or deploy a CloudFlare Worker proxy
3. Or use a production-ready reverse proxy (Nginx, Caddy)

## Troubleshooting

### Proxy won't start

```bash
# Check if port 3001 is already in use
lsof -i :3001

# Use different port
PORT=3002 npm start
```

### THREDDS connection errors

```bash
# Test THREDDS server directly
curl -I https://gemthreddshpc.spc.int/thredds/catalog.html

# If that fails, check your internet connection or THREDDS server status
```

### CORS errors in browser

Check browser console. If you still see CORS errors:

1. Verify proxy is running (`http://localhost:3001/health`)
2. Check proxy URL in your app matches `http://localhost:3001/thredds/...`
3. Restart the proxy server

## Logs

Proxy logs all requests to console:

```
[2026-04-20T03:00:00.000Z] GET /thredds/fileServer/POP/.../SWAN_UGRID.zarr/.zattrs
[2026-04-20T03:00:01.000Z] GET /thredds/fileServer/POP/.../SWAN_UGRID.zarr/u10/.zarray
```
