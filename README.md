# Whisperwind City

An offline, single-player fantasy city exploration game for Linux desktop.

## Download for Linux

Get the latest x86_64 AppImage from the [GitHub Releases page](https://github.com/gatauatuhai/whisperwind-city-game/releases/latest). Once downloaded, make it executable and launch it:

```sh
chmod +x WhisperwindCity-*.AppImage
./WhisperwindCity-*.AppImage
```

The packaged game runs locally and does not need an internet connection.

## Play from source

```sh
npm install
npm run desktop
```

## Build Linux packages

```sh
npm run package:linux
```

The Linux x86_64 AppImage is written to `release/`. Run it with:

```sh
chmod +x release/WhisperwindCity-0.0.0-x86_64.AppImage
./release/WhisperwindCity-0.0.0-x86_64.AppImage
```

If your Linux system does not have FUSE 2, launch it with `APPIMAGE_EXTRACT_AND_RUN=1 ./release/WhisperwindCity-0.0.0-x86_64.AppImage`.

## Controls

- Arrow keys to move (camera-relative, with smooth acceleration)
- Shift to run
- Hold and drag the mouse to rotate the camera
