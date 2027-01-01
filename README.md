# Limitly 5.2.0 for Windows

This local-first build uses Node.js 26, SQLite, a Windows .NET Framework helper, and an Edge app window with a browser fallback. It keeps the hosted counter independent. There is no mandatory cloud account. No AI models run locally.

Vercel builds the dashboard and matching extension from source with node build-web.js. Only dist is published. For manual upload, run package-v2.ps1 to build the versioned Vercel ZIP with the matching extension. Deploy only that ZIP to the web host. Keep desktop files local.

## Local Codex credits

The Windows overview checks the last 1 MiB of each of the six most recently modified Codex session logs while visible. Only Codex rate-limit fields are returned. No conversation is stored or sent. Extra credits and plan percentages are separate. The latest local account can differ from the browser account. Readings older than 15 minutes are marked stale. The paired extension checks every two minutes while desktop pairing and plan tracking are enabled. No provider page opens.

## Toolbar credits

In Connection settings enable individual sites under Read credits during normal use. Refresh existing tabs once. The extension looks for explicit English credit balances in header, navigation, and toolbar controls outside chat regions. Unchanged visible labels are rechecked every minute. Missing or conflicting values do not produce a new reading. Stale observations remain dated. No usage tab is opened. This option is separate from visible usage watching.

## Chat activity

Enable Claude and Gemini separately in extension settings, then reload chat tabs. A trusted send gesture and a new user turn are both required. The daily target covers all observed chats. Manual web entries are assigned to ChatGPT. This is an activity count, not a credit balance.

## Web prompt meter

Enter a draft, task and output cap. The three values show low, typical and high scenarios using UTF-8 size and a fraction of the output cap. Input and output prices are USD per million tokens. Enter a credit rate only when the provider uses a fixed rate per thousand combined tokens. The browser stores neither drafts nor rates. The desktop meter additionally supports calibrated historical bands.

## Encrypted team sync

In the Windows app, open Team. Each participant selects a profile, a unique alias and the same local folder synced by a service they trust. Agree on a strong shared passphrase separately. The first writer sets the passphrase for an empty folder. Keep one browser profile per device. Up to 20 device snapshots are supported. The app refreshes once per minute while open. Snapshots include alias, device and event IDs, last sync time, provider and daily activity counts. All passphrase holders can read and modify them. Keep folder membership restricted. Disconnect stops sync but leaves shared files in place. Remove old device snapshots through the folder when needed. No peer rows enter the local ledger.

## Windows 11 ARM64 and background mode

Use Node.js 26 ARM64 on Snapdragon, or x64 on Intel and AMD. The launcher reports the runtime architecture. The native bridge compiles as AnyCPU and requires .NET Framework 4.8.1 on ARM. Run Start-Background.cmd instead of Start-Limitly.cmd to keep the paired desktop receiver running minimized without opening the dashboard. Restore the console for the private dashboard link or press Ctrl+C there to stop. Nothing starts automatically at sign-in. ARM hardware testing is pending.

## Android home screen app

Open https://limitly-rho.vercel.app/ in Chrome on Android. Use Install app or the browser menu to add to the home screen. After Offline access ready appears the dashboard and prompt meter can open offline. Browser storage is local to each device. No Android-wide message capture is included.

## Phone snapshot

On the hosted dashboard in the paired browser, expand Sync phone & laptop. Use a unique 12+ character passphrase, save the encrypted file and transfer it to your phone. Open the file on the phone under the same section with the passphrase. Only today’s totals and the latest quota readings are included. A saved copy stays encrypted in browser storage. Lock hides the open snapshot. Forget removes the browser copy.

## Optional Google Drive sync

Enable the Google Drive API and create a Google OAuth Web client with https://limitly-rho.vercel.app as an authorized JavaScript origin. Configure LIMITLY_GOOGLE_CLIENT_ID in the Vercel build environment and redeploy, or enter that same public client ID on both devices. Never enter client secrets. Sign into the same Google account with the same snapshot passphrase. Choose Publish on one laptop and View on the phone. Sync runs while the page is visible and authorized. The Drive app data folder contains one encrypted snapshot. Lock disconnects, leaving the remote file intact. Reconnect after token expiry.

