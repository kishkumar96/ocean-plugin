# Serving Zarr from THREDDS Server to Web Applications

## 📋 Current Situation

You have:
- ✅ Zarr datasets on THREDDS server: `https://gemthreddshpc.spc.int/thredds/`
- ✅ Current data: `SWAN_UGRID.zarr`
- ✅ Future datasets will also be added as Zarr stores
- ❓ Need to access from web browser applications

---

## 🔍 The Challenge: CORS (Cross-Origin Resource Sharing)

When a web app running at `http://localhost:3000` tries to fetch data from `https://gemthreddshpc.spc.int`, browsers enforce **CORS**:

```
Browser:  "Can I fetch data from gemthreddshpc.spc.int?"
Server:   "Who's asking?"
Browser:  "A web app at localhost:3000"
Server:   ❌ "Access denied!" (if CORS not configured)
          ✅ "Access allowed!" (if CORS enabled)
```

---

## ✅ Solution 1: Enable CORS on THREDDS (BEST - Server-Side Fix)

### What Your Server Admin Needs to Do

Add CORS headers to THREDDS `web.xml` configuration:

```xml
<!-- File: $TOMCAT_HOME/webapps/thredds/WEB-INF/web.xml -->

<filter>
  <filter-name>CorsFilter</filter-name>
  <filter-class>org.apache.catalina.filters.CorsFilter</filter-class>
  <init-param>
    <param-name>cors.allowed.origins</param-name>
    <param-value>*</param-value>  <!-- Allow all origins -->
  </init-param>
  <init-param>
    <param-name>cors.allowed.methods</param-name>
    <param-value>GET,HEAD,OPTIONS</param-value>
  </init-param>
  <init-param>
    <param-name>cors.allowed.headers</param-name>
    <param-value>Content-Type,Accept,Range</param-value>
  </init-param>
</filter>

<filter-mapping>
  <filter-name>CorsFilter</filter-name>
  <url-pattern>/fileServer/*</url-pattern>
</filter-mapping>
```

### Verify CORS is Working

```bash
curl -I https://gemthreddshpc.spc.int/thredds/fileServer/POP/model/country/spc/forecast/hourly/COK/SWAN_UGRID.zarr/.zattrs

# Should see:
# Access-Control-Allow-Origin: *
```

### Use in Your App

Once CORS is enabled, use direct access:

```javascript
// src/components/ForecastApp.jsx

const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: 'https://gemthreddshpc.spc.int/thredds/fileServer/POP/model/country/spc/forecast/hourly/COK/SWAN_UGRID.zarr',
  cacheSize: 20,
  prefetchCount: 3,
});
```

**Advantages:**
- ✅ Fastest (direct browser → server)
- ✅ No proxy needed
- ✅ Works from any domain
- ✅ Scales infinitely

**Contact:** Email your THREDDS server admin at SPC to request CORS enablement.

---

## 🔄 Solution 2: Proxy Server (TEMPORARY - Client-Side Fix)

If you can't wait for server admin, set up a local proxy.

### Option A: Simple Node.js Proxy

Create `proxy-server.js`:

```javascript
const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const cors = require('cors');

const app = express();

// Enable CORS for all requests
app.use(cors());

// Proxy THREDDS requests
app.use('/thredds', createProxyMiddleware({
  target: 'https://gemthreddshpc.spc.int',
  changeOrigin: true,
  pathRewrite: {
    '^/thredds': '/thredds'
  },
  onProxyReq: (proxyReq, req, res) => {
    console.log(`Proxying: ${req.method} ${req.url}`);
  }
}));

const PORT = 3001;
app.listen(PORT, () => {
  console.log(`🔄 Proxy server running on http://localhost:${PORT}`);
  console.log(`Access Zarr via: http://localhost:${PORT}/thredds/fileServer/...`);
});
```

Install and run:

```bash
npm install express http-proxy-middleware cors
node proxy-server.js
```

Use in your app:

```javascript
const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: 'http://localhost:3001/thredds/fileServer/POP/model/country/spc/forecast/hourly/COK/SWAN_UGRID.zarr',
});
```

### Option B: Nginx Proxy

```nginx
# /etc/nginx/sites-available/thredds-proxy

