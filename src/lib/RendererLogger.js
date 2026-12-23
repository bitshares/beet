
/**
 * Logger that forwards renderer logs to the main process over IPC.
 * Falls back to the console when used outside a renderer (e.g. main process).
 */
class RendererLogger {

    constructor() {

    }
    _send(level, msg) {
        if (typeof window !== 'undefined' && window.electron && window.electron.log) {
            window.electron.log({
                level: level,
                data: this.serialize(msg)
            });
        } else {
            console.log(`[${level}]`, msg);
        }
    }
    log(msg) {
        this._send('log', msg)
    }
    info(msg) {
        this._send('info', msg)
    }
    warning(msg) {
        this._send('warning', msg)
    }
    error(msg) {
        this._send('error', msg)
    }
    verbose(msg) {
        this._send('verbose', msg)
    }
    debug(msg) {
        this._send('debug', msg)
    }
    transient(msg) {
        this._send('transient', msg)
    }
    serialize(obj) {
        try {
            return typeof obj === 'string' ? obj : JSON.stringify(obj);
        } catch (error) {
            return String(obj);
        }
    }
}
export default  RendererLogger;
