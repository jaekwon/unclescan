# Tests run on the test machine: set UNCLESCAN_DEV_HOST (and UNCLESCAN_DEV_KEY) as tools/devbox.sh says.
XVFB = xvfb-run -a -s "-screen 0 1500x1200x24"

.PHONY: test unit e2e shots icons store zip
test: unit e2e
unit:   ## what the reader makes of listing text
	tools/devbox.sh 'node --test tests/origin.test.js'
e2e:    ## the extension in a real Chrome against the stand-in store (no request leaves the machine)
	tools/devbox.sh '$(XVFB) node tests/e2e.js'
shots:  ## the same, leaving pictures in tests/out on the test machine
	tools/devbox.sh 'UNCLESCAN_SHOTS=1 $(XVFB) node tests/e2e.js'
icons:  ## redraw extension/icons on the test machine and copy them back
	tools/devbox.sh 'node tools/icons.js'
	tools/devbox.sh --fetch extension/icons/
store:  ## the Chrome Web Store pictures (store/*.png), drawn on the test machine and copied back
	tools/devbox.sh '$(XVFB) node tools/store.js'
	tools/devbox.sh --fetch store/
zip:    ## the package for the Chrome Web Store: the extension, with its licence beside the manifest
	rm -f unclescan.zip
	cd extension && zip -qr ../unclescan.zip . -x '.*'
	zip -q unclescan.zip LICENSE.md
