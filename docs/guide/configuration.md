# Configuration

All configuration options for MMM-Remote-Control.

## Basic Setup

```js
{
    module: 'MMM-Remote-Control',
    position: 'bottom_left',  // Optional: shows IP address on mirror
    config: {
        customCommand: {},      // See Custom Commands
        showModuleApiMenu: true,
        secureEndpoints: true,
        // customMenu: "custom_menu.json",
        // apiKey: "",
        // classes: {}
    }
},
```

## Config Options

### showModuleApiMenu

Show the module control menu in the web interface.

```js
config: {
    showModuleApiMenu: true,  // Default: true
},
```

### showNotificationMenu

Show the notification menu in the web interface.

```js
config: {
    showNotificationMenu: true,  // Default: true
},
```

### apiKey

Protect your API with an authentication key. See [API Documentation](../../API/README.md) for details.

```js
config: {
    apiKey: 'your-secret-api-key',
},
```

### remotePassword

Protect the Remote Control web interface with a password. A successful login creates an expiring browser session. Use at least six characters and do not keep the insecure migration default `123456`.

```js
config: {
    remotePassword: 'change-this-password',
},
```

When neither `remotePassword` nor `apiKey` is configured, Remote Control temporarily accepts `123456` and shows a persistent red security warning. This keeps existing installations reachable during migration; replace it with an individual password as soon as possible.

### secureEndpoints

When enabled, API and Socket.IO actions require a valid API key or web session. Configure either `remotePassword` for the web interface or `apiKey` for external clients. Setting `secureEndpoints: false` is deprecated and insecure because it allows unauthenticated access. It remains available temporarily for compatibility.

```js
config: {
    secureEndpoints: true,  // Default: true
},
```

### customCommand

Override default shell commands. See [Custom Commands](custom-commands.md) and [Monitor Control](monitor-control.md).

```js
config: {
    customCommand: {
        shutdownCommand: 'sudo shutdown -h now',
        rebootCommand: 'sudo reboot',
        monitorOnCommand: 'vcgencmd display_power 1',
        monitorOffCommand: 'vcgencmd display_power 0',
        monitorStatusCommand: 'vcgencmd display_power -1',
    },
},
```

### customMenu

Load a custom menu from a JSON file. See [Custom Menus](custom-menus.md).

```js
config: {
    customMenu: "custom_menu.json",
},
```

### classes

Group modules to show/hide together. See [Classes](classes.md).

```js
config: {
    classes: {
        "Day Mode": {
            show: ["clock", "weather"],
            hide: ["screensaver"],
        },
    },
},
```

## Position

Setting a `position` displays the mirror's IP address on screen. You can hide it later from the module menu.

```js
{
    module: 'MMM-Remote-Control',
    position: 'bottom_left',  // or comment out to hide
    config: {}
},
```
