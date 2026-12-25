# Tesla 3D card for Home Assistant

Your Tesla in 3D on a Home Assistant dashboard. The car shows what your real car is doing: doors, windows, trunk and charge port open on the model, the wheels turn when you drive, and the buttons on the car work.

![The demo of the card](docs/images/demo.gif)

**[Read the full how-to](docs/how-to.md)**: linking your Tesla to Home Assistant, installing the card, examples and solving problems.

## What it shows

| | |
|---|---|
| ![Parked](docs/images/parked.jpg) Parked and locked, with folded mirrors | ![Driving](docs/images/driving.jpg) Driving, with the speed of the car |
| ![Charging](docs/images/charging.jpg) Charging at a station | ![Doors open](docs/images/doors-open.jpg) Doors, frunk and trunk |
| ![Heating](docs/images/heating.jpg) Seat and steering wheel heating | ![Low tires](docs/images/low-tires.jpg) Tire pressure warnings |
| ![Sentry mode](docs/images/sentry.jpg) Sentry mode, at the cameras | ![Touchscreen](docs/images/touchscreen.jpg) A working touchscreen in the car |

Drag to turn the car, and use the mouse wheel to zoom. The play button starts a demo of every state, which sends nothing to your car.

## Quick start

You need Home Assistant 2024.8 or newer with your car linked through the [Tesla Fleet](https://www.home-assistant.io/integrations/tesla_fleet/) integration. If it is not linked yet, start with [the how-to](docs/how-to.md#part-1-link-your-tesla-to-home-assistant).

**With an AI assistant:** copy [this prompt](examples/prompt.md) into your assistant. It installs the card, turns on the right entities and builds the complete dashboard for your car.

**By hand:**

1. Add `https://github.com/listenverycarefully/tesla-3d-card` to HACS as a custom repository of the type **Dashboard**, and download **Tesla 3D card**.
2. Add a card to your dashboard:

   ```yaml
   type: custom:tesla-3d-card
   prefix: model_3
   ```

`prefix` is the first part of the entity names of your car. For `sensor.model_3_battery_level` that is `model_3`.

## Downloads

| File | What it is |
|---|---|
| [tesla-3d-card.js](https://github.com/listenverycarefully/tesla-3d-card/raw/main/dist/tesla-3d-card.js) | The card |
| [tesla-model-3.txt](https://github.com/listenverycarefully/tesla-3d-card/raw/main/dist/tesla-model-3.txt) | The 3D model; it goes in the same folder as the card |
| [card.yaml](examples/card.yaml) | The smallest example |
| [scripts.yaml](examples/scripts.yaml) | Two scripts that make commands more reliable; optional for the card, needed for the complete dashboard |
| [dashboard.yaml](examples/dashboard.yaml) | A complete dashboard around the car |
| [prompt.md](examples/prompt.md) | A prompt that lets an AI assistant set it all up |
| [Everything as a zip](https://github.com/listenverycarefully/tesla-3d-card/archive/refs/heads/main.zip) | All files, with the source code |

## Options

| Option | Required | What it does |
|---|---|---|
| `prefix` | yes | The first part of the entity names of your car |
| `color` | no | The paint, as a CSS color such as `"#8c0f14"` |
| `entities` | no | Other names for separate entities, see [the how-to](docs/how-to.md#entities-with-other-names) |

## Good to know

- The model is a Model 3 from before the 2024 update. The card also works with other Teslas, but the picture stays that Model 3, with the steering wheel on the left.
- It is used daily with the Tesla Fleet integration. Teslemetry and Tessie have nearly the same entities and the card knows their different names, but it has not been tried with a car on those services.
- The frunk is display only. The card has no way to open it.
- The map on the touchscreen is a fixed picture of Amsterdam Centraal. The position of your car is not shown.

## License

The code is under the [MIT license](LICENSE). The 3D model and the map have their own licenses, see [CREDITS.md](CREDITS.md).

This is a hobby project. It is not made, supported or approved by Tesla. Tesla and Model 3 are trademarks of Tesla, Inc.
