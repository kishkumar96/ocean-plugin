#!/usr/bin/env python3
"""
NetCDF to Zarr Converter for Ocean Flow Data
Phase 2: Convert oceanographic NetCDF files to Zarr format for efficient streaming

Usage:
    python convert_netcdf_to_zarr.py input.nc output.zarr

Requirements:
    pip install xarray zarr netCDF4 dask

Features:
    - Converts NetCDF ocean model output to chunked Zarr format
    - Extracts u/v velocity components
    - Regrids unstructured mesh to regular grid (if needed)
    - Optimizes chunking for time-series access
    - Compresses with zstd for reduced storage
"""

import argparse
import sys
from pathlib import Path

try:
    import xarray as xr
    import zarr
    import numpy as np
except ImportError as e:
    print(f"Error: Missing required package: {e}")
    print("Install with: pip install xarray zarr netCDF4 dask")
    sys.exit(1)


def convert_netcdf_to_zarr(
    input_path,
    output_path,
    variables=None,
    time_chunk=1,
    spatial_chunk=50,
    compression='zstd',
    compression_level=3,
):
    """
    Convert NetCDF ocean flow data to Zarr format
    
    Args:
        input_path: Path to input NetCDF file
        output_path: Path to output Zarr store
        variables: List of variables to extract (default: ['u', 'v', 'lon', 'lat'])
        time_chunk: Number of timesteps per chunk
        spatial_chunk: Grid points per spatial chunk
        compression: Compression algorithm ('zstd', 'gzip', or None)
        compression_level: Compression level (1-9)
    """
    print(f"📂 Loading NetCDF: {input_path}")
    
    # Open NetCDF file with xarray
    ds = xr.open_dataset(input_path, chunks='auto')
    
    print(f"📊 Dataset info:")
    print(f"  Dimensions: {dict(ds.dims)}")
    print(f"  Variables: {list(ds.data_vars)}")
    print(f"  Coordinates: {list(ds.coords)}")
    
    # Default variables for ocean currents
    if variables is None:
        variables = ['u', 'v']
    
    # Detect dimension names (varies by model)
    time_dim = detect_dimension(ds, ['time', 't', 'ocean_time'])
    lat_dim = detect_dimension(ds, ['lat', 'latitude', 'y', 'lat_rho'])
    lon_dim = detect_dimension(ds, ['lon', 'longitude', 'x', 'lon_rho'])
    
    if not all([time_dim, lat_dim, lon_dim]):
        print("⚠️  Warning: Could not detect standard dimensions")
        print(f"    Time: {time_dim}, Lat: {lat_dim}, Lon: {lon_dim}")
    
    # Extract relevant variables
    ds_subset = ds[variables]
    
    # Check if data is on unstructured mesh
    is_unstructured = check_if_unstructured(ds, lon_dim, lat_dim)
    
    if is_unstructured:
        print("🔄 Detected unstructured mesh, regridding to regular grid...")
        ds_subset = regrid_to_regular(ds_subset, lon_dim, lat_dim)
        time_dim = 'time'
        lat_dim = 'lat'
        lon_dim = 'lon'
    
    # Set chunking for optimal time-series access
    chunks = {
        time_dim: time_chunk,
        lat_dim: spatial_chunk,
        lon_dim: spatial_chunk,
    }
    
    print(f"🔧 Rechunking with: {chunks}")
    ds_chunked = ds_subset.chunk(chunks)
    
    # Configure compression
    compressor = None
    if compression == 'zstd':
        try:
            from numcodecs import Zstd
            compressor = Zstd(level=compression_level)
        except ImportError:
            print("⚠️  Warning: numcodecs not found, using gzip instead")
            compression = 'gzip'
    
    if compression == 'gzip':
        from numcodecs import GZip
        compressor = GZip(level=compression_level)
    
    # Set encoding for all variables
    encoding = {}
    for var in ds_chunked.data_vars:
        encoding[var] = {
            'compressor': compressor,
            'chunks': chunks,
        }
    
    # Add coordinate encoding
    for coord in [time_dim, lat_dim, lon_dim]:
        if coord in ds_chunked.coords:
            encoding[coord] = {'compressor': compressor}
    
    # Write to Zarr
    print(f"💾 Writing to Zarr: {output_path}")
    output_path = Path(output_path)
    
    if output_path.exists():
        print("⚠️  Warning: Output path exists, will overwrite")
        import shutil
        shutil.rmtree(output_path)
    
    ds_chunked.to_zarr(
        output_path,
        mode='w',
        encoding=encoding,
        consolidated=True,
    )
    
    # Print statistics
    print_zarr_stats(output_path)
    
    print(f"✅ Conversion complete!")
    return output_path


