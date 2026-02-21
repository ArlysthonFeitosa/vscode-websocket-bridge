/**
 * VS Code WebSocket Bridge Extension
 * Main entry point
 */

import * as vscode from "vscode";
import * as dotenv from "dotenv";
import * as path from "path";
import { Logger, LogLevel } from "./utils/logger";
import { WSBridgeServer, MessageHandler } from "./websocket/server";
import { FileEventsHandler } from "./vscode/fileEvents";
import { WorkspaceHandler } from "./vscode/workspace";
import { TerminalHandler } from "./vscode/terminal";
import { PseudoTerminalManager } from "./vscode/pseudoTerminal";
import {
    IncomingMessage,
    ExecuteCommandMessage,
    WriteFileMessage,
    OpenFileMessage,
    SaveFileMessage,
    RunShellCommandMessage,
    RequestWorkspaceTreeMessage,
    ReadFileMessage,
    DeleteFileMessage,
    CreateDirectoryMessage,
    createSuccessResponse,
    createErrorResponse,
} from "./websocket/protocol";

// Load environment variables
dotenv.config({ path: path.join(__dirname, "..", ".env") });

// Global instances
let logger: Logger;
let server: WSBridgeServer;
let fileEventsHandler: FileEventsHandler;
let workspaceHandler: WorkspaceHandler;
let terminalHandler: TerminalHandler;
let pseudoTerminalManager: PseudoTerminalManager;

/**
 * Activate extension
 */
export async function activate(
    context: vscode.ExtensionContext,
): Promise<void> {
    // Initialize logger
    logger = new Logger("WebSocket Bridge", LogLevel.DEBUG);
    logger.info("Activating WebSocket Bridge extension");

    try {
        // Check if extension is enabled
        const config = vscode.workspace.getConfiguration("websocketBridge");
        const enabled = config.get<boolean>("enabled", true);

        if (!enabled) {
            logger.info("Extension is disabled in settings");
            return;
        }

        // Load configuration from environment
        const port = parseInt(process.env.REMOTE_WS_PORT || "8080", 10);
        const token = process.env.REMOTE_WS_TOKEN || "";
        const host = process.env.REMOTE_WS_HOST || "localhost";

        if (!token) {
            logger.warn(
                "REMOTE_WS_TOKEN not set - server will accept all connections",
            );
        }

        // Create WebSocket server
        server = new WSBridgeServer(
            {
                port,
                host,
                authConfig: {
                    token,
                    allowedHosts: [host, "localhost", "127.0.0.1"],
                },
            },
            logger,
        );

        // Register message handlers
        registerMessageHandlers();

        // Start server
        await server.start();
        logger.info(`WebSocket server started on ${host}:${port}`);

        // Initialize VS Code event handlers
        fileEventsHandler = new FileEventsHandler(server, logger);
        fileEventsHandler.register();

        workspaceHandler = new WorkspaceHandler(server, logger);
        workspaceHandler.register();

        terminalHandler = new TerminalHandler(logger);
        pseudoTerminalManager = new PseudoTerminalManager(logger);

        // Register disposables
        context.subscriptions.push({
            dispose: async () => {
                await deactivate();
            },
        });

        // Show info message
        vscode.window.showInformationMessage(
            `WebSocket Bridge: Server running on ${host}:${port}`,
        );

        logger.info("WebSocket Bridge extension activated successfully");
    } catch (error) {
        logger.error("Failed to activate extension", error);
        vscode.window.showErrorMessage(
            `WebSocket Bridge: Failed to start - ${error instanceof Error ? error.message : String(error)}`,
        );
    }
}

/**
 * Deactivate extension
 */
export async function deactivate(): Promise<void> {
    logger?.info("Deactivating WebSocket Bridge extension");

    try {
        // Dispose handlers
        fileEventsHandler?.dispose();
        workspaceHandler?.dispose();

        // Dispose all managed terminals
        terminalHandler?.disposeAllTerminals();
        pseudoTerminalManager?.disposeAll();

        // Stop server
        if (server) {
            await server.stop();
        }

        logger?.info("WebSocket Bridge extension deactivated");
        logger?.dispose();
    } catch (error) {
        logger?.error("Error during deactivation", error);
    }
}

/**
 * Register all message handlers
 */
function registerMessageHandlers(): void {
    server.registerHandler("executeCommand", handleExecuteCommand);
    server.registerHandler("writeFile", handleWriteFile);
    server.registerHandler("openFile", handleOpenFile);
    server.registerHandler("saveFile", handleSaveFile);
    server.registerHandler("runShellCommand", handleRunShellCommand);
    server.registerHandler("requestWorkspaceTree", handleRequestWorkspaceTree);
    server.registerHandler("readFile", handleReadFile);
    server.registerHandler("deleteFile", handleDeleteFile);
    server.registerHandler("createDirectory", handleCreateDirectory);

    logger.info("Message handlers registered");
}

/**
 * Handle executeCommand message
 */
