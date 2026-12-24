export const HELP = port => `Simulator: the iOS Simulator of this Mac. The user watches it beside the chat and can touch it too. Base http://127.0.0.1:${port}, no token, JSON in and out.
Places are in points from the top left, the same as in the pictures of /api/look.

HOW TO WORK
1. POST /api/boot {}                      starts the simulator used last (or {"device":"iPhone 17 Pro"}). One that is on already is used as it is.
2. POST /api/install {"app":"/full/path/My.app"} then POST /api/launch {"app":"com.example.app","fresh":true}
   An Expo or React Native app: build and start it the usual way (npx expo run:ios); it appears here by itself.
3. GET /api/screen                        what is on the screen as text: type, label, value, id, x, y. Cheap: use it before a picture.
4. POST /api/look {"to":"/full/path/x.png"}  a picture, one pixel per point; "size":"full" for all pixels. Open it and judge the design with your own eyes.
5. Act, then look again:
   POST /api/tap {"label":"Settings"}     or {"id":"..."} or {"x":200,"y":400}; "hold":1 for a long press. Waits up to "wait" seconds (3) for the label.
   POST /api/type {"text":"Merhaba","label":"Name","enter":true}   label is the field to tap first; leave it out when the cursor is there.
   POST /api/swipe {"direction":"up"}     up scrolls down. Or {"from":[200,600],"to":[200,200],"seconds":0.4}
   POST /api/key {"key":"backspace","times":5}   enter escape backspace tab space up down left right
   POST /api/button {"button":"home"}     home lock side siri volume-up volume-down
   POST /api/open {"url":"myapp://chat"}  a link or a deep link
   POST /api/look-mode {"mode":"dark"}    dark light toggle: look at both
   POST /api/stop {"app":"com.example.app"}

SEE AN ANIMATION
POST /api/film {"to":"/full/path/x.png","seconds":1.2,"do":{"action":"tap","label":"Settings"}}
   Films while it does that (tap swipe key button launch open type look-mode; leave "do" out to only watch) and writes up to 24 frames ("frames", 12) side by
   side, left to right, top to bottom. "at" is the time of each in ms after the touch; "first" and "last" say when it began and ended to move; "stutters" are
   places where a picture stood longer than 50 ms in the middle of a movement. The film itself sees at most 60 pictures a second. Shorten "seconds" to look closer.

GET /api/state     the simulators, and the one in use.   GET /api/apps   what is installed ("own": true is not from Apple).
GET /api/logs?app=MyApp&seconds=30   what the app logged (its process name).
POST /api/shutdown only when the user asks: they may be using it.
{"ok":false,"error":"..."} says what went wrong. Typing uses the simulator's clipboard.
`;