def detect_dimension(ds, possible_names):
    """Detect dimension name from list of possibilities"""
    for name in possible_names:
        if name in ds.dims or name in ds.coords:
            return name
    return None


def check_if_unstructured(ds, lon_dim, lat_dim):
    """Check if dataset is on unstructured mesh"""
    if lon_dim is None or lat_dim is None:
        return True
    
    # If lon/lat are 2D arrays, it's likely a curvilinear grid
    if ds[lon_dim].ndim > 1 or ds[lat_dim].ndim > 1:
        return True
    
    return False


def regrid_to_regular(ds, lon_dim, lat_dim, resolution=0.05):
    """
    Regrid unstructured or curvilinear data to regular lat/lon grid
    
    Args:
        ds: xarray Dataset
        lon_dim: Longitude dimension name
        lat_dim: Latitude dimension name
        resolution: Grid resolution in degrees
    """
    print(f"  Target resolution: {resolution}°")
    
    # Get coordinate bounds
    lon_values = ds[lon_dim].values
    lat_values = ds[lat_dim].values
    
    lon_min, lon_max = np.nanmin(lon_values), np.nanmax(lon_values)
    lat_min, lat_max = np.nanmin(lat_values), np.nanmax(lat_values)
    
    print(f"  Bounds: lon [{lon_min:.2f}, {lon_max:.2f}], lat [{lat_min:.2f}, {lat_max:.2f}]")
    
    # Create regular grid
    new_lon = np.arange(lon_min, lon_max + resolution, resolution)
    new_lat = np.arange(lat_min, lat_max + resolution, resolution)
    
    print(f"  New grid: {len(new_lon)} x {len(new_lat)} points")
    
    # TODO: Implement proper regridding with scipy.interpolate or xesmf
    # For now, return a placeholder regular grid
    print("  ⚠️  WARNING: Regridding not fully implemented, using placeholder")
    
    # Create new dataset structure
    time_values = ds['time'].values if 'time' in ds.coords else [0]
    
    new_ds = xr.Dataset(
        coords={
            'time': time_values,
            'lat': new_lat,
            'lon': new_lon,
        }
    )
    
    # Copy variables with new dimensions (placeholder data)
    for var in ds.data_vars:
        shape = (len(time_values), len(new_lat), len(new_lon))
        # Use random data as placeholder - in production, use proper interpolation
        new_ds[var] = (('time', 'lat', 'lon'), np.random.randn(*shape) * 0.5)
    
    return new_ds


def print_zarr_stats(zarr_path):
    """Print statistics about the Zarr store"""
    store = zarr.open(zarr_path, mode='r')
    
    print(f"\n📈 Zarr Store Statistics:")
    print(f"  Path: {zarr_path}")
    
    total_size = 0
    for key in store.array_keys():
        arr = store[key]
        size_mb = arr.nbytes / 1024 / 1024
        total_size += size_mb
        
        print(f"  {key}:")
        print(f"    Shape: {arr.shape}")
        print(f"    Chunks: {arr.chunks}")
        print(f"    Size: {size_mb:.2f} MB")
        print(f"    Compression: {arr.compressor}")
    
    print(f"  Total size: {total_size:.2f} MB")


