# How to put your Tesla in 3D on Home Assistant

This guide starts with a Tesla that is not linked yet and ends with a dashboard like this one.

![The card with the car parked](images/parked.jpg)

- [How it fits together](#how-it-fits-together)
- [What you need](#what-you-need)
- [Let an AI assistant do it](#let-an-ai-assistant-do-it)
- [Part 1: link your Tesla to Home Assistant](#part-1-link-your-tesla-to-home-assistant)
- [Part 2: install the card](#part-2-install-the-card)
- [Part 3: put the car on your dashboard](#part-3-put-the-car-on-your-dashboard)
- [Examples](#examples)
- [What you see and what you can do](#what-you-see-and-what-you-can-do)
- [Solving problems](#solving-problems)
- [Changing the card yourself](#changing-the-card-yourself)

## How it fits together

```mermaid
flowchart LR
  car[Your Tesla] <--> tesla[Tesla Fleet API]
  tesla <--> ha[Home Assistant<br>Tesla Fleet integration]
  ha <--> card[Tesla 3D card<br>on your dashboard]
```

The card talks only to Home Assistant. Home Assistant talks to Tesla, with keys that you make yourself in part 1. Nothing goes to the maker of this card.

## What you need

- Home Assistant 2024.8 or newer. The menu names below are those of Home Assistant 2026.12 and can differ a little in other versions.
- A Tesla account with a verified email address, and the Tesla app on your phone (Android or iPhone) with your car in it.
- A web address (domain) with https on which you can put one small file. The address of your own Home Assistant can work, if you reach it from the internet on the normal https port 443.
- About an hour, most of it for part 1.

**Costs.** At the time of writing (December 2026) Tesla gives a credit of 10 dollars a month for personal use of its API. The integration asks for data every 10 minutes while the car is awake to stay within that for most users. You can follow your use in the [Tesla developer dashboard](https://developer.tesla.com/en_US/dashboard).

### Another way: a service that does part 1 for you

[Teslemetry](https://www.home-assistant.io/integrations/teslemetry/) and [Tessie](https://www.home-assistant.io/integrations/tessie/) are paid services with their own Home Assistant integration. You then need no developer account and no domain. The card knows the names those integrations use, but it has only been used with a real car through Tesla Fleet. If you choose one, follow its page and continue with [step 6](#step-6-turn-on-the-entities-that-are-off).

## Let an AI assistant do it

Part 1 you do yourself, because it needs your Tesla account. Parts 2 and 3 can be done by an AI assistant: give it [this prompt](../examples/prompt.md).

## Part 1: link your Tesla to Home Assistant

These steps follow the [official Tesla Fleet page](https://www.home-assistant.io/integrations/tesla_fleet/). If something looks different, that page is right.

### Step 1: choose where your public key goes

Tesla checks a small file, your public key, at a fixed place on your domain:

```text
https://YOUR-DOMAIN/.well-known/appspecific/com.tesla.3p.public-key.pem
```

You have three choices:

| Choice | Good if |
|---|---|
| Home Assistant itself, with the app **NGINX Home Assistant SSL proxy** | You already use that app and reach Home Assistant from the internet on port 443 |
| Your own website | You can put files on a website with https |
| A key host such as [FleetKey.net](https://fleetkey.net) or [MyTeslaMate](https://app.myteslamate.com/fleet) | You have neither |

You get the file itself in step 4. For now you only need to know the domain.

### Step 2: make a Tesla developer application

On a computer, in the browser:

1. Go to [developer.tesla.com/request](https://developer.tesla.com/request), sign in and choose your account.
2. Fill in a name, a description and a purpose. "Home Assistant, personal use" is a clear purpose.
3. At the client details:
   - **OAuth Grant Type**: Authorization Code and Machine-to-Machine
   - **Allowed Origin URL**: your domain from step 1, such as `https://yourdomain.com/`
   - **Allowed Redirect URI**: `https://my.home-assistant.io/redirect/oauth`
   - **Allowed Returned URL**: leave it empty
4. Choose these scopes: **Vehicle Information**, **Vehicle Location** and **Vehicle Commands**. The first is required. Without the last one the buttons on the car do not work.
5. Billing details can wait.
6. After saving, open **View Details** and then **Credentials & APIs**. You need the **Client ID** and the **Client Secret** in the next step.

The client secret is a password. Do not put it in a screenshot, a forum post or a public repository.

### Step 3: add the integration

In Home Assistant:

1. Go to **Settings**, **Devices & services**, **Add integration** and choose **Tesla Fleet**. Some versions show **Tesla** first, with Tesla Fleet below it.
2. Enter the Client ID and Client Secret.
3. Sign in at Tesla. Choose **Select All** and then **Allow**.
4. Choose **Link account** when you are back in Home Assistant.
5. Confirm the region that Home Assistant found.

### Step 4: put the public key on your domain

Home Assistant now asks for your domain and shows a public key. Copy it into a file named `com.tesla.3p.public-key.pem` and put that file at the address from step 1.

<details>
<summary>With the NGINX app in Home Assistant</summary>

1. In the terminal of Home Assistant (the app **Terminal & SSH**), make the folder and the settings file:

   ```shell
   mkdir -p /share/tesla/.well-known/appspecific
   echo 'location /.well-known/appspecific/com.tesla.3p.public-key.pem {
   root /share/tesla;
   }' > /share/nginx_proxy_default_tesla.conf
   ```

2. Save the public key as `/share/tesla/.well-known/appspecific/com.tesla.3p.public-key.pem`.
3. Go to **Settings**, **Apps**, **NGINX Home Assistant SSL proxy**, **Configuration** and change `customize.active` to `true`. Leave `config.default` as it is.
4. Restart the NGINX app.

</details>

Check it before you go on: open the address from step 1 in your browser. You should see or download a text that starts with `-----BEGIN PUBLIC KEY-----`.

### Step 5: add the virtual key to your car

Home Assistant shows a QR code. Scan it with the phone that has the Tesla app and approve the key in the app. You can also open `https://tesla.com/_ak/YOUR-DOMAIN` on that phone. On an iPhone this may only work in Safari.

Do this for every car. It is not needed for a Model S or Model X from before 2021.

You should now see your car under **Settings**, **Devices & services**, **Tesla Fleet**. Test the link with a harmless button: open the device and press **Flash lights**.

### Step 6: turn on the entities that are off

Home Assistant leaves part of the entities off. The card works without them, but shows less. Turn these on:

| Entity | What it adds to the card |
|---|---|
| Shift state, Speed, Power | Driving: the road, turning wheels, lights and speed |
| Tire pressure (4 sensors) | The pressure next to each wheel |
| Tire pressure warning (4 sensors) | Red tires |
| Seat heater rear left and rear right | Red back seats |
| Odometer, Destination | Those values on the touchscreen in the car |

For each of them: open the device of your car, choose the entity from the list of entities that are not shown or disabled, open its settings with the gear, turn on **Enabled** and choose **Update**. The values appear after about half a minute, and only when the car is awake.

## Part 2: install the card

### With HACS

[HACS](https://hacs.xyz) is the easiest way, because it also tells you about updates.

1. Open **HACS** in Home Assistant, then the menu with three dots at the top right and **Custom repositories**.
2. Enter `https://github.com/listenverycarefully/tesla-3d-card`, choose the type **Dashboard** and select **Add**.
3. Search for **Tesla 3D card**, open it and select **Download**.
4. Reload the page when HACS asks for it.

### Without HACS

1. Download [tesla-3d-card.js](https://github.com/listenverycarefully/tesla-3d-card/raw/main/dist/tesla-3d-card.js) and [tesla-model-3.txt](https://github.com/listenverycarefully/tesla-3d-card/raw/main/dist/tesla-model-3.txt). If the browser shows text instead of downloading, right-click the link and save it as a file.
2. Put both in the folder `www` inside the configuration folder of Home Assistant, for example with the app **File editor** or **Samba share**. If you just made the folder `www`, restart Home Assistant.
3. Turn on **Advanced mode** in your user profile, if you do not see the next menu.
4. Go to **Settings**, **Dashboards**, the menu with three dots, **Resources**, **Add resource**. Enter `/local/tesla-3d-card.js` and choose **JavaScript module**.
5. Reload the page.

Keep the two names as they are, and keep the files in the same folder: the card looks for the model next to itself.

After a manual update, change the address to `/local/tesla-3d-card.js?v=2` (and so on), or your browser keeps using the old one.

## Part 3: put the car on your dashboard

### Step 7: find your prefix

All entities of your car start with the same name. Go to **Settings**, **Devices & services**, **Entities** and search for `battery_level`. If you see `sensor.model_3_battery_level`, your prefix is `model_3`.

### Step 8: add the card

1. Open your dashboard and select the pencil to edit it.
2. Select **Add card** and search for **Tesla 3D card**. The prefix of the first Tesla it finds is already filled in. If the card is not in the list, choose **Manual**.
3. Check the text and save:

   ```yaml
   type: custom:tesla-3d-card
   prefix: model_3
   ```

Press the play button at the bottom right of the card. The demo should run through every state of the car. Nothing is sent to your real car.

### Step 9: add the two scripts

These are optional for the card itself. The [complete dashboard](#the-complete-dashboard) needs them.

A sleeping car can take a while to answer. These scripts make that smoother:

- `tesla_command` first refreshes the status. A car that has just fallen asleep is then woken, instead of giving the message that it is not online. It also refuses to open the frunk.
- `tesla_wake` wakes the car and checks for up to a minute whether it is online.

1. Download [scripts.yaml](../examples/scripts.yaml) and replace `my_tesla` everywhere by your prefix.
2. Add the text to the file `scripts.yaml` in the configuration folder of Home Assistant. If yours only contains `{}`, remove that first.
3. Go to **Settings**, **Developer tools** (in older versions in the sidebar), **YAML** and reload the scripts.

The card finds the scripts by itself. Without them it sends the commands straight to the car.

## Examples

### Your own color

```yaml
type: custom:tesla-3d-card
prefix: model_3
color: "#0f2f6b"
```

![Four colors](images/colors.jpg)

These are `#e8eaec`, `#8c0f14`, `#0f2f6b` and `#4b4f55`. They look lighter on the card than in a color picker, because of the light on the car. Without `color` the car is black.

### Two cars

Add the card twice, each with its own prefix:

```yaml
type: vertical-stack
cards:
  - type: custom:tesla-3d-card
    prefix: model_3
  - type: custom:tesla-3d-card
    prefix: model_y
    color: "#e8eaec"
```

### Entities with other names

If you renamed entities, or your Home Assistant uses another language, tell the card which entity to use. On the left is the name the card expects, on the right yours:

```yaml
type: custom:tesla-3d-card
prefix: model_3
entities:
  lock.lock: lock.model_3_slot
  cover.trunk: cover.model_3_kofferbak
```

### The complete dashboard

[dashboard.yaml](../examples/dashboard.yaml) has the car with media, climate, seat heating, charging, a map and more around it. It needs [Mushroom](https://github.com/piitaya/lovelace-mushroom) and [card-mod](https://github.com/thomasloven/lovelace-card-mod) from HACS, and the scripts of [step 9](#step-9-add-the-two-scripts).

1. Replace `my_tesla` everywhere in the file by your prefix.
2. Make a new, empty dashboard at **Settings**, **Dashboards**.
3. Open it, select the pencil, the menu with three dots and **Raw configuration editor**. Paste the text and save.

Some cards in it use more entities that are off by default: Usable battery level, Estimate battery range, State of charge at arrival, Traffic delay, Battery heater, Dashcam, Preconditioning, Cabin overheat protection and Cabin overheat protection actively cooling. Turn them on as in step 6, or remove those cards. The map card shows where your car is, so think about who can see this dashboard.

## What you see and what you can do

![Everything on at once](images/everything-on.jpg)

| Your car | On the card |
|---|---|
| Door, trunk, frunk, window or charge port open | It opens on the model |
| Parked and locked, nobody inside | The mirrors are folded |
| Someone in the car | A driver behind the wheel |
| In D or R | The road, turning wheels and lights |
| Charging cable connected | A charging station; green with pulses while charging |
| Seat or steering wheel heating on | Red seats or wheel |
| Tire pressure warning | A red tire |
| Sentry mode on | Blinking red lights at the cameras |
| Asleep or offline | Grey buttons that do nothing, except Wake |

![The touchscreen in the car](images/touchscreen.jpg)

The touchscreen in the car shows live values too. Its map is a fixed picture.

| Button | What it does |
|---|---|
| Power, top left | Wakes the car |
| On the car | Lock, vent the windows, flash the lights, honk, keyless driving, and a fart through the outside speaker |
| Trunk and Charge port | Opens them. Tap the label |
| Arrow, bottom left | Back to the starting view, and again for the other view |
| Light bulb | Shows everything at once, as a test |
| Eye | Hides the buttons and labels |
| Play | The demo |

Everything that can surprise someone near the car asks for a confirmation first. Flashing the lights and waking do not.

**Think about who can use the dashboard.** Everyone who can open it can also unlock your car and allow keyless driving. Do not put it on a wall tablet that guests use.

On a phone the card opens with the car seen from above:

![The card on a phone](images/phone.jpg)

## Solving problems

| Problem | Solution |
|---|---|
| "Custom element doesn't exist: tesla-3d-card" | The resource is missing or your browser has an old page. Check part 2 and reload with Ctrl+Shift+R (Cmd+Shift+R on a Mac). In the app on your phone, close it completely and open it again |
| "The 3D car could not be loaded" | `tesla-model-3.txt` is not in the same folder as the card, or has another name |
| The car is there, but without any values | The prefix is wrong, see step 7 |
| All buttons are grey | The car is asleep. Press the power button at the top left and wait up to a minute |
| The car does not drive on the card | Turn on Shift state and Speed, see step 6 |
| Buttons give an error about signing or a key | The virtual key is not in the car, see step 5 |
| Values are behind | Normal: Home Assistant asks for data every 10 minutes while the car is awake, and not at all while it sleeps |
| Frunk or trunk says "Unknown" | Home Assistant was restarted while the car slept. It is right again when the car has been awake |
| "Scopes" or "unauthorized" during linking | Check the scopes of step 2, then link the account again and choose Select All |

Something else? Open an [issue](https://github.com/listenverycarefully/tesla-3d-card/issues) with your Home Assistant version and the message you see. Leave out your client secret, tokens, address and VIN.

## Changing the card yourself

You need [Node.js](https://nodejs.org) 20 or newer.

```shell
git clone https://github.com/listenverycarefully/tesla-3d-card.git
cd tesla-3d-card
npm install
npm run build
```

The result is in `dist`. Copy it to Home Assistant as in [Without HACS](#without-hacs).

| File | What is in it |
|---|---|
| `src/card.js` | The card: states, buttons, labels, camera and demo |
| `src/car.js` | The model and everything on it that moves |
| `src/screen.js` | The touchscreen |
| `src/lamps.js`, `src/road.js`, `src/person.js` | The lights, the road and the driver |

**Another place on the map.** This needs [uv](https://docs.astral.sh/uv/). Give a name, a latitude and longitude, and the width in kilometers, and then build again:

```shell
uv run --with shapely python tools/map.py "Utrecht Centraal" 52.0894 5.1100 3.0
npm run build
```

Choose a public place. If you share your version, the map shows everyone what you chose.

**The model.** `npm run model` makes `dist/tesla-model-3.txt` again. Download the [original model](https://sketchfab.com/3d-models/tesla-2018-model-3-5ef9b845aaf44203b6d04e2c677e444f) as glb and save it as `model/original.glb` first.
