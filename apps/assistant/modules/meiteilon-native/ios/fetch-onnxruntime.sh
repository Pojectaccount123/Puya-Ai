#!/bin/sh
# Downloads the ONNX Runtime iOS framework (MIT licence) from Microsoft's
# official NuGet package into ./vendor. Runs once, from the podspec, during
# `pod install`. The package hash is pinned to NuGet's published SHA-512.
set -eu

VERSION=1.30.0
SHA512=c53828f8fd96588d41aca41bf75f86f18475b3f4851f4ef166e738da47604b623a18b18e00a9cc56116a0a4ee799c7ba2fa6a3868f3001caa2c58022c1f13bf6
URL="https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/$VERSION/microsoft.ml.onnxruntime.$VERSION.nupkg"

here="$(cd "$(dirname "$0")" && pwd)"
dest="$here/vendor"
if [ -d "$dest/onnxruntime.xcframework" ] && [ -f "$dest/include/onnxruntime_cxx_api.h" ]; then
  exit 0
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

echo "Downloading ONNX Runtime $VERSION for iOS (157 MB)..."
curl -fsSL --retry 4 -o "$tmp/ort.nupkg" "$URL"

if command -v shasum >/dev/null 2>&1; then
  got="$(shasum -a 512 "$tmp/ort.nupkg" | cut -d' ' -f1)"
else
  got="$(sha512sum "$tmp/ort.nupkg" | cut -d' ' -f1)"
fi
if [ "$got" != "$SHA512" ]; then
  echo "ONNX Runtime download does not match the pinned hash" >&2
  exit 1
fi

mkdir -p "$tmp/x"
unzip -q "$tmp/ort.nupkg" LICENSE ThirdPartyNotices.txt \
  runtimes/ios/native/onnxruntime.xcframework.zip 'build/native/include/*' -d "$tmp/x"

rm -rf "$dest"
mkdir -p "$dest/include"
unzip -q "$tmp/x/runtimes/ios/native/onnxruntime.xcframework.zip" -d "$dest"
cp "$tmp/x/build/native/include/"*.h "$dest/include/"
cp "$tmp/x/LICENSE" "$tmp/x/ThirdPartyNotices.txt" "$dest/"
echo "ONNX Runtime $VERSION ready in $dest"
