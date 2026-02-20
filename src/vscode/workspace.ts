/**
 * Workspace handler
 * Manages workspace-related events and operations
 */

import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";
import { WSBridgeServer } from "../websocket/server";
import { Logger } from "../utils/logger";
import { FileTreeNode } from "../websocket/protocol";

export class WorkspaceHandler {
    private logger: Logger;
    private server: WSBridgeServer;
    private disposables: vscode.Disposable[] = [];

    constructor(server: WSBridgeServer, logger: Logger) {
        this.server = server;
        this.logger = logger;
    }

    /**
     * Register workspace event listeners
     */
    public register(): void {
        this.logger.info("Registering workspace event listeners");

        // Workspace folders changed
        this.disposables.push(
            vscode.workspace.onDidChangeWorkspaceFolders((event) => {
                this.handleWorkspaceFoldersChanged(event);
            }),
        );

        this.logger.info("Workspace event listeners registered");
    }

    /**
     * Dispose all event listeners
     */
    public dispose(): void {
        this.disposables.forEach((d) => d.dispose());
        this.disposables = [];
        this.logger.info("Workspace event listeners disposed");
    }

    /**
     * Handle workspace folders changed event
     */
    private handleWorkspaceFoldersChanged(
        _event: vscode.WorkspaceFoldersChangeEvent,
    ): void {
        this.logger.debug("Workspace folders changed");

        const folders = vscode.workspace.workspaceFolders || [];

        this.server.broadcast({
            type: "workspace.changed",
            payload: {
                workspaceFolders: folders.map((folder) => ({
                    uri: folder.uri.toString(),
                    name: folder.name,
                    index: folder.index,
                })),
            },
        });
    }

    /**
     * Get workspace tree structure
     */
    public async getWorkspaceTree(
        includeHidden: boolean = false,
        maxDepth: number = 10,
    ): Promise<FileTreeNode[]> {
        const workspaceFolders = vscode.workspace.workspaceFolders;

        if (!workspaceFolders || workspaceFolders.length === 0) {
            this.logger.warn("No workspace folders found");
            return [];
        }

        const trees: FileTreeNode[] = [];

        for (const folder of workspaceFolders) {
            try {
                const tree = await this.buildFileTree(
                    folder.uri.fsPath,
                    includeHidden,
                    maxDepth,
                    0,
                );
                if (tree) {
                    trees.push(tree);
                }
            } catch (error) {
                this.logger.error(
                    `Failed to build tree for ${folder.name}`,
                    error,
                );
            }
        }

        return trees;
    }

    /**
     * Build file tree recursively
     */
    private async buildFileTree(
        dirPath: string,
        includeHidden: boolean,
        maxDepth: number,
        currentDepth: number,
    ): Promise<FileTreeNode | null> {
        if (currentDepth >= maxDepth) {
            return null;
        }

        try {
            const stats = await fs.promises.stat(dirPath);
            const name = path.basename(dirPath);

            // Skip hidden files/folders if not included
            if (!includeHidden && name.startsWith(".")) {
                return null;
            }

            if (stats.isFile()) {
                return {
                    name,
                    path: dirPath,
                    type: "file",
                };
            }

            if (stats.isDirectory()) {
                const entries = await fs.promises.readdir(dirPath);
                const children: FileTreeNode[] = [];

                for (const entry of entries) {
                    const entryPath = path.join(dirPath, entry);
                    const childNode = await this.buildFileTree(
                        entryPath,
                        includeHidden,
                        maxDepth,
                        currentDepth + 1,
                    );

                    if (childNode) {
                        children.push(childNode);
                    }
                }

                return {
                    name,
                    path: dirPath,
                    type: "directory",
                    children: children.sort((a, b) => {
                        // Directories first, then files
                        if (a.type !== b.type) {
                            return a.type === "directory" ? -1 : 1;
                        }
                        return a.name.localeCompare(b.name);
                    }),
                };
            }

            return null;
        } catch (error) {
            this.logger.error(`Failed to process path: ${dirPath}`, error);
            return null;
        }
    }

    /**
     * Broadcast workspace tree to all clients
     */
    public async broadcastWorkspaceTree(
        includeHidden: boolean = false,
        maxDepth: number = 10,
    ): Promise<void> {
        const tree = await this.getWorkspaceTree(includeHidden, maxDepth);

        this.server.broadcast({
            type: "workspace.tree",
            payload: {
                tree,
            },
        });
    }
}