const handleExecuteCommand: MessageHandler = async (
    clientId,
    message: IncomingMessage,
) => {
    const msg = message as ExecuteCommandMessage;
    const requestId = msg.requestId || "unknown";

    try {
        logger.info(`Executing VS Code command: ${msg.payload.command}`);

        const result = await vscode.commands.executeCommand(
            msg.payload.command,
            ...(msg.payload.args || []),
        );

        server.sendToClient(
            clientId,
            createSuccessResponse(requestId, { result }),
        );
    } catch (error) {
        logger.error(
            `Failed to execute command: ${msg.payload.command}`,
            error,
        );
        server.sendToClient(
            clientId,
            createErrorResponse(
                requestId,
                error instanceof Error
                    ? error.message
                    : "Command execution failed",
            ),
        );
    }
};

/**
 * Handle writeFile message
 */
const handleWriteFile: MessageHandler = async (
    clientId,
    message: IncomingMessage,
) => {
    const msg = message as WriteFileMessage;
    const requestId = msg.requestId || "unknown";

    try {
        logger.info(`Writing file: ${msg.payload.path}`);

        const uri = vscode.Uri.file(msg.payload.path);
        const content = Buffer.from(msg.payload.content, "utf8");

        await vscode.workspace.fs.writeFile(uri, content);

        server.sendToClient(
            clientId,
            createSuccessResponse(requestId, { path: msg.payload.path }),
        );
    } catch (error) {
        logger.error(`Failed to write file: ${msg.payload.path}`, error);
        server.sendToClient(
            clientId,
            createErrorResponse(
                requestId,
                error instanceof Error ? error.message : "File write failed",
            ),
        );
    }
};

/**
 * Handle openFile message
 */
const handleOpenFile: MessageHandler = async (
    clientId,
    message: IncomingMessage,
) => {
    const msg = message as OpenFileMessage;
    const requestId = msg.requestId || "unknown";

    try {
        logger.info(`Opening file: ${msg.payload.path}`);

        const uri = vscode.Uri.file(msg.payload.path);
        const document = await vscode.workspace.openTextDocument(uri);

        await vscode.window.showTextDocument(document, {
            preview: msg.payload.preview ?? true,
            viewColumn: msg.payload.viewColumn ?? vscode.ViewColumn.One,
        });

        server.sendToClient(
            clientId,
            createSuccessResponse(requestId, { path: msg.payload.path }),
        );
    } catch (error) {
        logger.error(`Failed to open file: ${msg.payload.path}`, error);
        server.sendToClient(
            clientId,
            createErrorResponse(
                requestId,
                error instanceof Error ? error.message : "File open failed",
            ),
        );
    }
};

/**
 * Handle saveFile message
 */
const handleSaveFile: MessageHandler = async (
    clientId,
    message: IncomingMessage,
) => {
    const msg = message as SaveFileMessage;
    const requestId = msg.requestId || "unknown";

    try {
        let document: vscode.TextDocument | undefined;

        if (msg.payload.path) {
            const uri = vscode.Uri.file(msg.payload.path);
            document = vscode.workspace.textDocuments.find(
                (doc) => doc.uri.toString() === uri.toString(),
            );
        } else {
            document = vscode.window.activeTextEditor?.document;
        }

        if (!document) {
            throw new Error("No document to save");
        }

        await document.save();

        server.sendToClient(
            clientId,
            createSuccessResponse(requestId, { path: document.fileName }),
        );
    } catch (error) {
        logger.error("Failed to save file", error);
        server.sendToClient(
            clientId,
            createErrorResponse(
                requestId,
                error instanceof Error ? error.message : "File save failed",
            ),
        );
    }
};

/**
 * Handle runShellCommand message
 */
