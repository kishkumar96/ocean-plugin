# Testing Real Ocean Data Integration

## 🎯 What We Just Set Up

1. **CORS Proxy Server**: Running on `http://localhost:3001`
   - Proxies requests to `https://gemthreddshpc.spc.int`
   - Adds CORS headers for browser access
   
2. **ZarrLoader Integration**: Wired into ForecastApp.jsx
   - Automatically initializes when GPU particles are enabled
   - Loads SWAN_UGRID.zarr data from THREDDS
   - Updates flow data when time slider changes

3. **Error Handling**: Visual feedback for loading/errors
   - Loading indicator while fetching data
   - Error message if connection fails

---

## 🧪 Testing Steps

### Terminal 1: Proxy Server (Already Running)
```bash
cd /home/kishank/ocean-plugin/plugin/widget5/proxy
npm start

# Should see:
# ✅ Proxy running on: http://localhost:3001
# 🔗 Proxying to: https://gemthreddshpc.spc.int
```

### Terminal 2: React App
```bash
cd /home/kishank/ocean-plugin/plugin/widget5
npm start

# Opens browser at http://localhost:3000
```

### Browser: Test Sequence

1. **Open DevTools** (F12)
   - Switch to **Console** tab
   - Switch to **Network** tab

2. **Enable GPU Particles**
   - Click the toggle switch: "GPU Particles: OFF" → "GPU Particles: ON"
   
3. **Watch Console for:**
   ```
   🌊 Initializing ZarrLoader for THREDDS data...
   ✅ ZarrLoader initialized
   ✅ Flow data loaded: { uShape: ..., vShape: ..., bounds: ... }
   ```

4. **Watch Network Tab for:**
   - Requests to `localhost:3001/thredds/fileServer/...`
   - `.zattrs`, `.zgroup`, `.zmetadata` fetches
   - Variable data fetches (`u10/`, `v10/`)

5. **Expected Behaviors:**

   **✅ SUCCESS:**
   - Particles appear on map
   - Particles move according to ocean currents
   - No CORS errors in console
   - Network requests return 200 OK

   **⚠️ PARTIAL SUCCESS:**
   - Loading indicator appears
   - Some network requests succeed
   - Console shows partial data loaded

   **❌ ERRORS:**
   - Red error box: "Error loading ocean data"
   - CORS errors in console
   - Network requests fail (404, 500)
   - Proxy not running error

---

## 🔍 Debugging

### Error: "Error loading ocean data"
**Check:**
1. Is proxy running? `http://localhost:3001/health`
2. Can proxy reach THREDDS? Check proxy terminal for errors
3. Is Zarr URL correct? Check `ForecastApp.jsx` line ~178

### Error: CORS blocked
**Check:**
1. Are you using proxy URL? Should be `http://localhost:3001/thredds/...`
2. Not direct THREDDS URL: `https://gemthreddshpc.spc.int/thredds/...`

### Error: 404 Not Found
**Check:**
1. Zarr store path in ForecastApp.jsx
2. Current path: `POPdata/model/country/spc/forecast/hourly/COK/SWAN_UGRID.zarr`
3. Try browsing THREDDS catalog to verify path

### No particles appear
**Check:**
1. Is `flowData` null? Check console logs
2. Is SWAN_UGRID.zarr compatible? (Hint: it's unstructured, may not work)
3. Try synthetic data: Change `zarrStoreUrl` to a test dataset

---

## 📊 What to Look For

### Console Logs (Expected)
```javascript
🌊 Initializing ZarrLoader for THREDDS data...
Fetching Zarr metadata: http://localhost:3001/thredds/fileServer/POPdata/.../SWAN_UGRID.zarr/.zattrs
✅ ZarrLoader initialized
Loading variable: u10
Loading variable: v10
✅ Flow data loaded: {
  u: Float32Array(12345),
  v: Float32Array(12345),
  bounds: { minLon: -161, maxLon: -158.5, ... }
}
```

### Network Requests (Expected)
```
GET http://localhost:3001/thredds/fileServer/.../SWAN_UGRID.zarr/.zattrs → 200 OK
GET http://localhost:3001/thredds/fileServer/.../SWAN_UGRID.zarr/.zgroup → 200 OK
GET http://localhost:3001/thredds/fileServer/.../SWAN_UGRID.zarr/u10/.zarray → 200 OK
GET http://localhost:3001/thredds/fileServer/.../SWAN_UGRID.zarr/u10/0.0.0 → 200 OK
```

---

## 🎨 Visual Indicators

### Loading State
- Black semi-transparent box in center
- Text: "🌊 Loading ocean current data..."

### Success State
- Particles flowing on map
- Colors based on velocity
- Smooth animation at 60 FPS

### Error State
- Red error box in center
- Error message displayed
- Instructions to check proxy

---

## 🔄 Alternative Test: Synthetic Data

If THREDDS access fails, test with synthetic data:

```bash
# Generate test data
cd /home/kishank/ocean-plugin/plugin/widget5
python scripts/generate_test_ocean_data.py public/data/ocean/test.zarr --format zarr

# Update ForecastApp.jsx line ~176:
zarrStoreUrl: '/data/ocean/test.zarr',  // Local synthetic data
```

This should work 100% without any network issues.

---

## 📝 Next Steps After Testing

### If THREDDS access works:
1. ✅ Celebrate! You have real ocean data
2. Download Copernicus currents (NetCDF) and convert to Zarr
3. Use higher-quality regular grid data
4. Optimize performance with better chunking

### If THREDDS access fails:
1. Try different THREDDS dataset (regular grid instead of UGRID)
2. Test with local Zarr files (download first)
3. Contact SPC admin to enable CORS on THREDDS
4. Use synthetic data for development

### Production Deployment:
1. Request CORS enablement from SPC
2. Or deploy CloudFlare Worker proxy
3. Optimize Zarr chunking for your use case
4. Add caching layer for better performance

---

## 🎯 Success Criteria

- [ ] Proxy server running on port 3001
- [ ] React app running on port 3000
- [ ] GPU particles toggle works
- [ ] No CORS errors in console
- [ ] Network requests to proxy succeed (200 OK)
- [ ] Flow data loads (check console logs)
- [ ] Particles appear on map
- [ ] Particles move with ocean currents
- [ ] No error boxes displayed
- [ ] FPS remains at ~60

---

## 📞 Need Help?

Check these resources:
- [THREDDS-ZARR-ACCESS.md](docs/THREDDS-ZARR-ACCESS.md) - Complete access guide
- [HOW-ZARR-SERVING-WORKS.md](docs/HOW-ZARR-SERVING-WORKS.md) - Technical details
- [QUICK-START-REAL-DATA.md](docs/QUICK-START-REAL-DATA.md) - Quick start guide

Or see the proxy logs for detailed request/response info.
