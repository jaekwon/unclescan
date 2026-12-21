#!/bin/sh
# Copies this folder to the test machine and runs a command there (tests do not run on the Mac).
#   UNCLESCAN_DEV_HOST=root@<machine> UNCLESCAN_DEV_KEY=~/.ssh/<key> tools/devbox.sh 'node --test tests/origin.test.js'
# The machine needs node 22, puppeteer (NODE_PATH below) and xvfb-run.
here=$(cd "$(dirname "$0")/.." && pwd)
host=${UNCLESCAN_DEV_HOST:?set UNCLESCAN_DEV_HOST to user@machine}
key=${UNCLESCAN_DEV_KEY:-$HOME/.ssh/id_ed25519}
dest=${UNCLESCAN_DEV_DIR:-/root/src/unclescan}
ssh="ssh -i $key -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=20"
rsync -a --delete --exclude .git --exclude node_modules --exclude 'tests/out' --exclude '*.zip' -e "$ssh" "$here/" "$host:$dest/" || exit 1
$ssh "$host" "cd $dest && export NODE_PATH=\${NODE_PATH:-/root/src/node_modules} && $*"
