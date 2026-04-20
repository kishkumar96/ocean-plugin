# Quick Start: Load Real Ocean Data (5-10 minutes)

## 🚀 Choose Your Path

You have **3 options** to get ocean current data. Pick the one that fits your situation:

| Path | Time | When to Use |
|------|------|-------------|
| **Path 1: Generate Synthetic** | 5 min | Test immediately, no data source yet |
| **Path 2: Download from THREDDS** | 10-30 min | You have THREDDS OPeNDAP access |
| **Path 3: Use Public Data** | 15-60 min | Need real ocean currents (HYCOM, CMEMS) |

---

## 🎨 Path 1: Generate Synthetic Data (RECOMMENDED FOR TESTING)

**Best for:** Immediate testing with realistic ocean patterns

### Step 1: Generate Test Data

```bash
cd /home/kishank/ocean-plugin/plugin/widget5

# Generate 48 timesteps (6 days) of synthetic ocean currents
python scripts/generate_test_ocean_data.py \
  public/data/ocean/test.zarr \
  --format zarr \
  --bounds -161.0 -22.0 -158.5 -20.5 \
  --resolution 0.05 \
  --timesteps 48 \
  --compression gzip
```

**Expected output:**
```
Generating 48 timesteps of ocean currents...
Grid: 50 × 50 = 2500 points
  Generated timestep 10/48
  Generated timestep 20/48
  Generated timestep 30/48
  Generated timestep 40/48
  Generated timestep 48/48

✅ Dataset generated successfully!
   Shape: (48, 50, 50) (time, lat, lon)
   U velocity: mean=0.234 m/s
   V velocity: mean=0.187 m/s
   Speed: mean=0.421 m/s, max=1.834 m/s
   
✅ Saved to public/data/ocean/test.zarr
```

**Features:**
- ✅ Two counter-rotating ocean gyres (eddies)
- ✅ Large-scale background flow (trade winds)
- ✅ Tidal oscillations (M2 tide, 12.42-hour period)
- ✅ Small-scale turbulence
- ✅ Realistic velocity range (0-2 m/s)

### Step 2: Verify Data

```bash
# Check Zarr structure
python -c "import zarr; print(zarr.open('public/data/ocean/test.zarr', 'r').tree())"
```

**Expected output:**
```
/
 ├── lat (50,) float64
 ├── lon (50,) float64
 ├── time (48,) datetime64[ns]
 ├── u (48, 50, 50) float32
 └── v (48, 50, 50) float32
```

### Step 3: Update Code

