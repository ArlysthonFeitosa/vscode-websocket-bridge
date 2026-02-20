/**
 * WebSocket Server implementation
 * Manages WebSocket connections, authentication, and message routing
 */

import { WebSocketServer, WebSocket, RawData } from "ws";
import * as http from "http";
import { randomUUID } from "crypto";
import { Logger } from "../utils/logger";
import { AuthManager, AuthConfig } from "./auth";
import {
    OutgoingMessage,
    IncomingMessage,
    isValidMessage,
    createErrorResponse,
    createSuccessResponse,
    AuthMessage,
    PingMessage,
} from "./protocol";

export interface WebSocketServerConfig {
    port: number;
    host: string;
    authConfig: AuthConfig;
}

export interface ConnectedClient {
    id: string;
    ws: WebSocket;
    authenticated: boolean;
    connectedAt: Date;
    remoteAddress?: string;
}

export class WSBridgeServer {
    private wss: WebSocketServer | null = null;
    private server: http.Server | null = null;
    private clients: Map<string, ConnectedClient> = new Map();
    private logger: Logger;
    private authManager: AuthManager;
    private config: WebSocketServerConfig;
    private messageHandlers: Map<string, MessageHandler> = new Map();

    constructor(config: WebSocketServerConfig, logger: Logger) {
        this.config = config;
        this.logger = logger;
        this.authManager = new AuthManager(config.authConfig, logger);
    }

    /**
     * Start the WebSocket server
     */
    public async start(): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                // Create HTTP server
                this.server = http.createServer();

                // Create WebSocket server
                this.wss = new WebSocketServer({
                    server: this.server,
                    clientTracking: true,
                });

                this.wss.on("connection", this.handleConnection.bind(this));
                this.wss.on("error", (error) => {
                    this.logger.error("WebSocket server error", error);
                });

                // Start listening
                this.server.listen(this.config.port, this.config.host, () => {
                    this.logger.info(
                        `WebSocket server started on ${this.config.host}:${this.config.port}`,
                    );
                    resolve();
                });