const handleRunShellCommand: MessageHandler = async (
    clientId,
    message: IncomingMessage,
) => {
    const msg = message as RunShellCommandMessage;
    const requestId = msg.requestId || "unknown";

    try {
        logger.info(`Running shell command: ${msg.payload.command}`);

        // Security check
        if (!terminalHandler.isCommandSafe(msg.payload.command)) {
            throw new Error("Command blocked for security reasons");
        }

        // Check if user wants visible terminal
        if (msg.payload.useVisibleTerminal) {
            // Execute in visible terminal with output capture
            const terminalName =
                msg.payload.terminalName ||
                `Remote Command - ${new Date().toLocaleTimeString()}`;

            // Accumulated output
            let stdout = "";
            let stderr = "";

            // Create or get terminal with callbacks
            const terminal = pseudoTerminalManager.getOrCreateTerminal(
                terminalName,
                msg.payload.cwd,
                // onData callback - send output in real-time
                (data: string) => {
                    // Store output
                    if (data.startsWith("[STDERR]")) {
                        stderr += data.substring(9); // Remove [STDERR] prefix
                    } else {
                        stdout += data;
                    }

                    // Broadcast output event to all clients
                    server.broadcast({
                        type: "terminal.output",
                        payload: {
                            terminalName,
                            data,
                            timestamp: Date.now(),
                        },
                    });
                },
                // onExit callback - send final result
                (exitCode: number) => {
                    // Send completion event
                    server.broadcast({
                        type: "terminal.completed",
                        payload: {
                            terminalName,
                            exitCode,
                            stdout,
                            stderr,
                            timestamp: Date.now(),
                        },
                    });

                    logger.info(
                        `Terminal ${terminalName} completed with exit code ${exitCode}`,
                    );
                },
            );

            // Show terminal
            terminal.show(true);

            // Execute command
            pseudoTerminalManager.executeInTerminal(
                terminalName,
                msg.payload.command,
            );

            // Send immediate response
            server.sendToClient(
                clientId,
                createSuccessResponse(requestId, {
                    terminalName,
                    success: true,
                    message: `Command executing in terminal: ${terminalName}`,
                    note: "Output will be sent via terminal.output events",
                }),
            );
        } else {
            // Execute in background and capture output (original behavior)
            const result = await terminalHandler.executeCommand(
                msg.payload.command,
                msg.payload.cwd,
            );

            server.sendToClient(
                clientId,
                createSuccessResponse(requestId, result),
            );
        }
    } catch (error) {
        logger.error(`Failed to run command: ${msg.payload.command}`, error);
        server.sendToClient(
            clientId,
            createErrorResponse(
                requestId,
                error instanceof Error
                    ? error.message
                    : "Command execution failed",
            ),
        );
    }
};

/**
 * Handle requestWorkspaceTree message
 */
const handleRequestWorkspaceTree: MessageHandler = async (
    clientId,
    message: IncomingMessage,
) => {
    const msg = message as RequestWorkspaceTreeMessage;
    const requestId = msg.requestId || "unknown";

    try {
        logger.info("Requesting workspace tree");

        const includeHidden = msg.payload?.includeHidden ?? false;
        const maxDepth = msg.payload?.maxDepth ?? 10;

        const tree = await workspaceHandler.getWorkspaceTree(
            includeHidden,
            maxDepth,
        );

        server.sendToClient(
            clientId,
            createSuccessResponse(requestId, { tree }),
        );
    } catch (error) {
        logger.error("Failed to get workspace tree", error);
        server.sendToClient(
            clientId,
            createErrorResponse(
                requestId,
                error instanceof Error
                    ? error.message
                    : "Failed to get workspace tree",
            ),
        );
    }
};

/**
 * Handle readFile message
 */
const handleReadFile: MessageHandler = async (
    clientId,
    message: IncomingMessage,
) => {
    const msg = message as ReadFileMessage;
    const requestId = msg.requestId || "unknown";

    try {
        logger.info(`Reading file: ${msg.payload.path}`);

        const uri = vscode.Uri.file(msg.payload.path);
        const content = await vscode.workspace.fs.readFile(uri);

        server.sendToClient(
            clientId,
            createSuccessResponse(requestId, {
                path: msg.payload.path,
                content: Buffer.from(content).toString("utf8"),
            }),
        );
    } catch (error) {
        logger.error(`Failed to read file: ${msg.payload.path}`, error);
        server.sendToClient(
            clientId,
            createErrorResponse(
                requestId,
                error instanceof Error ? error.message : "File read failed",
            ),
        );
    }
};

/**
 * Handle deleteFile message
 */
const handleDeleteFile: MessageHandler = async (
    clientId,
    message: IncomingMessage,
) => {
    const msg = message as DeleteFileMessage;
    const requestId = msg.requestId || "unknown";

    try {
        logger.info(`Deleting file: ${msg.payload.path}`);

        const uri = vscode.Uri.file(msg.payload.path);
        await vscode.workspace.fs.delete(uri, {
            recursive: msg.payload.recursive ?? false,
            useTrash: true,
        });

        server.sendToClient(
            clientId,
            createSuccessResponse(requestId, { path: msg.payload.path }),
        );
    } catch (error) {
        logger.error(`Failed to delete file: ${msg.payload.path}`, error);
        server.sendToClient(
            clientId,
            createErrorResponse(
                requestId,
                error instanceof Error ? error.message : "File deletion failed",
            ),
        );
    }
};

/**
 * Handle createDirectory message
 */
const handleCreateDirectory: MessageHandler = async (
    clientId,
    message: IncomingMessage,
) => {
    const msg = message as CreateDirectoryMessage;
    const requestId = msg.requestId || "unknown";

    try {
        logger.info(`Creating directory: ${msg.payload.path}`);

        const uri = vscode.Uri.file(msg.payload.path);
        await vscode.workspace.fs.createDirectory(uri);

        server.sendToClient(
            clientId,
            createSuccessResponse(requestId, { path: msg.payload.path }),
        );
    } catch (error) {
        logger.error(`Failed to create directory: ${msg.payload.path}`, error);
        server.sendToClient(
            clientId,
            createErrorResponse(
                requestId,
                error instanceof Error
                    ? error.message
                    : "Directory creation failed",
            ),
        );
    }
};
