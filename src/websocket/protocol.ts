/**
 * Protocol definitions for WebSocket communication
 * Defines all message types, payloads, and interfaces
 */

/**
 * Base message structure for all WebSocket communications
 */
export interface BaseMessage {
    type: string;
    requestId?: string;
    payload?: unknown;
}

/**
 * Response message structure
 */
export interface ResponseMessage extends BaseMessage {
    type: "response";
    requestId: string;
    success: boolean;
    payload?: unknown;
    error?: string | null;
}

/**
 * Authentication message from client
 */
export interface AuthMessage extends BaseMessage {
    type: "auth";
    payload: {
        token: string;
    };
}

/**
 * Ping message for connection health check
 */
export interface PingMessage extends BaseMessage {
    type: "ping";
}

/**
 * Pong response message
 */
export interface PongMessage extends BaseMessage {
    type: "pong";
    payload: {
        timestamp: number;
    };
}

// ============================================
// VS Code → WebSocket Events
// ============================================

/**
 * Document opened event
 */
export interface DocumentOpenedEvent extends BaseMessage {
    type: "document.opened";
    payload: {
        uri: string;
        fileName: string;
        languageId: string;
        lineCount: number;
        content: string;
    };
}

/**
 * Document changed event
 */
export interface DocumentChangedEvent extends BaseMessage {
    type: "document.changed";
    payload: {
        uri: string;
        fileName: string;
        changes: Array<{
            range: {
                start: { line: number; character: number };
                end: { line: number; character: number };
            };
            text: string;
        }>;
        contentAfterChange?: string;
    };
}

/**
 * Document saved event
 */
export interface DocumentSavedEvent extends BaseMessage {
    type: "document.saved";
    payload: {
        uri: string;
        fileName: string;
        content: string;
    };
}

/**
 * Document closed event
 */
export interface DocumentClosedEvent extends BaseMessage {
    type: "document.closed";
    payload: {
        uri: string;
        fileName: string;
    };
}

/**
 * Workspace changed event
 */
export interface WorkspaceChangedEvent extends BaseMessage {
    type: "workspace.changed";
    payload: {
        workspaceFolders: Array<{
            uri: string;
            name: string;
            index: number;
        }>;
    };
}

/**
 * Workspace tree structure
 */
export interface WorkspaceTreeEvent extends BaseMessage {
    type: "workspace.tree";
    payload: {
        tree: FileTreeNode[];
    };
}

/**
 * File tree node structure
 */
export interface FileTreeNode {
    name: string;
    path: string;
    type: "file" | "directory";
    children?: FileTreeNode[];
}

/**
 * Terminal output event (real-time)
 */
export interface TerminalOutputEvent extends BaseMessage {
    type: "terminal.output";
    payload: {
        terminalName: string;
        data: string;
        timestamp: number;
    };
}

/**
 * Terminal command completed event
 */
export interface TerminalCompletedEvent extends BaseMessage {
    type: "terminal.completed";
    payload: {
        terminalName: string;
        exitCode: number;
        stdout: string;
        stderr: string;
        timestamp: number;
    };
}

/**
 * Terminal command executed event
 */
export interface TerminalCommandEvent extends BaseMessage {
    type: "terminal.command";
    payload: {
        terminalId: string;
        command: string;
        cwd: string;
    };
}

// ============================================
// WebSocket → VS Code Commands
// ============================================

/**
 * Execute VS Code command
 */
export interface ExecuteCommandMessage extends BaseMessage {
    type: "executeCommand";
    payload: {
        command: string;
        args?: unknown[];
    };
}

/**
 * Write file command
 */
export interface WriteFileMessage extends BaseMessage {
    type: "writeFile";
    payload: {
        path: string;
        content: string;
        createDirectories?: boolean;
    };
}

/**
 * Open file command
 */
export interface OpenFileMessage extends BaseMessage {
    type: "openFile";
    payload: {
        path: string;
        preview?: boolean;
        viewColumn?: number;
    };
}

/**
 * Save file command
 */
export interface SaveFileMessage extends BaseMessage {
    type: "saveFile";
    payload: {
        path?: string; // If not provided, saves active file
    };
}

/**
 * Run shell command
 */
export interface RunShellCommandMessage extends BaseMessage {
    type: "runShellCommand";
    payload: {
        command: string;
        cwd?: string;
        captureOutput?: boolean;
        useVisibleTerminal?: boolean; // If true, opens a visible terminal in VS Code
        terminalName?: string; // Optional name for the terminal
        reuseTerminal?: boolean; // If true, reuses terminal with same name
    };
}

/**
 * Request workspace tree
 */
export interface RequestWorkspaceTreeMessage extends BaseMessage {
    type: "requestWorkspaceTree";
    payload?: {
        includeHidden?: boolean;
        maxDepth?: number;
    };
}

/**
 * Read file command
 */
export interface ReadFileMessage extends BaseMessage {
    type: "readFile";
    payload: {
        path: string;
    };
}

/**
 * Delete file command
 */
export interface DeleteFileMessage extends BaseMessage {
    type: "deleteFile";
    payload: {
        path: string;
        recursive?: boolean;
    };
}

/**
 * Create directory command
 */
export interface CreateDirectoryMessage extends BaseMessage {
    type: "createDirectory";
    payload: {
        path: string;
    };
}

/**
 * Union type of all incoming messages from WebSocket clients
 */
export type IncomingMessage =
    | AuthMessage
    | PingMessage
    | ExecuteCommandMessage
    | WriteFileMessage
    | OpenFileMessage
    | SaveFileMessage
    | RunShellCommandMessage
    | RequestWorkspaceTreeMessage
    | ReadFileMessage
    | DeleteFileMessage
    | CreateDirectoryMessage;

/**
 * Union type of all outgoing messages to WebSocket clients
 */
export type OutgoingMessage =
    | ResponseMessage
    | PongMessage
    | DocumentOpenedEvent
    | DocumentChangedEvent
    | DocumentSavedEvent
    | DocumentClosedEvent
    | WorkspaceChangedEvent
    | WorkspaceTreeEvent
    | TerminalOutputEvent
    | TerminalCompletedEvent
    | TerminalCommandEvent;

/**
 * Type guard to check if message is valid BaseMessage
 */
export function isValidMessage(data: unknown): data is BaseMessage {
    if (typeof data !== "object" || data === null) {
        return false;
    }

    const msg = data as Record<string, unknown>;
    return typeof msg.type === "string";
}

/**
 * Create a response message
 */
export function createResponse(
    requestId: string,
    success: boolean,
    payload?: unknown,
    error?: string,
): ResponseMessage {
    return {
        type: "response",
        requestId,
        success,
        payload: payload ?? null,
        error: error ?? null,
    };
}

/**
 * Create an error response
 */
export function createErrorResponse(
    requestId: string,
    error: string,
): ResponseMessage {
    return createResponse(requestId, false, null, error);
}

/**
 * Create a success response
 */
export function createSuccessResponse(
    requestId: string,
    payload?: unknown,
): ResponseMessage {
    return createResponse(requestId, true, payload);
}