## Phone alerts

Enable phone alerts in Sync phone & laptop to see new low-balance notifications while the page is open. Only readings less than 15 minutes old with a valid window qualify. Alerts and the quota cards are part of the web app. There is no native Android launcher widget or background push service.

## Start

1. Install Node 26 on Windows x64 or Windows 11 ARM64. Git for Windows is needed only for version management and Git tests. Extract the complete release before running it.
2. Run Start-Limitly.cmd from the project to keep the current extension path. Alternatively, Install-Limitly.cmd creates a versioned copy under %LOCALAPPDATA%\Limitly\releases. Start that copy from its own directory. The Windows .NET Framework compiler builds the helper from source.
3. Keep the console open. The private session link opens the same dashboard in a regular browser. Do not share the link. Ctrl+C stops the app. Only one version can use port 14767 at once.
4. Use Providers to set the latest active account per service. Select the correct profile, account and model before enabling the extension. Pending observations are assigned when delivered. Drain the queue before changing accounts. An account pause holds future deliveries.
5. Load the extension directory as an unpacked extension in Brave, Edge or Chrome. Reload an existing installation in place, approve the new permissions if appropriate and refresh provider tabs. Do not enable two copies. Copy its ID, run Pair-Browser.cmd, enter the browser name and ID, then enable the Windows connection in extension options. Pair one profile at a time. Unpair-Browser.cmd removes the per-user host registration. Disable the desktop connection before unpairing.
6. To uninstall, unpair first and remove the extension through the browser. Run Uninstall-Limitly.cmd from the installed folder. App data and modified files stay on disk. Clear saved keys in Settings before uninstalling if desired.

## What to expect

- ChatGPT messages are inferred from trusted composer actions and page state. Counts can miss or duplicate sends. Test one ordinary message and check for one Observed row. The extension popup displays pending desktop deliveries. An exclamation mark means delivery or storage trouble.
- Open Limitly on Gemini Usage, Claude Settings / Usage, or Antigravity Settings / Usage. Automatic checks are optional per site in extension settings. Readings require a visible supported panel in the same browser profile. Claude can require a paid plan. Unknown resets stay unknown. Browser history is shared across accounts in one profile.
- The Vercel dashboard remains a separate browser counter. The Windows app uses the SQLite ledger in %LOCALAPPDATA%\Limitly. The original project's V2 database is copied on first direct startup if present. A separate install cannot discover an unrelated project's old database.
- Images supports manual counts and observed ChatGPT uploads and generated images. After a confirmed send the extension looks for new labeled images for up to five minutes. Reloaded turns and layout changes can affect totals. It never reads image contents or filenames. Analytics counts logged activity only. Missing quota is unknown. Forecasting uses two growing observations with the same reset time. Optional browser notifications use the latest known quota readings at 80%, 90% and 95% and remind you when recorded resets pass. No provider tabs are opened. Desktop alerts are on-screen and the overview refreshes every 15 seconds.
- Prompt Meter saves predicted numeric ranges, never the draft. Five comparable outcomes are needed for historical bands. The separate official count form sends your text only after confirmation. The selected model must be valid for the configured API. No attachments are read.
- Costs use supplied dated rates and currency. Bills, estimates and subscriptions stay separate. Remove an obsolete recurring fee when replacing it. Set model to Organization for organization-level budgets. Do not duplicate imported bills with manual entries. Billing supports complete UTC days and optional hourly refresh of yesterday during the session.
- Team profiles are local report groupings. Export JSON/CSV contains private labels and history. JSON imports are marked Manual. Settings exports encrypted records up to 5.5 MB before encryption. This excludes extension queues, API keys and pairing. Restore merges missing IDs. Save a backup before applying retention or changing versions.
- No background telemetry. Provider credentials use Windows DPAPI for the current user. Other processes running as the same user may access local data. Explicit count and billing requests use fixed provider hosts. API access and billing permissions depend on the account.

## Releases and recovery

The original workspace uses .history as its Git directory. Run git --git-dir=.history --work-tree=. status there. A conventional clone uses ordinary Git commands. For local releases run checkpoint.ps1 with a new vX.Y.Z and description from PowerShell 7. It checks compilation, the launcher and tests, then creates a commit, annotated tag and bundle. A failed network push leaves local recovery intact.