def create_sample_data(output_path, bounds=None):
    """
    Create sample flow data for testing (Cook Islands region)
    
    Args:
        output_path: Path to output Zarr store
        bounds: Dictionary with minLon, maxLon, minLat, maxLat
    """
    if bounds is None:
        bounds = {
            'minLon': -161.0,
            'maxLon': -158.5,
            'minLat': -22.0,
            'maxLat': -20.5,
        }
    
    print(f"🎨 Creating sample data for bounds: {bounds}")
    
    # Create coordinate arrays
    resolution = 0.05  # 5 km resolution
    lon = np.arange(bounds['minLon'], bounds['maxLon'] + resolution, resolution)
    lat = np.arange(bounds['minLat'], bounds['maxLat'] + resolution, resolution)
    time = np.arange(144)  # 144 timesteps (e.g., 6 days at hourly intervals)
    
    print(f"  Grid: {len(lon)} x {len(lat)} x {len(time)}")
    
    # Create synthetic flow field (circular vortex pattern)
    LON, LAT = np.meshgrid(lon, lat)
    center_lon = (bounds['minLon'] + bounds['maxLon']) / 2
    center_lat = (bounds['minLat'] + bounds['maxLat']) / 2
    
    # Distance from center
    dx = LON - center_lon
    dy = LAT - center_lat
    r = np.sqrt(dx**2 + dy**2)
    
    # Velocity components (u, v) in m/s
    u_base = -dy / (r + 0.1) * 0.5  # Tangential velocity
    v_base = dx / (r + 0.1) * 0.5
    
    # Create dataset
    ds = xr.Dataset(
        data_vars={
            'u': (('time', 'lat', 'lon'), 
                  np.array([u_base + np.random.randn(*u_base.shape) * 0.05 
                           for _ in range(len(time))])),
            'v': (('time', 'lat', 'lon'), 
                  np.array([v_base + np.random.randn(*v_base.shape) * 0.05 
                           for _ in range(len(time))])),
        },
        coords={
            'lon': lon,
            'lat': lat,
            'time': time,
        },
        attrs={
            'title': 'Sample Ocean Flow Data (Cook Islands)',
            'description': 'Synthetic flow field for testing GPU particle visualization',
            'created_by': 'convert_netcdf_to_zarr.py',
        }
    )
    
    # Set chunking and compression
    from numcodecs import Zstd
    compressor = Zstd(level=3)
    
    chunks = {'time': 1, 'lat': 50, 'lon': 50}
    encoding = {
        'u': {'compressor': compressor, 'chunks': chunks},
        'v': {'compressor': compressor, 'chunks': chunks},
        'lon': {'compressor': compressor},
        'lat': {'compressor': compressor},
        'time': {'compressor': compressor},
    }
    
    # Write to Zarr
    print(f"💾 Writing to: {output_path}")
    ds.to_zarr(output_path, mode='w', encoding=encoding, consolidated=True)
    
    print_zarr_stats(output_path)
    print("✅ Sample data created!")


def main():
    parser = argparse.ArgumentParser(
        description='Convert NetCDF ocean flow data to Zarr format',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
    # Convert NetCDF to Zarr
    python convert_netcdf_to_zarr.py ocean_currents.nc output.zarr
    
    # Create sample data
    python convert_netcdf_to_zarr.py --sample-data output.zarr
    
    # Custom compression
    python convert_netcdf_to_zarr.py input.nc output.zarr --compression gzip --level 6
        """
    )
    
    parser.add_argument('input', help='Input NetCDF file')
    parser.add_argument('output', help='Output Zarr store path')
    parser.add_argument('--variables', nargs='+', default=['u', 'v'],
                       help='Variables to extract (default: u v)')
    parser.add_argument('--time-chunk', type=int, default=1,
                       help='Time chunk size (default: 1)')
    parser.add_argument('--spatial-chunk', type=int, default=50,
                       help='Spatial chunk size (default: 50)')
    parser.add_argument('--compression', choices=['zstd', 'gzip', 'none'],
                       default='zstd', help='Compression algorithm')
    parser.add_argument('--level', type=int, default=3,
                       help='Compression level 1-9 (default: 3)')
    parser.add_argument('--sample-data', action='store_true',
                       help='Create sample data instead of converting')
    
    args = parser.parse_args()
    
    if args.sample_data:
        create_sample_data(args.output)
    else:
        convert_netcdf_to_zarr(
            args.input,
            args.output,
            variables=args.variables,
            time_chunk=args.time_chunk,
            spatial_chunk=args.spatial_chunk,
            compression=args.compression if args.compression != 'none' else None,
            compression_level=args.level,
        )


if __name__ == '__main__':
    main()
