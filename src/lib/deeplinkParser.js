/**
 * Deeplink parsing and validation (main process).
 *
 * Handles the three server-less input methods:
 *   - totp:  URL-encoded, double-Base64, passcode-encrypted payload
 *   - raw:   URL-encoded JSON payload
 *   - local: JSON file contents
 *
 * Adapted from the BeetVault implementation, limited to the chains Beet
 * supports (BitShares and Bitcoin). The web server has its own protocol.
 */

import * as Actions from './Actions.js';
import { decryptTOTP } from './totp-crypto.js';

const BTS_FAMILY = ['BTS', 'BTS_TEST'];

/**
 * Parse and validate an incoming deeplink/file request.
 *
 * @param {String} requestContent - Raw payload.
 * @param {String} type - 'totp', 'raw' or 'local'.
 * @param {String} chain - Currently selected chain identifier.
 * @param {Object} blockchain - Chain instance.
 * @param {Array<String>} blockchainActions - Request methods accepted.
 * @param {Array<Number>} settingsRows - Authorized operation type ids.
 * @param {String|null} currentCode - TOTP passcode.
 * @returns {Object|undefined} Request object `{ id, type, payload }` or undefined.
 */
export async function parseDeeplink(
    requestContent,
    type,
    chain,
    blockchain,
    blockchainActions,
    settingsRows,
    currentCode
) {
    let processedRequest;
    let parsedRequest;
    let request;

    if (type === 'totp') {
        try {
            processedRequest = decodeURIComponent(requestContent);
        } catch (error) {
            console.log('Processing request failed');
            return;
        }

        try {
            // The transport layer base64-encodes the v1 payload, so decode
            // once here; decryptTOTP decodes the inner payload.
            parsedRequest = Buffer.from(processedRequest, 'base64').toString('utf-8');
        } catch (error) {
            console.log({
                msg: 'Parsing request failed',
                error,
                processedRequest,
                requestContent,
            });
            return;
        }

        let decryptedData;
        try {
            decryptedData = decryptTOTP(parsedRequest, currentCode);
        } catch (error) {
            console.log({ msg: 'TOTP decryption failed', error: error.message });
            return;
        }

        try {
            request = JSON.parse(decryptedData);
        } catch (error) {
            console.log(error);
            return;
        }
    } else if (type === 'raw') {
        try {
            processedRequest = decodeURIComponent(requestContent);
        } catch (error) {
            console.log('Processing request failed');
            return;
        }

        try {
            request = JSON.parse(processedRequest);
        } catch (error) {
            console.log(error);
            return;
        }
    } else {
        try {
            request = JSON.parse(requestContent);
        } catch (error) {
            console.log(error);
            return;
        }
    }

    if (
        !request ||
        !request.id ||
        !request.payload ||
        !request.payload.chain ||
        !request.payload.method ||
        (request.payload.method === Actions.INJECTED_CALL &&
            !request.payload.params)
    ) {
        console.log('invalid request format');
        return;
    }

    if (chain !== request.payload.chain) {
        console.log('Incoming deeplink request for wrong chain');
        return;
    }

    if (
        !Object.keys(Actions)
            .map((key) => Actions[key])
            .includes(request.payload.method)
    ) {
        console.log('Unsupported request type rejected');
        return;
    }

    if (!blockchainActions.includes(request.payload.method)) {
        console.log({
            msg: 'Unsupported request type rejected',
            request,
        });
        return;
    }

    if (request.payload.method === Actions.INJECTED_CALL) {
        let authorizedUse = false;

        if (BTS_FAMILY.includes(chain)) {
            let tr;
            try {
                tr = await blockchain._parseTransactionBuilder(
                    request.payload.params
                );
            } catch (error) {
                console.log(error);
            }
            if (tr) {
                for (let i = 0; i < tr.operations.length; i++) {
                    let operation = tr.operations[i];
                    if (settingsRows && settingsRows.includes(operation[0])) {
                        authorizedUse = true;
                        break;
                    }
                }
            }
        }

        if (!authorizedUse) {
            console.log(
                `Unauthorized use of deeplinked ${chain} blockchain operation`
            );
            return;
        }
        console.log('Authorized use of deeplinks');
    }

    return {
        id: request.id,
        type: request.payload.method,
        payload: request.payload,
    };
}
