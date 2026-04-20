#!/usr/bin/env python3
"""
Download ocean current data from THREDDS/OPeNDAP and convert to Zarr.

Supports:
- OPeNDAP protocol (THREDDS Data Server)
- HTTP download (direct NetCDF files)
- Automatic chunking and compression
- Variable subsetting
- Time range selection
- Spatial bounds cropping

Usage:
    # Basic: Download full dataset
    python thredds_to_zarr.py \
        https://thredds.server.com/dodsC/ocean/latest \
        output.zarr

    # Advanced: Subset by time and space
    python thredds_to_zarr.py \
        https://thredds.server.com/dodsC/ocean/latest \
        output.zarr \
        --variables u,v \
        --time-start "2024-01-01" \
        --time-end "2024-01-07" \
        --bounds -161 -22 -158.5 -20.5
"""

import argparse
import sys
from datetime import datetime
from pathlib import Path

try:
    import xarray as xr
    import zarr
    import numpy as np
except ImportError:
    print("❌ Required packages not found. Install with:")
    print("   pip install xarray zarr netCDF4 dask numpy")
    sys.exit(1)


def download_thredds_to_zarr(
    opendap_url,
    output_zarr,
    variables=None,
    time_start=None,
    time_end=None,
    bounds=None,
    compression='gzip',
    compression_level=5,
    chunk_time=1,
    chunk_lat=50,
    chunk_lon=50,
):
    """
    Download data from THREDDS/OPeNDAP and save as Zarr.
    
    Args:
        opendap_url: THREDDS OPeNDAP URL (dodsC endpoint)
        output_zarr: Output Zarr store path
        variables: List of variable names to extract (e.g., ['u', 'v'])
        time_start: Start time (datetime or ISO string)
        time_end: End time (datetime or ISO string)
        bounds: (min_lon, min_lat, max_lon, max_lat) for spatial subsetting
        compression: 'gzip', 'zstd', or 'none'
        compression_level: Compression level (1-9 for gzip, 1-22 for zstd)
        chunk_time: Chunk size for time dimension
        chunk_lat: Chunk size for latitude dimension
        chunk_lon: Chunk size for longitude dimension
    
    Returns:
        xarray.Dataset
    """
    print(f"📡 Connecting to THREDDS server...")
    print(f"   URL: {opendap_url}")
    
    try:
        # Open remote dataset via OPeNDAP
        ds = xr.open_dataset(opendap_url, engine='netcdf4')
        print(f"✅ Connected successfully")
        print(f"   Variables: {list(ds.data_vars)}")
        print(f"   Dimensions: {dict(ds.dims)}")
        
    except Exception as e:
        print(f"❌ Failed to connect: {e}")
        print("\nTroubleshooting:")
        print("  1. Check URL is correct (should end with /dodsC/...)")
        print("  2. Verify server is accessible (try in browser)")
        print("  3. Check authentication if required")
        sys.exit(1)
    
    # Subset variables
    if variables:
        print(f"\n📋 Selecting variables: {variables}")
        available = [v for v in variables if v in ds.data_vars]
        missing = [v for v in variables if v not in ds.data_vars]
        
        if missing:
            print(f"⚠️  Variables not found: {missing}")
            print(f"   Available: {list(ds.data_vars)}")
        
        if not available:
            print(f"❌ No valid variables found")
            sys.exit(1)
        
        ds = ds[available]
    
    # Subset time range
    if time_start or time_end:
        print(f"\n📅 Subsetting time range...")
        
        if 'time' not in ds.dims:
            print(f"⚠️  No time dimension found, skipping time subset")
        else:
            time_slice = {}
            if time_start:
                time_slice['time'] = slice(time_start, time_end)
            
            ds = ds.sel(**time_slice)
            print(f"   Selected {len(ds.time)} timesteps")
            print(f"   Range: {ds.time.values[0]} to {ds.time.values[-1]}")
    
    # Subset spatial bounds
    if bounds:
        print(f"\n🗺️  Subsetting spatial bounds...")
        min_lon, min_lat, max_lon, max_lat = bounds
        
        # Detect coordinate names (lon/longitude, lat/latitude)
        lon_name = None
        lat_name = None
        
        for name in ['lon', 'longitude', 'x']:
            if name in ds.dims or name in ds.coords:
                lon_name = name
                break
        
        for name in ['lat', 'latitude', 'y']:
            if name in ds.dims or name in ds.coords:
                lat_name = name
                break
        
        if lon_name and lat_name:
            ds = ds.sel({
                lon_name: slice(min_lon, max_lon),
                lat_name: slice(min_lat, max_lat),
            })
            print(f"   Subset to: lon={min_lon}:{max_lon}, lat={min_lat}:{max_lat}")
            print(f"   Grid size: {len(ds[lon_name])} × {len(ds[lat_name])}")
        else:
            print(f"⚠️  Could not find lon/lat coordinates, skipping spatial subset")
    
    # Load data into memory (required for OPeNDAP → Zarr conversion)
    print(f"\n⬇️  Downloading data from THREDDS server...")
    print(f"   (This may take a while depending on dataset size)")
    
    ds = ds.load()  # Triggers actual download
    
    print(f"✅ Download complete")
    
    # Calculate data size
    total_size = sum(
        ds[var].nbytes for var in ds.data_vars
    )
    print(f"   Data size: {total_size / 1024**2:.1f} MB")
    
    # Prepare compression
    encoding = {}
    if compression != 'none':
        print(f"\n🗜️  Configuring {compression} compression (level {compression_level})...")
        
        compressor = {
            'gzip': zarr.Blosc(cname='zlib', clevel=compression_level),
            'zstd': zarr.Blosc(cname='zstd', clevel=compression_level),
        }.get(compression)
        
        for var in ds.data_vars:
            chunks = []
            for dim in ds[var].dims:
                if dim == 'time':
                    chunks.append(chunk_time)
                elif dim in ['lat', 'latitude', 'y']:
                    chunks.append(chunk_lat)
                elif dim in ['lon', 'longitude', 'x']:
                    chunks.append(chunk_lon)
                else:
                    chunks.append(ds.dims[dim])
            
            encoding[var] = {
                'compressor': compressor,
                'chunks': tuple(chunks),
            }
        
        print(f"   Chunk sizes: time={chunk_time}, lat={chunk_lat}, lon={chunk_lon}")
    
    # Save to Zarr
    print(f"\n💾 Saving to Zarr: {output_zarr}")
    
    ds.to_zarr(
        output_zarr,
        mode='w',
        consolidated=True,
        encoding=encoding
    )
    
    print(f"✅ Saved successfully")
    
    # Verify output
    z = zarr.open(output_zarr, 'r')
    print(f"\n📊 Output Zarr store:")
    print(z.tree())
    
    # Calculate compressed size
    output_path = Path(output_zarr)
    zarr_size = sum(f.stat().st_size for f in output_path.rglob('*') if f.is_file())
    compression_ratio = total_size / zarr_size if zarr_size > 0 else 1
    
    print(f"\n📈 Statistics:")
    print(f"   Original size: {total_size / 1024**2:.1f} MB")
    print(f"   Compressed size: {zarr_size / 1024**2:.1f} MB")
    print(f"   Compression ratio: {compression_ratio:.1f}x")
    
    return ds


