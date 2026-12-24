# YouTube Music Mod

An unofficial Windows and Linux desktop wrapper for the official [YouTube Music](https://music.youtube.com/) website. It adds installable desktop shortcuts, CSS themes, and Discord Rich Presence.

## Features

- Windows installer and Linux AppImage
- Nine built-in themes, with Christmas selected by default
- Import and manage CSS themes from the in-app theme picker
- Discord Rich Presence with the current track and playback progress
- Ad and tracking filter lists
- Linux desktop and application-menu shortcuts created on first launch

## Install

Download the Windows installer or Linux AppImage from the [GitHub Release](https://github.com/nemenha/youtube-music-mod/releases/tag/Release).

- **Windows:** run `YouTube-Music-Mod-Setup.exe` and follow the installer.
- **Linux:** make `YouTube-Music-Mod.AppImage` executable in its Properties, then open it. On first launch, it adds desktop and application-menu shortcuts.

## Use

Open YouTube Music Mod and sign in through YouTube Music. Press **Ctrl+Shift+Y** to choose a theme, import a CSS file, or open the themes folder.

The built-in themes are Christmas, Catppuccin Mocha, Dracula, Nord, Rose Pine, Pitch Black, Gruvbox, Frosted Aurora, and Tokyo Night. The interface keeps YouTube Music's original button and song artwork shapes, with translucent navigation and player surfaces and subtle hover motion.

## Development

Requires Node.js and npm.

```sh
npm install
npm start
```

Build the distributables with:

```sh
npm run dist:linux
npm run dist:win
```

Files are written to `dist/`. The Linux AppImage registers desktop and application-menu entries when launched. The Windows installer creates desktop and Start Menu shortcuts.

## Automatic updates

Packaged installs check for updates in the background after startup and periodically while open. Updates download silently and install when the app closes. Each push to `main` builds both installers and refreshes the GitHub Release with the update metadata.

## Discord Rich Presence

Discord's desktop app must be running with activity sharing enabled. The default Discord application ID is in `src/config.js`; it can be overridden with the `DISCORD_CLIENT_ID` environment variable or the generated `config.json` in the app's user data folder.

## License

This project is independent and is not affiliated with Google or YouTube. See [LICENSE](LICENSE) for the project license.
