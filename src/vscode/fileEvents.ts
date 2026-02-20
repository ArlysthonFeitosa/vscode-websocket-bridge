/**
 * File events handler
 * Listens to VS Code file events and broadcasts them via WebSocket
 */

import * as vscode from "vscode";
import { WSBridgeServer } from "../websocket/server";
import { Logger } from "../utils/logger";

export class FileEventsHandler {
    private logger: Logger;
    private server: WSBridgeServer;
    private disposables: vscode.Disposable[] = [];

    constructor(server: WSBridgeServer, logger: Logger) {
        this.server = server;
        this.logger = logger;
    }

    /**
     * Register all file event listeners
     */
    public register(): void {
        this.logger.info("Registering file event listeners");

        // Document opened
        this.disposables.push(
            vscode.workspace.onDidOpenTextDocument((document) => {
                this.handleDocumentOpened(document);
            }),
        );

        // Document changed
        this.disposables.push(
            vscode.workspace.onDidChangeTextDocument((event) => {
                this.handleDocumentChanged(event);
            }),
        );

        // Document saved
        this.disposables.push(
            vscode.workspace.onDidSaveTextDocument((document) => {
                this.handleDocumentSaved(document);
            }),
        );

        // Document closed
        this.disposables.push(
            vscode.workspace.onDidCloseTextDocument((document) => {
                this.handleDocumentClosed(document);
            }),
        );

        this.logger.info("File event listeners registered");
    }

    /**
     * Dispose all event listeners
     */
    public dispose(): void {
        this.disposables.forEach((d) => d.dispose());
        this.disposables = [];
        this.logger.info("File event listeners disposed");
    }

    /**
     * Handle document opened event
     */
    private handleDocumentOpened(document: vscode.TextDocument): void {
        // Skip untitled or scheme other than file
        if (document.isUntitled || document.uri.scheme !== "file") {
            return;
        }

        this.logger.debug(`Document opened: ${document.fileName}`);

        this.server.broadcast({
            type: "document.opened",
            payload: {
                uri: document.uri.toString(),
                fileName: document.fileName,
                languageId: document.languageId,
                lineCount: document.lineCount,
                content: document.getText(),
            },
        });
    }

    /**
     * Handle document changed event
     */
    private handleDocumentChanged(event: vscode.TextDocumentChangeEvent): void {
        const document = event.document;

        // Skip untitled or scheme other than file
        if (document.isUntitled || document.uri.scheme !== "file") {
            return;
        }

        // Skip if no changes
        if (event.contentChanges.length === 0) {
            return;
        }

        this.logger.debug(`Document changed: ${document.fileName}`);

        this.server.broadcast({
            type: "document.changed",
            payload: {
                uri: document.uri.toString(),
                fileName: document.fileName,
                changes: event.contentChanges.map((change) => ({
                    range: {
                        start: {
                            line: change.range.start.line,
                            character: change.range.start.character,
                        },
                        end: {
                            line: change.range.end.line,
                            character: change.range.end.character,
                        },
                    },
                    text: change.text,
                })),
                contentAfterChange: document.getText(),
            },
        });
    }

    /**
     * Handle document saved event
     */
    private handleDocumentSaved(document: vscode.TextDocument): void {
        // Skip untitled or scheme other than file
        if (document.isUntitled || document.uri.scheme !== "file") {
            return;
        }

        this.logger.debug(`Document saved: ${document.fileName}`);

        this.server.broadcast({
            type: "document.saved",
            payload: {
                uri: document.uri.toString(),
                fileName: document.fileName,
                content: document.getText(),
            },
        });
    }

    /**
     * Handle document closed event
     */
    private handleDocumentClosed(document: vscode.TextDocument): void {
        // Skip untitled or scheme other than file
        if (document.isUntitled || document.uri.scheme !== "file") {
            return;
        }

        this.logger.debug(`Document closed: ${document.fileName}`);

        this.server.broadcast({
            type: "document.closed",
            payload: {
                uri: document.uri.toString(),
                fileName: document.fileName,
            },
        });
    }
}
