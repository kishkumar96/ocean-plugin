#!/usr/bin/env python3
"""
Generate synthetic ocean current data for testing GPU particle visualization.

Creates realistic ocean currents with:
- Gyre circulation patterns
- Seasonal variations
- Tidal components
- Realistic velocity magnitudes (0-2 m/s)
- Cook Islands region bounds

Usage:
    python generate_test_ocean_data.py output.nc
    python generate_test_ocean_data.py output.zarr --format zarr
"""

import argparse
import numpy as np
import xarray as xr
from datetime import datetime, timedelta


def generate_gyre_circulation(lon, lat, center_lon, center_lat, strength=0.5, radius=2.0):
    """
    Generate a circular gyre pattern (like an ocean eddy).
    
    Args:
        lon, lat: 2D meshgrids of coordinates
        center_lon, center_lat: Center of the gyre
        strength: Maximum velocity (m/s)
        radius: Radius of the gyre (degrees)
    
    Returns:
        u, v: Velocity components
    """
    # Distance from center
    dx = lon - center_lon
    dy = lat - center_lat
    r = np.sqrt(dx**2 + dy**2)
    
    # Tangential velocity (circular flow)
    theta = np.arctan2(dy, dx)
    velocity = strength * np.exp(-r**2 / (2 * radius**2))
    
    # Decompose into u, v components (perpendicular to radius)
    u = -velocity * np.sin(theta)
    v = velocity * np.cos(theta)
    
    return u, v


def generate_large_scale_flow(lon, lat, direction=45, strength=0.3):
    """
    Generate large-scale background flow (like trade winds).
    
    Args:
        lon, lat: 2D meshgrids
        direction: Flow direction in degrees (0=east, 90=north)
        strength: Flow speed (m/s)
    
    Returns:
        u, v: Velocity components
    """
    angle_rad = np.deg2rad(direction)
    u = strength * np.cos(angle_rad) * np.ones_like(lon)
    v = strength * np.sin(angle_rad) * np.ones_like(lat)
    
    return u, v


def add_tidal_component(u, v, time_hours, amplitude=0.1, period=12.42):
    """
    Add tidal oscillation (M2 tide).
    
    Args:
        u, v: Base velocity fields
        time_hours: Time in hours since start
        amplitude: Tidal velocity amplitude (m/s)
        period: Tidal period in hours (12.42 for M2)
    
    Returns:
        u, v: Velocity with tidal component
    """
    phase = 2 * np.pi * time_hours / period
    tidal_factor = amplitude * np.sin(phase)
    
    return u + tidal_factor, v + tidal_factor


def generate_ocean_currents(bounds, resolution, timesteps, hours_per_step=3):
    """
    Generate realistic synthetic ocean current data.
    
    Args:
        bounds: (min_lon, min_lat, max_lon, max_lat)
        resolution: Grid resolution in degrees
        timesteps: Number of time steps
        hours_per_step: Hours between timesteps
    
    Returns:
        xarray.Dataset with u, v, lon, lat, time
    """
    min_lon, min_lat, max_lon, max_lat = bounds
    
    # Create coordinate arrays
    lon_1d = np.arange(min_lon, max_lon, resolution)
    lat_1d = np.arange(min_lat, max_lat, resolution)
    lon, lat = np.meshgrid(lon_1d, lat_1d)
    
    # Time array
    start_time = datetime(2024, 1, 1, 0, 0, 0)
    times = [start_time + timedelta(hours=i * hours_per_step) for i in range(timesteps)]
    
    # Initialize arrays
    u_data = np.zeros((timesteps, len(lat_1d), len(lon_1d)), dtype=np.float32)
    v_data = np.zeros((timesteps, len(lat_1d), len(lon_1d)), dtype=np.float32)
    
    print(f"Generating {timesteps} timesteps of ocean currents...")
    print(f"Grid: {len(lon_1d)} × {len(lat_1d)} = {len(lon_1d) * len(lat_1d)} points")
    
    for t in range(timesteps):
        time_hours = t * hours_per_step
        
        # Large-scale background flow (trade winds)
        u_base, v_base = generate_large_scale_flow(lon, lat, direction=60, strength=0.3)
        
        # Add 2 counter-rotating gyres (ocean eddies)
        center_lon = (min_lon + max_lon) / 2
        center_lat = (min_lat + max_lat) / 2
        
        # Cyclonic gyre (counter-clockwise)
        u_gyre1, v_gyre1 = generate_gyre_circulation(
            lon, lat,
            center_lon - 0.8,
            center_lat + 0.5,
            strength=0.6,
            radius=0.8
        )
        
        # Anticyclonic gyre (clockwise)
        u_gyre2, v_gyre2 = generate_gyre_circulation(
            lon, lat,
            center_lon + 0.8,
            center_lat - 0.5,
            strength=-0.5,  # Negative = clockwise
            radius=0.7
        )
        
        # Combine flows
        u_total = u_base + u_gyre1 + u_gyre2
        v_total = v_base + v_gyre1 + v_gyre2
        
        # Add tidal component
        u_total, v_total = add_tidal_component(u_total, v_total, time_hours)
        
        # Add small-scale noise (turbulence)
        noise_u = 0.05 * np.random.randn(*u_total.shape)
        noise_v = 0.05 * np.random.randn(*v_total.shape)
        u_total += noise_u
        v_total += noise_v
        
        # Store
        u_data[t, :, :] = u_total
        v_data[t, :, :] = v_total
        
        if (t + 1) % 10 == 0:
            print(f"  Generated timestep {t + 1}/{timesteps}")
    
    # Create xarray Dataset
    ds = xr.Dataset(
        {
            'u': (['time', 'lat', 'lon'], u_data),
            'v': (['time', 'lat', 'lon'], v_data),
        },
        coords={
            'lon': lon_1d,
            'lat': lat_1d,
            'time': times,
        },
        attrs={
            'title': 'Synthetic Ocean Currents for GPU Particle Testing',
            'source': 'Generated by generate_test_ocean_data.py',
            'institution': 'Ocean Plugin Development',
            'description': 'Realistic synthetic ocean currents with gyres, background flow, and tidal components',
            'conventions': 'CF-1.8',
            'created': datetime.now().isoformat(),
        }
    )
    
    # Add variable metadata
    ds['u'].attrs = {
        'long_name': 'Eastward Current Velocity',
        'standard_name': 'eastward_sea_water_velocity',
        'units': 'm s-1',
        'valid_min': -2.0,
        'valid_max': 2.0,
    }
    
    ds['v'].attrs = {
        'long_name': 'Northward Current Velocity',
        'standard_name': 'northward_sea_water_velocity',
        'units': 'm s-1',
        'valid_min': -2.0,
        'valid_max': 2.0,
    }
    
    ds['lon'].attrs = {
        'long_name': 'Longitude',
        'standard_name': 'longitude',
        'units': 'degrees_east',
    }
    
    ds['lat'].attrs = {
        'long_name': 'Latitude',
        'standard_name': 'latitude',
        'units': 'degrees_north',
    }
    
    ds['time'].attrs = {
        'long_name': 'Time',
        'standard_name': 'time',
    }
    
    # Compute statistics
    u_mean = float(np.mean(u_data))
    v_mean = float(np.mean(v_data))
    speed = np.sqrt(u_data**2 + v_data**2)
    speed_mean = float(np.mean(speed))
    speed_max = float(np.max(speed))
    
    print(f"\n✅ Dataset generated successfully!")
    print(f"   Shape: {u_data.shape} (time, lat, lon)")
    print(f"   U velocity: mean={u_mean:.3f} m/s")
    print(f"   V velocity: mean={v_mean:.3f} m/s")
    print(f"   Speed: mean={speed_mean:.3f} m/s, max={speed_max:.3f} m/s")
    print(f"   Time range: {times[0]} to {times[-1]}")
    
    return ds


