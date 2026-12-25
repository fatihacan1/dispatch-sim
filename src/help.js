const WINDOWS = `ON WINDOWS there is only Android; no iPhone, so leave "platform" out. Full paths look like "C:/folder/x.png": forward slashes need no care in JSON.
Send JSON from a file (curl.exe -d "@body.json") when it holds letters like ş or ğ: the shell may change them on the way.

`;
export const HELP = (port, project) => `Simulator: an iPhone (the iOS Simulator) or an Android phone (Google's emulator) on this computer, with the same calls. The user watches it beside the chat and can touch it too.

BASE  http://127.0.0.1:${port}/p/${project || 'PROJECT'}   no token, JSON in and out. Put it before every path below.
PROJECT is the name of your project's folder: ${process.platform === 'win32' ? 'the last part of the folder that holds .dispatch (in PowerShell: Split-Path (Split-Path $env:DISPATCH_HOME) -Leaf)' : 'basename "$(dirname "$DISPATCH_HOME")"'}. Every project has a phone of its own, so two projects never touch each other's:
the first call gives yours a free one, starts it, and keeps it for the next time. A second phone for the same project (iPhone and Android at once): PROJECT-android. An iPhone Duo beside the iPhone: PROJECT-duo, with {"device":"iPhone Duo"} at the first boot. Only these endings belong to PROJECT: -android -ios -duo -ipad -test -tester -2; the user's page follows the work between them.
The page of the user follows the work by itself, from PROJECT to PROJECT-android and back. Keep one platform in each of the two: do not switch PROJECT itself back and forth.
Places are in points from the top left, the same as in the pictures of /api/look.

${process.platform === 'win32' ? WINDOWS : ''}ONE PHONE, IN SIGHT. Everything you do on a phone goes through this tool, so the user sees it. Do not open Simulator.app, do not boot a second simulator with simctl, xcodebuild
or Expo, and do not start an idb of your own: a phone in the background eats memory and nobody sees it. "npx expo run:ios --device ID" with the id from GET /api/state?full=1 builds for the
phone that is on here. Another phone only for a reason (iPhone and Android side by side, another size the task needs), started here as PROJECT-android, PROJECT-duo and so on; POST /api/shutdown
to that room when you are done with it. The one the user watches stays on.

HOW TO WORK
1. POST /api/boot {}                      starts the simulator used last (or {"device":"iPhone 17 Pro"}, or {"platform":"android"} or "ios"). One that is on already is used as it is.
2. POST /api/install {"app":"/full/path/My.app"} then POST /api/launch {"app":"com.example.app","fresh":true}
   Android: "app" is an .apk, and to launch it the package name.
   An Expo or React Native app: build and start it the usual way (npx expo run:ios, npx expo run:android); it appears here by itself.
3. GET /api/screen                        what is on the screen, a line each: Button "Settings" @206,239 is the kind, the words and the place to tap. Cheap: use it before a picture. ?full=1 for JSON with sizes.
4. POST /api/look {"to":"/full/path/x.png"}  a picture, one pixel per point; "size":"full" for all pixels. Open it and judge the design with your own eyes.
5. Act, then look again:
   POST /api/tap {"label":"Settings"}     or {"id":"..."} or {"x":200,"y":400}; "hold":1 for a long press. Waits up to "wait" seconds (3) for the label.
   POST /api/type {"text":"Merhaba","label":"Name","enter":true}   label is the field to tap first; leave it out when the cursor is there.
   POST /api/swipe {"direction":"up"}     up scrolls down. Or {"from":[200,600],"to":[200,200],"seconds":0.4}
   POST /api/key {"key":"backspace","times":5}   enter escape backspace tab space up down left right
   POST /api/button {"button":"home"}     home lock side siri volume-up volume-down; Android: back home recents lock volume-up volume-down
   POST /api/open {"url":"myapp://chat"}  a link or a deep link
   POST /api/turn {"to":"side"}         upright or side; an iPhone Duo also "open": true or false
   POST /api/look-mode {"mode":"dark"}    dark light toggle: look at both
   POST /api/stop {"app":"com.example.app"}

SEE AN ANIMATION
POST /api/film {"to":"/full/path/x.png","seconds":1.2,"do":{"action":"tap","label":"Settings"}}
   Films while it does that (tap swipe key button launch open type look-mode; leave "do" out to only watch) and writes up to 24 frames ("frames", 12) side by
   side, left to right, top to bottom. "at" is the time of each in ms after the touch; "first" and "last" say when it began and ended to move; "stutters" are
   places where a picture stood longer than 50 ms in the middle of a movement. The film itself sees at most 60 pictures a second. Shorten "seconds" to look closer.

GET /api/state     the simulators, and the one in use.   GET /api/apps   what is installed ("own": true is not from Apple).
GET /api/logs?app=MyApp&seconds=30&has=error   what the app logged (its process name; on Android its package name): the last 40 lines, repeats said once. "has" keeps lines with that word, lines=200 more of them, full=1 whole lines.
ANDROID
It uses the Android SDK in its usual place (ANDROID_HOME, or where Android Studio puts it) and the phones made there. Without one it makes "Android Phone" from the
newest finished system image. The first start takes a minute or two. Not there yet? With the user's OK:
On Windows (x64), about 2.4 GB to download and 6 GB on the disk, without Android Studio and Java. It answers when it is done:
  POST /api/setup {"accept":true}
On a Mac, about 6 GB:
  brew install openjdk@21 && brew install --cask android-commandlinetools
  export JAVA_HOME=$(brew --prefix openjdk@21)/libexec/openjdk.jdk/Contents/Home
  sdkmanager --sdk_root=$HOME/Library/Android/sdk platform-tools emulator "system-images;android-36;google_apis;arm64-v8a"
The user reads and accepts Google's licence. Building an app with Gradle also needs JAVA_HOME and ANDROID_HOME, and fetches what else it needs.

POST /api/shutdown for PROJECT itself only when the user asks: they may be using it. A second phone you started yourself you also turn off.
{"ok":false,"error":"..."} says what went wrong. Typing uses the simulator's clipboard.
`;
