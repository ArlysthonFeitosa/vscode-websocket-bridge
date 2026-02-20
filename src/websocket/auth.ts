/**
 * Authentication module for WebSocket connections
 * Handles token validation and client authorization
 */

import { Logger } from "../utils/logger";

export interface AuthConfig {
    token: string;
    allowedHosts: string[];
}

export class AuthManager {
    private logger: Logger;
    private config: AuthConfig;
    private authenticatedClients: Set<string>;

    constructor(config: AuthConfig, logger: Logger) {
        this.config = config;
        this.logger = logger;
        this.authenticatedClients = new Set();
    }

    /**
     * Validate authentication token
     */
    public validateToken(token: string): boolean {
        if (!this.config.token || this.config.token.length === 0) {
            this.logger.warn(
                "No authentication token configured - accepting all connections",
            );
            return true;
        }

        const isValid = token === this.config.token;

        if (!isValid) {
            this.logger.warn("Invalid authentication token received");
        }

        return isValid;
    }

    /**
     * Check if host is allowed to connect
     */
    public isHostAllowed(host: string): boolean {
        if (this.config.allowedHosts.length === 0) {
            this.logger.warn(
                "No allowed hosts configured - accepting all hosts",
            );
            return true;
        }

        // Normalize host (remove port if present)
        const normalizedHost = host.split(":")[0];

        const isAllowed = this.config.allowedHosts.some((allowedHost) => {
            // Support wildcard matching
            if (allowedHost === "*") {
                return true;
            }

            // Exact match or localhost variants
            return (
                normalizedHost === allowedHost ||
                (allowedHost === "localhost" &&
                    (normalizedHost === "127.0.0.1" ||
                        normalizedHost === "::1"))
            );
        });

        if (!isAllowed) {
            this.logger.warn(`Connection from unauthorized host: ${host}`);
        }

        return isAllowed;
    }

    /**
     * Mark client as authenticated
     */
    public markAuthenticated(clientId: string): void {
        this.authenticatedClients.add(clientId);
        this.logger.info(`Client authenticated: ${clientId}`);
    }

    /**
     * Check if client is authenticated
     */
    public isAuthenticated(clientId: string): boolean {
        return this.authenticatedClients.has(clientId);
    }

    /**
     * Remove client authentication
     */
    public removeClient(clientId: string): void {
        this.authenticatedClients.delete(clientId);
        this.logger.debug(
            `Client removed from authenticated list: ${clientId}`,
        );
    }

    /**
     * Get count of authenticated clients
     */
    public getAuthenticatedCount(): number {
        return this.authenticatedClients.size;
    }

    /**
     * Clear all authenticated clients
     */
    public clearAll(): void {
        this.authenticatedClients.clear();
        this.logger.info("All authenticated clients cleared");
    }
}
