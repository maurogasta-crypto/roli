#!/bin/bash
# Arma laptop/escuela-en-casa.deb. Uso: bash laptop/escritorio/armar-deb.sh   (necesita casapuntos al lado, por el icono)
set -e; cd "$(dirname "$0")"; V=1.0.1; D=$(mktemp -d); trap 'rm -rf "$D"' EXIT
install -Dm755 escuela-en-casa "$D/usr/bin/escuela-en-casa"
install -Dm644 ../../../casapuntos/icono-512.png "$D/usr/share/icons/hicolor/512x512/apps/escuela-chicos.png"
install -Dm644 ../../iconos/padres-512.png "$D/usr/share/icons/hicolor/512x512/apps/escuela-padres.png"
lanzador() { mkdir -p "$D/usr/share/applications"; printf '%s\n' '[Desktop Entry]' 'Type=Application' "Name=$2" "Comment=$3" "Exec=escuela-en-casa $1" "Icon=escuela-$1" 'Terminal=false' 'Categories=Education;' "StartupWMClass=escuela-$1" > "$D/usr/share/applications/escuela-$1.desktop"; chmod 644 "$D/usr/share/applications/escuela-$1.desktop"; }
lanzador chicos "Escuela y Puntos" "Casa de Puntos, la ficha de hoy y Roli"
lanzador padres "Escuela · padres" "El panel de la escuela, Casa de Puntos y Roli"
mkdir -p "$D/DEBIAN"
cat > "$D/DEBIAN/control" <<C
Package: escuela-en-casa
Version: $V
Architecture: all
Maintainer: Escuela en casa <noreply@users.noreply.github.com>
Section: education
Priority: optional
Depends: google-chrome-stable | brave-browser | chromium | chromium-browser, bluez
Description: Casa de Puntos y la escuela en una ventana
 Abre las paginas publicadas de Casa de Puntos, la ficha del dia, el mando de
 Roli y el panel de los padres. Necesita internet la primera vez.
C
# El Chromium de snap necesita permiso para el Bluetooth de Roli y para cargarle el programa por USB (raw-usb).
printf '%s\n' '#!/bin/sh' 'if [ -d /snap/chromium ] && command -v snap >/dev/null 2>&1; then snap connect chromium:bluez >/dev/null 2>&1 || true; snap connect chromium:raw-usb >/dev/null 2>&1 || true; fi' 'exit 0' > "$D/DEBIAN/postinst"; chmod 755 "$D/DEBIAN/postinst"
chmod -R go-w "$D"; chmod 755 "$D"; dpkg-deb --root-owner-group -Zxz --build "$D" ../escuela-en-casa.deb
