# Cloud Storage Options for Zarr Data (Azure Alternatives)

## 🌍 All Cloud Storage Options

**The architecture is the same across ALL providers:**

```
Zarr Store → Object Storage → CDN → Browser
```

Choose based on: **cost, geographic coverage, existing infrastructure**

---

## 📊 Provider Comparison

### Cost Comparison (1000 users/day, 100 timesteps, 2MB each, 20GB storage)

| Provider | Storage | Requests | Bandwidth | CDN | Total/Month | Free Tier |
|----------|---------|----------|-----------|-----|-------------|-----------|
| **Cloudflare R2** | $0.30 | $0.04 | **$0** ⭐ | Free | **$0.34** | 10GB free |
| **Backblaze B2** | $0.10 | $0.04 | $2.00 | Free | **$2.14** | 10GB free |
| **AWS S3 + CloudFront** | $0.46 | $0.04 | $17.00 | Included | **$17.50** | 5GB/1yr |
| **Google Cloud Storage** | $0.40 | $0.04 | $12.00 | $8.50 | **$20.94** | 5GB |
| **Azure Blob + CDN** | $0.36 | $0.04 | $15.00 | $8.00 | **$23.40** | 5GB |
| **DigitalOcean Spaces** | $5.00 | Included | **$0** ⭐ | Included | **$5.00** | Trial |
| **GitHub Pages** | **$0** | **$0** | **$0** | **Free** ⭐ | **$0** | 100GB/month |
| **Netlify** | **$0** | **$0** | **$0** | **Free** | **$0** | 100GB/month |

**🏆 Best Value Winners:**
- **Cheapest:** Cloudflare R2 ($0.34/month) - Zero egress fees!
- **Simplest:** GitHub Pages (Free) - For datasets <100GB
- **Best for production:** DigitalOcean Spaces ($5 flat) - Predictable pricing

---

## 1️⃣ Cloudflare R2 (BEST VALUE) 💎

**Cost:** $0.34/month (zero egress fees!)  
**Setup Time:** 10 minutes  
**Best For:** Production apps with global users

### Why R2?

- ✅ **Zero egress fees** (unlike AWS/Azure/GCP)
- ✅ S3-compatible API (same tools work)
- ✅ Global CDN included (200+ cities)
- ✅ 10GB free tier
- ✅ $0.015/GB storage after free tier
- ✅ Automatic CORS configuration

### Setup

```bash
# Install Cloudflare CLI
npm install -g wrangler

# Login
wrangler login

# Create R2 bucket
wrangler r2 bucket create ocean-data

# Upload Zarr store
wrangler r2 object put ocean-data/test.zarr/u/0.0 --file public/data/ocean/test.zarr/u/0.0
# ... or use rclone for bulk upload (see below)

# Enable public access
wrangler r2 bucket public-access ocean-data --enable

# Get public URL
# https://pub-<hash>.r2.dev/test.zarr
```

### Using rclone for Bulk Upload

```bash
# Install rclone
curl https://rclone.org/install.sh | sudo bash

# Configure R2
rclone config
# Choose: Cloudflare R2
# Enter: Account ID, Access Key, Secret Key

# Sync Zarr store
rclone sync public/data/ocean/test.zarr r2:ocean-data/test.zarr --progress
```

### In Your App

```javascript
const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: 'https://pub-<your-hash>.r2.dev/test.zarr',
  cacheSize: 20,
  prefetchCount: 3,
});
```

**Pros:** Cheapest, fastest, zero egress fees  
**Cons:** Newer service (less mature than S3)

---

## 2️⃣ Backblaze B2 (ULTRA CHEAP) 💰

**Cost:** $2.14/month  
**Setup Time:** 15 minutes  
**Best For:** Budget-conscious projects, long-term storage

### Why B2?

- ✅ **Cheapest storage** ($0.005/GB = $0.10/month for 20GB)
- ✅ Free Cloudflare integration (zero egress via Cloudflare)
- ✅ S3-compatible API
- ✅ 10GB free forever
- ✅ First 1GB download/day free

### Setup

