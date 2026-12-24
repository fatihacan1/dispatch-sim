# Simulator, a tool for Dispatch

Puts the iOS Simulator of your Mac inside [Dispatch](https://github.com/fatihacan1/dispatch-app), beside the chat. You watch your app and touch it with the mouse, the wheel and the keyboard; your agents see the same screen and work on it through a local API.

**Mac only.** It shows the simulator that comes with Xcode. It is not a simulator of its own, and there is nothing in it for Windows, Linux or Android.

- **Live picture.** Up to 60 frames a second, and nothing is sent while the screen stands still.
- **Eyes for agents.** The texts and buttons on the screen with their places, and pictures of it.
- **Animations, frame by frame.** `POST /api/film` taps a button and writes the movement as one picture, with the time to the first movement, the frame rate and the stutters.
- **Hands for agents.** Tap by name, swipe, type, keys, home and lock, light and dark, install and launch apps, read their logs.

## Start

You need Xcode with an iOS simulator, Node.js 20, `brew install facebook/fb/idb-companion`, and `brew install ffmpeg` for the films.

```
npm install
npm run sim        # http://127.0.0.1:3280
npm test
```

In Dispatch add it under Extensions > Tools: command `npm run sim`, page `http://127.0.0.1:3280`. The API is explained at `GET /help`. The server listens on this computer only and refuses requests from other web pages.

## Thanks

`src/idb.proto` comes from [idb](https://github.com/facebook/idb), MIT License, Copyright (c) Meta Platforms, Inc. and affiliates.
