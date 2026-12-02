function buildUrl(baseUrl, path, params = {}) {
  const normalizedBase = (baseUrl || '').replace(/\/$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${normalizedBase}${normalizedPath}`, window.location.origin);

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });

  return url.toString();
}

async function requestJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    const error = new Error(`Request failed (${response.status})`);
    error.status = response.status;
    error.url = url;
    throw error;
  }

  return response.json();
}

function getCachedPromise(cache, key, loader) {
  if (cache.has(key)) {
    return cache.get(key);
  }

  const promise = Promise.resolve()
    .then(loader)
    .catch((error) => {
      cache.delete(key);
      throw error;
    });

  cache.set(key, promise);
  return promise;
}

function preloadImage(url) {
  return getCachedPromise(SfincsRasterService.imageCache, url, () => new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = (error) => reject(error);
    image.src = url;
  }));
}

// Pixels with alpha=1 are cells inside the model domain but below the vmin threshold.
// The backend renders them at near-zero opacity instead of hiding them (alpha=0).
// This function promotes those pixels to full opacity so they appear on the map.
function boostBelowThresholdPixels(sourceImage, fillColor) {
  const hex = String(fillColor || '').replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(hex) || typeof document === 'undefined') {
    return Promise.resolve(sourceImage);
  }

  const fr = parseInt(hex.slice(0, 2), 16);
  const fg = parseInt(hex.slice(2, 4), 16);
  const fb = parseInt(hex.slice(4, 6), 16);

  return new Promise((resolve) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = sourceImage.naturalWidth;
      canvas.height = sourceImage.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(sourceImage, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      let changed = false;

      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 1) {
          data[i] = fr;
          data[i + 1] = fg;
          data[i + 2] = fb;
          data[i + 3] = 255;
          changed = true;
        }
      }

      if (!changed) {
        resolve(sourceImage);
        return;
      }

      ctx.putImageData(imageData, 0, 0);
      const dataUrl = canvas.toDataURL('image/png');
      const processed = new Image();
      processed.onload = () => resolve(processed);
      processed.onerror = () => resolve(sourceImage);
      processed.src = dataUrl;
    } catch (_) {
      resolve(sourceImage);
    }
  });
}

function normalizeTimesteps(payload) {
  const rawTimesteps = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.timesteps)
      ? payload.timesteps
      : [];

  return rawTimesteps
    .map((value) => new Date(value))
    .filter((value) => !Number.isNaN(value.getTime()));
}

function normalizePointValue(payload) {
  if (payload == null) {
    return 'No Data';
  }

  if (typeof payload === 'number') {
    return payload.toFixed(2);
  }

  if (typeof payload === 'string') {
    return payload;
  }

  const numericValue = payload.value ?? payload.depth ?? payload.data?.value;
  if (typeof numericValue === 'number' && Number.isFinite(numericValue)) {
    return numericValue.toFixed(2);
  }

  if (typeof numericValue === 'string' && numericValue.trim()) {
    return numericValue;
  }

  if (typeof payload.featureInfo === 'string' && payload.featureInfo.trim()) {
    return payload.featureInfo;
  }

  return 'No Data';
}

function normalizeThresholdColor(color) {
  const normalized = String(color ?? '').trim().replace(/^#/, '');
  return /^[0-9a-fA-F]{6}$/.test(normalized) ? normalized.toLowerCase() : null;
}

function serializeThresholdConfig(categories, options = {}) {
  const { resampleColors = false } = options;
  if (!Array.isArray(categories) || categories.length < 2) {
    return {};
  }

  const thresholds = [];
  const colors = [];

  categories.forEach((category) => {
    const thresholdM = Number(category?.thresholdM);
    const color = normalizeThresholdColor(category?.color);
    if (!Number.isFinite(thresholdM) || !color) {
      return;
    }
    thresholds.push(thresholdM);
    colors.push(color);
  });

  if (thresholds.length < 2 || thresholds.length !== colors.length) {
    return {};
  }

  return {
    render_mode: 'thresholds',
    thresholds: thresholds.join(','),
    colors: colors.join(','),
    ...(resampleColors ? { resample_colors: true } : {}),
  };
}

export default class SfincsRasterService {
  static metadataCache = new Map();

  static timestepsCache = new Map();

  static imageCache = new Map();

  constructor(baseUrl) {
    this.baseUrl = (baseUrl || '').replace(/\/$/, '');
  }

  async loadMetadata() {
    const url = buildUrl(this.baseUrl, '/metadata');
    return getCachedPromise(SfincsRasterService.metadataCache, url, () => requestJson(url));
  }

  async loadTimesteps() {
    const url = buildUrl(this.baseUrl, '/timesteps');
    const payload = await getCachedPromise(SfincsRasterService.timestepsCache, url, () => requestJson(url));
    return normalizeTimesteps(payload);
  }

  getFrameUrl({
    timeIndex,
    vmin,
    vmax,
    thresholdCategories = null,
    resampleColors = false,
  }) {
    return buildUrl(this.baseUrl, '/raster-png', {
      time_index: timeIndex,
      vmin,
      vmax,
      ...serializeThresholdConfig(thresholdCategories, { resampleColors }),
    });
  }

  async preloadFrame({
    timeIndex,
    vmin,
    vmax,
    thresholdCategories = null,
    resampleColors = false,
  }) {
    const url = this.getFrameUrl({ timeIndex, vmin, vmax, thresholdCategories, resampleColors });
    const rawImage = await preloadImage(url);
    const belowThresholdColor = Array.isArray(thresholdCategories) && thresholdCategories.length > 0
      ? thresholdCategories[0]?.color
      : null;
    const image = belowThresholdColor
      ? await boostBelowThresholdPixels(rawImage, belowThresholdColor)
      : rawImage;
    return { url, image };
  }

  async warmupFrames({
    startIndex = 0,
    count = 1,
    frameCount = count,
    vmin,
    vmax,
    thresholdCategories = null,
    resampleColors = false,
  }) {
    const totalFrames = Math.max(Number(frameCount) || 0, 0);
    const preloadCount = Math.max(Number(count) || 0, 0);

    if (totalFrames <= 0 || preloadCount <= 0) {
      return [];
    }

    const jobs = [];
    const seenUrls = new Set();

    for (let offset = 0; offset < Math.min(preloadCount, totalFrames); offset += 1) {
      const index = (startIndex + offset) % totalFrames;
      const url = this.getFrameUrl({
        timeIndex: index,
        vmin,
        vmax,
        thresholdCategories,
        resampleColors,
      });

      if (seenUrls.has(url)) {
        continue;
      }

      seenUrls.add(url);
      jobs.push(preloadImage(url));
    }

    return Promise.all(jobs);
  }

  async getTimeseries({ lat, lng }) {
    return requestJson(buildUrl(this.baseUrl, '/depth-timeseries', { lat, lon: lng }));
  }

  async getPointValue({ lat, lng, timeIndex }) {
    try {
      const payload = await requestJson(buildUrl(this.baseUrl, '/point-value', {
        lat,
        lon: lng,
        time_index: timeIndex
      }));

      return {
        value: normalizePointValue(payload),
        raw: payload,
        available: true
      };
    } catch (error) {
      if (error?.status === 404) {
        return {
          value: 'Point sampling unavailable',
          raw: null,
          available: false,
          reason: 'missing-endpoint'
        };
      }

      throw error;
    }
  }
}
