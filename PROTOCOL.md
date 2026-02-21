# WebSocket Bridge Protocol Documentation

## Table of Contents

1. [Overview](#overview)
2. [Authentication Flow](#authentication-flow)
3. [Message Format](#message-format)
4. [Events Sent by VS Code](#events-sent-by-vs-code)
5. [Commands Received from Client](#commands-received-from-client)
6. [Error Handling](#error-handling)
7. [Examples](#examples)

---

## Overview

The WebSocket Bridge protocol enables bidirectional communication between VS Code and external applications. All messages are exchanged in JSON format.

**Server Address**: `ws://{host}:{port}`

Default configuration:

- **Host**: `localhost`
- **Port**: `8080`
- **Authentication**: Token-based

---

## Authentication Flow

### Step 1: Connect to WebSocket

```javascript
const ws = new WebSocket("ws://localhost:8080");
```

### Step 2: Send Authentication Message

**Immediately after connection**, the client must send an authentication message:

```json
{
    "type": "auth",
    "requestId": "uuid-v4",
    "payload": {
        "token": "your-secret-token"
    }
}
```

### Step 3: Receive Authentication Response

**Success:**

```json
{
    "type": "response",
    "requestId": "uuid-v4",
    "success": true,
    "payload": {
        "authenticated": true,
        "clientId": "generated-client-id"
    },
    "error": null
}
```

**Failure:**

```json
{
    "type": "response",
    "requestId": "uuid-v4",
    "success": false,
    "payload": null,
    "error": "Invalid authentication token"
}
```

**Note**: The connection will be closed if authentication fails.

---

## Message Format

### Base Message Structure

All messages follow this structure:

```typescript
{
  type: string;           // Message type identifier
  requestId?: string;     // Optional UUID for request/response correlation
  payload?: object;       // Message-specific data
}
```

### Response Message Structure

```typescript
{
  type: "response";
  requestId: string;      // Matches the request's requestId
  success: boolean;       // Operation result
  payload?: object;       // Response data (if success)
  error?: string | null;  // Error message (if failed)
}
```

---

## Events Sent by VS Code

These events are **broadcast** to all authenticated clients when they occur in VS Code.

### 1. Document Opened

**When**: A text document is opened in VS Code

**Event Type**: `document.opened`

**Payload Structure**:

```typescript
{
    uri: string; // File URI
    fileName: string; // Full file path
    languageId: string; // Language identifier (e.g., "typescript")
    lineCount: number; // Number of lines
    content: string; // Full file content
}
```

**Example**:

```json
{
    "type": "document.opened",
    "payload": {
        "uri": "file:///path/to/file.ts",
        "fileName": "/path/to/file.ts",
        "languageId": "typescript",
        "lineCount": 42,
        "content": "import * as vscode from 'vscode';\n..."
    }
}
```

---

### 2. Document Changed

**When**: Content of an open document is modified

**Event Type**: `document.changed`

**Payload Structure**:

```typescript
{
  uri: string;
  fileName: string;
  changes: Array<{
    range: {
      start: { line: number; character: number };
      end: { line: number; character: number };
    };
    text: string;  // New text inserted
  }>;
  contentAfterChange?: string;  // Full content after all changes
}
```

**Example**:

```json
{
    "type": "document.changed",
    "payload": {
        "uri": "file:///path/to/file.ts",
        "fileName": "/path/to/file.ts",
        "changes": [
            {
                "range": {
                    "start": { "line": 5, "character": 0 },
                    "end": { "line": 5, "character": 10 }
                },
                "text": "const x = 42;"
            }
        ],
        "contentAfterChange": "..."
    }
}
```

---

### 3. Document Saved

**When**: A document is saved to disk

**Event Type**: `document.saved`

**Payload Structure**:

```typescript
{
    uri: string;
    fileName: string;
    content: string; // Full file content
}
```

**Example**:

```json
{
    "type": "document.saved",
    "payload": {
        "uri": "file:///path/to/file.ts",
        "fileName": "/path/to/file.ts",
        "content": "..."
    }
}
```

---

### 4. Document Closed

**When**: A document is closed in VS Code

**Event Type**: `document.closed`

**Payload Structure**:

```typescript
{
    uri: string;
    fileName: string;
}
```

**Example**:

```json
{
    "type": "document.closed",
    "payload": {
        "uri": "file:///path/to/file.ts",
        "fileName": "/path/to/file.ts"
    }
}
```

---

### 5. Workspace Changed

**When**: Workspace folders are added or removed

**Event Type**: `workspace.changed`

**Payload Structure**:

```typescript
{
    workspaceFolders: Array<{
        uri: string;
        name: string;
        index: number;
    }>;
}
```

**Example**:

```json
{
    "type": "workspace.changed",
    "payload": {
        "workspaceFolders": [
            {
                "uri": "file:///path/to/workspace",
                "name": "my-project",
                "index": 0
            }
        ]
    }
}
```

---

### 6. Workspace Tree

**When**: Requested by client or workspace structure changes

**Event Type**: `workspace.tree`

**Payload Structure**:

```typescript
{
    tree: Array<FileTreeNode>;
}

interface FileTreeNode {
    name: string;
    path: string;
    type: "file" | "directory";
    children?: FileTreeNode[];
}
```

**Example**:

```json
{
    "type": "workspace.tree",
    "payload": {
        "tree": [
            {
                "name": "src",
                "path": "/path/to/src",
                "type": "directory",
                "children": [
                    {
                        "name": "index.ts",
                        "path": "/path/to/src/index.ts",
                        "type": "file"
                    }
                ]
            }
        ]
    }
}
```

---

### 7. Terminal Output (Real-time)

**When**: Output is generated by a command running in a visible terminal

**Event Type**: `terminal.output`

**Payload Structure**:

```typescript
{
    terminalName: string; // Name of the terminal
    data: string; // Output data (stdout or stderr)
    timestamp: number; // Unix timestamp in milliseconds
}
```

**Example**:

```json
{
    "type": "terminal.output",
    "payload": {
        "terminalName": "Development Server",
        "data": "Server started on port 3000\n",
        "timestamp": 1645564800000
    }
}
```

**Notes**:

- This event is sent in real-time as output is generated
- stderr output is prefixed with `[STDERR]` in the data field
- Only sent when `useVisibleTerminal: true` is used
- All authenticated clients receive these events

---

### 8. Terminal Completed

**When**: A command running in a visible terminal finishes execution

**Event Type**: `terminal.completed`

**Payload Structure**:

```typescript
{
    terminalName: string; // Name of the terminal
    exitCode: number; // Process exit code (0 = success)
    stdout: string; // Complete stdout output
    stderr: string; // Complete stderr output
    timestamp: number; // Unix timestamp in milliseconds
}
```

**Example (Success)**:

```json
{
    "type": "terminal.completed",
    "payload": {
        "terminalName": "NPM Install",
        "exitCode": 0,
        "stdout": "added 42 packages from 35 contributors\n",
        "stderr": "",
        "timestamp": 1645564802000
    }
}
```

**Example (Error)**:

```json
{
    "type": "terminal.completed",
    "payload": {
        "terminalName": "Build Task",
        "exitCode": 1,
        "stdout": "Building project...\n",
        "stderr": "Error: Module not found\n",
        "timestamp": 1645564805000
    }
}
```

**Notes**:

- Sent once when the command finishes
- Contains accumulated stdout and stderr from the entire execution
- Exit code of 0 typically indicates success, non-zero indicates error
- Only sent when `useVisibleTerminal: true` is used

---

## Commands Received from Client

These commands can be sent by external applications to control VS Code.

### 1. Execute Command

**Type**: `executeCommand`

**Description**: Execute any VS Code command

**Required Parameters**:

- `command` (string): VS Code command identifier

**Optional Parameters**:

- `args` (array): Command arguments

**Request Example**:

```json
{
    "type": "executeCommand",
    "requestId": "uuid-1",
    "payload": {
        "command": "workbench.action.files.save",
        "args": []
    }
}
```

**Success Response**:

```json
{
    "type": "response",
    "requestId": "uuid-1",
    "success": true,
    "payload": {
        "result": null
    },
    "error": null
}
```

---

### 2. Write File

**Type**: `writeFile`

**Description**: Create or overwrite a file

**Required Parameters**:

- `path` (string): Absolute file path
- `content` (string): File content

**Optional Parameters**:

- `createDirectories` (boolean): Create parent directories if needed

**Request Example**:

```json
{
    "type": "writeFile",
    "requestId": "uuid-2",
    "payload": {
        "path": "/path/to/new-file.ts",
        "content": "export const hello = 'world';",
        "createDirectories": true
    }
}
```

**Success Response**:

```json
{
    "type": "response",
    "requestId": "uuid-2",
    "success": true,
    "payload": {
        "path": "/path/to/new-file.ts"
    },
    "error": null
}
```

---

### 3. Read File

**Type**: `readFile`

**Description**: Read file content

**Required Parameters**:

- `path` (string): Absolute file path

**Request Example**:

```json
{
    "type": "readFile",
    "requestId": "uuid-3",
    "payload": {
        "path": "/path/to/file.ts"
    }
}
```

**Success Response**:

```json
{
    "type": "response",
    "requestId": "uuid-3",
    "success": true,
    "payload": {
        "path": "/path/to/file.ts",
        "content": "export const hello = 'world';"
    },
    "error": null
}
```

---

### 4. Open File

**Type**: `openFile`

**Description**: Open a file in VS Code editor

**Required Parameters**:

- `path` (string): Absolute file path

**Optional Parameters**:

- `preview` (boolean): Open in preview mode (default: true)
- `viewColumn` (number): Editor column (1, 2, 3, etc.)

**Request Example**:

```json
{
    "type": "openFile",
    "requestId": "uuid-4",
    "payload": {
        "path": "/path/to/file.ts",
        "preview": false,
        "viewColumn": 1
    }
}
```

**Success Response**:

```json
{
    "type": "response",
    "requestId": "uuid-4",
    "success": true,
    "payload": {
        "path": "/path/to/file.ts"
    },
    "error": null
}
```

---

### 5. Save File

**Type**: `saveFile`

**Description**: Save a file to disk

**Optional Parameters**:

- `path` (string): Specific file path (if not provided, saves active file)

**Request Example**:

```json
{
    "type": "saveFile",
    "requestId": "uuid-5",
    "payload": {
        "path": "/path/to/file.ts"
    }
}
```

**Success Response**:

```json
{
    "type": "response",
    "requestId": "uuid-5",
    "success": true,
    "payload": {
        "path": "/path/to/file.ts"
    },
    "error": null
}
```

---

### 6. Delete File

**Type**: `deleteFile`

**Description**: Delete a file or directory

**Required Parameters**:

- `path` (string): Absolute path

**Optional Parameters**:

- `recursive` (boolean): Delete directory recursively (default: false)

**Request Example**:

```json
{
    "type": "deleteFile",
    "requestId": "uuid-6",
    "payload": {
        "path": "/path/to/file.ts",
        "recursive": false
    }
}
```

**Success Response**:

```json
{
    "type": "response",
    "requestId": "uuid-6",
    "success": true,
    "payload": {
        "path": "/path/to/file.ts"
    },
    "error": null
}
```

---

### 7. Create Directory

**Type**: `createDirectory`

**Description**: Create a new directory

**Required Parameters**:

- `path` (string): Absolute directory path

**Request Example**:

```json
{
    "type": "createDirectory",
    "requestId": "uuid-7",
    "payload": {
        "path": "/path/to/new-directory"
    }
}
```

**Success Response**:

```json
{
    "type": "response",
    "requestId": "uuid-7",
    "success": true,
    "payload": {
        "path": "/path/to/new-directory"
    },
    "error": null
}
```

---

### 8. Run Shell Command

**Type**: `runShellCommand`

**Description**: Execute a shell command

**Required Parameters**:

- `command` (string): Shell command to execute

**Optional Parameters**:

- `cwd` (string): Working directory
- `captureOutput` (boolean): Capture stdout/stderr (default: false)
- `useVisibleTerminal` (boolean): If true, opens a visible terminal in VS Code (default: false)
- `terminalName` (string): Optional name for the terminal
- `reuseTerminal` (boolean): If true, reuses terminal with same name (default: false)

**Request Example (Background Execution)**:

```json
{
    "type": "runShellCommand",
    "requestId": "uuid-8",
    "payload": {
        "command": "npm install",
        "cwd": "/path/to/project",
        "captureOutput": true
    }
}
```

**Success Response (Background Execution)**:

```json
{
    "type": "response",
    "requestId": "uuid-8",
    "success": true,
    "payload": {
        "stdout": "added 42 packages...",
        "stderr": "",
        "exitCode": 0
    },
    "error": null
}
```

**Request Example (Visible Terminal)**:

```json
{
    "type": "runShellCommand",
    "requestId": "uuid-9",
    "payload": {
        "command": "npm run dev",
        "cwd": "/path/to/project",
        "useVisibleTerminal": true,
        "terminalName": "Development Server"
    }
}
```

**Success Response (Visible Terminal)**:

```json
{
    "type": "response",
    "requestId": "uuid-9",
    "success": true,
    "payload": {
        "terminalName": "Development Server",
        "success": true,
        "message": "Command executed in terminal: Development Server"
    },
    "error": null
}
```

**Request Example (Reuse Terminal)**:

```json
{
    "type": "runShellCommand",
    "requestId": "uuid-10",
    "payload": {
        "command": "mkdir test-folder",
        "cwd": "/path/to/project",
        "useVisibleTerminal": true,
        "terminalName": "My Terminal",
        "reuseTerminal": true
    }
}
```

**Notes**:

- Dangerous commands (e.g., `rm -rf /`) are blocked for security
- When `useVisibleTerminal` is true, a terminal window will appear in VS Code
- With `reuseTerminal` set to true and a `terminalName` specified, the same terminal will be reused for multiple commands
- Visible terminals persist until manually closed or the extension is deactivated

---

### 9. Request Workspace Tree

**Type**: `requestWorkspaceTree`

**Description**: Get current workspace file tree

**Optional Parameters**:

- `includeHidden` (boolean): Include hidden files (default: false)
- `maxDepth` (number): Maximum tree depth (default: 10)

**Request Example**:

```json
{
    "type": "requestWorkspaceTree",
    "requestId": "uuid-9",
    "payload": {
        "includeHidden": false,
        "maxDepth": 5
    }
}
```

**Success Response**:

```json
{
  "type": "response",
  "requestId": "uuid-9",
  "success": true,
  "payload": {
    "tree": [...]
  },
  "error": null
}
```

---

### 10. Ping

**Type**: `ping`

**Description**: Check connection health

**Request Example**:

```json
{
    "type": "ping",
    "requestId": "uuid-10"
}
```

**Response**:

```json
{
    "type": "pong",
    "requestId": "uuid-10",
    "payload": {
        "timestamp": 1645564800000
    }
}
```

---

## Error Handling

### Error Response Format

```json
{
    "type": "response",
    "requestId": "uuid",
    "success": false,
    "payload": null,
    "error": "Error message description"
}
```

### Common Error Messages

- `"Authentication required"` - Client not authenticated
- `"Invalid authentication token"` - Token verification failed
- `"Invalid message format"` - Malformed JSON or missing required fields
- `"Unknown message type: {type}"` - Unsupported message type
- `"Command blocked for security reasons"` - Dangerous shell command blocked
- `"No document to save"` - No active document for save operation
- `"File not found"` - Requested file doesn't exist

---

## Examples

### Complete Client Example (JavaScript)

```javascript
const WebSocket = require("ws");

class VSCodeBridge {
    constructor(url, token) {
        this.ws = new WebSocket(url);
        this.token = token;
        this.authenticated = false;

        this.ws.on("open", () => this.authenticate());
        this.ws.on("message", (data) => this.handleMessage(data));
    }

    authenticate() {
        this.send({
            type: "auth",
            requestId: this.generateId(),
            payload: { token: this.token },
        });
    }

    send(message) {
        this.ws.send(JSON.stringify(message));
    }

    handleMessage(data) {
        const message = JSON.parse(data);

        if (message.type === "response" && !this.authenticated) {
            this.authenticated = message.success;
            console.log("Authenticated:", this.authenticated);
        } else {
            console.log("Event received:", message);
        }
    }

    writeFile(path, content) {
        this.send({
            type: "writeFile",
            requestId: this.generateId(),
            payload: { path, content },
        });
    }

    generateId() {
        return `${Date.now()}-${Math.random()}`;
    }
}

// Usage
const bridge = new VSCodeBridge("ws://localhost:8080", "your-token");

setTimeout(() => {
    bridge.writeFile("/tmp/test.txt", "Hello from external app!");
}, 1000);
```

---

## Security Considerations

1. **Always use authentication tokens** in production
2. **Restrict allowed hosts** via `REMOTE_WS_HOST`
3. **Shell commands are validated** - dangerous patterns are blocked
4. **Use HTTPS/WSS** for remote connections
5. **Limit token exposure** - use environment variables

---

## Version

Protocol Version: **1.0.0**

Last Updated: 2026-02-20
