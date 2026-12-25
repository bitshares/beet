/**
 * Serialized main -> renderer request bridge.
 *
 * The response channels are static, so concurrent requests would otherwise
 * resolve each other's listeners. Every request is queued behind the previous
 * one. Used by the web server and by the deeplink pipeline.
 */

import { ipcMain } from 'electron';

let rendererQueue = Promise.resolve();

/**
 * Send a request to the renderer and await its response.
 *
 * @param {Electron.WebContents} webContents
 * @param {String} requestChannel
 * @param {String} responseChannel
 * @param {*} payload
 * @param {Number} timeoutMs
 * @returns {Promise<*>}
 */
export function requestRenderer(
    webContents,
    requestChannel,
    responseChannel,
    payload,
    timeoutMs = 300000
) {
    const run = () => new Promise((resolve, reject) => {
        if (!webContents || webContents.isDestroyed()) {
            return reject(new Error('No renderer available'));
        }

        const timer = setTimeout(() => {
            ipcMain.removeAllListeners(responseChannel);
            reject(new Error(`Renderer timeout on ${requestChannel}`));
        }, timeoutMs);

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
