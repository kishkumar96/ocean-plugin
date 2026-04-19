import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * Synchronize deck.gl viewport with Leaflet map instance
 * Handles viewport state, zoom level conversion, and bidirectional sync
 * 
 * @param {L.Map} leafletMap - Leaflet map instance
 * @returns {Object} ViewState and handlers for deck.gl
 */
export const useDeckGLSync = (leafletMap) => {
  const [viewState, setViewState] = useState({
    longitude: -159.77,
    latitude: -21.25,
    zoom: 8,
    pitch: 0,
    bearing: 0,
  });

  const isSyncingRef = useRef(false);

  /**
   * Convert Leaflet zoom to deck.gl zoom
   * Leaflet uses tile coordinates, deck.gl uses Web Mercator
   */
  const leafletZoomToDeckGL = useCallback((leafletZoom) => {
    // deck.gl zoom is offset by -1 from Leaflet zoom
    return leafletZoom - 1;
  }, []);

  /**
   * Convert deck.gl zoom to Leaflet zoom
   */
  const deckGLZoomToLeaflet = useCallback((deckZoom) => {
    return deckZoom + 1;
  }, []);

  /**
   * Sync deck.gl viewport from Leaflet map state
   */
  const syncFromLeaflet = useCallback(() => {
    if (!leafletMap || isSyncingRef.current) return;

    const center = leafletMap.getCenter();
    const zoom = leafletMap.getZoom();

    isSyncingRef.current = true;
    setViewState((prev) => ({
      ...prev,
      longitude: center.lng,
      latitude: center.lat,
      zoom: leafletZoomToDeckGL(zoom),
    }));
    isSyncingRef.current = false;
  }, [leafletMap, leafletZoomToDeckGL]);

  /**
   * Handle deck.gl viewport changes (when deck.gl is controlling the view)
   * Note: For Phase 1, we keep controller={false} in DeckGL component,
   * so this is mainly for future extensibility
   */
  const onViewStateChange = useCallback(({ viewState: newViewState }) => {
    if (isSyncingRef.current) return;

    isSyncingRef.current = true;
    
    // Update deck.gl state
    setViewState(newViewState);
    
    // Sync back to Leaflet if needed
    if (leafletMap) {
      leafletMap.setView(
        [newViewState.latitude, newViewState.longitude],
        deckGLZoomToLeaflet(newViewState.zoom),
        { animate: false }
      );
    }
    
    isSyncingRef.current = false;
  }, [leafletMap, deckGLZoomToLeaflet]);

  /**
   * Set up Leaflet event listeners for viewport sync
   */
  useEffect(() => {
    if (!leafletMap) return;

    // Initial sync
    syncFromLeaflet();

    // Listen to Leaflet viewport changes
    const handleMoveEnd = () => syncFromLeaflet();
    const handleZoomEnd = () => syncFromLeaflet();

    leafletMap.on('moveend', handleMoveEnd);
    leafletMap.on('zoomend', handleZoomEnd);

    return () => {
      leafletMap.off('moveend', handleMoveEnd);
      leafletMap.off('zoomend', handleZoomEnd);
    };
  }, [leafletMap, syncFromLeaflet]);

  return {
    viewState,
    onViewStateChange,
    setViewState,
  };
};

export default useDeckGLSync;
