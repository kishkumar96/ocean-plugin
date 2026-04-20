#!/usr/bin/env python3
"""
Test CORS access to THREDDS Zarr stores from browser
Checks if a Zarr store can be accessed from web applications

Usage:
    python test_thredds_cors.py <zarr_url>
"""

import sys
import argparse

try:
    import requests
except ImportError:
    print("Install with: pip install requests")
    sys.exit(1)


def test_cors_access(base_url):
    """
    Test CORS configuration for THREDDS Zarr store
    
    Simulates browser preflight (OPTIONS) and actual (GET) requests
    """
    print(f"🔍 Testing CORS access to: {base_url}\n")
    print("=" * 70)
    
    # Test 1: Check if .zattrs exists (metadata file)
    metadata_url = f"{base_url}/.zattrs"
    
    print("TEST 1: Fetch metadata (.zattrs)")
    print(f"URL: {metadata_url}")
    
    try:
        response = requests.get(metadata_url, timeout=10)
        
        print(f"Status: {response.status_code}")
        print(f"Content-Type: {response.headers.get('Content-Type', 'N/A')}")
        
        # Check CORS headers
        cors_origin = response.headers.get('Access-Control-Allow-Origin')
        cors_methods = response.headers.get('Access-Control-Allow-Methods')
        cors_headers = response.headers.get('Access-Control-Allow-Headers')
        
        print("\nCORS Headers:")
        if cors_origin:
            print(f"  ✅ Access-Control-Allow-Origin: {cors_origin}")
        else:
            print(f"  ❌ Access-Control-Allow-Origin: NOT SET")
        
        if cors_methods:
            print(f"  ✅ Access-Control-Allow-Methods: {cors_methods}")
        
        if cors_headers:
            print(f"  ✅ Access-Control-Allow-Headers: {cors_headers}")
        
        if response.status_code == 200:
            print("\n✅ Metadata accessible!")
            try:
                import json
                data = response.json()
                print(f"Content preview: {str(data)[:200]}...")
            except:
                print(f"Content preview: {response.text[:200]}...")
        else:
            print(f"\n❌ Failed: HTTP {response.status_code}")
            
    except requests.exceptions.RequestException as e:
        print(f"❌ Connection failed: {e}")
    
    print("\n" + "=" * 70)
    
    # Test 2: OPTIONS request (CORS preflight)
    print("\nTEST 2: CORS Preflight (OPTIONS request)")
    print(f"URL: {metadata_url}")
    
    headers = {
        'Origin': 'http://localhost:3000',
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'content-type',
    }
    
    try:
        response = requests.options(metadata_url, headers=headers, timeout=10)
        
        print(f"Status: {response.status_code}")
        
        cors_origin = response.headers.get('Access-Control-Allow-Origin')
        cors_methods = response.headers.get('Access-Control-Allow-Methods')
        
        print("\nPreflight Response:")
        if cors_origin:
            print(f"  ✅ Access-Control-Allow-Origin: {cors_origin}")
        else:
            print(f"  ❌ Access-Control-Allow-Origin: NOT SET")
        
        if cors_methods and 'GET' in cors_methods:
            print(f"  ✅ GET method allowed")
        else:
            print(f"  ❌ GET method not explicitly allowed")
            
    except requests.exceptions.RequestException as e:
        print(f"⚠️  OPTIONS request failed: {e}")
        print("   (Some servers don't support OPTIONS, but GET might still work)")
    
    print("\n" + "=" * 70)
    
    # Test 3: Try fetching actual data chunk
    print("\nTEST 3: Fetch array metadata (.zarray)")
    
    # Common variable names in ocean datasets
    test_vars = ['u', 'v', 'uo', 'vo', 'u10', 'v10', 'time', 'lat', 'lon']
    
    found_var = None
    for var in test_vars:
        test_url = f"{base_url}/{var}/.zarray"
        try:
            response = requests.get(test_url, timeout=5)
            if response.status_code == 200:
                found_var = var
                print(f"Found variable: {var}")
                print(f"URL: {test_url}")
                print(f"Status: {response.status_code}")
                
                try:
                    import json
                    data = response.json()
                    print(f"Shape: {data.get('shape', 'N/A')}")
                    print(f"Chunks: {data.get('chunks', 'N/A')}")
                    print(f"Dtype: {data.get('dtype', 'N/A')}")
                except:
                    pass
                break
        except:
            continue
    
    if not found_var:
        print("⚠️  Could not find common variable names")
        print(f"   Try browsing catalog to see available variables")
    
    print("\n" + "=" * 70)
    print("\nVERDICT")
    print("=" * 70)
    
    # Make recommendation
    if cors_origin and cors_origin in ['*', 'http://localhost:3000']:
        print("✅ DIRECT ACCESS WORKS!")
        print("\nYour web app can directly access this Zarr store.")
        print("Use this URL in ZarrLoader:")
        print(f"  zarrStoreUrl: '{base_url}'")
    elif response.status_code == 200 and not cors_origin:
        print("⚠️  DATA ACCESSIBLE BUT CORS NOT CONFIGURED")
        print("\nThe server returns data, but CORS headers are missing.")
        print("This will cause browser errors when accessed from web apps.")
        print("\nSOLUTIONS:")
        print("1. Ask server admin to enable CORS (add Access-Control-Allow-Origin: *)")
        print("2. Use a proxy server (see below)")
    else:
        print("❌ ACCESS BLOCKED")
        print("\nCannot access Zarr store from web browsers.")
        print("\nSOLUTIONS:")
        print("1. Ask server admin to enable CORS")
        print("2. Use a proxy server")
        print("3. Download and serve locally")


def main():
    parser = argparse.ArgumentParser(
        description='Test CORS access to THREDDS Zarr stores',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
    # Test a Zarr store
    python test_thredds_cors.py https://server/thredds/fileServer/path/to/data.zarr
    
    # For SWAN_UGRID example:
    python test_thredds_cors.py https://gemthreddshpc.spc.int/thredds/fileServer/POPdata/model/country/spc/forecast/hourly/COK/SWAN_UGRID.zarr
        """
    )
    
    parser.add_argument('url', help='Zarr store base URL (fileServer, not catalog)')
    
    args = parser.parse_args()
    
    # Validate URL
    if '/catalog/' in args.url:
        print("⚠️  Warning: URL contains '/catalog/' - converting to fileServer URL...")
        args.url = args.url.replace('/catalog/', '/fileServer/').replace('/catalog.html', '')
        print(f"Using: {args.url}\n")
    
    test_cors_access(args.url)
    
    print("\n" + "=" * 70)
    print("NEXT STEPS")
    print("=" * 70)
    print()
    print("If CORS is enabled:")
    print("  → Update ZarrLoader configuration with this URL")
    print("  → Start your app and test particle visualization")
    print()
    print("If CORS is NOT enabled:")
    print("  → Set up a proxy (see proxy setup guide)")
    print("  → Or download and convert to local Zarr")
    print()


if __name__ == '__main__':
    main()
