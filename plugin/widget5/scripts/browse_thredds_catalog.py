#!/usr/bin/env python3
"""
Browse THREDDS Catalog and Find Ocean Current Datasets
Searches for datasets with ocean currents on regular grids

Usage:
    python browse_thredds_catalog.py <catalog_url>

Example:
    python browse_thredds_catalog.py https://gemthreddshpc.spc.int/thredds/catalog/POP/catalog.html
"""

import sys
import argparse
import re
from urllib.parse import urljoin, urlparse

try:
    import requests
    from bs4 import BeautifulSoup
except ImportError as e:
    print(f"Error: Missing required package: {e}")
    print("Install with: pip install requests beautifulsoup4")
    sys.exit(1)


def parse_catalog_page(url, max_depth=3, current_depth=0):
    """
    Recursively parse THREDDS catalog and find datasets
    
    Args:
        url: Catalog URL
        max_depth: Maximum recursion depth
        current_depth: Current depth (internal)
    
    Returns:
        List of dataset URLs and folder URLs
    """
    if current_depth >= max_depth:
        return [], []
    
    indent = "  " * current_depth
    print(f"{indent}📂 Browsing: {url}")
    
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
    except Exception as e:
        print(f"{indent}❌ Failed to fetch: {e}")
        return [], []
    
    soup = BeautifulSoup(response.text, 'html.parser')
    
    datasets = []
    folders = []
    
    # Find table rows
    table = soup.find('table')
    if not table:
        return [], []
    
    rows = table.find_all('tr')
    
    for row in rows[1:]:  # Skip header
        cols = row.find_all('td')
        if len(cols) < 1:
            continue
        
        # Get link
        link = cols[0].find('a')
        if not link:
            continue
        
        href = link.get('href')
        text = link.get_text(strip=True)
        
        if not href:
            continue
        
        # Resolve relative URLs
        full_url = urljoin(url, href)
        
        # Check if it's a folder (contains "catalog.html" or ends with "/")
        is_folder = 'catalog.html' in href or href.endswith('/')
        
        if is_folder:
            folders.append({
                'name': text,
                'url': full_url,
                'depth': current_depth
            })
        else:
            # It's a dataset or file
            datasets.append({
                'name': text,
                'url': full_url,
                'catalog_url': url,
                'depth': current_depth
            })
    
    return datasets, folders


def find_ocean_datasets(base_url, max_depth=3, keywords=None):
    """
    Search THREDDS catalog for ocean current datasets
    
    Args:
        base_url: Base catalog URL
        max_depth: Maximum folder depth to search
        keywords: List of keywords to filter datasets
    
    Returns:
        List of candidate datasets
    """
    if keywords is None:
        keywords = ['ocean', 'current', 'roms', 'hycom', 'nemo', 'velocity', 
                   'circulation', 'ocean3d', 'surface', 'sea_water']
    
    print(f"🔍 Searching for ocean datasets...")
    print(f"   Keywords: {', '.join(keywords)}")
    print(f"   Max depth: {max_depth}")
    print()
    
    to_explore = [(base_url, 0)]
    all_datasets = []
    all_folders = []
    
    explored = set()
    
    while to_explore:
        url, depth = to_explore.pop(0)
        
        if url in explored or depth > max_depth:
            continue
        
        explored.add(url)
        
        datasets, folders = parse_catalog_page(url, max_depth, depth)
        
        all_datasets.extend(datasets)
        all_folders.extend(folders)
        
        # Add subfolders to explore
        for folder in folders:
            if folder['url'] not in explored:
                to_explore.append((folder['url'], depth + 1))
    
    print()
    print("=" * 70)
    print(f"FOUND {len(all_folders)} FOLDERS and {len(all_datasets)} DATASETS")
    print("=" * 70)
    print()
    
    # Filter datasets by keywords
    candidates = []
    
    for dataset in all_datasets:
        name_lower = dataset['name'].lower()
        
        # Check if dataset name contains keywords
        matches = [kw for kw in keywords if kw.lower() in name_lower]
        
        # Check if it's a Zarr store
        is_zarr = '.zarr' in name_lower or 'zarr' in name_lower
        
        # Prioritize Zarr stores with ocean keywords
        if is_zarr and matches:
            score = len(matches) * 2  # Zarr gets double points
            candidates.append({
                **dataset,
                'matches': matches,
                'score': score,
                'is_zarr': True
            })
        elif is_zarr:
            candidates.append({
                **dataset,
                'matches': ['zarr'],
                'score': 1,
                'is_zarr': True
            })
        elif matches:
            candidates.append({
                **dataset,
                'matches': matches,
                'score': len(matches),
                'is_zarr': False
            })
    
    # Sort by score (highest first)
    candidates.sort(key=lambda x: x['score'], reverse=True)
    
    return candidates, all_folders