                this.server.on("error", (error) => {
                    this.logger.error("HTTP server error", error);
                    reject(error);
                });
            } catch (error) {
                this.logger.error("Failed to start WebSocket server", error);
                reject(error);
            }
        });
    }

    /**
     * Stop the WebSocket server
     */
    public async stop(): Promise<void> {
        return new Promise((resolve) => {
            // Close all client connections
            this.clients.forEach((client) => {
                client.ws.close(1001, "Server shutting down");
            });
            this.clients.clear();
            this.authManager.clearAll();

            // Close WebSocket server
            if (this.wss) {
                this.wss.close(() => {
                    this.logger.info("WebSocket server closed");
                });
            }

            // Close HTTP server
            if (this.server) {
                this.server.close(() => {
                    this.logger.info("HTTP server closed");
                    resolve();
                });
            } else {
                resolve();
            }
        });
    }

    /**
     * Register a message handler for a specific message type
     */
    public registerHandler(type: string, handler: MessageHandler): void {
        this.messageHandlers.set(type, handler);
        this.logger.debug(`Registered handler for message type: ${type}`);
    }

    /**
     * Broadcast message to all authenticated clients
     */
    public broadcast(message: OutgoingMessage): void {
        const messageStr = JSON.stringify(message);
        let sentCount = 0;

        this.clients.forEach((client) => {
            if (
                client.authenticated &&
                client.ws.readyState === WebSocket.OPEN
            ) {
                try {
                    client.ws.send(messageStr);
                    sentCount++;
                } catch (error) {
                    this.logger.error(
                        `Failed to send message to client ${client.id}`,
                        error,
                    );
                }
            }
        });

        this.logger.debug(
            `Broadcast message type '${message.type}' to ${sentCount} clients`,
        );
    }

    /**
     * Send message to a specific client
     */
    public sendToClient(clientId: string, message: OutgoingMessage): boolean {
        const client = this.clients.get(clientId);

        if (!client) {
            this.logger.warn(`Client not found: ${clientId}`);
            return false;
        }

        if (!client.authenticated) {
            this.logger.warn(`Client not authenticated: ${clientId}`);
            return false;
        }

        if (client.ws.readyState !== WebSocket.OPEN) {
            this.logger.warn(`Client connection not open: ${clientId}`);
            return false;
        }

        try {
            client.ws.send(JSON.stringify(message));
            return true;
        } catch (error) {
            this.logger.error(
                `Failed to send message to client ${clientId}`,
                error,
            );
            return false;
        }
    }

    /**
     * Get number of connected clients
     */
    public getClientCount(): number {
        return this.clients.size;
    }

    /**
     * Get number of authenticated clients
     */
    public getAuthenticatedClientCount(): number {
        return Array.from(this.clients.values()).filter((c) => c.authenticated)
            .length;
    }

    /**
     * Handle new WebSocket connection
     */
    private handleConnection(
        ws: WebSocket,
        request: http.IncomingMessage,
    ): void {
        const clientId = randomUUID();
        const remoteAddress = request.socket.remoteAddress || "unknown";

        this.logger.info(
            `New connection attempt from ${remoteAddress} (ID: ${clientId})`,
        );

        // Check if host is allowed
        if (!this.authManager.isHostAllowed(remoteAddress)) {
            this.logger.warn(
                `Rejected connection from unauthorized host: ${remoteAddress}`,
            );
            ws.close(1008, "Unauthorized host");
            return;
        }

        // Create client object
        const client: ConnectedClient = {
            id: clientId,
            ws,
            authenticated: false,
            connectedAt: new Date(),
            remoteAddress,
        };

        this.clients.set(clientId, client);

        // Setup event handlers
        ws.on("message", (data) => this.handleMessage(clientId, data));
        ws.on("close", (code, reason) =>
            this.handleDisconnection(clientId, code, reason),
        );
        ws.on("error", (error) => this.handleError(clientId, error));
        ws.on("ping", () => this.handlePing(clientId));
        ws.on("pong", () => this.handlePong(clientId));

        this.logger.info(`Client connected: ${clientId}`);
    }

    /**
     * Handle incoming message from client
     */
    private async handleMessage(
        clientId: string,
        data: RawData,
    ): Promise<void> {
        const client = this.clients.get(clientId);
        if (!client) {
            return;
        }

        try {
            // Parse message
            const messageStr = data.toString();
            const message: unknown = JSON.parse(messageStr);

            if (!isValidMessage(message)) {
                this.logger.warn(
                    `Invalid message format from client ${clientId}`,
                );
                this.sendError(
                    clientId,
                    "INVALID_MESSAGE",
                    "Invalid message format",
                );
                return;
            }

            this.logger.debug(
                `Received message from ${clientId}: ${message.type}`,
            );

            // Handle authentication
            if (!client.authenticated) {
                if (message.type === "auth") {
                    await this.handleAuth(clientId, message as AuthMessage);
                } else {
                    this.logger.warn(
                        `Unauthenticated client ${clientId} attempted to send ${message.type}`,
                    );
                    this.sendError(
                        clientId,
                        "NOT_AUTHENTICATED",
                        "Authentication required",
                    );
                    client.ws.close(1008, "Authentication required");
                }
                return;
            }

            // Handle ping
            if (message.type === "ping") {
                this.handlePingMessage(clientId, message as PingMessage);
                return;
            }

            // Route to handler
            const handler = this.messageHandlers.get(message.type);
            if (handler) {
                await handler(clientId, message as IncomingMessage, this);
            } else {
                this.logger.warn(
                    `No handler registered for message type: ${message.type}`,
                );
                if (message.requestId) {
                    this.sendToClient(
                        clientId,
                        createErrorResponse(
                            message.requestId,
                            `Unknown message type: ${message.type}`,
                        ),
                    );
                }
            }
        } catch (error) {
            this.logger.error(
                `Error handling message from client ${clientId}`,
                error,
            );
            this.sendError(
                clientId,
                "INTERNAL_ERROR",
                "Failed to process message",
            );
        }
    }

    /**
     * Handle authentication message
     */
    private async handleAuth(
        clientId: string,
        message: AuthMessage,
    ): Promise<void> {
        const client = this.clients.get(clientId);
        if (!client) {
            return;
        }

        const token = message.payload?.token;
        if (!token) {
            this.logger.warn(`Client ${clientId} sent auth without token`);
            this.sendError(clientId, "INVALID_AUTH", "Token required");
            client.ws.close(1008, "Invalid authentication");
            return;
        }

        if (this.authManager.validateToken(token)) {
            client.authenticated = true;
            this.authManager.markAuthenticated(clientId);
            this.logger.info(`Client ${clientId} authenticated successfully`);

            // Send success response
            if (message.requestId) {
                this.sendToClient(
                    clientId,
                    createSuccessResponse(message.requestId, {
                        authenticated: true,
                        clientId,
                    }),
                );
            }
        } else {
            this.logger.warn(`Client ${clientId} failed authentication`);
            this.sendError(
                clientId,
                "INVALID_TOKEN",
                "Invalid authentication token",
            );
            client.ws.close(1008, "Invalid token");
        }
    }

    /**
     * Handle ping message
     */
    private handlePingMessage(clientId: string, message: PingMessage): void {
        this.sendToClient(clientId, {
            type: "pong",
            requestId: message.requestId,
            payload: {
                timestamp: Date.now(),
            },
        });
    }

    /**
     * Handle WebSocket ping event
     */
    private handlePing(clientId: string): void {
        this.logger.debug(`Received ping from client ${clientId}`);
    }

    /**
     * Handle WebSocket pong event
     */
    private handlePong(clientId: string): void {
        this.logger.debug(`Received pong from client ${clientId}`);
    }

    /**
     * Handle client disconnection
     */
    private handleDisconnection(
        clientId: string,
        code: number,
        reason: Buffer,
    ): void {
        this.logger.info(
            `Client ${clientId} disconnected (code: ${code}, reason: ${reason.toString()})`,
        );
        this.authManager.removeClient(clientId);
        this.clients.delete(clientId);
    }

    /**
     * Handle WebSocket error
     */
    private handleError(clientId: string, error: Error): void {
        this.logger.error(`WebSocket error for client ${clientId}`, error);
    }

    /**
     * Send error message to client
     */
    private sendError(clientId: string, code: string, message: string): void {
        const client = this.clients.get(clientId);
        if (client && client.ws.readyState === WebSocket.OPEN) {
            try {
                client.ws.send(
                    JSON.stringify({
                        type: "error",
                        payload: {
                            code,
                            message,
                        },
                    }),
                );
            } catch (error) {
                this.logger.error(
                    `Failed to send error to client ${clientId}`,
                    error,
                );
            }
        }
    }
}

/**
 * Message handler type
 */
export type MessageHandler = (
    clientId: string,
    message: IncomingMessage,
    server: WSBridgeServer,
) => Promise<void> | void;
