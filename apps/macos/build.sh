#!/usr/bin/env bash
set -euo pipefail

app_dir="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$app_dir/../.." && pwd)"
configuration="${1:-debug}"
architecture="${2:-native}"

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

if [[ "$(uname -s)" != Darwin ]]; then
    echo 'The macOS app must be built on macOS.' >&2
    exit 1
fi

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

sdk="$(xcrun --sdk macosx --show-sdk-path)"
binaries=()
for cpu in "${architectures[@]}"; do
    binary="$staging/Linky-$cpu"
    xcrun --sdk macosx swiftc -parse-as-library -module-name Linky -sdk "$sdk" \
        -target "$cpu-apple-macos14.0" "${swift_flags[@]}" "$app_dir"/Sources/*.swift -o "$binary"
    binaries+=("$binary")
done
xcrun lipo -create "${binaries[@]}" -output "$bundle/Contents/MacOS/Linky"
codesign --force --sign - "$bundle"

rm -rf "$output/Linky.app"
mv "$bundle" "$output/Linky.app"
echo "Built $output/Linky.app"
