#!/bin/sh
# Opens Brave's extensions page and shows this extension's folder in Finder, ready to be dragged onto it.
# Brave lets only a person load an unpacked extension, so the drag is yours.
dir=$(cd "$(dirname "$0")/../extension" && pwd)
osascript -e 'tell application "Brave Browser"
  if (count of windows) is 0 then make new window
  make new tab at end of tabs of front window with properties {URL:"brave://extensions"}
  activate
end tell' >/dev/null || echo "Could not open Brave's extensions page: open brave://extensions yourself."
open -R "$dir"
echo "In Brave: switch on Developer mode (top right), then drag the highlighted 'extension' folder onto that page."
echo "Folder: $dir"