```bash
# Install B2 CLI
pip install b2

# Login
b2 authorize-account <keyID> <applicationKey>

# Create bucket
b2 create-bucket ocean-data allPublic

# Upload Zarr
b2 sync public/data/ocean/test.zarr b2://ocean-data/test.zarr

# Get download URL
# https://f000.backblazeb2.com/file/ocean-data/test.zarr
```

### Free Cloudflare CDN Integration

```bash
# In Cloudflare dashboard:
# 1. Add CNAME: data.yourdomain.com → f000.backblazeb2.com
# 2. Enable Cloudflare proxy (orange cloud)
# 3. Zero egress fees! (Bandwidth Alliance)
```

### In Your App

```javascript
const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: 'https://data.yourdomain.com/test.zarr', // via Cloudflare
  cacheSize: 20,
  prefetchCount: 3,
});
```

**Pros:** Ultra-cheap, free CDN via Cloudflare  
**Cons:** Slower without CDN, download limits without Cloudflare

---

## 3️⃣ AWS S3 + CloudFront (INDUSTRY STANDARD) 🏢

**Cost:** $17.50/month  
**Setup Time:** 20 minutes  
**Best For:** Enterprise apps, existing AWS infrastructure

### Setup

```bash
# Install AWS CLI
pip install awscli
aws configure

# Create bucket
aws s3 mb s3://ocean-data-your-unique-name

# Enable CORS
cat > cors.json << 'EOF'
{
  "CORSRules": [{
    "AllowedOrigins": ["*"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "MaxAgeSeconds": 3600
  }]
}
EOF

aws s3api put-bucket-cors --bucket ocean-data-your-unique-name --cors-configuration file://cors.json

# Upload Zarr
aws s3 sync public/data/ocean/test.zarr s3://ocean-data-your-unique-name/test.zarr --acl public-read

# Create CloudFront distribution
aws cloudfront create-distribution \
  --origin-domain-name ocean-data-your-unique-name.s3.amazonaws.com

# Get CloudFront URL (e.g., d111111abcdef8.cloudfront.net)
```

### In Your App

```javascript
const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: 'https://d111111abcdef8.cloudfront.net/test.zarr',
  cacheSize: 20,
  prefetchCount: 3,
});
```

**Pros:** Industry standard, reliable, mature  
**Cons:** Higher cost, complex pricing

---

## 4️⃣ Google Cloud Storage + CDN 📦

**Cost:** $20.94/month  
**Setup Time:** 20 minutes  
**Best For:** Existing GCP infrastructure

### Setup

```bash
# Install gcloud
# https://cloud.google.com/sdk/docs/install

# Create bucket
gcloud storage buckets create gs://ocean-data-unique --location=us-east1

# Enable CORS
cat > cors.json << 'EOF'
[{
  "origin": ["*"],
  "method": ["GET", "HEAD"],
  "responseHeader": ["Content-Type"],
  "maxAgeSeconds": 3600
}]
EOF

gcloud storage buckets update gs://ocean-data-unique --cors-file=cors.json

# Upload Zarr
gcloud storage cp -r public/data/ocean/test.zarr gs://ocean-data-unique/

# Make public
gcloud storage buckets add-iam-policy-binding gs://ocean-data-unique \
  --member=allUsers --role=roles/storage.objectViewer

# Enable Cloud CDN (through Load Balancer)
# https://cloud.google.com/cdn/docs/setting-up-cdn-with-bucket
```

### In Your App

```javascript
const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: 'https://storage.googleapis.com/ocean-data-unique/test.zarr',
  cacheSize: 20,
  prefetchCount: 3,
});
```

**Pros:** Good GCP integration, reliable  
**Cons:** Higher cost, complex setup

---

## 5️⃣ DigitalOcean Spaces (SIMPLE PRICING) 🌊

**Cost:** $5/month flat (includes 250GB bandwidth)  
**Setup Time:** 10 minutes  
**Best For:** Predictable costs, simple setup

### Why Spaces?

- ✅ **Flat $5/month** (250GB outbound, 1TB inbound)
- ✅ Built-in CDN (no extra cost)
- ✅ S3-compatible API
- ✅ Simple, predictable pricing
- ✅ Great for small-medium projects

### Setup

