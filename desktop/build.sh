#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export MACOSX_DEPLOYMENT_TARGET=14.0
version=$(node -p "require('./package.json').version")
arch=$(node -p 'process.arch')
runtime=$(node -p "require('node:path').dirname(require('node:path').dirname(process.execPath))")
if otool -L "$runtime/bin/node" | grep -Eq '/opt/homebrew|/usr/local/|@rpath'; then
  echo "Use a standalone nodejs.org binary, not a dynamically linked Node build." >&2
  exit 1
fi
mkdir -p dist
stage=$(mktemp -d "$PWD/dist/mac-XXXXXXXX")
contents="$stage/image/Say No More.app/Contents"
res="$contents/Resources"
mkdir -p "$contents/MacOS" "$res"
cp "$runtime/bin/node" "$contents/MacOS/node"
cp "$runtime/LICENSE" "$res/Node-LICENSE"
cp LICENSE packages/server/dist/server.mjs "$res/"
cp -R packages/web/dist "$res/web"
for font in dm-sans bricolage-grotesque; do
  cp "node_modules/@fontsource-variable/$font/LICENSE" "$res/$font-LICENSE"
done

# Install only the locked server dependencies; no local data or development checkout in the image.
cp package.json package-lock.json "$stage/"
for pkg in core web server site; do
  mkdir -p "$stage/packages/$pkg"
  cp "packages/$pkg/package.json" "$stage/packages/$pkg/"
done
npm ci --prefix "$stage" --omit=dev --workspace @saynomore/server --ignore-scripts --no-audit --no-fund
rsync -a --exclude=/@saynomore --exclude=/.bin --exclude=/.package-lock.json "$stage/node_modules/" "$res/node_modules/"
swiftc -swift-version 5 -O -parse-as-library desktop/main.swift -o "$contents/MacOS/SayNoMore"
swift desktop/icon.swift "$stage/AppIcon.iconset"
iconutil -c icns "$stage/AppIcon.iconset" -o "$res/AppIcon.icns"
cat > "$contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>app.saynomore.desktop</string>
  <key>CFBundleName</key><string>Say No More</string>
  <key>CFBundleExecutable</key><string>SayNoMore</string>
  <key>CFBundleIconFile</key><string>AppIcon.icns</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleVersion</key><string>$version</string>
  <key>CFBundleShortVersionString</key><string>$version</string>
  <key>LSMinimumSystemVersion</key><string>$MACOSX_DEPLOYMENT_TARGET</string>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
PLIST
codesign --force --sign - "$contents/MacOS/node"
find "$res/node_modules" -name '*.node' -exec codesign --force --sign - {} \;
codesign --force --sign - "$stage/image/Say No More.app"
ln -s /Applications "$stage/image/Applications"
hdiutil create -quiet -ov -volname "Say No More" -srcfolder "$stage/image" -format UDZO "dist/SayNoMore-$arch.dmg"
