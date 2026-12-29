[![Build](https://img.shields.io/github/actions/workflow/status/Jopyth/MMM-Remote-Control/automated-tests.yaml?branch=master)](https://github.com/Jopyth/MMM-Remote-Control/actions/workflows/automated-tests.yaml) [![Latest tag](https://img.shields.io/github/v/tag/Jopyth/MMM-Remote-Control?sort=semver)](https://github.com/Jopyth/MMM-Remote-Control/tags) [![License](https://img.shields.io/github/license/Jopyth/MMM-Remote-Control)](LICENSE.md)

# MMM-Remote-Control

**MMM-Remote-Control** is a module for [MagicMirror²](https://github.com/MagicMirrorOrg/MagicMirror) that allows you to use a browser, to quickly shut down your mirror, hide and show modules on your mirror and do other cool stuff.

The website should work fine on any device (desktop, smartphone, tablet, ...).

Since we all want our [SD cards to live a long and prosper life](http://raspberrypi.stackexchange.com/a/383) we shut down properly every time before unplugging, right?

The module also includes a **RESTful API** for controlling all aspects of your mirror from other network-enabled devices and controllers--anything that can open a URL. See the [API README](API/README.md) for more info!

**New features:**

- 📱 **PWA Support**: Install the remote control as an app on your smartphone for easy access
- 📷 **QR Code Display**: Show a QR code on your mirror for instant mobile connection - simply scan and connect!

## Screenshots

### Main menu

![main menu](img/main_screenshot.png)

### Power menu

![power menu](img/power_screenshot.png)

### Edit View menu

![edit view menu](img/view_screenshot.png)

### Screencast "Hide and show a module"

![Hide and show a module](img/hide_show_module_screencast.gif)

## Installation

Clone this repository in your `modules` directory, and install dependencies:

```bash
cd ~/MagicMirror/modules
git clone https://github.com/Jopyth/MMM-Remote-Control
cd MMM-Remote-Control
npm ci --omit=dev
```

> Note: You may see an npm allow-scripts warning for @scarf/scarf (via swagger-ui-dist) during install; this is upstream and harmless for MMM-Remote-Control runtime, so you can ignore it or run npm approve-scripts @scarf/scarf for cleaner install output.

The installation will display a sample API key that you can use (optional).

## Configuration

Add the module to the `modules` array in your `config.js`. Set a `position` to display the URL and QR code on the mirror. You can hide the module afterwards using the remote control itself.

```js
    {
      module: "MMM-Remote-Control",
      position: "bottom_left",
      config: {
        customCommand: {}, // Optional, see "Using Custom Commands" below
        secureEndpoints: true, // Optional, see API/README.md
        // Uncomment any of the following options to use them:
        // remotePassword: "change-this-password", // Remote web password, at least 6 characters
        // customMenu: "custom_menu.json", // See "Custom Menu Items" below
        // apiKey: "", // API key for external clients; see API/README.md
        // classes: {}, // See "Custom Classes" below
        // showModuleApiMenu: false, // Disable the Module Controls menu
        // showNotificationMenu: false, // Disable the Notification menu
        // showQRCode: true, // Display a QR code for mobile access (default: true)
        // qrCodeSize: 150, // QR code size in pixels (default: 150)
        // qrCodePosition: "above", // "below", "above" (default), or "replace"
        // hostname: "mirror.local", // Hostname to show instead of the IP address in the URL and QR code (default: "" = IP address)
      }
    },
```

For security reasons, MagicMirror² (and therefore the Remote Control) is _not_ reachable externally by default. To allow access from other devices, configure `address` and `ipWhitelist` in your `config.js` (see [the sample config](https://github.com/MagicMirrorOrg/MagicMirror/blob/master/config/config.js.sample#L12-L22)). For example, set `address` to `0.0.0.0` and allow two devices with IP addresses `192.168.0.42` and `192.168.0.50`:

```js
address: "0.0.0.0",
port: 8080,
ipWhitelist: ["127.0.0.1", "::ffff:127.0.0.1", "::1", "::ffff:192.168.0.42", "::ffff:192.168.0.50"],
```

You can also allow a whole IP range, such as all devices with an address from `192.168.0.0` to `192.168.0.255`:

```js
ipWhitelist: ["127.0.0.1", "::ffff:127.0.0.1", "::1", "::ffff:192.168.0.0/120", "192.168.0.0/24"],
```

### Module config schemas

Modules may provide a `config.schema.json` file beside their main module file to improve the
configuration editor. The editor uses `properties`, `items`, `type`, `enum`, `default`, and
`description` to suggest missing settings and render typed controls. For example:

```json
{
  "type": "object",
  "properties": {
    "units": {
      "type": "string",
      "enum": ["metric", "imperial"],
      "description": "Temperature and distance units"
    }
  }
}
```

Module `defaults` remain the source of suggested initial values and take precedence over schema
`default` values. Schemas are optional and currently provide editor hints, not full JSON Schema
validation. Modules without a schema still get missing-property suggestions from their defaults;
other properties continue to use type inference and manual entry.

## Start and Access

1. Restart MagicMirror².
2. Open the remote interface at [http://192.168.xxx.xxx:8080/remote.html](http://192.168.xxx.xxx:8080/remote.html), replacing the example address with your mirror's IP address.

## Install as PWA (Progressive Web App)

> **Note:** PWA installation may require HTTPS. If you experience issues, this feature might only work when MagicMirror² is running under HTTPS. Feedback would be appreciated!

You can install the remote control as an app on your smartphone:

1. Open the remote interface in your mobile browser (Chrome/Safari)
2. On **Android** (Chrome): Tap the menu (⋮) → "Install app" or "Add to Home screen"
3. On **iOS** (Safari): Tap Share (□↑) → "Add to Home Screen"
4. The remote control will now work like a native app with offline support!

## Update

Update this module by navigating into its directory on the command line and using `git pull`:

```bash
cd ~/MagicMirror/modules/MMM-Remote-Control
git pull
npm ci --omit=dev
```

## Select version manually

You can check out specific versions in the following way.
First look at which versions are available:

```bash
cd MagicMirror/modules/MMM-Remote-Control # or wherever you installed the Mirror and the module
git fetch # fetch all tags
git tag # display them
```

The output should look similar to this:

```bash
v1.0.0
v1.1.0
v1.1.1
v1.1.2
```

Then you can checkout that version with, for example `git switch --detach v1.0.0`, or use `git switch master` to checkout the most recent version.

## Known limitations

Whenever you change the order of modules in `config.js` or add/remove modules, the indices of the modules change.
Therefore the hidden/shown status of modules might not be correctly applied.
If this happens, simply reconfigure and save it again.

## Call methods from other modules

You can call any of the methods provided in the UI directly through a GET request, or a module notification.
For example you can use [MMM-ModuleScheduler](https://forum.magicmirror.builders/topic/691/mmm-modulescheduler) to automatically shutdown your RaspberryPi at a certain time, or integrate it with home automation systems. Or use [MMM-Navigate](https://github.com/Ax-LED/MMM-Navigate) to allow direct actions from your Mirror by using a rotating button.

### Examples

- Example for a REST API GET request to trigger a system reboot:

  `http://192.168.xxx.xxx:8080/api/reboot`

- Example to trigger MagicMirror² restart in your module:

  ```js
  this.sendNotification("REMOTE_ACTION", { action: "RESTART" });
  ```

See the [Examples Guide](docs/guide/examples.md) for more integration examples with MMM-ModuleScheduler, MMM-Navigate, Home Assistant, and more.

### List of actions

#### System Control

|    Action     | Description                                                                   |
| :-----------: | ----------------------------------------------------------------------------- |
|   SHUTDOWN    | Shutdown your RaspberryPi                                                     |
|    REBOOT     | Restart your RaspberryPi                                                      |
|   MONITORON   | Switch your display on. Also sends a `"USER_PRESENCE": true` notification.    |
|  MONITOROFF   | Switch your display off. Also sends a `"USER_PRESENCE": false` notification.  |
| MONITORTOGGLE | Toggle the display on or off (with respective `"USER_PRESENCE"` notification. |
| MONITORSTATUS | Report back the monitor status (on or off)                                    |

#### MagicMirror² Control

|      Action      | Description                                                                                                                                                       |
| :--------------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|     RESTART      | Restart MagicMirror² (Electron relaunch or clean process exit for process managers like systemd/PM2/Docker)                                                       |
|       STOP       | Stop MagicMirror² without restarting (exits with error code, process managers won't auto-restart)                                                                 |
|     REFRESH      | Refresh mirror page                                                                                                                                               |
|      UPDATE      | Update MagicMirror² and any of it's modules                                                                                                                       |
|       SAVE       | Save the current configuration (show and hide status of modules, brightness, zoom, and colors), will be applied after the mirror starts                           |
|    BRIGHTNESS    | Change mirror brightness, with the new value specified by `value`. `100` equals the default (full brightness), possible range is between `0` (black) and `100`.   |
|       ZOOM       | Change the page zoom level, with the new value specified by `value`. `100` equals the default (100%), possible range is between `30` and `200`.                   |
| BACKGROUND_COLOR | Set the background color of the mirror, with the color specified by `value` as a CSS color string (e.g. `#ff0000`). Send an empty string to reset to the default. |
|    FONT_COLOR    | Set the font color of all elements, with the color specified by `value` as a CSS color string (e.g. `#ffffff`). Send an empty string to reset to the default.     |

#### MagicMirror² Electron Browser Window Control

|      Action      | Description                                                                                 |
| :--------------: | ------------------------------------------------------------------------------------------- |
|     MINIMIZE     | Minimize the browser window. **Warning:** Cannot be undone via remote (Wayland limitation). |
| TOGGLEFULLSCREEN | Toggle fullscreen mode on and off.                                                          |
|     DEVTOOLS     | Open the DevTools console window.                                                           |

#### Module Control

|   Action    | Description                                                                                                                                                         |
| :---------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|    HIDE     | Hide a module, with the name (or identifier--see `MODULE_DATA` action) specified by `module` in the payload. You can also send `module: "all"` to hide all modules. |
|    SHOW     | Show a module (see above for how to specify which one).                                                                                                             |
|   TOGGLE    | Toggle a module's visibility (see above for how to specify which one).                                                                                              |
|    FORCE    | Force a module to show (see above for how to specify which one).                                                                                                    |
| MODULE_DATA | Returns a JSON format of the data displayed in the UI, including all valid identifiers for the `HIDE` and `SHOW` action.                                            |

#### Alerts and Notifications

|    Action     | Description                                                                                                             |
| :-----------: | ----------------------------------------------------------------------------------------------------------------------- |
|  SHOW_ALERT   | Show Default Alert/Notification                                                                                         |
|  HIDE_ALERT   | Hide Default Alert/Notification                                                                                         |
| USER_PRESENCE | Will send a notification "USER_PRESENCE" = true or false (according to "value" to all other modules. See examples above |
| NOTIFICATION  | To send a notification to all modules, see the example in the [API README](API/README.md)                               |
|    DELAYED    | Send any of the above nested inside a "DELAYED" call to delay the action. Default is 10s. See Delayed Actions below.    |

### Format of module data response

The response will be in the JSON format, here is an example:

```json
{
  "moduleData": [
    { "hidden": false, "name": "alert", "identifier": "module_0_alert" },
    {
      "hidden": true,
      "name": "clock",
      "identifier": "module_1_clock",
      "position": "bottom_right"
    },
    {
      "hidden": false,
      "name": "weather",
      "identifier": "module_2_weather",
      "position": "top_right"
    }
  ],
  "brightness": 40,
  "zoom": 100,
  "backgroundColor": "",
  "fontColor": "",
  "settingsVersion": 1
}
```

### Delayed Actions

You can delay an action by sending the notification nested inside of a `"DELAYED"` notification. Below is an example of turning off the monitor in 60s.

```js
this.sendNotification("REMOTE_ACTION", {
  action: "DELAYED",
  did: "SOME_UNIQUE_ID", // Optional; Some string, in case you want to cancel later.
  timeout: 60, // Optional; Default 10s
  abort: false, // Optional; send true to cancel an existing timer
  query: {
    action: "MONITOROFF"
  }
});
```

Can also be used with the [API](https://documenter.getpostman.com/view/6167403/Rzfni66c) by adding `/delay?timeout=10s&did=something` to some routes.

### Using Custom Commands

Override default shell commands for shutdown, reboot, and monitor control. See the [Custom Commands Guide](docs/guide/custom-commands.md) for details.

> **Since v5.0.0:** The default monitor commands use `wlopm` for Wayland (Raspberry Pi OS Bookworm+) and target all outputs by default. For older systems with X11 or `vcgencmd`, see the [Monitor Control Guide](docs/guide/monitor-control.md).

### Custom Classes

Group modules to show/hide together with a single action. See the [Classes Guide](docs/guide/classes.md) for details.

```js
    classes: {
        "Day Mode": {
            show: ["clock", "weather"],
            hide: ["screensaver"],
        },
    }
```

**Example of Classes in the web interface:**

![Classes Example](img/menu_classes.png)

### Custom Menu Items

Create custom buttons in the web interface. See the [Custom Menus Guide](docs/guide/custom-menus.md) for details.

Copy `custom_menu.example.json` to your MagicMirror `config/` directory, rename it, and add to your config:

```js
    customMenu: "custom_menu.json",
```

## Documentation

For detailed documentation, see the [docs/guide/](docs/guide/) directory or the following links:

- [Configuration](docs/guide/configuration.md) - All config options
- [Monitor Control](docs/guide/monitor-control.md) - Wayland, X11, CEC commands
- [Custom Commands](docs/guide/custom-commands.md) - Shell command overrides
- [Custom Menus](docs/guide/custom-menus.md) - Build custom UI buttons
- [Classes](docs/guide/classes.md) - Group modules together
- [Examples](docs/guide/examples.md) - Integration with other modules
- [FAQ](docs/guide/faq.md) - Troubleshooting

## Contributing

For contributing to this repository, please see the [CONTRIBUTING.md](CONTRIBUTING.md) file.

### Tests & Quality

See [tests/README.md](./tests/README.md) for test setup, commands, and the roadmap. Quick commands:

- Lint & formatting: `node --run lint`
- Spell checking: `node --run test:spelling`
- Unit tests (Node built-in): `node --run test:unit`
- Coverage (c8): `node --run test:coverage`

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE.md) file for details.

## Changelog

All notable changes to this project will be documented in the [CHANGELOG.md](CHANGELOG.md) file.
