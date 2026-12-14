# JCI Cast — Windows Monitor Player

Lightweight Windows desktop application for Display Partner businesses in the **JCI Tirupati Innovations Digital Advertising Network**.

## Features

- **Auto-starts with Windows** on login (zero manual steps after computer restarts).
- **Automatic Secondary Monitor Lock:** Opens borderless fullscreen strictly on Monitor 2 without stealing mouse/keyboard focus from Monitor 1. Auto-recovers if Monitor 2 is unplugged and reconnected.
- **Local Disk Media Cache (`SHA-256` Verified):** Downloads each creative once into `%APPDATA%\JCI Cast Player\media-cache` and plays directly from disk — continues looping smoothly even during broadband outages.
- **System Tray Control:** Right-click the tray icon anytime to switch monitors, sync playlist immediately, toggle Windows startup, re-pair, or quit.
- **Display Sleep Prevention:** Uses Electron `powerSaveBlocker` so Windows doesn't sleep the ad monitor during business hours.

## Partner One-Time Setup (Windows)

1. Connect the second monitor and press **`Win + P`** → select **`Extend`**.
2. Run **`JCI-Cast-Player-Setup-1.0.0.exe`**.
3. Enter the **6-character pairing code** generated in the JCI Cast Dashboard → **Display Monitors**.
4. Done! Ads automatically appear fullscreen on Monitor 2 and resume after every Windows reboot.

## Building & Releasing a New Windows `.exe`

GitHub Actions automatically builds `JCI-Cast-Player-Setup-*.exe` and `JCI-Cast-Player-Portable-*.exe` on a Windows runner:

- Every push to `apps/player-windows/**` uploads downloadable `.exe` files under **GitHub → Actions → Build Windows Monitor Player**.
- Pushing a release tag creates a public download under **GitHub → Releases**:
  ```bash
  git tag player-v1.0.0
  git push origin player-v1.0.0
  ```
