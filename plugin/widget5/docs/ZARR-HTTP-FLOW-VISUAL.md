# Zarr HTTP Request Flow - Visual Guide

## 📡 What Happens When You Load a Timestep

### Step 1: User Interaction
```
User clicks "GPU Particles" ON
         ↓
ForecastApp.jsx initializes ZarrLoader
```

### Step 2: Metadata Discovery
```javascript
// Browser sends:
GET http://localhost:3000/widget5/data/ocean/test.zarr/.zattrs
GET http://localhost:3000/widget5/data/ocean/test.zarr/u/.zarray
GET http://localhost:3000/widget5/data/ocean/test.zarr/v/.zarray

// Server responds with JSON:
{
  "shape": [48, 50, 50],      // 48 timesteps, 50x50 grid
  "chunks": [1, 50, 50],       // 1 timestep per chunk
  "dtype": "<f4",              // 32-bit float, little-endian
  "compressor": {              // gzip compression
    "id": "gzip",
    "level": 5
  }
}
```

**Parsing:**
```javascript
// ZarrLoader now knows:
- Total timesteps: 48
- Grid size: 50 × 50 = 2500 points
- Each chunk: ~10KB compressed
- Need 2 chunks per timestep (u + v)
```

### Step 3: Load Coordinates (Once)
```javascript
// Browser sends:
GET /widget5/data/ocean/test.zarr/lon/0
GET /widget5/data/ocean/test.zarr/lat/0
GET /widget5/data/ocean/test.zarr/time/0

// Server responds with binary data:
lon: <50 floats> [-161.0, -160.95, -160.9, ...]
lat: <50 floats> [-22.0, -21.95, -21.9, ...]
time: <48 datetimes> [2024-01-01T00:00, 2024-01-01T03:00, ...]
```

**Size:** ~2KB total (coordinates cached for entire session)

### Step 4: Load Timestep Data
```javascript
// User wants timestep 5
// ZarrLoader calculates chunk indices: u/5.0.0, v/5.0.0

// Browser sends:
GET /widget5/data/ocean/test.zarr/u/5.0.0
GET /widget5/data/ocean/test.zarr/v/5.0.0

// Server responds with gzip-compressed binary:
u/5.0.0: <10KB compressed> → <10,000 bytes>
v/5.0.0: <10KB compressed> → <10,000 bytes>
```

**Decompression:**
```javascript
// Browser decompresses using built-in gzip
const decompressed = pako.inflate(compressedData);  // 10KB → 10,000 bytes

// Parse as Float32Array
const u = new Float32Array(decompressed);  // 2500 floats
const v = new Float32Array(decompressed);  // 2500 floats
```

### Step 5: Data Ready for GPU
```javascript
// ZarrLoader returns:
{
  u: Float32Array(2500),       // Eastward velocity
  v: Float32Array(2500),       // Northward velocity
  lon: Float32Array(50),       // [-161.0, ..., -158.5]
  lat: Float32Array(50),       // [-22.0, ..., -20.5]
  bounds: [-161, -22, -158.5, -20.5]
}

// ParticleFlowLayer receives this and starts rendering!
```

---

## 🔄 Request Timeline

```
Time (ms)    Action                              Data Transfer
─────────────────────────────────────────────────────────────────
0            User toggles particles ON           
10           GET .zattrs                         → 500 bytes
15           Response: metadata                  
20           GET u/.zarray                       → 300 bytes
22           GET v/.zarray                       → 300 bytes
25           Responses: array metadata           
30           GET lon/0                           → 400 bytes
32           GET lat/0                           → 400 bytes
34           GET time/0                          → 1KB
40           Coordinates loaded ✓                
45           GET u/0.0.0                         → 10KB
47           GET v/0.0.0                         → 10KB
80           Chunks downloaded ✓                 
90           Decompression complete              
95           ParticleFlowLayer initialized       
100          GPU rendering starts! 🎉            

Total time:  100ms
Total data:  ~23KB
```

**Compare to OPeNDAP:**
```
Time (ms)    Action                              Data Transfer
─────────────────────────────────────────────────────────────────
0            Request timestep 0                  
500          Backend connects to THREDDS         
1000         THREDDS reads NetCDF file           
1500         Extracts subset                     
2000         Response arrives                    → 8MB
2500         JSON parsing complete               
2600         Data ready                          

Total time:  2600ms  (26x slower!)
Total data:  8MB      (350x larger!)
```

---

## 📊 Network Tab Visualization

When you open Chrome DevTools → Network tab, you'll see:

```
Name                          Status  Type    Size      Time
────────────────────────────────────────────────────────────
.zattrs                       200     xhr     482 B     12ms
u/.zarray                     200     xhr     298 B     8ms
v/.zarray                     200     xhr     298 B     8ms
lon/0                         200     xhr     404 B     10ms
lat/0                         200     xhr     404 B     10ms
time/0                        200     xhr     1.1 KB    12ms
u/0.0.0                       200     xhr     9.8 KB    35ms ← Actual data
v/0.0.0                       200     xhr     9.8 KB    35ms ← Actual data
────────────────────────────────────────────────────────────
Total: 8 requests                     22.4 KB   130ms
```

**Key observations:**
- ✅ Metadata requests are tiny (<500 bytes)
- ✅ Only 2 chunks downloaded for 1 timestep
- ✅ Parallel requests (u and v fetched simultaneously)
- ✅ Cached on subsequent loads

---

## 🎯 Efficiency Breakdown

### Why Zarr is Efficient Over HTTP

**1. Chunking = Selective Loading**
```
Without chunking (full file):
  Download: 48 timesteps × 2 vars × 2500 points × 4 bytes = 960KB
  Use: Only timestep 0 (20KB worth)
  Waste: 940KB downloaded but unused (98% wasted!)

With chunking (Zarr):
  Download: 1 timestep × 2 vars × 2500 points × 4 bytes = 20KB
  Use: All of it
  Waste: 0KB (0% wasted!)
```

