# 3D electronics lab

A 3D electronics simulator that runs in the browser. Place an ESP32 or Arduino, wire parts on a breadboard, write Arduino C++ code and press Run.

It includes an oscilloscope, a function generator and ready-made projects such as a solar fish feeder.

## Run it

It is a plain website, so there is nothing to build. Open `index.html` in a browser, or turn on GitHub Pages: Settings > Pages > Deploy from a branch > main > / (root) > Save.

It needs an internet connection, because it loads Three.js and CodeMirror from jsDelivr.

## Connect a real Telegram bot

1. In Telegram, open **@BotFather**, send `/newbot` and copy the token.
2. Open the lab (your website link, or `index.html` on your computer) and choose a project with the ESP32-CAM or the NodeMCU.
3. Open **Phone > Telegram > My real Telegram bot**, paste the token and press **Connect**.
4. Send the number you see to your bot. Now send `/menu`: buttons for photos, alerts, projects, parts, the serial monitor and more. `/help` lists every command.

You do this once: after that the lab connects by itself every time you open it in the same browser. You can also type any text, and it goes to your phone. The bot works while the page is open, also when it is behind other windows, and stops when you close the page or the computer sleeps. The token stays in your browser: never put it in these files.

## Add your own project

1. Build the circuit in the lab and write its code.
2. Press **Save / load**, then **Copy for GitHub**.
3. On GitHub, open `js/my-projects.js` and press the pencil (Edit).
4. Paste on the empty line under `PASTE NEW PROJECTS BELOW THIS LINE`.
5. Change `'New project'` to the name you want. Keep the quotes.
6. Press **Commit changes**. The website updates after 1 to 2 minutes. Reload it, and your project is in the list under "My own projects".

To delete a project, remove its line. If something goes wrong, open the file on GitHub, press **History**, and copy back the older version.

## What is in each file

| File | What it does |
|---|---|
| `js/my-projects.js` | Your own projects: the file to edit |
| `js/examples.js`, `js/robot.js`, `js/tp3.js` | The ready-made projects |
| `js/parts.js`, `js/models.js` | The parts: how they work, and how they look in 3D |
| `js/app.js`, `index.html`, `app.css` | The page, its buttons and its colours |
| `js/circuit.js`, `js/mcu.js`, `js/compiler.js` | The simulator: electricity, boards and Arduino code |
| `js/copilot.js`, `server.mjs` | Ask AI with GitHub Copilot |

## Ask AI with GitHub Copilot

A GitHub Pages website cannot use Copilot by itself, so the website hides Ask AI. To use it, run the lab on your own computer. You need [Node.js](https://nodejs.org) 22.12 or newer and a GitHub account with Copilot.

```
npm install
npm run login
npm start
```

Then open http://localhost:3000 and press **Ask AI**. The assistant sees your circuit and code, and it can add and wire parts for you.

- You sign in once. Each question counts towards your own Copilot allowance.
- Copilot only gets the lab's own tools. It cannot read your files or run commands.
- Do not put `server.mjs` on a public server, because strangers could then use your Copilot allowance.
- To choose a model, set `COPILOT_MODEL` before `npm start`.