Publish-GitHub.cmd publishes main and all reachable annotated tags to https://github.com/sudharsanparthiban007-sudo/AI-QUOTA.git without force and verifies remote hashes. Review public contents before sharing. It needs network access and an authorized GitHub login. Restore-Version.cmd lists versions and creates a new sibling folder at the chosen tag without overwriting this folder. The release ZIP contains a Git bundle, so restore also works offline after extraction. Git restores source only. Back up usage separately.

## Verification boundaries

Run build-host.cmd, node launch.js --check, then node --test test.js. Tests include a temporary SQLite ledger, authenticated HTTP, simulated browser and API inputs, Windows credential operations, installation and offline Git recovery. The browser-to-host registration, live provider layouts, actual billing permissions, full visual browser test and clean machine behavior need separate validation. This is a candidate build. Store review, a signed installer, native Tauri/Rust and React migration, and optional LAN synchronization are not included.

Reference endpoints are documented at https://developers.openai.com/api/reference/resources/responses/subresources/input_tokens/methods/count , https://platform.claude.com/docs/en/build-with-claude/token-counting , https://ai.google.dev/api/tokens , https://platform.claude.com/docs/en/manage-claude/usage-cost-api and https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging .

## 3.14 · Shared Codex and ChatGPT allowance

In Brave, Chrome or Edge reload the extension from this release and refresh existing tabs. Open https://chatgpt.com/settings/usage?tab=overview while signed in. Keep that page visible until the plan limits appear. Open the Limitly popup or https://limitly-rho.vercel.app/ in the same profile to view both windows. The dashboard panel is supplied by the extension and does not require a Vercel deployment or a local server. The separate ChatGPT in-app browser does not share Brave extension data.

The English usage page shows a shared allowance. The adapter only matches 5-hour and weekly limit labels with an explicit percentage left, remaining or used. Alerts are displayed at 80, 90 and 95 percent used. The browser keeps up to 500 changes and displays the latest 20. Switch off capture or clear history in extension options. Browser profiles should each use one account. If paired, new readings also go to the Windows app as Codex quota records. The web panel and desktop show last observed data. Reopen or reload Usage to refresh. Countdown timestamps derived from rounded durations are approximate. Expired snapshots need a new reading. No hidden API, cookies or prompt content are used by this adapter.


## Connect accounts

Open Connections in the hosted dashboard with the v5 extension. Choose providers in extension options. Check connections verifies enabled sites, registered scripts and permissions. With desktop pairing enabled, it checks the Windows bridge and looks for CLI launchers on PATH without starting them. Recheck after changing settings. Expand each row to see setup details. Current describes a reading, not authentication. Phone users can unlock a snapshot below the wizard.

## Optional direct desktop limits

Use the updated Windows bridge and extension, enable Windows pairing, plan tracking and Desktop quota refresh. Restart the browser after setting environment variables. The paired browser checks every two minutes. Desktop and browser accounts can differ.

- Codex requires a signed-in official CLI. Set the user environment variable LIMITLY_CODEX_EXE to its absolute codex.exe path. The bridge uses app-server account/rateLimits/read and falls back to timestamped local sessions if unavailable.
- Claude Code can run node "D:/ai quota/local-quota.js" --claude as its statusLine command (adjust the path to your installation). This replaces the displayed status line if configured. It saves only reported usage percentages, reset times and the observation time under ~/.limitly/claude.json. Remove the command and that file to stop collection. The bridge reads this file only with desktop refresh enabled.

With normal-use monitoring enabled, already-open background tabs can report changed quota controls. Unchanged hidden labels do not renew timestamps. Sleeping tabs may pause updates. Closed tabs cannot supply data.

Antigravity CLI (experimental, Windows): enable the separate Antigravity CLI switch in Desktop quota refresh with plan tracking and pairing enabled. The helper runs ~/.gemini/bin/agy.exe usage every two minutes, reads recognized remaining percentages only and discards the output. Check Connections for failures. A CLI account can differ from a browser account. Gemini model quotas here belong to Antigravity only.
