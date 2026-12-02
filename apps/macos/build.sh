#!/usr/bin/env bash
set -euo pipefail

app_dir="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$app_dir/../.." && pwd)"
configuration="${1:-debug}"
architecture="${2:-native}"

if [[ "$(uname -s)" != Darwin ]]; then
    echo 'The macOS app must be built on macOS.' >&2
    exit 1
fi

case "$configuration" in
    debug) swift_flags=(-Onone -g) ;;
    release) swift_flags=(-O) ;;
    *) echo 'Usage: build.sh [debug|release] [native|universal]' >&2; exit 2 ;;
esac

case "$architecture" in
    native) architectures=("$(uname -m)") ;;
    universal) architectures=(x86_64 arm64) ;;
    *) echo 'Usage: build.sh [debug|release] [native|universal]' >&2; exit 2 ;;
esac

echo "Building Linky for macOS ($configuration, $architecture)."
echo 'Checking the macOS SDK and Swift toolchain...'
if ! sdk="$(xcrun --sdk macosx --show-sdk-path)" ||
   ! xcrun --sdk macosx --find swiftc >/dev/null; then
    echo 'Install or select the Xcode command-line tools, then run this script again.' >&2
    echo 'To install the tools, run: xcode-select --install' >&2
    exit 1
fi

echo 'Preparing the app bundle, translations, font, and icon...'
output="$app_dir/dist/$configuration/$architecture"
mkdir -p "$output"
staging="$(mktemp -d "$output/.staging.XXXXXX")"
trap 'rm -rf "$staging"' EXIT
bundle="$staging/Linky.app"
mkdir -p "$bundle/Contents/MacOS" "$bundle/Contents/Resources"
cp "$app_dir/Info.plist" "$bundle/Contents/"
cp "$app_dir"/Resources/*.json "$bundle/Contents/Resources/"
fonts="$root/apps/windows/src/Linky.App/Assets/Fonts"
cp "$fonts/Geist.ttf" "$bundle/Contents/Resources/"
cp "$fonts/OFL.txt" "$bundle/Contents/Resources/Geist-OFL.txt"
cp "$root/LICENSE" "$bundle/Contents/Resources/LICENSE"

iconset="$staging/Linky.iconset"
mkdir "$iconset"
for size in 16 32 128 256 512; do
    sips -z "$size" "$size" "$root/apps/web/public/icons/linky-512.png" \
        --out "$iconset/icon_${size}x${size}.png" >/dev/null
    double_size=$((size * 2))
    sips -z "$double_size" "$double_size" "$root/apps/web/public/icons/linky-512.png" \
        --out "$iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$iconset" -o "$bundle/Contents/Resources/Linky.icns"

binaries=()
for cpu in "${architectures[@]}"; do
    echo "Compiling Swift for $cpu. The compiler may take a few minutes without printing output."
    binary="$staging/Linky-$cpu"
    xcrun --sdk macosx swiftc -parse-as-library -module-name Linky -sdk "$sdk" \
        -target "$cpu-apple-macos14.0" "${swift_flags[@]}" "$app_dir"/Sources/*.swift -o "$binary"
    binaries+=("$binary")
done
echo 'Combining the binaries and signing the app...'
xcrun lipo -create "${binaries[@]}" -output "$bundle/Contents/MacOS/Linky"
codesign --force --sign - "$bundle"

rm -rf "$output/Linky.app"
mv "$bundle" "$output/Linky.app"
echo "Built $output/Linky.app"
