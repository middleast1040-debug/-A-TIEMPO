#!/usr/bin/env bash
# D' UNA — Baja el prebuild Android de bare-kit (motor Bare/Hyperswarm,
# idea Keet) y lo deja en android/app/libs/bare-kit/.
# Las librerías .so pesan ~63 MB (arm64) y NO van en el repo: las baja
# este script en GitHub Actions / Codespaces antes de compilar.
# Ver docs/KEET-P2P.md.
set -euo pipefail
VERSION="v2.5.5"
SHA256="fc68740347c8532ba49d45bf61fae9ca1f1040dc7d6c99f2f92dc30c40e84e46"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/android/app/libs/bare-kit"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
echo "Bajando bare-kit $VERSION (prebuilds.zip, ~400 MB)..."
curl -sL -o "$TMP/prebuilds.zip" \
  "https://github.com/holepunchto/bare-kit/releases/download/$VERSION/prebuilds.zip"
echo "$SHA256  $TMP/prebuilds.zip" | sha256sum -c -
unzip -qo "$TMP/prebuilds.zip" "android/*" -d "$TMP"
mkdir -p "$DEST"
cp -r "$TMP/android/bare-kit/." "$DEST/"
# Solo teléfonos modernos arm64 (Jose 2026-12-19, bajar peso):
# fuera x86/x86_64 de emulador y armeabi-v7a viejo, que duplicaban
# el tamaño sin servir a los teléfonos actuales.
rm -rf "$DEST/jni/x86" "$DEST/jni/x86_64" "$DEST/jni/armeabi-v7a"
# Verificación dura: sin la .so arm64 la compilación debe fallar
# aquí, en CI, y no en el teléfono del pasajero.
for abi in arm64-v8a; do
  test -f "$DEST/jni/$abi/libbare-kit.so" || { echo "FALTA $DEST/jni/$abi/libbare-kit.so"; ls -R "$DEST" | head -40; exit 1; }
done
test -f "$DEST/classes.jar" || { echo "FALTA $DEST/classes.jar"; exit 1; }
echo "bare-kit $VERSION listo en android/app/libs/bare-kit:"
du -sh "$DEST"
