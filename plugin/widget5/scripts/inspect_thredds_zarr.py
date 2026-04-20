#!/usr/bin/env python3
"""
Inspect THREDDS Zarr Dataset for Compatibility
Checks if a Zarr store has the right structure for ParticleFlowLayer

Usage:
    python inspect_thredds_zarr.py <zarr_url>

Example:
    python inspect_thredds_zarr.py https://gemthreddshpc.spc.int/thredds/fileServer/POP/.../DATASET.zarr
"""

import sys
import argparse
try:
    import xarray as xr
    import fsspec
    import json
except ImportError as e:
    print(f"Error: Missing required package: {e}")
    print("Install with: pip install xarray zarr fsspec requests aiohttp")
    sys.exit(1)


def inspect_zarr_store(url):
    """
    Inspect a Zarr store and check compatibility with ParticleFlowLayer
    
    Requirements for ParticleFlowLayer:
    - Regular lat/lon grid (not unstructured mesh)
    - Ocean current variables (u, v velocities)
    - Dimensions: (time, lat, lon) or (time, depth, lat, lon)
    """
    print(f"🔍 Inspecting Zarr store: {url}\n")
    
    # Try to open with xarray
    try:
        print("📂 Opening dataset...")
        ds = xr.open_dataset(url, engine='zarr', chunks={})
        print("✅ Successfully opened!\n")
    except Exception as e:
        print(f"❌ Failed to open dataset: {e}")
        print("\nTroubleshooting:")
        print("1. Check URL is correct (should be fileServer, not catalog)")
        print("2. Check CORS access (may need proxy)")
        print("3. Verify it's a valid Zarr store")
        return False
    
    # Print dataset info
    print("=" * 70)
    print("DATASET OVERVIEW")
    print("=" * 70)
    print(ds)
    print()
    
    # Check dimensions
    print("=" * 70)
    print("DIMENSIONS")
    print("=" * 70)
    for dim, size in ds.dims.items():
        print(f"  {dim}: {size}")
    print()
    
    # Check coordinates
    print("=" * 70)
    print("COORDINATES")
    print("=" * 70)
    for coord in ds.coords:
        coord_data = ds[coord]
        print(f"  {coord}:")
        print(f"    Dims: {coord_data.dims}")
        print(f"    Shape: {coord_data.shape}")
        print(f"    Type: {coord_data.dtype}")
        if coord_data.size < 10:
            print(f"    Values: {coord_data.values}")
        else:
            print(f"    Range: [{coord_data.min().values:.4f}, {coord_data.max().values:.4f}]")
    print()
    
    # Check variables
    print("=" * 70)
    print("DATA VARIABLES")
    print("=" * 70)
    for var in ds.data_vars:
        var_data = ds[var]
        print(f"  {var}:")
        print(f"    Dims: {var_data.dims}")
        print(f"    Shape: {var_data.shape}")
        print(f"    Type: {var_data.dtype}")
        if hasattr(var_data, 'long_name'):
            print(f"    Description: {var_data.long_name}")
        if hasattr(var_data, 'units'):
            print(f"    Units: {var_data.units}")
    print()
    
    # Compatibility checks
    print("=" * 70)
    print("COMPATIBILITY CHECKS")
    print("=" * 70)
    
    checks = {}
    
    # 1. Check for time dimension
    time_dims = ['time', 't', 'ocean_time', 'Time']
    has_time = any(dim in ds.dims for dim in time_dims)
    time_dim = next((dim for dim in time_dims if dim in ds.dims), None)
    checks['Has time dimension'] = ('✅' if has_time else '❌', time_dim if has_time else 'Not found')
    
    # 2. Check for lat/lon dimensions
    lat_dims = ['lat', 'latitude', 'y', 'lat_rho', 'Latitude']
    lon_dims = ['lon', 'longitude', 'x', 'lon_rho', 'Longitude']
    
    lat_dim = next((dim for dim in lat_dims if dim in ds.dims or dim in ds.coords), None)
    lon_dim = next((dim for dim in lon_dims if dim in ds.dims or dim in ds.coords), None)
    
    has_lat = lat_dim is not None
    has_lon = lon_dim is not None
    
    checks['Has latitude'] = ('✅' if has_lat else '❌', lat_dim if has_lat else 'Not found')
    checks['Has longitude'] = ('✅' if has_lon else '❌', lon_dim if has_lon else 'Not found')
    
    # 3. Check if lat/lon are 1D (regular grid)
    is_regular_grid = False
    if has_lat and has_lon:
        lat_ndim = ds[lat_dim].ndim if lat_dim in ds.coords else None
        lon_ndim = ds[lon_dim].ndim if lon_dim in ds.coords else None
        is_regular_grid = lat_ndim == 1 and lon_ndim == 1
        checks['Regular grid (1D lat/lon)'] = ('✅' if is_regular_grid else '❌', 
                                                f'lat: {lat_ndim}D, lon: {lon_ndim}D' if lat_ndim and lon_ndim else 'Check coords')
    else:
        checks['Regular grid (1D lat/lon)'] = ('❌', 'Missing lat/lon')
    
    # 4. Check for unstructured mesh indicators
    mesh_vars = ['mesh', 'mesh_topology', 'mesh_face_node', 'node', 'face', 'edge']
    has_mesh = any(var in ds.variables for var in mesh_vars)
    checks['Unstructured mesh (UGRID)'] = ('❌' if has_mesh else '✅', 
                                            'Found' if has_mesh else 'Not detected')
    
    # 5. Check for ocean current variables
    current_vars = ['u', 'v', 'u_velocity', 'v_velocity', 'eastward_sea_water_velocity', 
                    'northward_sea_water_velocity', 'sea_water_x_velocity', 'sea_water_y_velocity']
    u_vars = [v for v in current_vars if v in ds.variables and ('u' in v.lower() or 'east' in v.lower())]
    v_vars = [v for v in current_vars if v in ds.variables and ('v' in v.lower() or 'north' in v.lower())]
    
    has_u = len(u_vars) > 0
    has_v = len(v_vars) > 0
    
    checks['Has U velocity'] = ('✅' if has_u else '❌', u_vars[0] if has_u else 'Not found')
    checks['Has V velocity'] = ('✅' if has_v else '❌', v_vars[0] if has_v else 'Not found')
    
    # 6. Check variable dimensions
    compatible_dims = False
    if has_u and has_v and has_time and has_lat and has_lon:
        u_var = ds[u_vars[0]]
        v_var = ds[v_vars[0]]
        
        # Expected: (time, lat, lon) or (time, depth, lat, lon)
        expected_dims = [time_dim, lat_dim, lon_dim]
        u_compatible = all(dim in u_var.dims for dim in expected_dims)
        v_compatible = all(dim in v_var.dims for dim in expected_dims)
        
        compatible_dims = u_compatible and v_compatible
        checks['Compatible dimensions'] = ('✅' if compatible_dims else '⚠️', 
                                           f'u: {u_var.dims}, v: {v_var.dims}')
    else:
        checks['Compatible dimensions'] = ('❌', 'Missing required variables')
    
    # Print checks
    for check, (status, detail) in checks.items():
        print(f"  {status} {check}: {detail}")
    
    print()
    
    # Final verdict
    print("=" * 70)
    print("VERDICT")
    print("=" * 70)
    
    all_passed = all(status == '✅' for status, _ in checks.values())
    
    if all_passed:
        print("🎉 COMPATIBLE! This dataset can be used with ParticleFlowLayer")
        print()
        print("Next steps:")
        print(f"1. Use URL in ZarrLoader: {url}")
        print(f"2. Variables: u={u_vars[0]}, v={v_vars[0]}")
        print(f"3. Dimensions: time={time_dim}, lat={lat_dim}, lon={lon_dim}")
        return True
    elif is_regular_grid and (has_u or has_v):
        print("⚠️  PARTIALLY COMPATIBLE - May work with modifications")
        print()
        print("Issues found:")
        for check, (status, detail) in checks.items():
            if status == '❌' or status == '⚠️':
                print(f"  - {check}: {detail}")
        return False
    else:
        print("❌ NOT COMPATIBLE - This dataset cannot be used as-is")
        print()
        print("Reasons:")
        critical_checks = ['Regular grid (1D lat/lon)', 'Has U velocity', 'Has V velocity']
        for check in critical_checks:
            if check in checks:
                status, detail = checks[check]
                if status == '❌':
                    print(f"  - {check}: {detail}")
        
        print()
        print("Suggestions:")
        if has_mesh:
            print("  - This is an unstructured mesh (UGRID)")
            print("  - Look for datasets on regular lat/lon grids")
        if not (has_u and has_v):
            print("  - This dataset doesn't have ocean current velocities")
            print("  - Look for datasets with 'u', 'v', 'current', or 'velocity' variables")
        return False


def main():
    parser = argparse.ArgumentParser(
        description='Inspect THREDDS Zarr dataset for compatibility with ParticleFlowLayer',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
    # Inspect a dataset
    python inspect_thredds_zarr.py https://server/thredds/fileServer/path/to/dataset.zarr
    
    # Note: Use fileServer URL, not catalog URL
    # Replace: /catalog/.../ → /fileServer/.../
    # Remove: /catalog.html
        """
    )
    
    parser.add_argument('url', help='Zarr store URL (THREDDS fileServer)')
    
    args = parser.parse_args()
    
    # Validate URL
    if '/catalog/' in args.url:
        print("⚠️  Warning: URL contains '/catalog/' - did you mean '/fileServer/'?")
        suggested = args.url.replace('/catalog/', '/fileServer/').replace('/catalog.html', '')
        print(f"   Suggested: {suggested}")
        print()
    
    inspect_zarr_store(args.url)


if __name__ == '__main__':
    main()
