/**
 * Local socket.io web server (runs in the Electron main process).
 *
 * The server keeps the original Beet/BeetJS protocol: authenticate,
 * linkRequest, relinkRequest and api, with HOTP/AES payload protection.
 *
 * All protocol, authorization, link-secret and chain/key operations execute
 * in main. Only narrow store/UI queries are delegated to the renderer over
 * IPC (`src/lib/storeBridge.js`), keeping BeetDB and Pinia in the renderer
 * without exposing link secrets or the socket keypair to it.
 */

import sha256 from 'crypto-js/sha256.js';
import aes from 'crypto-js/aes.js';
import ENC from 'crypto-js/enc-utf8.js';
import * as OTPAuth from 'otpauth';
import * as ed from '@noble/ed25519';

import https from 'node:https';
import http from 'node:http';
import { Server } from 'socket.io';
import { createHttpTerminator } from 'http-terminator';

import * as Actions from './Actions.js';
import { promptApproval, notifyUser, isUnlocked, resetInactivity } from './mainRuntime.js';
import { dispatchApi } from './mainApi.js';
import {
    getAppByIdentityHash,
    getAppByLink,
    getExistingLinks,
    getSafeAccount,
    getSafeAccountList,
    addApp,
    selectAccount,
    translate
} from './storeBridge.js';

/**
 * Create beet link
 * @parameter {socket} socket
 * @parameter {object} target
 */
async function _establishLink(socket, target) {
    socket.isLinked = true;
    socket.identityhash = target.identityhash;
    socket.account_id = target.app ? target.app.account_id : target.account_id;
    socket.chain = target.app ? target.app.chain : target.chain;
    socket.next_hash = target.app ? target.app.next_hash : target.next_hash;
    socket.otp = new OTPAuth.HOTP({
        issuer: 'Beet',
        label: 'BeetAuth',
        algorithm: 'SHA1',
        digits: 32,
        counter: 0,
        secret: OTPAuth.Secret.fromHex(
            target.app ? target.app.secret : target.secret
        )
    });
}

/**
 * Build the link response sent back to the requesting application.
 * @param {Object} result
 * @returns {Object}
 */
async function _getLinkResponse(result) {
    if (!result.isLinked == true && !result.link == true) {
        return {
            id: result.id,
            error: true,
            payload: {
                code: 6,
                message: 'Could not link to Beet'
            }
        };
    }

    const app = result.app;
    const response = {
        id: result.id,
        error: false,
        payload: {
            authenticate: true,
            link: true,
            chain: app ? result.chain : result.identity.chain,
            existing: result.existing,
            identityhash: result.identityhash,
            requested: {
                account: {
                    name: app
                        ? app.account_name
                        : result.identity.name,
                    id: app
                        ? app.account_id
                        : result.identity.id
                }
            }
        }
    };

    // Fill a missing account name from the stored account list
    if (!response.payload.requested.account.name) {
        try {
            const account = await getSafeAccount({
                account_id: response.payload.requested.account.id,
                chain: response.payload.chain
            });
            if (account) {
                response.payload.requested.account.name = account.accountName;
            }
        } catch (error) {
            console.log(error);
        }
    }

    return response;
}

const rejectRequest = (req, error) => ({
    id: req.id,
    result: {
        isError: true,
        error: error
    }
});

/**
 * Apply appropriate auth fields to the user request payload.
 * @param {Object} req
 * @returns {Promise<Object>}
 */
