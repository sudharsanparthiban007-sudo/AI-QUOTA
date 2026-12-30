# Limitly 2.0 | ChatGPT message tracker

Open https://limitly-rho.vercel.app/ and download the extension. Extract the ZIP into a permanent folder. Enable Developer mode in Chrome, Brave or Edge under Extensions and select Load unpacked. Choose the folder containing manifest.json. Refresh both the dashboard and ChatGPT in the same profile. Look for Extension connected, send a message and check for one Observed row. The toolbar button opens the dashboard.

## Upgrading
To keep V1 queues, replace the files inside the original unpacked extension directory and reload the extension. Accept access to the dashboard if prompted. Alternatively, let V1 finish syncing and disable it before loading the V2 folder. Never run both versions together. Use Export JSON on the Windows dashboard and Merge JSON on the web page for older SQLite history. This adds missing IDs and keeps the current target. Deletions are not propagated.

## Storage
The extension observes new user turns after a send gesture on chatgpt.com. It stores IDs and timestamps until the dashboard imports them locally. No message content is read. Browser profiles are independent. Clearing site data removes imported history. Removing the extension discards pending sends. Keep JSON exports private. Counts may be missed or duplicated if page markup changes. Personal targets do not represent official limits or billing.

## Optional Windows mirror
Enable the Windows connection under extension options to also queue new counts for SQLite. Upgrades from V1 keep this enabled. Run Start-Limitly.cmd with Node 26 and visit http://127.0.0.1:14767. Keep the terminal open for desktop delivery. Previously queued desktop sends retry about once per minute even if mirroring is later disabled. Other processes on the computer can access the loopback service.

## Verification and release
Run node --test test.js for server and simulated browser tests. Run powershell -File package-v2.ps1 to build the public ZIP for the existing Vercel project. Only index.html and the extension download belong in the deployment. Changing the production domain requires updating the dashboard origin and extension allowlist.