def convert_catalog_to_fileserver(catalog_url):
    """Convert catalog URL to fileServer URL"""
    # Replace /catalog/ with /fileServer/
    # Remove /catalog.html
    fileserver_url = catalog_url.replace('/catalog/', '/fileServer/')
    fileserver_url = fileserver_url.replace('/catalog.html', '')
    return fileserver_url


def main():
    parser = argparse.ArgumentParser(
        description='Browse THREDDS catalog and find ocean current datasets',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
    # Search main catalog
    python browse_thredds_catalog.py https://gemthreddshpc.spc.int/thredds/catalog/POP/catalog.html
    
    # Search with custom depth
    python browse_thredds_catalog.py https://server/thredds/catalog.html --depth 2
    
    # Search with custom keywords
    python browse_thredds_catalog.py https://server/catalog.html --keywords roms hycom ocean3d
        """
    )
    
    parser.add_argument('url', help='THREDDS catalog URL')
    parser.add_argument('--depth', type=int, default=3,
                       help='Maximum folder depth to search (default: 3)')
    parser.add_argument('--keywords', nargs='+',
                       help='Keywords to filter datasets (default: ocean, current, roms, etc.)')
    
    args = parser.parse_args()
    
    # Search catalog
    candidates, folders = find_ocean_datasets(args.url, args.depth, args.keywords)
    
    # Display results
    if candidates:
        print("=" * 70)
        print("CANDIDATE DATASETS (Sorted by Relevance)")
        print("=" * 70)
        print()
        
        for i, dataset in enumerate(candidates[:20], 1):  # Show top 20
            print(f"{i}. {dataset['name']}")
            print(f"   Score: {dataset['score']} | Matches: {', '.join(dataset['matches'])}")
            print(f"   {'✅ Zarr Store' if dataset['is_zarr'] else '📄 Other Format'}")
            print(f"   Catalog: {dataset['catalog_url']}")
            
            if dataset['is_zarr']:
                # Suggest fileServer URL
                fileserver_url = convert_catalog_to_fileserver(dataset['catalog_url'])
                dataset_name = dataset['name'].replace('Folder', '').strip()
                full_url = f"{fileserver_url}/{dataset_name}"
                print(f"   🔗 Data URL: {full_url}")
                print(f"   💡 Test with: python inspect_thredds_zarr.py {full_url}")
            
            print()
        
        if len(candidates) > 20:
            print(f"... and {len(candidates) - 20} more datasets")
            print()
    else:
        print("❌ No matching datasets found")
        print()
        print("Suggestions:")
        print("  1. Try broader keywords (--keywords ocean current)")
        print("  2. Increase search depth (--depth 5)")
        print("  3. Browse folders manually:")
        
        if folders:
            print()
            print("Available folders:")
            for folder in folders[:10]:
                print(f"  - {folder['name']}: {folder['url']}")
    
    print()
    print("=" * 70)
    print("NEXT STEPS")
    print("=" * 70)
    print()
    print("1. Identify a Zarr dataset from the list above")
    print("2. Inspect it with: python inspect_thredds_zarr.py <DATA_URL>")
    print("3. If compatible, use the Data URL in your ZarrLoader configuration")
    print()


if __name__ == '__main__':
    main()
