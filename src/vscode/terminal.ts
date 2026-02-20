/**
 * Terminal handler
 * Manages terminal command execution and output capture
 */

import { exec } from "child_process";
import { promisify } from "util";
import { Logger } from "../utils/logger";

const execAsync = promisify(exec);

export interface CommandResult {
    stdout: string;
    stderr: string;
    exitCode: number;
    error?: string;
}

export class TerminalHandler {
    private logger: Logger;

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
