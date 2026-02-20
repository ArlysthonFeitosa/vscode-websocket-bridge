# VS Code WebSocket Bridge

A professional VS Code extension that provides a WebSocket server for bidirectional communication between VS Code and external applications (e.g., Flutter apps, CLI tools, web dashboards).

## Features

- ✅ **WebSocket Server** - Built-in server with authentication
- ✅ **File Events** - Real-time notifications for file changes, saves, opens, and closes
- ✅ **Workspace Integration** - Access and monitor workspace structure
- ✅ **Command Execution** - Execute VS Code commands remotely
- ✅ **File Operations** - Read, write, delete files and directories
- ✅ **Shell Commands** - Execute terminal commands with output capture
- ✅ **Security** - Token-based authentication and command validation
- ✅ **TypeScript** - Fully typed, production-ready code

---

## Installation

### From Source

1. Clone this repository
2. Install dependencies:
    ```bash
    cd vscode-websocket-bridge
    npm install
    ```
3. Compile TypeScript:
    ```bash
    npm run compile
    ```
4. Press `F5` in VS Code to run the extension in debug mode

### From VSIX

```bash
vsce package
code --install-extension vscode-websocket-bridge-1.0.0.vsix
```

---

## Configuration

### 1. Create `.env` File

Create a `.env` file in the extension root directory:

```env
REMOTE_WS_PORT=8080
REMOTE_WS_TOKEN=your-secret-token-here
REMOTE_WS_HOST=localhost
```

**Environment Variables:**

| Variable          | Required | Default     | Description                         |
| ----------------- | -------- | ----------- | ----------------------------------- |
| `REMOTE_WS_PORT`  | No       | `8080`      | WebSocket server port               |
| `REMOTE_WS_TOKEN` | **Yes**  | -           | Authentication token (keep secret!) |
| `REMOTE_WS_HOST`  | No       | `localhost` | Server bind address                 |

### 2. VS Code Settings

You can also configure the extension via VS Code settings:

```json
{
    "websocketBridge.enabled": true
}
```

---

## Quick Start

### 1. Start the Extension

The extension activates automatically when VS Code starts. Check the output:

1. Open **View** → **Output**
2. Select **"WebSocket Bridge"** from the dropdown
3. You should see: `WebSocket server started on localhost:8080`

### 2. Connect a Client

#### JavaScript/Node.js Example

```javascript
const WebSocket = require("ws");

const ws = new WebSocket("ws://localhost:8080");

ws.on("open", () => {
    // Authenticate
    ws.send(
        JSON.stringify({
            type: "auth",
            requestId: "1",
            payload: { token: "your-secret-token-here" },
        }),
    );
});

ws.on("message", (data) => {
    const message = JSON.parse(data);
    console.log("Received:", message);
});
```

#### Python Example

```python
import websocket
import json

ws = websocket.WebSocket()
ws.connect("ws://localhost:8080")

# Authenticate
auth_msg = {
    "type": "auth",
    "requestId": "1",
    "payload": {"token": "your-secret-token-here"}
}
ws.send(json.dumps(auth_msg))

# Receive response
response = json.loads(ws.recv())
print("Auth response:", response)
```

#### Dart/Flutter Example

```dart
import 'package:web_socket_channel/web_socket_channel.dart';
import 'dart:convert';

final channel = WebSocketChannel.connect(
  Uri.parse('ws://localhost:8080'),
);

// Authenticate
channel.sink.add(jsonEncode({
  'type': 'auth',
  'requestId': '1',
  'payload': {'token': 'your-secret-token-here'}
}));

// Listen for messages
channel.stream.listen((message) {
  final data = jsonDecode(message);
  print('Received: $data');
});
```

---

## Usage Examples

### Read a File

```javascript
ws.send(
    JSON.stringify({
        type: "readFile",
        requestId: "123",
        payload: {
            path: "/absolute/path/to/file.txt",
        },
    }),
);

// Response:
// {
//   "type": "response",
//   "requestId": "123",
//   "success": true,
//   "payload": {
//     "path": "/absolute/path/to/file.txt",
//     "content": "File contents here..."
//   }
// }
```

### Write a File

```javascript
ws.send(
    JSON.stringify({
        type: "writeFile",
        requestId: "124",
        payload: {
            path: "/path/to/new-file.txt",
            content: "Hello from external app!",
            createDirectories: true,
        },
    }),
);
```

### Open a File in VS Code

```javascript
ws.send(
    JSON.stringify({
        type: "openFile",
        requestId: "125",
        payload: {
            path: "/path/to/file.ts",
            preview: false,
            viewColumn: 1,
        },
    }),
);
```

### Execute Shell Command

```javascript
ws.send(
    JSON.stringify({
        type: "runShellCommand",
        requestId: "126",
        payload: {
            command: "npm install",
            cwd: "/path/to/project",
            captureOutput: true,
        },
    }),
);

// Response includes stdout, stderr, and exit code
```

### Get Workspace Tree

```javascript
ws.send(
    JSON.stringify({
        type: "requestWorkspaceTree",
        requestId: "127",
        payload: {
            includeHidden: false,
            maxDepth: 5,
        },
    }),
);
```

### Listen to File Events

File events are automatically broadcast to all connected clients:

```javascript
ws.on("message", (data) => {
    const event = JSON.parse(data);

    switch (event.type) {
        case "document.opened":
            console.log("File opened:", event.payload.fileName);
            break;
        case "document.changed":
            console.log("File changed:", event.payload.fileName);
            break;
        case "document.saved":
            console.log("File saved:", event.payload.fileName);
            break;
        case "document.closed":
            console.log("File closed:", event.payload.fileName);
            break;
    }
});
```

---

## Protocol Documentation

For complete protocol documentation, see [PROTOCOL.md](./PROTOCOL.md)

**Key Topics:**

- Authentication flow
- Message format
- All available events
- All available commands
- Error handling
- Security considerations

---

## Architecture

```
src/
├── extension.ts              # Main entry point
├── utils/
│   └── logger.ts             # Logging utility
├── websocket/
│   ├── server.ts             # WebSocket server implementation
│   ├── protocol.ts           # Type definitions and interfaces
│   └── auth.ts               # Authentication manager
└── vscode/
    ├── fileEvents.ts         # File event listeners
    ├── workspace.ts          # Workspace operations
    └── terminal.ts           # Command execution
```

---

## Development

### Build

```bash
npm run compile
```

### Watch Mode

```bash
npm run watch
```

### Run Extension

Press `F5` in VS Code to launch the Extension Development Host.

### Lint

```bash
npm run lint
```

---

## Testing

### Manual Testing with wscat

Install wscat:

```bash
npm install -g wscat
```

Connect and test:

```bash
wscat -c ws://localhost:8080
```

Then send authentication message:

```json
{ "type": "auth", "requestId": "1", "payload": { "token": "your-token" } }
```

### Test with Postman

1. Create new WebSocket request
2. Connect to `ws://localhost:8080`
3. Send auth message
4. Test various commands

---

## Security

### Best Practices

1. **Never commit `.env` files** - Add to `.gitignore`
2. **Use strong tokens** - Generate with `openssl rand -hex 32`
3. **Restrict hosts** - Set `REMOTE_WS_HOST` to specific IPs in production
4. **Use WSS for remote** - Enable TLS/SSL for internet-facing servers
5. **Review shell commands** - Dangerous patterns are blocked by default

### Blocked Commands

The extension blocks potentially dangerous commands:

- `rm -rf /` (recursive root deletion)
- Fork bombs
- Disk formatting commands
- Direct disk write operations

---

## Troubleshooting

### Extension Not Starting

**Check Output Panel:**

1. View → Output
2. Select "WebSocket Bridge"
3. Look for error messages

**Common Issues:**

- Port already in use → Change `REMOTE_WS_PORT`
- Missing `.env` file → Create one with required variables
- Extension disabled → Check `websocketBridge.enabled` setting

### Authentication Fails

- Verify token matches in `.env` and client
- Check output for "Invalid authentication token" messages
- Ensure client sends auth message immediately after connection

### Events Not Received

- Verify client is authenticated
- Check connection is still open (`ws.readyState === WebSocket.OPEN`)
- Enable debug logging to see broadcast messages

### TypeScript Errors

```bash
# Reinstall dependencies
rm -rf node_modules package-lock.json
npm install

# Rebuild
npm run compile
```

---

## Use Cases

### 1. Flutter Development

Build a VS Code bridge for Flutter apps to:

- Sync code changes in real-time
- Display logs in VS Code
- Execute commands from mobile UI

### 2. AI Code Assistants

Integrate with AI tools to:

- Read project files
- Make automated code changes
- Execute tests and view results

### 3. Remote Development

Enable remote control:

- Open files from web dashboard
- Execute commands remotely
- Monitor workspace changes

### 4. CI/CD Integration

Automate workflows:

- Trigger builds from external systems
- Update files based on CI results
- Monitor workspace from build servers

---

## API Reference

### Events (VS Code → Client)

| Event               | Description               |
| ------------------- | ------------------------- |
| `document.opened`   | File opened in editor     |
| `document.changed`  | File content modified     |
| `document.saved`    | File saved to disk        |
| `document.closed`   | File closed in editor     |
| `workspace.changed` | Workspace folders changed |
| `workspace.tree`    | Workspace structure       |

### Commands (Client → VS Code)

| Command                | Description             |
| ---------------------- | ----------------------- |
| `auth`                 | Authenticate connection |
| `ping`                 | Check connection health |
| `executeCommand`       | Execute VS Code command |
| `writeFile`            | Create/update file      |
| `readFile`             | Read file content       |
| `openFile`             | Open file in editor     |
| `saveFile`             | Save file to disk       |
| `deleteFile`           | Delete file/directory   |
| `createDirectory`      | Create directory        |
| `runShellCommand`      | Execute shell command   |
| `requestWorkspaceTree` | Get workspace structure |

---

## Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch
3. Follow TypeScript best practices
4. Add tests for new features
5. Submit a pull request

---

## License

MIT License - See LICENSE file for details

---

## Support

- **Issues**: Report bugs on GitHub
- **Documentation**: See [PROTOCOL.md](./PROTOCOL.md)
- **Examples**: Check `examples/` directory

---

## Changelog

### Version 1.0.0 (2026-02-20)

- Initial release
- WebSocket server with authentication
- File event monitoring
- Workspace integration
- Command execution
- Comprehensive protocol documentation

---

## Acknowledgments

Built with:

- [ws](https://github.com/websockets/ws) - WebSocket library
- [VS Code Extension API](https://code.visualstudio.com/api)
- TypeScript

---

**Made with ❤️ for the VS Code community**