The ZarrLoader is already implemented. Code integration is shown in [Step 4](#step-4-wire-up-code).

**Continue to [Step 4: Wire Up Code](#step-4-wire-up-code)**

### Step 3.5: Deploy to Cloud (Optional - For Production)

If you want to host Zarr data in the cloud instead of locally:

**See:** [CLOUD-STORAGE-OPTIONS.md](CLOUD-STORAGE-OPTIONS.md) for 9+ cloud alternatives

**Quick options:**
- **Free:** GitHub Pages, Netlify, Vercel
- **Cheap:** Cloudflare R2 ($0.34/month), Backblaze B2 ($2/month)
- **Simple:** DigitalOcean Spaces ($5/month flat)
- **Enterprise:** AWS S3, Google Cloud Storage, Azure Blob

All use the same Zarr format - **no vendor lock-in!**

---

## 🌐 Path 2: Download from THREDDS Server

**Best for:** You have access to a THREDDS server with OPeNDAP

### Option A: If You Have THREDDS URL

```bash
cd /home/kishank/ocean-plugin/plugin/widget5

# Download and convert in one step
python scripts/thredds_to_zarr.py \
  "https://your-thredds-server.com/thredds/dodsC/ocean/latest" \
  public/data/ocean/real.zarr \
  --variables u,v \
  --bounds -161.0 -22.0 -158.5 -20.5 \
  --time-start "2024-01-01" \
  --time-end "2024-01-07" \
  --compression gzip
```

### Option B: If You Downloaded NetCDF Already

```bash
# Convert existing NetCDF to Zarr
python scripts/convert_netcdf_to_zarr.py \
  /path/to/your/ocean_currents.nc \
  public/data/ocean/real.zarr \
  --compression gzip \
  --compression-level 5
```

**Continue to [Step 4: Wire Up Code](#step-4-wire-up-code)**

---

## 🌊 Path 3: Use Public Ocean Data

### Option A: HYCOM (Global Ocean Model)

**Coverage:** Global, 1/12° resolution (~9km), daily forecasts

```bash
# Download 7 days of HYCOM data for Cook Islands
python scripts/thredds_to_zarr.py \
  "https://tds.hycom.org/thredds/dodsC/GLBy0.08/expt_93.0" \
  public/data/ocean/hycom.zarr \
  --variables water_u,water_v \
  --bounds -161.0 -22.0 -158.5 -20.5 \
  --time-start "2024-01-01" \
  --time-end "2024-01-07"
```

### Option B: Copernicus Marine Service (CMEMS)

**Coverage:** Global, 1/12° resolution, reanalysis + forecast

**Requires:** Free registration at https://marine.copernicus.eu

```bash
# Install Copernicus client
pip install copernicusmarine

# Download data
copernicusmarine subset \
  --dataset-id cmems_mod_glo_phy_anfc_0.083deg_P1D-m \
  --variable uo,vo \
  --start-datetime "2024-01-01" \
  --end-datetime "2024-01-07" \
  --minimum-longitude -161.0 \
  --maximum-longitude -158.5 \
  --minimum-latitude -22.0 \
  --maximum-latitude -20.5 \
  --output-directory /tmp/cmems

# Convert to Zarr
python scripts/convert_netcdf_to_zarr.py \
  /tmp/cmems/*.nc \
  public/data/ocean/cmems.zarr
```

### Option C: Other Sources

| Source | Coverage | Resolution | Access |
|--------|----------|------------|--------|
| **OSCAR** | Global surface currents | 1/3° (~33km) | https://podaac.jpl.nasa.gov |
| **RTOFS** | Global ocean forecast | 1/12° (~9km) | NOAA THREDDS |
| **GEBCO** | Bathymetry (depth) | 15 arc-sec | https://gebco.net |

**Continue to [Step 4: Wire Up Code](#step-4-wire-up-code)**

---

## 🔌 Step 4: Wire Up Code

Now that you have Zarr data in `public/data/ocean/*.zarr`, let's connect it to the app.

### Update ForecastApp.jsx

Add these imports and state at the top:

```javascript
// At top of src/components/ForecastApp.jsx
import { OceanFlowZarrLoader } from '../utils/ZarrLoader';

// Inside ForecastApp component, after existing state declarations
const [flowData, setFlowData] = useState(null);
const [zarrLoader, setZarrLoader] = useState(null);
const [timeIndex, setTimeIndex] = useState(0);
const [maxTimeIndex, setMaxTimeIndex] = useState(0);
```

Add initialization effect:

```javascript
// Initialize ZarrLoader when particles are enabled
useEffect(() => {
  if (!particlesEnabled) {
    setZarrLoader(null);
    setFlowData(null);
    return;
  }

  console.log('[ForecastApp] Initializing ZarrLoader...');
  
  const loader = new OceanFlowZarrLoader({
    zarrStoreUrl: '/widget5/data/ocean/test.zarr', // ← Change this path
    cacheSize: 20,
    prefetchCount: 3,
    bounds: [-161.0, -22.0, -158.5, -20.5], // Cook Islands
  });

  loader.initialize()
    .then(() => {
      console.log('✅ ZarrLoader initialized');
      setZarrLoader(loader);
      setMaxTimeIndex(loader.coordinates?.time?.length || 0);
      return loader.loadTimestep(0);
    })
    .then(data => {
      console.log('✅ Flow data loaded:', data);
      setFlowData(data);
    })
    .catch(err => {
      console.error('❌ Failed to load Zarr:', err);
    });

  return () => {
    // Cleanup
    setZarrLoader(null);
    setFlowData(null);
  };
}, [particlesEnabled]);
```

Add timestep navigation:

```javascript
// Load new timestep when timeIndex changes
useEffect(() => {
  if (!zarrLoader || !particlesEnabled) return;

  console.log(`[ForecastApp] Loading timestep ${timeIndex}...`);
  
  zarrLoader.loadTimestep(timeIndex)
    .then(data => {
      console.log('✅ Timestep loaded:', timeIndex);
      setFlowData(data);
    })
    .catch(err => {
      console.error('❌ Failed to load timestep:', err);
    });
}, [timeIndex, zarrLoader, particlesEnabled]);
```

Update DeckGLOverlay props:

```javascript
<DeckGLOverlay
  mapRef={mapRef}
  map={mapInstance}
  isActive={particlesEnabled}
  onReady={handleParticleReady}
  onParticleConfigChange={handleParticleConfigChange}
  onPerformanceUpdate={handlePerformanceUpdate}
  flowData={flowData}        // ← Add this
  timeIndex={timeIndex}      // ← Add this
/>
```

### Update DeckGLOverlay.jsx

The layer already accepts `flowData` prop, but let's make sure it's used:

```javascript
// In src/components/deckgl/DeckGLOverlay.jsx
// The layers useMemo already uses flowData, just verify:

const layers = useMemo(() => {
  if (!isActive || !isReady) return [];
  
  console.log('[DeckGLOverlay] Creating ParticleFlowLayer with real data');
  
  return [
    new ParticleFlowLayer({
      id: 'particle-flow',
      flowData: flowData || {
        u: new Float32Array(4),
        v: new Float32Array(4),
        width: 2,
        height: 2
      },
      particleCount: Math.min(particleConfig.count, 65536),
      speedFactor: particleConfig.speedFactor,
      opacity: particleConfig.fadeOpacity,
      lineWidth: particleConfig.lineWidth,
      colorScheme: particleConfig.colorScheme,
      particleLifespan: 100,
      bounds: [-161.0, -22.0, -158.5, -20.5],
      updateTriggers: {
        flowData: [timeIndex], // ← Already triggers update
      },
    }),
  ];
}, [isActive, isReady, flowData, timeIndex, particleConfig]);
```

**This is already correct! No changes needed.**

---

## 🧪 Step 5: Test It!

### Start Development Server

```bash
cd /home/kishank/ocean-plugin/plugin/widget5
npm start
```

### Open Browser

1. Navigate to `http://localhost:3000/widget5/`
2. Click **"Display Options"**
3. Toggle **"GPU Particles"** ON
4. **Watch particles flow with ocean currents!** 🌊

### What You Should See

- ✅ 65,536 particles rendering smoothly
- ✅ Particles flowing in gyre patterns
- ✅ Counter-rotating eddies visible
- ✅ Particles respawning at boundaries
- ✅ Velocity-based colors (slow=purple, fast=yellow)
- ✅ 60 FPS on desktop

### Debug Console Output

```
[ForecastApp] Initializing ZarrLoader...
[ZarrLoader] Initializing from /widget5/data/ocean/test.zarr
[ZarrLoader] Metadata loaded: {title: "Synthetic Ocean Currents..."}
[ZarrLoader] Coordinates loaded: {lonRange: [-161, -158.5], latRange: [-22, -20.5], timeSteps: 48}
✅ ZarrLoader initialized
[ZarrLoader] Loading timestep 0...
[ZarrLoader] Cache MISS for timestep 0, loading from Zarr
✅ Flow data loaded: {u: Float32Array(2500), v: Float32Array(2500), ...}
[DeckGLOverlay] Creating ParticleFlowLayer with real data
[ParticleFlowLayer] Flow field dimensions: 50 × 50
[ParticleFlowLayer] Velocity range: [0.0, 1.8] m/s
```

---

## 🎛️ Step 6: Add Timeline Controls (Optional)

Want to scrub through timesteps? Add simple controls:

```javascript
// In ForecastApp.jsx, add timeline controls
<div style={{ position: 'absolute', bottom: '20px', left: '50%', transform: 'translateX(-50%)', background: 'rgba(255,255,255,0.9)', padding: '10px', borderRadius: '8px' }}>
  <button onClick={() => setTimeIndex(Math.max(0, timeIndex - 1))} disabled={timeIndex === 0}>
    ← Prev
  </button>
  <span style={{ margin: '0 10px' }}>
    Timestep: {timeIndex + 1} / {maxTimeIndex}
  </span>
  <button onClick={() => setTimeIndex(Math.min(maxTimeIndex - 1, timeIndex + 1))} disabled={timeIndex >= maxTimeIndex - 1}>
    Next →
  </button>
  <button onClick={() => {
    // Auto-play animation
    const interval = setInterval(() => {
      setTimeIndex(prev => (prev + 1) % maxTimeIndex);
    }, 500); // Change timestep every 500ms
    return () => clearInterval(interval);
  }}>
    ▶ Play
  </button>
</div>
```

---

## 📊 Expected Performance

### With Synthetic Data (50×50 grid)

| Particles | FPS | Frame Time |
|-----------|-----|------------|
| 65,536 | 60 | 16ms |
| 131,072 | 50-60 | 16-20ms |

### With Real Data (HYCOM, 200×200 grid)

| Particles | FPS | Frame Time |
|-----------|-----|------------|
| 65,536 | 55-60 | 16-18ms |
| 131,072 | 45-55 | 18-22ms |

---

## 🎉 Summary

**You're about to see real ocean currents visualized with 65k+ particles!**

**Time investment:**
- Path 1 (Synthetic): 5 minutes
- Path 2 (THREDDS): 10-30 minutes  
- Path 3 (Public data): 15-60 minutes

**Next:**
1. Choose your path (recommend Path 1 for testing)
2. Run the generation/download script
3. Update ForecastApp.jsx (5 lines of code)
4. `npm start` and watch the magic happen! ✨

---

## 🐛 Troubleshooting

### Issue: "Module not found: ZarrLoader"

**Solution:** ZarrLoader is already at `src/utils/ZarrLoader.js`, check import path

### Issue: "Failed to fetch .zattrs"

**Solutions:**
1. Check Zarr path is correct: `/widget5/data/ocean/test.zarr`
2. Verify file exists: `ls -la public/data/ocean/test.zarr`
3. Clear browser cache and reload

### Issue: "Particles not moving"

**Solutions:**
1. Check console for errors
2. Verify flowData is loaded: `console.log(flowData)`
3. Check velocity range: `console.log(Math.max(...flowData.u))`
4. Increase speedFactor in ParticleControls (try 10×)

### Issue: "Low FPS"

**Solutions:**
1. Reduce particle count to 32k
2. Lower grid resolution (use `--resolution 0.1` when generating)
3. Check GPU acceleration is enabled (F12 → Rendering tab)

---

**Ready to proceed?** Let me know which path you want to take!
