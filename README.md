# Simulator, a tool for Dispatch

Puts the iOS Simulator of your Mac, or an Android phone on Mac and Windows, inside [Dispatch](https://github.com/fatihacan1/dispatch-app), beside the chat. You watch your app and touch it with the mouse, the wheel and the keyboard; your agents see the same screen and work on it through a local API.

It shows the simulator that comes with Xcode and the Android emulator from Google; it is not a simulator of its own. **On the Mac** you have both. **On Windows** there is Android only, because Apple's simulator runs on a Mac alone. Linux has not been tried yet.

- **Live picture.** Up to 60 frames a second (about 30 on Android), and nothing is sent while the screen stands still.
- **Eyes for agents.** The texts and buttons on the screen with their places, and pictures of it.
- **Animations, frame by frame.** `POST /api/film` taps a button and writes the movement as one picture, with the time to the first movement, the frame rate and the stutters.
- **Hands for agents.** Tap by name, swipe, type, keys, home, back and lock, light and dark, install and launch apps, read their logs.

## Start

On Windows you need Node.js 20, and `winget install Gyan.FFmpeg` for the films. On the Mac: Xcode with an iOS simulator, Node.js 20, `brew install facebook/fb/idb-companion`, and `brew install ffmpeg` for the films.

```
npm install
npm run sim        # http://127.0.0.1:3280
npm test
```

In Dispatch add it under Extensions > Tools: command `npm run sim`, page `http://127.0.0.1:3280`. The API is explained at `GET /help`. Every project has a phone of its own: put `/p/<project folder>` before a path, and two projects work side by side without touching each other's phone. The server listens on this computer only and refuses requests from other web pages.

### Android on Windows

Press **Install Android** in the tool. It downloads the three pieces a phone needs from Google (2.4 GB, about 6 GB on the disk): adb, the emulator and Android 16. Android Studio and Java are not needed. The versions are fixed and checked, and nothing updates by itself. An SDK you already have is used and only gets what it lacks. The first start takes a minute or two, later ones about half a minute.

Windows has to lend the emulator the processor. If it does not, the tool says so: switch on "Windows Hypervisor Platform" under "Turn Windows features on or off" and restart.

### Android on the Mac

Only the SDK is needed, about 6 GB, not Android Studio. If you have Android Studio, its phones are in the list already.

```
brew install openjdk@21 && brew install --cask android-commandlinetools
export JAVA_HOME=$(brew --prefix openjdk@21)/libexec/openjdk.jdk/Contents/Home
sdkmanager --sdk_root=$HOME/Library/Android/sdk platform-tools emulator "system-images;android-36;google_apis;arm64-v8a"
```

Without a phone of your own the tool makes one from the newest finished Android image. The first start takes a minute or two.

## Thanks

`src/idb.proto` comes from [idb](https://github.com/facebook/idb), MIT License, Copyright (c) Meta Platforms, Inc. and affiliates.
