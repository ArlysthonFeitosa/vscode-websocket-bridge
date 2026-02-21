/**
 * Terminal handler
 * Manages terminal command execution and output capture
 */

import { exec } from "child_process";
import { promisify } from "util";
import * as vscode from "vscode";
import { Logger } from "../utils/logger";

const execAsync = promisify(exec);

export interface CommandResult {
    stdout: string;
    stderr: string;
    exitCode: number;
    error?: string;
}

export interface VisibleTerminalResult {
    terminalName: string;
    success: boolean;
    message: string;
}

export class TerminalHandler {
    private logger: Logger;
    private terminals: Map<string, vscode.Terminal> = new Map();

    constructor(logger: Logger) {
        this.logger = logger;
    }

    /**
     * Execute a shell command
     */
    public async executeCommand(
        command: string,
        cwd?: string,
    ): Promise<CommandResult> {
        this.logger.info(`Executing command: ${command}`);

        try {
            const { stdout, stderr } = await execAsync(command, {
                cwd: cwd || process.cwd(),
                encoding: "utf8",
                maxBuffer: 10 * 1024 * 1024, // 10MB
            });

            this.logger.debug(`Command completed: ${command}`);

            return {
                stdout: stdout || "",
                stderr: stderr || "",
                exitCode: 0,
            };
        } catch (error: unknown) {
            this.logger.error(`Command failed: ${command}`, error);

            // exec throws on non-zero exit code
            if (error && typeof error === "object" && "code" in error) {
                const execError = error as {
                    code?: number;
                    stdout?: string;
                    stderr?: string;
                    message?: string;
                };

                return {
                    stdout: execError.stdout || "",
                    stderr: execError.stderr || "",
                    exitCode: execError.code || 1,
                    error: execError.message || "Command execution failed",
                };
            }

            return {
                stdout: "",
                stderr: "",
                exitCode: 1,
                error:
                    error instanceof Error
                        ? error.message
                        : "Unknown error occurred",
            };
        }
    }

    /**
     * Execute command in a visible VS Code terminal
     */
    public executeInVisibleTerminal(
        command: string,
        cwd?: string,
        terminalName?: string,
    ): VisibleTerminalResult {
        this.logger.info(`Executing command in visible terminal: ${command}`);

        try {
            // Generate terminal name
            const name =
                terminalName ||
                `Remote Command - ${new Date().toLocaleTimeString()}`;

            // Create terminal with options
            const terminal = vscode.window.createTerminal({
                name,
                cwd: cwd || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
            });

            // Store terminal reference
            this.terminals.set(name, terminal);

            // Show terminal
            terminal.show(true); // true = preserve focus on editor

            // Send command to terminal
            terminal.sendText(command);

            this.logger.info(`Command sent to terminal: ${name}`);

            return {
                terminalName: name,
                success: true,
                message: `Command executed in terminal: ${name}`,
            };
        } catch (error) {
            this.logger.error(
                `Failed to execute command in terminal: ${command}`,
                error,
            );

            return {
                terminalName: "",
                success: false,
                message:
                    error instanceof Error
                        ? error.message
                        : "Failed to create terminal",
            };
        }
    }

    /**
     * Get or create a named terminal
     */
    public getOrCreateTerminal(name: string, cwd?: string): vscode.Terminal {
        let terminal = this.terminals.get(name);

        if (!terminal || terminal.exitStatus !== undefined) {
            // Terminal doesn't exist or was closed, create new one
            terminal = vscode.window.createTerminal({
                name,
                cwd: cwd || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
            });
            this.terminals.set(name, terminal);
        }

        return terminal;
    }

    /**
     * Execute command in a specific named terminal
     */
    public executeInNamedTerminal(
        terminalName: string,
        command: string,
        cwd?: string,
        show: boolean = true,
    ): VisibleTerminalResult {
        this.logger.info(
            `Executing command in terminal '${terminalName}': ${command}`,
        );

        try {
            const terminal = this.getOrCreateTerminal(terminalName, cwd);

            if (show) {
                terminal.show(true);
            }

            terminal.sendText(command);

            this.logger.info(
                `Command sent to terminal '${terminalName}': ${command}`,
            );

            return {
                terminalName,
                success: true,
                message: `Command executed in terminal: ${terminalName}`,
            };
        } catch (error) {
            this.logger.error(
                `Failed to execute command in terminal '${terminalName}'`,
                error,
            );

            return {
                terminalName,
                success: false,
                message:
                    error instanceof Error
                        ? error.message
                        : "Failed to execute in terminal",
            };
        }
    }

    /**
     * Dispose all managed terminals
     */
    public disposeAllTerminals(): void {
        this.terminals.forEach((terminal) => {
            terminal.dispose();
        });
        this.terminals.clear();
        this.logger.info("All managed terminals disposed");
    }

    /**
     * Validate command for security
     */
    public isCommandSafe(command: string): boolean {
        // Basic security check - prevent potentially dangerous commands
        const dangerousPatterns = [
            /rm\s+-rf\s+\//, // rm -rf /
            /:\(\)\{\s*:\|:&\s*\};:/, // Fork bomb
            /mkfs/, // Format disk
            /dd\s+if=.*of=\/dev/, // Disk operations
        ];

        for (const pattern of dangerousPatterns) {
            if (pattern.test(command)) {
                this.logger.warn(
                    `Potentially dangerous command blocked: ${command}`,
                );
                return false;
            }
        }

        return true;
    }
}
