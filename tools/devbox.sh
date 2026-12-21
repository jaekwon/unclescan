#!/bin/sh
# Copies this folder to the test machine and runs a command there (tests do not run on the Mac).
#   UNCLESCAN_DEV_HOST=root@<machine> UNCLESCAN_DEV_KEY=~/.ssh/<key> tools/devbox.sh 'node --test tests/origin.test.js'
#   tools/devbox.sh --fetch store/      copies what a run made there back here (nothing is sent first)
# The machine needs node 22, puppeteer (NODE_PATH below) and xvfb-run; tools/store.js also wants Inter,
# a color emoji font and ffmpeg.
here=$(cd "$(dirname "$0")/.." && pwd)
host=${UNCLESCAN_DEV_HOST:?set UNCLESCAN_DEV_HOST to user@machine}
key=${UNCLESCAN_DEV_KEY:-$HOME/.ssh/id_ed25519}
dest=${UNCLESCAN_DEV_DIR:-/root/src/unclescan}
ssh="ssh -i $key -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=20"
if [ "$1" = "--fetch" ]; then
  shift
  for p in "$@"; do rsync -a -e "$ssh" "$host:$dest/$p" "$here/$p" || exit 1; done
  exit 0
fi
rsync -a --delete --exclude .git --exclude node_modules --exclude 'tests/out' --exclude '*.zip' -e "$ssh" "$here/" "$host:$dest/" || exit 1
$ssh "$host" "cd $dest && export NODE_PATH=\${NODE_PATH:-/root/src/node_modules} && $*"
