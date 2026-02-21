/**
 * Pseudo Terminal implementation
 * Allows capturing terminal output while keeping it visible in VS Code
 */

import * as vscode from "vscode";
import { spawn, ChildProcess } from "child_process";
import { Logger } from "../utils/logger";

export interface PseudoTerminalOptions {
    name: string;
    cwd?: string;
    onData?: (data: string) => void;
    onExit?: (exitCode: number) => void;
}

export class CustomPseudoterminal implements vscode.Pseudoterminal {
    private writeEmitter = new vscode.EventEmitter<string>();
    private closeEmitter = new vscode.EventEmitter<number>();
    private process: ChildProcess | null = null;
    private logger: Logger;
    private options: PseudoTerminalOptions;

    onDidWrite: vscode.Event<string> = this.writeEmitter.event;
    onDidClose: vscode.Event<number> = this.closeEmitter.event;

    constructor(logger: Logger, options: PseudoTerminalOptions) {
        this.logger = logger;
        this.options = options;
    }

    open(): void {
        // Terminal opened, ready to receive commands
        this.writeEmitter.fire(`\x1b[1;32m${this.options.name}\x1b[0m\r\n\r\n`);
    }

    close(): void {
        // Kill process if still running
        if (this.process && !this.process.killed) {
            this.process.kill();
        }
    }

    /**
     * Execute a command in this pseudoterminal
     */
    public executeCommand(command: string): void {
        // Show command being executed
        this.writeEmitter.fire(`\x1b[1;36m$ ${command}\x1b[0m\r\n`);

        // Determine shell based on platform
        const shell = process.platform === "win32" ? "cmd.exe" : "/bin/sh";
        const shellArgs =
            process.platform === "win32" ? ["/c", command] : ["-c", command];

        // Spawn process
        this.process = spawn(shell, shellArgs, {
            cwd: this.options.cwd || process.cwd(),
            env: process.env,
        });

        // Capture stdout
        this.process.stdout?.on("data", (data: Buffer) => {
            const text = data.toString();
            this.writeEmitter.fire(text.replace(/\n/g, "\r\n"));

            // Send to callback
            if (this.options.onData) {
                this.options.onData(text);
            }
        });

        // Capture stderr
        this.process.stderr?.on("data", (data: Buffer) => {
            const text = data.toString();
            this.writeEmitter.fire(
                `\x1b[1;31m${text}\x1b[0m`.replace(/\n/g, "\r\n"),
            );

            // Send to callback (with error indicator)
            if (this.options.onData) {
                this.options.onData(`[STDERR] ${text}`);
            }
        });

        // Handle process exit
        this.process.on("close", (code: number) => {
            const exitCode = code ?? 0;

            if (exitCode === 0) {
                this.writeEmitter.fire(
                    `\r\n\x1b[1;32m[Process exited with code ${exitCode}]\x1b[0m\r\n`,
                );
            } else {
                this.writeEmitter.fire(
                    `\r\n\x1b[1;31m[Process exited with code ${exitCode}]\x1b[0m\r\n`,
                );
            }

            // Notify callback
            if (this.options.onExit) {
                this.options.onExit(exitCode);
            }

            this.logger.info(
                `Command exited with code ${exitCode}: ${command}`,
            );
        });

        // Handle errors
        this.process.on("error", (error: Error) => {
            this.writeEmitter.fire(
                `\r\n\x1b[1;31m[Error: ${error.message}]\x1b[0m\r\n`,
            );
            this.logger.error(`Process error: ${command}`, error);

            if (this.options.onExit) {
                this.options.onExit(1);
            }
        });
    }
}

export class PseudoTerminalManager {
    private logger: Logger;
    private terminals: Map<string, vscode.Terminal> = new Map();
    private pseudoTerminals: Map<string, CustomPseudoterminal> = new Map();

    constructor(logger: Logger) {
        this.logger = logger;
    }

    /**
     * Create a new pseudoterminal
     */
    public createTerminal(
        name: string,
        cwd?: string,
        onData?: (data: string) => void,
        onExit?: (exitCode: number) => void,
    ): vscode.Terminal {
        // Create pseudoterminal implementation
        const pty = new CustomPseudoterminal(this.logger, {
            name,
            cwd,
            onData,
            onExit,
        });

        // Store reference
        this.pseudoTerminals.set(name, pty);

        // Create VS Code terminal
        const terminal = vscode.window.createTerminal({
            name,
            pty,
        });

        // Store terminal reference
        this.terminals.set(name, terminal);

        return terminal;
    }

    /**
     * Execute command in a specific terminal
     */
    public executeInTerminal(terminalName: string, command: string): void {
        const pty = this.pseudoTerminals.get(terminalName);
        if (!pty) {
            throw new Error(`Terminal not found: ${terminalName}`);
        }

        pty.executeCommand(command);
    }

    /**
     * Get or create a terminal
     */
    public getOrCreateTerminal(
        name: string,
        cwd?: string,
        onData?: (data: string) => void,
        onExit?: (exitCode: number) => void,
    ): vscode.Terminal {
        const existingTerminal = this.terminals.get(name);

        if (existingTerminal && existingTerminal.exitStatus === undefined) {
            // Terminal exists and is still active
            return existingTerminal;
        }

        // Create new terminal
        return this.createTerminal(name, cwd, onData, onExit);
    }

    /**
     * Dispose all terminals
     */
    public disposeAll(): void {
        this.terminals.forEach((terminal) => {
            terminal.dispose();
        });
        this.terminals.clear();
        this.pseudoTerminals.clear();
        this.logger.info("All pseudoterminals disposed");
    }

    /**
     * Dispose a specific terminal
     */
    public dispose(name: string): void {
        const terminal = this.terminals.get(name);
        if (terminal) {
            terminal.dispose();
            this.terminals.delete(name);
            this.pseudoTerminals.delete(name);
            this.logger.info(`Pseudoterminal disposed: ${name}`);
        }
    }
}
