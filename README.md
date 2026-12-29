# Devre

[Türkçe](README.tr.md)

An electric circuit simulator for learning, right in the browser. Plain HTML, CSS and JavaScript, with no build step and no dependencies. *Devre* is Turkish for "circuit".

![A logic gate circuit: one switch closed, the LED lit, the truth table in the side panel](docs/desktop-en.png)

- Battery, power supply, switch, push button, resistor, variable resistor, LED, bulb, motor and logic gates
- Voltage and current on every part, and dots on the wires that speed up with the current
- Plain explanations for short circuits, backwards LEDs, burned parts and more
- Example circuits, and missions that check a solution by running the circuit
- Labels on the canvas and names for parts
- Share links that contain the circuit itself, with no account or server
- Touch, mouse and keyboard support, in English and Turkish

<img src="docs/mobile-en.png" alt="A mission on a phone: setting the LED current with a variable resistor" width="280">

## Running it

```bash
npm start      # http://localhost:4310 (needs Python 3)
npm test       # needs Node.js 22
npm run zip    # dist/devre.zip with index.html at its root
```

The app uses ES modules, so opening `index.html` directly does not work; it needs an HTTP server. Any static host will do.

## Structure

- `js/engine/`: nodal analysis. `solver.js` knows nothing about parts; `circuit.js` turns the document into elements and works out the tips.
- `js/parts/`: terminals, elements, limits, settings and drawing of each part.
- `js/editor/`: document and history (`store`), SVG drawing (`view`), pointer and keyboard (`input`), wire paths (`route`), links (`share`).
- `js/lessons/`: example circuits and missions (each mission's `check` function verifies the solution). `lang/`: texts.

To add a part, create its file in `js/parts/`, register it in `js/parts/index.js`, and add its `part.*` and `about.*` texts to both files in `lang/`.

## Share links

The circuit is stored in the URL after `#d=`, which browsers do not send to the server. The format is defined in `js/editor/share.js`. If it changes, use a new format letter and keep reading the old one, so existing links still open. Data from links or storage must always go through `normalize` first.

## Simplifications

- Sources have 0.5 Ω internal resistance; wires and closed switches have 0.01 Ω. This keeps short circuits solvable.
- LEDs drop 2.0-3.2 V at 20 mA depending on colour, warn above 27 mA and burn out above 60 mA.
- Bulbs are 6 V, 0.5 W with a fixed resistance (a real filament's rises with heat) and blow above 1.25 W.
- Motors are a fixed 60 Ω load with speed proportional to voltage, and burn out above 18 V.
- Logic gates run on 2-15 V, switch at half the supply, have a 50 Ω output and 100 kΩ pull-downs on the inputs. There is no delay; gates in feedback loops are updated one at a time.
- Current is shown flowing from + to −. Direct current only, with no time-dependent behaviour.

## Embedding

The app works in an iframe with `sandbox="allow-scripts allow-same-origin"` when served from its own origin. Keep it free of `alert`, `confirm`, downloads, new windows and external requests.

## License

[MIT](LICENSE)
