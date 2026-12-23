/**
 * Local socket.io web server (runs in the Electron main process).
 *
 * The server keeps the original Beet/BeetJS protocol: authenticate,
 * linkRequest, relinkRequest and api, with HOTP/AES payload protection.
 *
 * Anything that needs the wallet UI, the Vuex stores or blockchain access is
 * delegated to the renderer (`src/lib/webHandlers.js`) over IPC. This keeps a
 * single source of truth for wallet state and means the server can run with
 * `contextIsolation`/`sandbox` enabled.
 */

import { v4 as uuidv4 } from "uuid";
import * as OTPAuth from "otpauth";

import sha256 from "crypto-js/sha256.js";
import aes from "crypto-js/aes.js";
import ENC from 'crypto-js/enc-utf8.js';
import * as ed from '@noble/ed25519';

import https from 'node:https';
import http from 'node:http';
import { Server } from "socket.io";
import { ipcMain } from 'electron';
import { createHttpTerminator } from 'http-terminator';

import * as Actions from './Actions.js';

const RENDERER_TIMEOUT = 300000; // 5 minutes, matches the wallet logout timer

// Renderer requests are serialized: the response channels are static, so two
// concurrent web requests would otherwise resolve each other's listeners.
let rendererQueue = Promise.resolve();

/**
 * Send a request to the renderer and await its response.
 * @param {Electron.WebContents} webContents
 * @param {String} requestChannel
 * @param {String} responseChannel
 * @param {*} payload
 * @returns {Promise<*>}
 */
function requestRenderer(webContents, requestChannel, responseChannel, payload) {
    const run = () => new Promise((resolve, reject) => {
        if (!webContents || webContents.isDestroyed()) {
            return reject(new Error('No renderer available'));
        }

        const timer = setTimeout(() => {
            ipcMain.removeAllListeners(responseChannel);
            reject(new Error(`Renderer timeout on ${requestChannel}`));
        }, RENDERER_TIMEOUT);

        ipcMain.once(responseChannel, (event, response) => {
            clearTimeout(timer);
            resolve(response);
        });

        webContents.send(requestChannel, payload);
    });

    const result = rendererQueue.then(run, run);
    rendererQueue = result.then(() => undefined, () => undefined);
    return result;
}

/**
 * Create beet link
 * @parameter {socket} socket
 * @parameter {object} target
 */
async function _establishLink(socket, target) {
    socket.isLinked = true;
    socket.identityhash = target.identityhash;
    socket.account_id = target.account_id;
    socket.chain = target.chain;
    socket.next_hash = target.next_hash;
    socket.otp = new OTPAuth.HOTP({
        issuer: "Beet",
        label: "BeetAuth",
        algorithm: "SHA1",
        digits: 32,
        counter: 0,
        secret: OTPAuth.Secret.fromHex(target.secret)
    });
}

export default class BeetServer {

    static httpSocket;
    static httpsSocket;
    static httpTerminator;
    static httpsTerminator;
    static webContents;
    /** @type {function(): boolean} provided by background.js (seed present) */
    static isUnlocked = () => false;

    /**
     * Responding to multiple API query types
     * @parameter {socket} socket
     * @parameter {request} data
     */
    static async respondAPI(socket, data) {
        let hash = await sha256('' + data.id).toString();

        if (hash != socket.next_hash) {
            socket.emit("api", { id: data.id, error: true, payload: { code: 2, message: "Unexpected request hash. Please relink then resubmit api request." } });
            return;
        }

        var key = socket.otp.generate();

        let decryptedValue;
        try {
            decryptedValue = aes.decrypt((data.payload).toString(), key).toString(ENC);
        } catch (error) {
            console.log(error);
        }

        if (!decryptedValue) {
            socket.emit("api", { id: data.id, error: true, payload: { code: 3, message: "Could not decrypt message" } });
            return;
        }

        let msg;
        try {
            msg = JSON.parse(decryptedValue);
        } catch (error) {
            socket.emit("api", { id: data.id, error: true, payload: { code: 3, message: "Could not parse message" } });
            return;
        }

        if (!Object.keys(Actions).map(key => Actions[key]).includes(msg.method)) {
            console.log("Unauthorized use of injected operation");
            socket.emit("api", { id: data.id, error: true, payload: { code: 3, message: "Request type not supported." } });
            return;
        }

        socket.next_hash = msg.next_hash;
        msg.origin = socket.origin;
        msg.appName = socket.appName;
        msg.identityhash = socket.identityhash;
        msg.chain = socket.chain;
        msg.account_id = socket.account_id;

        let apiobj = {
            client: socket.id,
            id: data.id,
            type: msg.method,
            payload: msg
        };

        let outcome;
        try {
            outcome = await requestRenderer(
                this.webContents,
                'webApiRequest',
                'webApiResponse',
                apiobj
            );
        } catch (error) {
            console.log(error);
            socket.emit("api", { id: data.id, error: true, payload: { code: 4, message: "Negative user response" } });
            return;
        }

        if (!outcome || !outcome.ok) {
            socket.emit("api", {
                id: data.id,
                error: true,
                payload: outcome && outcome.error
                    ? outcome.error
                    : { code: 7, message: "API request unsuccessful" }
            });
            return;
        }

        let status = outcome.status;
        status.id = data.id;
        socket.otp.counter = status.id;

        let payload;
        try {
            payload = aes.encrypt(JSON.stringify(status.result), key).toString();
        } catch (error) {
            socket.emit("api", { id: data.id, error: true, payload: { code: 3, message: "Could not encrypt api response" } });
            return;
        }

        socket.emit('api', {
            id: status.id,
            error: !!status.result.isError,
            encrypted: true,
            payload: payload
        });
        return;
    }

