#!/bin/bash
# Double-click to run PJX Sim on this Mac. It serves this folder at http://localhost:8765 and opens your browser.
# Keep this window open while you use the app; close it to stop.
cd "$(dirname "$0")"
PORT=8765
URL="http://localhost:$PORT/"
(sleep 1; open "$URL") &
echo "PJX Sim is running at $URL. Close this window to stop it."
if command -v python3 >/dev/null 2>&1; then exec python3 -m http.server $PORT --bind 127.0.0.1
elif command -v ruby >/dev/null 2>&1; then exec ruby -run -e httpd . -p $PORT -b 127.0.0.1
elif command -v npx >/dev/null 2>&1; then exec npx --yes serve -l $PORT .
else echo "No web server found. Install Apple's command line tools (xcode-select --install) and try again."; read -r; fi
