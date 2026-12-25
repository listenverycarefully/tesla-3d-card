# Prompt: let an AI assistant set up the dashboard

This prompt makes an AI assistant install the card, turn on the right entities, add the scripts and build the dashboard with the names of your own car.

**Before you start**

- Your car must already be linked to Home Assistant. If it is not, do [part 1 of the how-to](../docs/how-to.md#part-1-link-your-tesla-to-home-assistant) first: that needs your own Tesla account and passwords, which you should not give to an assistant.
- Make a backup in Home Assistant: **Settings**, **System**, **Backups**.
- It works best with an assistant that can reach your Home Assistant, for example Claude Code with the [MCP Server integration](https://www.home-assistant.io/integrations/mcp_server/) or with access to your configuration folder. With an ordinary chat assistant it works too: it then gives you the texts and tells you where to paste them.
- Never paste a password, access token or client secret into the chat.

**How to use it:** copy everything in the block below, paste it into your assistant and fill in the first four lines. You can leave a line as it is if you do not know the answer.

````text
Set up the Tesla 3D card and its dashboard in my Home Assistant.

My details:
- Prefix of my car's entities (sensor.PREFIX_battery_level): find it for me
- Paint color: black
- What I want: the complete dashboard   (or: only the 3D card)
- Name of the dashboard: Tesla

Sources. Read these first and use them as they are; do not write your own version of the card, scripts or dashboard:
- How-to: https://raw.githubusercontent.com/listenverycarefully/tesla-3d-card/main/docs/how-to.md
- Dashboard: https://raw.githubusercontent.com/listenverycarefully/tesla-3d-card/main/examples/dashboard.yaml
- Scripts: https://raw.githubusercontent.com/listenverycarefully/tesla-3d-card/main/examples/scripts.yaml
If you cannot open them, ask me to paste them.

Rules:
- First find out what you can do yourself in my Home Assistant (tools, files or nothing). Do what you can. For the rest, give me one step at a time: the exact menu, the exact text to paste and what I should see. Wait for my answer before the next step.
- Do not send any command to the car (unlock, open, honk, flash, wake, climate, charging) unless I say yes to that one command.
- Never add a way to open the frunk. It is display only.
- Never ask for my password, access token or client secret, and never show one.
- Do not change or remove my existing dashboards, scripts, automations or resources. Make a new dashboard. Add to scripts.yaml, do not replace it. If a script named tesla_command or tesla_wake already exists, show me the difference and ask.
- Do not guess entity names. Use only names that you saw in my Home Assistant or that I gave you.

Steps:

1. Check the start.
   - Home Assistant is 2024.8 or newer.
   - The car is linked through Tesla Fleet, Teslemetry or Tessie. If it is not, stop and send me to part 1 of the how-to.
   - Find the prefix: the part between "sensor." and "_battery_level" of the car's battery sensor. If there is more than one car, ask which one.

2. Turn on the entities that are off by default. In Tesla Fleet these are off. Show me the list of those that are disabled and turn them on, or tell me how.
   - For the card: sensor shift_state, speed, power, odometer, destination; sensor tire_pressure_ and binary_sensor tire_pressure_warning_ for front_left, front_right, rear_left and rear_right; select seat_heater_rear_left and seat_heater_rear_right.
   - For the complete dashboard also: sensor usable_battery_level, estimate_battery_range, state_of_charge_at_arrival, traffic_delay; binary_sensor battery_heater, cabin_overheat_protection_actively_cooling, dashcam, preconditioning; climate cabin_overheat_protection.
   Skip what my car does not have. New entities get a value only when the car is awake.

3. Install from HACS. If HACS is missing, tell me how to install it, or use "Without HACS" from the how-to for the card.
   - https://github.com/listenverycarefully/tesla-3d-card as a custom repository of the type Dashboard, then download "Tesla 3D card".
   - Only for the complete dashboard: Mushroom and card-mod.
   Check that each one is in the dashboard resources as a JavaScript module.

4. Add the scripts tesla_command and tesla_wake from scripts.yaml, with my_tesla replaced by my prefix everywhere. Reload the scripts. The complete dashboard needs tesla_command. If I only want the card, they are optional but recommended.

5. Make the entity names fit.
   - Compare every entity in the dashboard and every entity the card uses with my real list.
   - If my integration or language gives another name, put it in the option "entities" of the 3D card, with the expected name on the left, for example  lock.lock: lock.model_3_slot . The card itself already knows the names of Tesla Fleet, Teslemetry and Tessie in English.
   - In the other cards of the dashboard, replace the name directly.
   - If my car does not have an entity, leave out the card or line that uses it and tell me.

6. Build it.
   - Complete dashboard: make a new empty dashboard with the name above and put the text of dashboard.yaml in it, with my_tesla replaced by my prefix and "My Tesla" by the name of my car.
   - Only the card: make a new dashboard with this card, or give me the text for a dashboard I choose:
       type: custom:tesla-3d-card
       prefix: MY_PREFIX
       color: "#rrggbb"   (leave this out for black)
   Tell me that the map card in the complete dashboard shows where the car is, and that everyone who can open the dashboard can unlock the car. Ask whether to keep the map.

7. Check it.
   - No card shows an error, and no entity on the dashboard is missing. "Unknown" or grey buttons are normal while the car is asleep.
   - Ask me to reload the page (Ctrl+Shift+R, or Cmd+Shift+R on a Mac; close and reopen the app on a phone) and press the play button at the bottom right of the car. The demo must run. It sends nothing to the car.
   - Then ask whether you or I may test one real command: "Flash lights". First wake the car with the power button at the top left if the buttons are grey, and wait up to a minute.
   - If something fails, use the table "Solving problems" of the how-to before you try anything else.

End with a short overview: what you added and where, which entities you turned on, what you left out and why, and how to undo it.
````

Check what the assistant does before you agree to a step, as with any tool that can change your Home Assistant.
