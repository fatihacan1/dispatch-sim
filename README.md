# Simulator, a tool for Dispatch

The iOS Simulator beside the chat. You watch the app and touch it with the mouse, the wheel and the keyboard; the agents see the same screen through a local API: its text, pictures of it, and its animations frame by frame.

Mac only. Needs Xcode with an iOS simulator, Node.js 20, `brew install facebook/fb/idb-companion`, and ffmpeg for the films.

    npm install
    npm run sim        # http://127.0.0.1:3280, the API is explained at /help
    npm test

`src/idb.proto` comes from [idb](https://github.com/facebook/idb) (MIT License, Meta Platforms).
