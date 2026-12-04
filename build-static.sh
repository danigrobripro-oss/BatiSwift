#!/usr/bin/env bash
set -euo pipefail

rm -rf dist
mkdir -p dist/app-ai

cp -- ./*.html index.json robots.txt sitemap.xml icons.css icons.js dist/
cp -R -- assets css icons js dist/
cp -- app-ai/index.html dist/app-ai/
cp -R -- app-ai/css app-ai/js app-ai/modules dist/app-ai/