```bash
# Install doctl (DigitalOcean CLI)
# https://docs.digitalocean.com/reference/doctl/how-to/install/

# Create Space
doctl compute spaces create ocean-data --region nyc3

# Upload with s3cmd (Spaces is S3-compatible)
pip install s3cmd
s3cmd --configure  # Use Spaces access keys

s3cmd sync public/data/ocean/test.zarr s3://ocean-data/test.zarr --acl-public

# Enable CDN (in DO dashboard or CLI)
doctl compute cdn create --origin ocean-data.nyc3.digitaloceanspaces.com

# Get CDN URL
# https://ocean-data.nyc3.cdn.digitaloceanspaces.com/test.zarr
```

### In Your App

```javascript
const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: 'https://ocean-data.nyc3.cdn.digitaloceanspaces.com/test.zarr',
  cacheSize: 20,
  prefetchCount: 3,
});
```

**Pros:** Simple pricing, includes CDN, predictable costs  
**Cons:** Bandwidth limit (250GB/month)

---

## 6️⃣ GitHub Pages (FREE!) 🎁

**Cost:** FREE  
**Setup Time:** 5 minutes  
**Best For:** Open source projects, datasets <100GB

### Why GitHub Pages?

- ✅ **Completely free**
- ✅ 100GB/month bandwidth
- ✅ Global CDN included
- ✅ No credit card required
- ✅ Perfect for open source
- ⚠️ 1GB file size limit (Zarr chunks < 1GB ✓)
- ⚠️ 100GB/month bandwidth limit

### Setup

```bash
# In your repo
cd /home/kishank/ocean-plugin/plugin/widget5

# Copy Zarr to public directory (already there!)
# public/data/ocean/test.zarr

# Push to GitHub
git add public/data/ocean/
git commit -m "Add ocean current Zarr data"
git push origin widget5-deckgl-leaflet

# Enable GitHub Pages
# 1. Go to repo Settings → Pages
# 2. Source: Deploy from branch
# 3. Branch: widget5-deckgl-leaflet, /plugin/widget5/public
# 4. Save

# Your data will be at:
# https://anujdivesh.github.io/ocean-plugin/data/ocean/test.zarr
```

### In Your App

```javascript
const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: process.env.NODE_ENV === 'production'
    ? 'https://anujdivesh.github.io/ocean-plugin/data/ocean/test.zarr'
    : '/widget5/data/ocean/test.zarr',
  cacheSize: 20,
  prefetchCount: 3,
});
```

**Pros:** Free, simple, CDN included  
**Cons:** 100GB/month limit, 1GB file size limit, public only

---

## 7️⃣ Netlify (FREE + EASY) ⚡

**Cost:** FREE (100GB/month bandwidth)  
**Setup Time:** 5 minutes  
**Best For:** Static sites, JAMstack apps

### Setup

```bash
# Install Netlify CLI
npm install -g netlify-cli

# Login
netlify login

# Deploy
cd /home/kishank/ocean-plugin/plugin/widget5
netlify deploy --prod --dir=public

# Your data is now at:
# https://<your-site>.netlify.app/data/ocean/test.zarr
```

### In Your App

```javascript
const loader = new OceanFlowZarrLoader({
  zarrStoreUrl: 'https://your-app.netlify.app/data/ocean/test.zarr',
  cacheSize: 20,
  prefetchCount: 3,
});
```

**Pros:** Free, automatic CDN, simple deployment  
**Cons:** 100GB/month limit

---

## 8️⃣ Vercel (FREE + FAST) 🚀

**Cost:** FREE (100GB/month bandwidth)  
**Setup Time:** 5 minutes  
**Best For:** Next.js apps, serverless

### Setup

```bash
# Install Vercel CLI
npm install -g vercel

# Login
vercel login

# Deploy
cd /home/kishank/ocean-plugin/plugin/widget5
vercel --prod

# Your data is at:
# https://<your-project>.vercel.app/data/ocean/test.zarr
```

**Pros:** Free, edge network, simple  
**Cons:** 100GB/month limit

---

## 9️⃣ Self-Hosted (FULL CONTROL) 🖥️