async function authHandler(req) {
    if (!req.payload.identityhash) {
        // Comms authed but app not linked
        return Object.assign(req.payload, { authenticate: true, link: false });
    }

    let app;
    try {
        app = await getAppByIdentityHash(req.payload.identityhash);
    } catch (error) {
        console.log(error);
    }

    if (
        !app ||
        req.payload.origin !== app.origin ||
        req.payload.appName !== app.appName
    ) {
        // Reject authentication!
        return Object.assign(req.payload, { authenticate: false, link: false });
    }

    return Object.assign(req.payload, {
        authenticate: true,
        link: true,
        app: app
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
            socket.emit('api', {
                id: data.id,
                error: true,
                payload: {
                    code: 2,
                    message: 'Unexpected request hash. Please relink then resubmit api request.'
                }
            });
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
            socket.emit('api', {
                id: data.id,
                error: true,
                payload: { code: 3, message: 'Could not decrypt message' }
            });
            return;
        }

        let msg;
        try {
            msg = JSON.parse(decryptedValue);
        } catch (error) {
            socket.emit('api', {
                id: data.id,
                error: true,
                payload: { code: 3, message: 'Could not parse message' }
            });
            return;
        }

        if (!Object.keys(Actions).map(key => Actions[key]).includes(msg.method)) {
            console.log('Unauthorized use of injected operation');
            socket.emit('api', {
                id: data.id,
                error: true,
                payload: { code: 3, message: 'Request type not supported.' }
            });
            return;
        }

        socket.next_hash = msg.next_hash;
        msg.origin = socket.origin;
        msg.appName = socket.appName;
        msg.identityhash = socket.identityhash;
        msg.chain = socket.chain;
        msg.account_id = socket.account_id;

        const apiobj = {
            client: socket.id,
            id: data.id,
            type: msg.method,
            payload: msg
        };

        let status;
        try {
            status = await dispatchApi(apiobj, []);
        } catch (error) {
            console.log(error || 'No status');
            socket.emit('api', {
                id: data.id,
                error: true,
                payload: error && error.code
                    ? error
                    : { code: 7, message: 'API request unsuccessful' }
            });
            return;
        }

        if (!status || !status.result) {
            socket.emit('api', {
                id: data.id,
                error: true,
                payload: { code: 7, message: 'API request unsuccessful: prompt' }
            });
            return;
        }

        status.id = data.id;
        socket.otp.counter = status.id;

        let payload;
        try {
            payload = aes.encrypt(JSON.stringify(status.result), key).toString();
        } catch (error) {
            socket.emit('api', {
                id: data.id,
                error: true,
                payload: { code: 3, message: 'Could not encrypt api response' }
            });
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
        if (linkType === 'relink') {
            socket.isLinked = false;
        }

        const req = {
            id: data.id,
            client: socket.id,
            payload: data.payload,
            chain: data.payload.chain,
            origin: socket.origin,
            appName: socket.appName,
            browser: socket.browser,
            key: socket.keypair ?? null,
            type: linkType
        };

        let status;
        try {
            if (req.type === 'link') {
                const linkReq = {
                    appName: req.appName,
                    origin: req.origin,
                    chain: req.chain
                };
                const accounts = await getSafeAccountList();
                if (!accounts || !accounts.length) {
                    throw 'No accounts';
                }
                const existingLinks = await getExistingLinks(linkReq);
                notifyUser(await translate('common.link_alert', linkReq));

                const approved = await promptApproval({
                    request: req,
                    accounts,
                    existingLinks
                });
                if (!approved || !approved.result) {
                    throw rejectRequest(req, 'User rejected request');
                }

                const hashContents = `${req.browser} ${req.origin} ${req.appName} ${approved.result.chain} ${approved.result.id}`;
                const identityhash = sha256(hashContents).toString();
                const tempSecret = await ed.getSharedSecret(
                    req.key,
                    req.payload.pubkey
                );
                const secret = ed.utils.bytesToHex(tempSecret);

                const app = await addApp({
                    appName: req.appName,
                    identityhash,
                    origin: req.origin,
                    account_id: approved.result.id,
                    chain: approved.result.chain,
                    injectables: req.injectables ?? [],
                    secret,
                    next_hash: req.payload.next_hash
                });
                await selectAccount(approved.result);

                status = {
                    ...req,
                    isLinked: true,
                    identityhash,
                    app,
                    existing: false
                };
            } else {
                const identityhash = req.payload.identityhash;
                const shownBeetApp = await getAppByIdentityHash(identityhash);
                if (!shownBeetApp) {
                    throw rejectRequest(req, 'No beetapp');
                }
                const linkReq = {
                    appName: req.appName,
                    origin: req.origin,
                    chain: req.chain
                };
                const account = await getSafeAccount({
                    account_id: shownBeetApp.account_id,
                    chain: shownBeetApp.chain
                });
                notifyUser(await translate('common.relink_alert', linkReq));

                const approved = await promptApproval({
                    request: req,
                    accounts: [account]
                });
                if (!approved || !approved.result) {
                    throw rejectRequest(req, 'User rejected request');
                }
                await selectAccount(approved.result);

                status = {
                    ...req,
                    isLinked: true,
                    identityhash,
                    app: shownBeetApp,
                    existing: false
                };
            }
        } catch (error) {
            console.log(error);
            const rejected = error && error.result ? error.result : rejectRequest(req, error).result;
            socket.emit('api', {
                id: data.id,
                error: true,
                payload: rejected.error && rejected.error.code
                    ? rejected.error
                    : { code: 7, message: 'API request unsuccessful' }
            });
            return;
        }

        await _establishLink(socket, status);
        socket.emit('link', await _getLinkResponse(status));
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
            { cors: { origin: '*', methods: ['GET', 'POST'] } }
        );

        io.on('connection_error', (error) => {
            console.log(`io connection_error: ${error}`);
            io.close();
        });

        io.on('connection', async (socket) => {
            socket.isAuthenticated = false;

            socket.on('ping', () => {
                socket.emit('pong', chosenServer.cert ? 'HTTPS' : 'HTTP');
            });

            socket.on('connection_error', (error) => {
                console.log(`socket connection_error: ${error}`);
                socket.disconnect();
            });

            /*
             * Wallet handshake with client.
             */
            socket.on('authenticate', async (data) => {
                resetInactivity();
                if (!isUnlocked()) {
                    socket.emit('api', {
                        id: data.id,
                        error: true,
                        payload: { code: 7, message: 'Beet wallet authentication error.' }
                    });
                    return;
                }

                let status;
                try {
                    status = await authHandler({
                        id: data.id,
                        client: socket.id,
                        payload: data.payload
                    });
                } catch (error) {
                    console.log(error);
                }

                if (!status) {
                    socket.emit('api', {
                        id: data.id,
                        error: true,
                        payload: { code: 7, message: 'Beet wallet authentication error.' }
                    });
                    return;
                }

                status.id = data.id;

                if (!status.authenticate) {
                    socket.emit('api', {
                        id: status.id,
                        error: true,
                        payload: { code: 7, message: 'Could not authenticate' }
                    });
                    socket.isAuthenticated = false;
                    return;
                }

                socket.isAuthenticated = true;
                socket.origin = status.origin;
                socket.appName = status.appName;
                socket.browser = status.browser;

                if (status.link == true) {
                    await _establishLink(socket, status);
                    socket.emit('authenticated', await _getLinkResponse(status));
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
                        pub_key: ed.utils.bytesToHex(pubk)
                    }
                });
            });

            /*
             * An authenticated client requests to link with Beet wallet.
             */
            socket.on('linkRequest', async (data) => {
                resetInactivity();
                if (!socket.isAuthenticated || !isUnlocked()) {
                    socket.emit('api', {
                        id: data.id,
                        error: true,
                        payload: { code: 5, message: 'Beet wallet authentication error.' }
                    });
                    return;
                }
                try {
                    await this.respondLink('link', socket, data);
                } catch (error) {
                    console.log(error);
                    socket.emit('api', {
                        id: data.id,
                        error: true,
                        payload: { code: 7, message: 'Link request unsuccessful.' }
                    });
                }
            });

            /*
             * An authenticated client requests to relink with Beet wallet.
             */
            socket.on('relinkRequest', async (data) => {
                resetInactivity();
                if (!socket.isAuthenticated || !isUnlocked()) {
                    socket.emit('api', {
                        id: data.id,
                        error: true,
                        payload: { code: 5, message: 'Beet wallet authentication error.' }
                    });
                    return;
                }
                try {
                    await this.respondLink('relink', socket, data);
                } catch (error) {
                    console.log(error);
                    socket.emit('api', {
                        id: data.id,
                        error: true,
                        payload: { code: 7, message: 'Relink request unsuccessful.' }
                    });
                }
            });

            /*
             * An authenticated & linked client requests an api call.
             */
            socket.on('api', async (data) => {
                resetInactivity();
                if (!socket.isAuthenticated || !isUnlocked()) {
                    socket.emit('api', {
                        id: data.id,
                        error: true,
                        payload: { code: 5, message: 'Beet wallet authentication error.' }
                    });
                    return;
                }

                if (!socket.isLinked) {
                    socket.emit('api', {
                        id: data.id,
                        error: true,
                        payload: { code: 4, message: 'This app is not yet linked. Link then try again.' }
                    });
                    return;
                }

                try {
                    await this.respondAPI(socket, data);
                } catch (error) {
                    console.log(error);
                    socket.emit('api', {
                        id: data.id,
                        error: true,
                        payload: { code: 7, message: 'API request unsuccessful.' }
                    });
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

        return 'BeetServer has been shut down';
    }
}
