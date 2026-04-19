# 🌊 Branch 1: widget5-deckgl-leaflet - Phase 1 Complete

## Overview

This branch adds **GPU-accelerated ocean visualization** to the existing Leaflet-based forecast viewer using deck.gl. Phase 1 establishes the foundational infrastructure with zero breaking changes to existing features.

## ✅ What's Implemented (Phase 1)

### Core Infrastructure

#### 1. **Configuration System**
- **File**: `src/config/visualizationConfig.js`
- Centralized settings for particle systems, performance, and visual effects
- Device detection (mobile vs desktop)
- WebGL2 capability detection
- Adaptive LOD (Level of Detail) configuration
- Multiple color schemes (viridis, magma, plasma, turbo)

#### 2. **Viewport Synchronization**
- **File**: `src/hooks/useDeckGLSync.js`
- Bidirectional sync between Leaflet and deck.gl viewports
- Automatic zoom level conversion (Leaflet uses tile coordinates, deck.gl uses Web Mercator)
- Event-driven updates on map pan/zoom

#### 3. **Particle System Hook**
- **File**: `src/hooks/useParticleSystem.js`
- Manages particle lifecycle and configuration
- Adaptive particle count based on device capabilities
- Extensible for Phase 2 GPU compute integration
- Animation frame management

#### 4. **DeckGL Overlay Component**
- **File**: `src/components/deckgl/DeckGLOverlay.jsx`
- Renders deck.gl layers above Leaflet map
- Phase 1: ScatterplotLayer proof-of-concept with 1000 sample particles
- Properly configured pointer events (pass-through to Leaflet)
- WebGL blend modes for smooth rendering

#### 5. **UI Controls**
- **Files**: 
  - `src/components/controls/VisualizationModeToggle.jsx`
  - `src/components/controls/VisualizationModeToggle.css`
- Beautiful animated toggle switch (WMS Only ↔ GPU Particles)
- Responsive design with dark mode support
- "EXPERIMENTAL" badge with pulse animation

### Integration Points

#### Modified Files:
1. **`src/components/ForecastApp.jsx`**
   - Added imports for DeckGL components
   - Added `isParticlesEnabled` state
   - Integrated VisualizationModeToggle in Display Options panel
   - Rendered DeckGLOverlay in map section (conditionally)

2. **`package.json`**
   - Added deck.gl dependencies (deck.gl@9.0.0, @deck.gl/react, @deck.gl/layers, @deck.gl/core, @deck.gl/geo-layers)
   - Added @loaders.gl/core for future Zarr data loading

## 📁 New File Structure

```
src/
├── components/
│   ├── deckgl/
│   │   └── DeckGLOverlay.jsx           ✅ Phase 1 complete
│   └── controls/
│       ├── VisualizationModeToggle.jsx ✅ Phase 1 complete
│       └── VisualizationModeToggle.css ✅ Phase 1 complete
├── hooks/
│   ├── useDeckGLSync.js                ✅ Phase 1 complete
│   └── useParticleSystem.js            ✅ Phase 1 complete (basic)
└── config/
    └── visualizationConfig.js          ✅ Phase 1 complete
```

## 🎯 How to Use

### Running the Application

```bash
cd /home/kishank/ocean-plugin/plugin/widget5

# Development mode
npm start

# Production build
npm run build
```

### Enabling GPU Particles

1. Start the application
2. Open the **Display Options** panel (gear icon)
3. Toggle the **GPU Particles** switch
4. You'll see 1000 sample particles overlaid on the map (Phase 1 demo)

### Feature Flag

The particle system can be globally disabled by editing `src/config/visualizationConfig.js`:

```javascript
export const VISUALIZATION_CONFIG = {
  features: {
    enableParticles: false,  // Set to false to hide the toggle
    // ...
  },
};
```

## 🔧 Technical Details

### Viewport Synchronization

The `useDeckGLSync` hook ensures perfect alignment between Leaflet and deck.gl:

```javascript
// Leaflet zoom 8 = deck.gl zoom 7 (offset by 1)
const deckZoom = leafletZoom - 1;
```

### Render Pipeline

```
User Interaction → Leaflet Map
                     ↓
            useDeckGLSync (sync viewport)
                     ↓
            DeckGLOverlay (render layers)
                     ↓
            GPU (ScatterplotLayer)
                     ↓
            Screen (composited with Leaflet)
```

### Performance Characteristics (Phase 1)

- **Particles**: 1,000 (demo) → 65,536 (Phase 2 target)
- **FPS**: 60 on desktop, 30 on mobile
- **GPU Blend**: `SRC_ALPHA, ONE_MINUS_SRC_ALPHA`
- **Pointer Events**: Pass-through (Leaflet handles all interaction)

## 🚀 Phase 2 Roadmap

### GPU Particle System (Weeks 3-4)