    /**
     * Handle user link/relink attempts
     * @parameter {string} linkType
     * @parameter {socket} socket
     * @parameter {request} data
     */
    static async respondLink(linkType, socket, data) {
        if (linkType == "relink") {
            socket.isLinked = false;
        }

        let outcome;
        try {
            outcome = await requestRenderer(
                this.webContents,
                'webLinkRequest',
                'webLinkResponse',
                {
                    request: {
                        id: data.id,
                        client: socket.id,
                        payload: data.payload,
                        chain: data.payload.chain,
                        origin: socket.origin,
                        appName: socket.appName,
                        browser: socket.browser,
                        key: socket.keypair ?? null,
                        type: linkType
                    }
                }
            );
        } catch (error) {
            console.log(error);
            socket.emit("api", { id: data.id, error: true, payload: { code: 7, message: "API request unsuccessful" } });
            return;
        }

        if (!outcome || !outcome.ok) {
            socket.emit("api", {
                id: data.id,
                error: true,
                payload: outcome && outcome.error && outcome.error.payload
                    ? outcome.error.payload
                    : { code: 7, message: "API request unsuccessful" }
            });
            return;
        }

        if (outcome.socketData && outcome.socketData.identityhash) {
            await _establishLink(socket, outcome.socketData);
        }

        socket.emit("link", outcome.response);
        return;
    }

    /**
     * Fetch/store SSL certs. Return HTTPS or HTTP instance.
     * @param {Number} httpsPort
     * @param {Number} httpPort
     * @param {String|Buffer} key
     * @param {String|Buffer} cert
     * @returns {Object} server instances
     */
    static async _getServer(httpsPort, httpPort, key, cert) {
        const httpServer = http.createServer()
            .listen(httpPort, () => {
                console.log(`HTTP server listening on port: ${httpPort}`);
            });

        if (key && cert) {
            let httpsServer;
            try {
                httpsServer = https.createServer({
                    key: key,
                    cert: cert,
                    rejectUnauthorized: false
                }).listen(httpsPort, () => {
                    console.log(`HTTPS server listening on port: ${httpsPort}`);
                });
            } catch (error) {
                console.log(error);
            }

            if (httpsServer) {
                return { http: httpServer, https: httpsServer };
            }
        }

        return { http: httpServer };
    }

