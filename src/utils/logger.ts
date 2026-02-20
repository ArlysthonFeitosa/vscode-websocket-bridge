/**
 * Logger utility for WebSocket Bridge extension
 * Provides structured logging with different levels
 */

import * as vscode from "vscode";

export enum LogLevel {
    DEBUG = 0,
    INFO = 1,
    WARN = 2,
    ERROR = 3,
}

export class Logger {
    private outputChannel: vscode.OutputChannel;
    private minLevel: LogLevel;

    constructor(channelName: string, minLevel: LogLevel = LogLevel.INFO) {
        this.outputChannel = vscode.window.createOutputChannel(channelName);
        this.minLevel = minLevel;
    }

    /**
     * Log debug message
     */
    public debug(message: string, ...args: unknown[]): void {
        this.log(LogLevel.DEBUG, message, ...args);
    }

    /**
     * Log info message
     */
    public info(message: string, ...args: unknown[]): void {
        this.log(LogLevel.INFO, message, ...args);
    }

    /**
     * Log warning message
     */
    public warn(message: string, ...args: unknown[]): void {
        this.log(LogLevel.WARN, message, ...args);
    }

    /**
     * Log error message
     */
    public error(
        message: string,
        error?: Error | unknown,
        ...args: unknown[]
    ): void {
        if (error instanceof Error) {
            this.log(
                LogLevel.ERROR,
                `${message}: ${error.message}`,
                error.stack,
                ...args,
            );
        } else {
            this.log(LogLevel.ERROR, message, error, ...args);
        }
    }

    /**
     * Show output channel in VS Code
     */
    public show(): void {
        this.outputChannel.show();
    }

    /**
     * Clear output channel
     */
    public clear(): void {
        this.outputChannel.clear();
    }

    /**
     * Dispose output channel
     */
    public dispose(): void {
        this.outputChannel.dispose();
    }

    /**
     * Internal log method
     */
    private log(level: LogLevel, message: string, ...args: unknown[]): void {
        if (level < this.minLevel) {
            return;
        }

        const timestamp = new Date().toISOString();
        const levelName = LogLevel[level];
        const formattedArgs = args.length > 0 ? ` ${JSON.stringify(args)}` : "";
        const logMessage = `[${timestamp}] [${levelName}] ${message}${formattedArgs}`;

        this.outputChannel.appendLine(logMessage);

        // Also log to console for debugging
        switch (level) {
            case LogLevel.DEBUG:
                console.debug(logMessage);
                break;
            case LogLevel.INFO:
                console.info(logMessage);
                break;
            case LogLevel.WARN:
                console.warn(logMessage);
                break;
            case LogLevel.ERROR:
                console.error(logMessage);
                break;
        }
    }
}