server {
    listen 8080;
    server_name localhost;

    location /thredds/ {
        # Enable CORS
        add_header 'Access-Control-Allow-Origin' '*' always;
        add_header 'Access-Control-Allow-Methods' 'GET, HEAD, OPTIONS' always;
        add_header 'Access-Control-Allow-Headers' 'Range, Content-Type' always;

        # Proxy to THREDDS
        proxy_pass https://gemthreddshpc.spc.int/thredds/;
        proxy_set_header Host gemthreddshpc.spc.int;
        proxy_ssl_server_name on;
    }
}
```

**Advantages:**
- ✅ Works immediately
- ✅ No server changes needed

**Disadvantages:**
- ❌ Extra hop (slower)
- ❌ Proxy must run constantly
- ❌ Not scalable for production

---

## 📥 Solution 3: Download & Serve Locally (DEV ONLY)

Download Zarr store from THREDDS and serve from your app.

### Download Script

```bash
#!/bin/bash
# download_zarr_from_thredds.sh

THREDDS_BASE="https://gemthreddshpc.spc.int/thredds/fileServer"
DATASET_PATH="POP/model/country/spc/forecast/hourly/COK/SWAN_UGRID.zarr"
LOCAL_PATH="public/data/ocean/swan_ugrid.zarr"

echo "📥 Downloading Zarr store from THREDDS..."

# Create local directory
mkdir -p "$LOCAL_PATH"

# Download .zattrs, .zgroup, .zmetadata
wget -q "$THREDDS_BASE/$DATASET_PATH/.zattrs" -O "$LOCAL_PATH/.zattrs"
wget -q "$THREDDS_BASE/$DATASET_PATH/.zgroup" -O "$LOCAL_PATH/.zgroup"
wget -q "$THREDDS_BASE/$DATASET_PATH/.zmetadata" -O "$LOCAL_PATH/.zmetadata"

# List all variables (you'll need to know these)
VARIABLES="u10 v10 time lat lon"

for var in $VARIABLES; do
    echo "Downloading variable: $var"
    mkdir -p "$LOCAL_PATH/$var"
    
    # Download .zarray
    wget -q "$THREDDS_BASE/$DATASET_PATH/$var/.zarray" -O "$LOCAL_PATH/$var/.zarray"
    
    # Download chunks (you'll need to know chunk pattern)
    # Example: Download chunk 0.0.0
    wget -q "$THREDDS_BASE/$DATASET_PATH/$var/0.0.0" -O "$LOCAL_PATH/$var/0.0.0" || true
done

echo "✅ Download complete!"
```

Use in your app:

```javascript
const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: '/widget5/data/ocean/swan_ugrid.zarr',  // Local path
});
```

**Advantages:**
- ✅ No CORS issues
- ✅ Fast local access
- ✅ Works offline

**Disadvantages:**
- ❌ Must re-download for updates
- ❌ Large file sizes
- ❌ Not practical for production

---

## 🚀 Solution 4: CloudFlare Workers Proxy (PRODUCTION)

Deploy a serverless proxy that adds CORS headers.

### CloudFlare Worker Script

```javascript
// cloudflare-worker.js

addEventListener('fetch', event => {
  event.respondWith(handleRequest(event.request))
})

async function handleRequest(request) {
  // Extract path from request
  const url = new URL(request.url)
  const path = url.pathname
  
  // Proxy to THREDDS
  const threddsUrl = `https://gemthreddshpc.spc.int${path}`
  
  // Fetch from THREDDS
  const response = await fetch(threddsUrl, {
    method: request.method,
    headers: request.headers,
  })
  
  // Clone response and add CORS headers
  const newResponse = new Response(response.body, response)
  
  newResponse.headers.set('Access-Control-Allow-Origin', '*')
  newResponse.headers.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
  newResponse.headers.set('Access-Control-Allow-Headers', 'Range, Content-Type')
  
  // Handle OPTIONS preflight
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Range, Content-Type',
      }
    })
  }
  
  return newResponse
}
```

Deploy to: `https://your-worker.workers.dev`