**What's Next:**
1. **Custom ParticleFlowLayer** (replace ScatterplotLayer)
   - GPU compute shaders for particle advection
   - Runge-Kutta 4th order integration
   - Ping-pong texture rendering
   - Particle spawn/kill logic

2. **WebGL Shaders**
   ```
   src/components/deckgl/shaders/
   ├── particle-update.vert.glsl   // Transform particles
   ├── particle-update.frag.glsl   // Compute new positions
   ├── particle-render.vert.glsl   // Render particles
   └── particle-render.frag.glsl   // Apply colors/trails
   ```

3. **Data Pipeline**
   - Zarr data streaming (`src/utils/data/ZarrLoader.js`)
   - NetCDF → Zarr conversion script
   - GPU texture generation from flow fields
   - Smart caching (20 timesteps, 3 prefetch)

4. **Visual Effects**
   - Bloom and motion blur
   - Depth fade
   - Dynamic color ramps based on velocity magnitude
   - Trail fade for smooth motion

### Performance Optimization (Weeks 5-6)

**Planned Features:**
1. **Adaptive LOD** (`src/services/PerformanceOptimizer.js`)
   - Monitor FPS
   - Dynamically adjust particle count
   - Maintain 30 FPS minimum

2. **GPU Capability Detection**
   - WebGL2 detection
   - Feature fallback (ScatterplotLayer if no compute support)
   - Mobile optimization

3. **Performance Dashboard**
   - FPS counter
   - Particle count badge
   - Memory usage
   - Render time

## 📊 Success Metrics

### Phase 1 Achievements ✅
- ✅ **Zero breaking changes** to existing WMS functionality
- ✅ **Proof of concept** with 1000 sample particles
- ✅ **Clean architecture** with composable hooks
- ✅ **Beautiful UI** with animated toggle
- ✅ **Production build** passes successfully

### Phase 2 Targets 🎯
- 🎯 **60 FPS** with 65k particles on desktop
- 🎯 **30 FPS** with 16k particles on mobile
- 🎯 **Smooth interpolation** between timesteps
- 🎯 **< 5 MB** additional bundle size

## 🔬 Development Guide

### Adding a New Visualization Layer

1. Create layer in `src/components/deckgl/`:
   ```javascript
   import { Layer } from '@deck.gl/core';
   
   export class MyCustomLayer extends Layer {
     static layerName = 'MyCustomLayer';
     // ... implementation
   }
   ```

2. Add to DeckGLOverlay.jsx layers array:
   ```javascript
   const layers = [
     new MyCustomLayer({ /* props */ })
   ];
   ```

### Debugging

Enable deck.gl debug mode in `DeckGLOverlay.jsx`:

```javascript
<DeckGL
  _animate={true}
  debug={true}  // Add this
  // ...
/>
```

### Testing

```bash
# Run tests
npm test

# Watch mode
npm test -- --watch
```

## 🐛 Known Issues / Limitations (Phase 1)

1. **Sample Particles Only**: Phase 1 uses random particles for demo. Real flow field integration comes in Phase 2.
2. **No Temporal Interpolation**: Particles don't respond to timestep changes yet.
3. **Limited Particle Count**: Capped at 1000 for Phase 1 demo.
4. **No Custom Shaders**: Using built-in ScatterplotLayer instead of custom GPU compute.

## 📝 Migration Path (For Future Branches)

### To Branch 2 (MapLibre 3D)
When you're ready to explore full 3D:

```bash
git checkout main
git checkout -b widget5-maplibre-3d

# Remove Leaflet
npm uninstall leaflet react-leaflet

# Add MapLibre
npm install maplibre-gl@^4.0.0 @deck.gl/mapbox@^9.0.0

# Migrate map initialization from Leaflet to MapLibre
# (See comprehensive plan in original spec)
```

### From Phase 1 to Phase 2
Stay on this branch and continue:

```bash
# Already on widget5-deckgl-leaflet
# Start implementing GPU particle system
# Follow roadmap above
```

## 🎓 Learning Resources

- [deck.gl Documentation](https://deck.gl/)
- [Leaflet API Reference](https://leafletjs.com/reference.html)
- [WebGL Fundamentals](https://webglfundamentals.org/)
- [Particle System Tutorial](https://github.com/Pessimistress/wind-layer)

## 🤝 Contributing

### Code Style
- Use functional components with hooks
- Follow existing naming conventions
- Document complex logic with comments
- Add JSDoc annotations for public APIs

### Commit Messages
```
feat(deckgl): add particle system hook
fix(sync): correct zoom level conversion
perf(particles): reduce GPU texture uploads
docs(readme): update phase 2 roadmap
```

## 📞 Support

Issues? Questions? Check:
1. Browser console for WebGL errors
2. React DevTools for component state
3. deck.gl debug mode for layer issues

---

**Built with ❤️ for world-class ocean visualization**

Phase 1 Complete: Foundation Ready ✅  
Phase 2 In Progress: GPU Particle System 🚀  
Phase 3 Planned: Zarr Data Streaming 📊