def main():
    parser = argparse.ArgumentParser(
        description='Generate synthetic ocean current data for testing',
        formatter_class=argparse.ArgumentDefaultsHelpFormatter
    )
    
    parser.add_argument(
        'output',
        help='Output file path (.nc for NetCDF, .zarr for Zarr)'
    )
    
    parser.add_argument(
        '--format',
        choices=['netcdf', 'zarr'],
        default=None,
        help='Output format (auto-detected from extension if not specified)'
    )
    
    parser.add_argument(
        '--bounds',
        type=float,
        nargs=4,
        default=[-161.0, -22.0, -158.5, -20.5],
        metavar=('MIN_LON', 'MIN_LAT', 'MAX_LON', 'MAX_LAT'),
        help='Geographic bounds (Cook Islands default)'
    )
    
    parser.add_argument(
        '--resolution',
        type=float,
        default=0.05,
        help='Grid resolution in degrees (~5km at equator)'
    )
    
    parser.add_argument(
        '--timesteps',
        type=int,
        default=48,
        help='Number of timesteps (48 = 6 days at 3-hour intervals)'
    )
    
    parser.add_argument(
        '--hours-per-step',
        type=int,
        default=3,
        help='Hours between timesteps'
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
    
    args = parser.parse_args()
    
    # Auto-detect format
    if args.format is None:
        if args.output.endswith('.zarr'):
            args.format = 'zarr'
        elif args.output.endswith('.nc'):
            args.format = 'netcdf'
        else:
            print("❌ Cannot detect format from extension. Use --format")
            return 1
    
    # Generate data
    ds = generate_ocean_currents(
        bounds=args.bounds,
        resolution=args.resolution,
        timesteps=args.timesteps,
        hours_per_step=args.hours_per_step
    )
    
    # Save to file
    print(f"\nSaving to {args.output}...")
    
    if args.format == 'zarr':
        # Zarr format
        encoding = {}
        if args.compression != 'none':
            compressor = {
                'gzip': {'id': 'gzip', 'level': args.compression_level},
                'zstd': {'id': 'zstd', 'level': args.compression_level},
            }[args.compression]
            
            for var in ['u', 'v']:
                encoding[var] = {
                    'compressor': compressor,
                    'chunks': (1, -1, -1),  # Chunk by timestep
                }
        
        ds.to_zarr(
            args.output,
            mode='w',
            consolidated=True,
            encoding=encoding
        )
        
    else:
        # NetCDF format
        encoding = {}
        if args.compression == 'gzip':
            for var in ['u', 'v']:
                encoding[var] = {
                    'zlib': True,
                    'complevel': args.compression_level,
                    'chunksizes': (1, ds.dims['lat'], ds.dims['lon']),
                }
        
        ds.to_netcdf(
            args.output,
            encoding=encoding,
            format='NETCDF4'
        )
    
    print(f"✅ Saved to {args.output}")
    print(f"\nNext steps:")
    print(f"  1. View with: ncdump -h {args.output}")
    print(f"  2. Convert to Zarr: python convert_netcdf_to_zarr.py {args.output} output.zarr")
    print(f"  3. Test in browser: Copy to public/data/ocean/ and load with ZarrLoader")
    
    return 0


if __name__ == '__main__':
    import sys
    sys.exit(main())