**2. Compression = Less Bandwidth**
```
Uncompressed:
  Float32Array(2500) × 4 bytes = 10,000 bytes × 2 vars = 20KB

Gzip compressed:
  20KB → 2-4KB (5-10x reduction)
  
Actual transfer: 4KB compressed → decompress in browser → 20KB usable
```

**3. HTTP/2 Multiplexing = Parallel Loading**
```
Sequential (HTTP/1.1):
  Request u/0.0.0 (wait 35ms) → Request v/0.0.0 (wait 35ms) = 70ms total

Parallel (HTTP/2):
  Request u/0.0.0 ┐
                  ├─ Both in flight simultaneously
  Request v/0.0.0 ┘
  = 35ms total (2x faster!)
```

**4. Caching = Instant Repeats**
```
First load of timestep 5:
  GET u/5.0.0 → Server → 35ms

Second load of timestep 5:
  GET u/5.0.0 → Browser cache → 0ms ✨
```

---

## 🔐 Headers Explained

### Request Headers (Browser → Server)

```http
GET /widget5/data/ocean/test.zarr/u/0.0.0 HTTP/2
Host: localhost:3000
Accept: */*
Accept-Encoding: gzip, deflate, br
Cache-Control: no-cache
Origin: http://localhost:3000
```

**Key headers:**
- `Accept-Encoding: gzip` - Browser can handle compressed responses
- `Origin` - For CORS validation

### Response Headers (Server → Browser)

```http
HTTP/2 200 OK
Content-Type: application/octet-stream
Content-Length: 10245
Content-Encoding: gzip
Access-Control-Allow-Origin: *
Cache-Control: public, max-age=31536000
ETag: "abc123"
```

**Key headers:**
- `Content-Encoding: gzip` - Data is compressed
- `Access-Control-Allow-Origin` - CORS enabled
- `Cache-Control` - Browser can cache for 1 year
- `ETag` - Cache validation (avoid re-downloading unchanged files)

---

## 🎮 Interactive Example

### Watch It Happen in Real-Time

```javascript
// In browser console:

// 1. Enable network logging
performance.mark('zarr-load-start');

// 2. Load ZarrLoader
const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: '/widget5/data/ocean/test.zarr'
});

// 3. Initialize (watch network tab)
await loader.initialize();
// → See .zattrs, .zarray requests

// 4. Load timestep (watch network tab)
const data = await loader.loadTimestep(0);
// → See u/0.0.0, v/0.0.0 requests

performance.mark('zarr-load-end');
performance.measure('zarr-load', 'zarr-load-start', 'zarr-load-end');

// 5. Check timing
console.log(performance.getEntriesByName('zarr-load')[0].duration);
// → ~100ms for first load

// 6. Load again (from cache)
performance.mark('cached-start');
const data2 = await loader.loadTimestep(0);
performance.mark('cached-end');
performance.measure('cached', 'cached-start', 'cached-end');

console.log(performance.getEntriesByName('cached')[0].duration);
// → ~0.5ms (200x faster, from cache!)
```

---

## 📱 Mobile Network Simulation

### Test with Chrome DevTools Throttling

**Fast 3G (1.6 Mbps):**
```
Metadata (.zattrs, .zarray):  ~50ms each
Coordinates (lon, lat, time):  ~100ms each
Data chunks (u/0.0.0, v/0.0.0): ~500ms each

Total: ~1.5 seconds for first timestep
Subsequent: ~0ms (cached)
```

**Slow 3G (400 Kbps):**
```
Metadata:  ~200ms each
Coordinates:  ~500ms each
Data chunks:  ~2000ms each (2 seconds per chunk!)

Total: ~6 seconds for first timestep
```

**Optimization for mobile:**
- ✅ Reduce grid resolution (50×50 → 25×25)
- ✅ Increase compression (gzip level 9)
- ✅ Prefetch next timestep during playback
- ✅ Use CDN with global edge servers

---

## 🚀 Production Optimizations

### CloudFront Cache Behavior

```yaml
PathPattern: *.zarr/*
CacheBehavior:
  ViewerProtocolPolicy: https-only
  AllowedMethods: [GET, HEAD]
  CachedMethods: [GET, HEAD]
  Compress: false              # Already compressed
  TTL:
    Min: 86400                 # 1 day
    Default: 604800            # 7 days
    Max: 31536000              # 1 year
  ForwardedHeaders: [Origin]   # For CORS
```

**Result:**
- First user: Downloads from S3 (120ms)
- Subsequent users: CloudFront edge cache (20ms)
- Cache hit rate: >95% after warm-up

### Request Reduction

```javascript
// Smart prefetching in ZarrLoader
async loadTimestep(index) {
  const data = await this._loadChunk(index);
  
  // Prefetch next 3 timesteps in background
  Promise.all([
    this._loadChunk(index + 1),
    this._loadChunk(index + 2),
    this._loadChunk(index + 3),
  ]).catch(() => {});  // Silent fail if out of bounds
  
  return data;
}
```

**Result:** User scrubbing timeline feels instant!

---

## 💡 Summary

**Zarr over HTTP is:**
- ✅ **Simple:** Regular static files, no special server
- ✅ **Fast:** 20-100ms latency, 20KB per timestep
- ✅ **Efficient:** Only download what you need
- ✅ **Cacheable:** Browser + CDN caching
- ✅ **Scalable:** Infinite with CDN
- ✅ **Standard:** Works with any web server

**No backend server required.** Just upload files and serve!

**Ready to test?** Run the generate script and watch the network tab!