def main():
    parser = argparse.ArgumentParser(
        description='Download ocean data from THREDDS and convert to Zarr',
        formatter_class=argparse.ArgumentDefaultsHelpFormatter
    )
    
    parser.add_argument(
        'opendap_url',
        help='THREDDS OPeNDAP URL (e.g., https://server/thredds/dodsC/dataset)'
    )
    
    parser.add_argument(
        'output',
        help='Output Zarr store path'
    )
    
    parser.add_argument(
        '--variables',
        help='Comma-separated variable names to extract (e.g., u,v)'
    )
    
    parser.add_argument(
        '--time-start',
        help='Start time (ISO format: 2024-01-01 or 2024-01-01T00:00:00)'
    )
    
    parser.add_argument(
        '--time-end',
        help='End time (ISO format)'
    )
    
    parser.add_argument(
        '--bounds',
        type=float,
        nargs=4,
        metavar=('MIN_LON', 'MIN_LAT', 'MAX_LON', 'MAX_LAT'),
        help='Spatial bounds for subsetting'
    )
    
    parser.add_argument(
        '--compression',
        choices=['none', 'gzip', 'zstd'],
        default='gzip',
        help='Compression algorithm'
    )
    
    parser.add_argument(
        '--compression-level',
        type=int,
        default=5,
        help='Compression level (1-9 for gzip, 1-22 for zstd)'
    )
    
    parser.add_argument(
        '--chunk-time',
        type=int,
        default=1,
        help='Chunk size for time dimension'
    )
    
    parser.add_argument(
        '--chunk-lat',
        type=int,
        default=50,
        help='Chunk size for latitude dimension'
    )
    
    parser.add_argument(
        '--chunk-lon',
        type=int,
        default=50,
        help='Chunk size for longitude dimension'
    )
    
    args = parser.parse_args()
    
    # Parse variables
    variables = None
    if args.variables:
        variables = [v.strip() for v in args.variables.split(',')]
    
    # Convert to Zarr
    try:
        download_thredds_to_zarr(
            opendap_url=args.opendap_url,
            output_zarr=args.output,
            variables=variables,
            time_start=args.time_start,
            time_end=args.time_end,
            bounds=args.bounds,
            compression=args.compression,
            compression_level=args.compression_level,
            chunk_time=args.chunk_time,
            chunk_lat=args.chunk_lat,
            chunk_lon=args.chunk_lon,
        )
        
        print(f"\n🎉 Success!")
        print(f"\nNext steps:")
        print(f"  1. Test locally:")
        print(f"     python -c \"import zarr; print(zarr.open('{args.output}', 'r').tree())\"")
        print(f"  2. Copy to React app:")
        print(f"     cp -r {args.output} public/data/ocean/")
        print(f"  3. Load in ZarrLoader:")
        print(f"     zarrStoreUrl: '/widget5/data/ocean/{Path(args.output).name}'")
        
        return 0
        
    except KeyboardInterrupt:
        print(f"\n\n⏸️  Download interrupted by user")
        return 1
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        return 1


if __name__ == '__main__':
    sys.exit(main())