Use in your app:

```javascript
const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: 'https://your-worker.workers.dev/thredds/fileServer/POP/model/country/spc/forecast/hourly/COK/SWAN_UGRID.zarr',
});
```

**Advantages:**
- ✅ Global CDN (fast worldwide)
- ✅ Serverless (scales automatically)
- ✅ Free tier available
- ✅ Production-ready

**Disadvantages:**
- ❌ Requires CloudFlare account
- ❌ Extra configuration step

---

## 📊 Comparison Table

| Solution | Setup Time | Performance | Production Ready | Cost |
|----------|------------|-------------|------------------|------|
| **CORS on THREDDS** | 10 min | ⭐⭐⭐⭐⭐ | ✅ Yes | $0 |
| **Node.js Proxy** | 5 min | ⭐⭐⭐ | ❌ Dev only | $0 |
| **Nginx Proxy** | 15 min | ⭐⭐⭐⭐ | ⚠️ Requires server | $5-20/mo |
| **Download Local** | 30 min | ⭐⭐⭐⭐⭐ | ❌ Dev only | $0 |
| **CloudFlare Worker** | 20 min | ⭐⭐⭐⭐⭐ | ✅ Yes | $0-5/mo |

---

## 🎯 Recommended Approach

### For Development (NOW):
1. **Try direct access first** - test if CORS is already enabled
2. **If blocked** → Use Node.js proxy (5 min setup)

### For Production (LATER):
1. **Best:** Request CORS enablement from SPC server admin
2. **Alternative:** Deploy CloudFlare Worker proxy

---

## 🧪 Testing CORS Access

Run this script to test if direct access works:

```bash
cd /home/kishank/ocean-plugin/plugin/widget5

# Try to fetch Zarr metadata
curl -I "https://gemthreddshpc.spc.int/thredds/fileServer/POP/model/country/spc/forecast/hourly/COK/SWAN_UGRID.zarr/.zattrs"

# Look for this header:
# Access-Control-Allow-Origin: *
```

If you see `Access-Control-Allow-Origin: *` → Direct access works! ✅  
If you don't see it → Need proxy or server configuration ❌

---

## 💡 Next Steps

1. **Test CORS** with the curl command above
2. **If CORS works** → Update ZarrLoader with direct THREDDS URL
3. **If CORS blocked** → Set up Node.js proxy (see Solution 2)
4. **For production** → Contact SPC to enable CORS (Solution 1)

---

## 📧 Email Template for Server Admin

```
Subject: Request to Enable CORS on THREDDS Server for Zarr Access

Hi THREDDS Administrator,

We are developing a web-based ocean visualization application that needs 
to access Zarr datasets from your THREDDS server:
https://gemthreddshpc.spc.int/thredds/

Could you please enable CORS (Cross-Origin Resource Sharing) headers on 
the fileServer endpoint? This will allow browser applications to access 
Zarr data stores directly.

Required configuration in web.xml:
  Access-Control-Allow-Origin: *
  Access-Control-Allow-Methods: GET, HEAD, OPTIONS
  Access-Control-Allow-Headers: Content-Type, Accept, Range

This is a standard configuration used by many scientific data servers 
(NOAA, NCEI, Copernicus, etc.) to enable web applications.

Thank you!
```

---

## 🔗 Additional Resources

- [THREDDS Documentation](https://docs.unidata.ucar.edu/tds/current/userguide/)
- [CORS Explanation (MDN)](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS)
- [Zarr HTTP Access](https://zarr.readthedocs.io/en/stable/tutorial.html#http-storage)
