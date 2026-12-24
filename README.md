# Simulator, a tool for Dispatch

Puts the iOS Simulator of your Mac, or an Android phone, inside [Dispatch](https://github.com/fatihacan1/dispatch-app), beside the chat. You watch your app and touch it with the mouse, the wheel and the keyboard; your agents see the same screen and work on it through a local API.

**Made for the Mac.** It shows the simulator that comes with Xcode and the Android emulator from Google; it is not a simulator of its own. On Windows and Linux there is no iOS Simulator, and the Android side has not been tried there yet.

- **Live picture.** Up to 60 frames a second (about 30 on Android), and nothing is sent while the screen stands still.
- **Eyes for agents.** The texts and buttons on the screen with their places, and pictures of it.
- **Animations, frame by frame.** `POST /api/film` taps a button and writes the movement as one picture, with the time to the first movement, the frame rate and the stutters.
- **Hands for agents.** Tap by name, swipe, type, keys, home, back and lock, light and dark, install and launch apps, read their logs.

## Start

You need Xcode with an iOS simulator, Node.js 20, `brew install facebook/fb/idb-companion`, and `brew install ffmpeg` for the films.

```
npm install
npm run sim        # http://127.0.0.1:3280
npm test
```

In Dispatch add it under Extensions > Tools: command `npm run sim`, page `http://127.0.0.1:3280`. The API is explained at `GET /help`. Every project has a phone of its own: put `/p/<project folder>` before a path, and two projects work side by side without touching each other's phone. The server listens on this computer only and refuses requests from other web pages.

### Android

Only the SDK is needed, about 6 GB, not Android Studio. If you have Android Studio, its phones are in the list already.

```
brew install openjdk@21 && brew install --cask android-commandlinetools
export JAVA_HOME=$(brew --prefix openjdk@21)/libexec/openjdk.jdk/Contents/Home
sdkmanager --sdk_root=$HOME/Library/Android/sdk platform-tools emulator "system-images;android-36;google_apis;arm64-v8a"
```

Without a phone of your own the tool makes one from the newest finished Android image. The first start takes a minute or two.

## Thanks

`src/idb.proto` comes from [idb](https://github.com/facebook/idb), MIT License, Copyright (c) Meta Platforms, Inc. and affiliates.