    /**
     * Use a http|https server to create a new socketio server instance
     * @param {Server} chosenServer
     * @returns {Server}
     */
    static async newSocket(chosenServer) {
        const io = new Server(
            chosenServer,
            { cors: { origin: "*", methods: ["GET", "POST"] } }
        );

        io.on("connection_error", (error) => {
            console.log(`io connection_error: ${error}`);
            io.close();
        });

        io.on("connection", async (socket) => {
            socket.isAuthenticated = false;

            socket.on("ping", () => {
                socket.emit("pong", chosenServer.cert ? 'HTTPS' : 'HTTP');
            });

            socket.on("connection_error", (error) => {
                console.log(`socket connection_error: ${error}`);
                socket.disconnect();
            });

            /*
             * Wallet handshake with client.
             */
            socket.on("authenticate", async (data) => {
                if (!this.isUnlocked()) {
                    socket.emit("api", { id: data.id, error: true, payload: { code: 7, message: "Beet wallet authentication error." } });
                    return;
                }

                let status;
                try {
                    status = await requestRenderer(
                        this.webContents,
                        'webAuthRequest',
                        'webAuthResponse',
                        {
                            id: data.id,
                            client: socket.id,
                            payload: data.payload
                        }
                    );
                } catch (error) {
                    console.log(error);
                }

                if (!status) {
                    socket.emit("api", { id: data.id, error: true, payload: { code: 7, message: "Beet wallet authentication error." } });
                    return;
                }

                status.id = data.id;

                if (!status.authenticate) {
                    socket.emit("api", {
                        id: status.id,
                        error: true,
                        payload: { code: 7, message: "Could not authenticate" }
                    });
                    socket.isAuthenticated = false;
                    return;
                }

                socket.isAuthenticated = true;
                socket.origin = status.origin;
                socket.appName = status.appName;
                socket.browser = status.browser;

                if (status.link == true) {
                    await _establishLink(socket, {
                        identityhash: status.app ? status.app.identityhash : undefined,
                        account_id: status.app ? status.app.account_id : undefined,
                        chain: status.app ? status.app.chain : undefined,
                        next_hash: status.app ? status.app.next_hash : undefined,
                        secret: status.app ? status.app.secret : undefined
                    });
                    socket.emit('authenticated', {
                        id: status.id,
                        error: false,
                        payload: {
                            authenticate: true,
                            link: true,
                            existing: true,
                            identityhash: status.app ? status.app.identityhash : undefined,
                            chain: status.app ? status.app.chain : undefined,
                            requested: {
                                account: {
                                    name: status.app ? status.app.account_name : undefined,
                                    id: status.app ? status.app.account_id : undefined
                                }
                            }
                        }
                    });
                    return;
                }

                const privk = ed.utils.randomPrivateKey();
                socket.keypair = privk;

                let pubk;
                try {
                    pubk = await ed.getPublicKey(privk);
                } catch (error) {
                    console.error(error);
                    return;
                }

                socket.emit('authenticated', {
                    id: status.id,
                    error: false,
                    payload: {
                        authenticate: true,
                        link: false,
                        pub_key: ed.utils.bytesToHex(pubk),
                    }
                });
            });

            /*
             * An authenticated client requests to link with Beet wallet.
             */
            socket.on("linkRequest", async (data) => {
                if (!socket.isAuthenticated || !this.isUnlocked()) {
                    socket.emit("api", { id: data.id, error: true, payload: { code: 5, message: "Beet wallet authentication error." } });
                    return;
                }
                try {
                    await this.respondLink("link", socket, data);
                } catch (error) {
                    console.log(error);
                    socket.emit("api", { id: data.id, error: true, payload: { code: 7, message: "Link request unsuccessful." } });
                }
            });

            /*
             * An authenticated client requests to relink with Beet wallet.
             */
            socket.on("relinkRequest", async (data) => {
                if (!socket.isAuthenticated || !this.isUnlocked()) {
                    socket.emit("api", { id: data.id, error: true, payload: { code: 5, message: "Beet wallet authentication error." } });
                    return;
                }
                try {
                    await this.respondLink("relink", socket, data);
                } catch (error) {
                    console.log(error);
                    socket.emit("api", { id: data.id, error: true, payload: { code: 7, message: "Relink request unsuccessful." } });
                }
            });

            /*
             * An authenticated & linked client requests an api call.
             */
            socket.on("api", async (data) => {
                if (!socket.isAuthenticated || !this.isUnlocked()) {
                    socket.emit("api", { id: data.id, error: true, payload: { code: 5, message: "Beet wallet authentication error." } });
                    return;
                }

                if (!socket.isLinked) {
                    socket.emit("api", { id: data.id, error: true, payload: { code: 4, message: "This app is not yet linked. Link then try again." } });
                    return;
                }

                try {
                    await this.respondAPI(socket, data);
                } catch (error) {
                    console.log(error);
                    socket.emit("api", { id: data.id, error: true, payload: { code: 7, message: "API request unsuccessful." } });
                }
            });
        });

        return io;
    }

    /**
     * Start the HTTP/HTTPS socket server.
     * @param {Number} httpsPort
     * @param {Number} httpPort
     * @param {String|Buffer} key
     * @param {String|Buffer} cert
     * @param {Electron.WebContents} webContents
     * @returns {BeetServer}
     */
    static async initialize(
        httpsPort = 60554,
        httpPort = 60555,
        key,
        cert,
        webContents,
        isUnlocked
    ) {
        this.webContents = webContents;
        if (typeof isUnlocked === 'function') {
            this.isUnlocked = isUnlocked;
        }

        const servers = await this._getServer(httpsPort, httpPort, key, cert);

        if (servers.http) {
            this.httpTerminator = createHttpTerminator({ server: servers.http });
            this.httpSocket = await this.newSocket(servers.http);
        }

        if (servers.https) {
            this.httpsTerminator = createHttpTerminator({ server: servers.https });
            this.httpsSocket = await this.newSocket(servers.https);
        }

        return {
            http: !!this.httpSocket,
            https: !!this.httpsSocket
        };
    }

    /**
     * Gracefully stop the HTTP/HTTPS socket servers.
     * @returns {Promise<String>}
     */
    static async close() {
        if (this.httpTerminator) {
            try {
                await this.httpTerminator.terminate();
            } catch (error) {
                console.log(error);
            }
            this.httpTerminator = null;
        }

        if (this.httpSocket) {
            this.httpSocket.close(() => {
                console.log('Socket.IO HTTP server has been shut down');
            });
            this.httpSocket = null;
        }

        if (this.httpsTerminator) {
            try {
                await this.httpsTerminator.terminate();
            } catch (error) {
                console.log(error);
            }
            this.httpsTerminator = null;
        }

        if (this.httpsSocket) {
            this.httpsSocket.close(() => {
                console.log('Socket.IO HTTPS server has been shut down');
            });
            this.httpsSocket = null;
        }

        return "BeetServer has been shut down";
    }
}