**Cost:** Server costs (e.g., $5-20/month VPS)  
**Setup Time:** 30-60 minutes  
**Best For:** Existing infrastructure, special requirements

### Option A: Nginx + Zarr

```bash
# On your server
sudo apt install nginx

# Copy Zarr data
scp -r public/data/ocean/test.zarr user@server:/var/www/ocean-data/

# Configure Nginx
sudo nano /etc/nginx/sites-available/ocean-data

# Paste:
server {
    listen 80;
    server_name data.yourdomain.com;
    
    root /var/www/ocean-data;
    
    # CORS headers
    add_header 'Access-Control-Allow-Origin' '*';
    add_header 'Access-Control-Allow-Methods' 'GET, HEAD, OPTIONS';
    add_header 'Access-Control-Allow-Headers' '*';
    
    # Caching
    location ~* \.(zarr|json)$ {
        expires 1h;
        add_header Cache-Control "public, immutable";
    }
}

# Enable site
sudo ln -s /etc/nginx/sites-available/ocean-data /etc/nginx/sites-enabled/
sudo systemctl reload nginx

# Add SSL (optional but recommended)
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d data.yourdomain.com
```

### Option B: Caddy (Simpler)

```bash
# Install Caddy
curl -fsSL https://getcaddy.com | bash

# Create Caddyfile
nano Caddyfile

# Paste:
data.yourdomain.com {
    root * /var/www/ocean-data
    file_server
    
    header {
        Access-Control-Allow-Origin *
        Access-Control-Allow-Methods "GET, HEAD, OPTIONS"
        Access-Control-Allow-Headers *
    }
}

# Run
caddy run
```

**Pros:** Full control, no limits, custom domain  
**Cons:** Requires server management, no global CDN (unless you add Cloudflare)

---

## 🎯 Recommendation by Use Case

### For Development/Testing
- **GitHub Pages** (free, simple) or
- **Local files** in `public/data/`

### For Production (Budget: <$5/month)
- **Cloudflare R2** ($0.34/month, best value)
- **Backblaze B2** ($2.14/month, ultra cheap)
- **DigitalOcean Spaces** ($5/month flat, predictable)

### For Production (Budget: No concern)
- **AWS S3 + CloudFront** (enterprise standard)
- **Google Cloud Storage** (if using GCP)
- **Azure Blob + CDN** (if using Azure)

### For Open Source Projects
- **GitHub Pages** (100% free, perfect for public data)

### For Existing Infrastructure
- **Use your current cloud provider** (minimize vendor lock-in)
- **Self-host** (if you have servers already)

---

## 🛠️ Quick Setup Commands

### Cloudflare R2 (Recommended)
```bash
npm install -g wrangler
wrangler login
wrangler r2 bucket create ocean-data
rclone sync public/data/ocean/test.zarr r2:ocean-data/test.zarr
```

### GitHub Pages (Easiest)
```bash
git add public/data/ocean/
git commit -m "Add ocean data"
git push
# Enable Pages in repo settings
```

### DigitalOcean Spaces (Simple)
```bash
doctl compute spaces create ocean-data --region nyc3
s3cmd sync public/data/ocean/test.zarr s3://ocean-data/test.zarr
```

---

## 📈 Performance Comparison

All modern object storage + CDN options perform similarly:

| Metric | All CDN Providers |
|--------|-------------------|
| Global latency (p50) | 50-150ms |
| Global latency (p95) | 150-300ms |
| Throughput | 10-100 MB/s |
| Availability | 99.9%+ |

**Real difference:** Cost and developer experience, not performance

---

## 🎓 Summary

**You have MANY alternatives to Azure!**

**Best choices in 2026:**
1. **Cloudflare R2** - Cheapest ($0.34/month), zero egress
2. **GitHub Pages** - Free for open source
3. **DigitalOcean Spaces** - Simple, predictable ($5/month)
4. **Backblaze B2** - Ultra cheap storage ($2/month)

**All use the same architecture:** Zarr → Object Storage → CDN → Browser

**Choose based on:**
- Budget (free to $20/month)
- Existing infrastructure (AWS/GCP/Azure)
- Simplicity preference
- Data privacy requirements

No vendor lock-in - **Zarr format works everywhere!**
