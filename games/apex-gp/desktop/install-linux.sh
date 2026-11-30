#!/bin/sh
# Installs Apex Grand Prix for this user from the Linux .tar.gz (no root, no FUSE needed: works on
# KimiOS, Fedora Silverblue and other immutable systems). Usage:
#   sh install-linux.sh apex-gp-0.1.0-linux-x64.tar.gz
# Remove it again with: sh install-linux.sh --remove
set -e
DEST="$HOME/.local/share/apex-gp"
APPS="$HOME/.local/share/applications"
ICONS="$HOME/.local/share/icons/hicolor/512x512/apps"
# the logs are kept outside the game, so that they are still there when the game is not
LOGS="${XDG_STATE_HOME:-$HOME/.local/state}/apex-gp/logs"
if [ "$1" = "--remove" ]; then
  rm -rf "$DEST" "$APPS/apex-gp.desktop" "$APPS/apex-gp-logs.desktop" "$ICONS/apex-gp.png"
  echo "Apex Grand Prix removed."; exit 0
fi
TGZ="${1:-$(ls apex-gp-*-linux-x64.tar.gz 2>/dev/null | head -n 1)}"
[ -f "$TGZ" ] || { echo "Give the path to apex-gp-…-linux-x64.tar.gz"; exit 1; }
rm -rf "$DEST" && mkdir -p "$DEST" "$APPS" "$ICONS" "$LOGS"
tar -xzf "$TGZ" -C "$DEST" --strip-components=1
cp "$DEST/resources/icon.png" "$ICONS/apex-gp.png"
cat > "$APPS/apex-gp.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Apex Grand Prix
Comment=Open-world action game (offline)
Exec="$DEST/apex-gp" %U
Icon=apex-gp
Categories=Game;ActionGame;
Terminal=false
DESKTOP
# a second entry in the apps: the folder of logs (what a stream did, what the computer was doing, the last crash)
cat > "$APPS/apex-gp-logs.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Apex Grand Prix logs
Comment=What the game wrote down outside itself: streams, the computer second by second, the last crash
Exec=xdg-open "$LOGS"
Icon=apex-gp
Categories=Game;Utility;
Terminal=false
DESKTOP
chmod +x "$DEST/apex-gp"
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$APPS" >/dev/null 2>&1 || true
echo "Installed. Find Apex Grand Prix in your apps, or run: $DEST/apex-gp"
echo "Logs: $LOGS  (the app \"Apex Grand Prix logs\" opens the folder; $DEST/apex-gp --log prints them)"
