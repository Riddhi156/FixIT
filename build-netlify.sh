#!/usr/bin/env bash
# ==============================================================================
# FixIt Netlify Fullstack Package Bundler (Frontend SPA + Serverless Backend)
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${SCRIPT_DIR}"

echo "======================================================================"
echo "📦 Building FixIt Fullstack (Frontend + Backend) for Netlify Deployment..."
echo "======================================================================"

# 1. Install frontend packages and run Vite production build
echo "--> Compiling React SPA Frontend..."
npm --prefix frontend install
npm --prefix frontend run build

# 2. Install backend packages and compile Serverless Function
echo "--> Compiling Express Backend & Netlify Serverless Function..."
npm --prefix backend install
npm --prefix backend run build
mkdir -p netlify/functions
npx --prefix backend esbuild backend/src/netlify.ts \
    --bundle \
    --platform=node \
    --target=node20 \
    --format=cjs \
    --outfile=netlify/functions/api.js \
    '--external:sharp' \
    '--external:pg-native' \
    '--external:@embedded-postgres/*' \
    '--external:fsevents'

# 3. Verify critical build artifacts
if [ ! -f "frontend/dist/index.html" ] || [ ! -f "frontend/dist/_redirects" ]; then
    echo "❌ ERROR: Critical frontend build artifacts (index.html or _redirects) are missing from frontend/dist."
    exit 1
fi

if [ ! -f "netlify/functions/api.js" ]; then
    echo "❌ ERROR: Critical backend serverless function (netlify/functions/api.js) is missing."
    exit 1
fi
echo "✅ Fullstack compilation complete and routing verified!"

# 4. Create standalone Netlify deploy folder and Zip bundle
echo "======================================================================"
echo "📁 Packaging fullstack deployment bundle for Drag & Drop..."
echo "======================================================================"
rm -rf netlify-deploy-folder fixit-netlify-deploy.zip
mkdir -p netlify-deploy-folder

# Copy static frontend files
cp -r frontend/dist/* netlify-deploy-folder/

# Copy Netlify serverless functions for Drag & Drop manual deploys
mkdir -p netlify-deploy-folder/.netlify/functions
mkdir -p netlify-deploy-folder/netlify/functions
cp netlify/functions/api.js netlify-deploy-folder/.netlify/functions/
cp netlify/functions/api.js netlify-deploy-folder/netlify/functions/

# Automatically package environment secrets into standalone serverless bundle if present
if [ -f "backend/.env" ]; then
    echo "--> Packaging local backend/.env keys into Netlify functions bundle..."
    cp backend/.env netlify/functions/.env 2>/dev/null || true
    cp backend/.env netlify-deploy-folder/.netlify/functions/.env
    cp backend/.env netlify-deploy-folder/netlify/functions/.env
fi

# Generate dedicated Netlify config for the pre-built deployment package (NO build command needed!)
cat << 'EOF' > netlify-deploy-folder/netlify.toml
# ==============================================================================
# FixIt Netlify Deployment Configuration (Pre-Built Bundle)
# ==============================================================================

[build]
  publish = "."

[functions]
  directory = "netlify/functions"
  node_bundler = "none"

# ─── Backend API Routes mapped to Netlify Serverless Function ────────────────
[[redirects]]
  from = "/api/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/auth/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/diagnose"
  to = "/.netlify/functions/api"
  status = 200

[[redirects]]
  from = "/diagnose/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/health"
  to = "/.netlify/functions/api"
  status = 200

[[redirects]]
  from = "/health/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/worker/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/jobs/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/bookings/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/payments/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/webhooks/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/kyc/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/devices/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/admin/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/bids/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

[[redirects]]
  from = "/uploads/*"
  to = "/.netlify/functions/api/:splat"
  status = 200

# ─── React Router Single-Page Application (SPA) fallback routing ─────────────
[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
EOF

# Ensure all files including dot-folders (.netlify) are zipped cleanly
(cd netlify-deploy-folder && zip -q -r ../fixit-netlify-deploy.zip . -x ".DS_Store" -x "*/.DS_Store")

echo "🎉 NETLIFY FULLSTACK PACKAGE READY FOR INSTANT DEPLOYMENT!"
echo "──────────────────────────────────────────────────────────────────────"
echo "You now have two instant drag-and-drop options in your project folder:"
echo " 1) Folder:  $(pwd)/netlify-deploy-folder"
echo " 2) Zip:     $(pwd)/fixit-netlify-deploy.zip"
echo ""
echo "👉 HOW TO DEPLOY RIGHT NOW ON NETLIFY:"
echo "   1. Open Netlify in your browser (app.netlify.com)."
echo "   2. Under 'Upload your project files', simply DRAG & DROP either"
echo "      'netlify-deploy-folder' or 'fixit-netlify-deploy.zip' directly"
echo "      into the drop zone box!"
echo "   3. Your complete application with AI Diagnosis & Backend APIs will be live!"
echo "======================================================================"
