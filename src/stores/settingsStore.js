import { defineStore } from 'pinia';
import { defaultLocale } from '../config/i18n.js';
import BeetDB from '../lib/BeetDB.js';

const initialState = {
    settings: {
        locale: defaultLocale,
        logoutTimeout: 5,
        selected_node: {},
        chainPermissions: {
            BTS: [],
            BTS_TEST: [],
            TUSC: [],
            BTC: [],
            BTC_TEST: []
        }
    }
};

const cloneDefaults = () => JSON.parse(JSON.stringify(initialState.settings));

/*
 * Read settings from the wallet database, migrating any legacy
 * localStorage value on first run.
 * @returns {Object} settings
 */
async function readSettings() {
    try {
        const record = await BeetDB.settings.get({ id: 'settings' });
        if (record && record.value) {
            return JSON.parse(record.value);
        }
    } catch (error) {
        console.log(error);
    }

    try {
        const legacy = localStorage.getItem("settings");
        if (legacy && legacy.length > 0) {
            const parsed = JSON.parse(legacy);
            await BeetDB.settings.put({ id: 'settings', value: JSON.stringify(parsed) });
            return parsed;
        }
    } catch (error) {
        console.log(error);
    }

    const defaults = cloneDefaults();
    try {
        await BeetDB.settings.put({ id: 'settings', value: JSON.stringify(defaults) });
    } catch (error) {
        console.log(error);
    }
    return defaults;
}

/*
 * Persist settings to the wallet database (and keep localStorage in sync
 * for backwards compatibility with older Beet builds).
 * @param {Object} settings
 */
async function writeSettings(settings) {
    try {
        await BeetDB.settings.put({ id: 'settings', value: JSON.stringify(settings) });
    } catch (error) {
        console.log(error);
    }
    try {
        localStorage.setItem("settings", JSON.stringify(settings));
    } catch (error) {
        console.log(error);
    }
}

export const useSettingsStore = defineStore('settings', {
    state: () => ({
        settings: cloneDefaults()
    }),

    getters: {
        getNode: (state) => state.settings.selected_node,
        getLocale: (state) => state.settings.locale,
        getLogoutTimeout: (state) => state.settings.logoutTimeout ?? 5,
        getChainPermissions: (state) => (chain) => {
            if (!Object.prototype.hasOwnProperty.call(state.settings, 'chainPermissions')) {
                return [];
            }
            return state.settings.chainPermissions[chain];
        }
    },

    actions: {
        async loadSettings() {
            const settings = await readSettings();
            this.settings = settings;

            try {
                await window.electron.setLogoutTimeout(settings.logoutTimeout ?? 5);
            } catch (error) {
                console.log(error);
            }
        },

        async setNode(payload) {
            const settings = await readSettings();

            // backwards compatibility
            if (typeof settings.selected_node === "string" || !settings.selected_node) {
                settings.selected_node = {};
            }

            settings.selected_node[payload.chain] = payload.node;

            await writeSettings(settings);
            this.settings = settings;
        },

        async setLocale(payload) {
            const settings = await readSettings();
            settings.locale = payload.locale;

            await writeSettings(settings);
            this.settings = settings;
        },

        async setChainPermissions(payload) {
            const settings = await readSettings();

            if (!Object.prototype.hasOwnProperty.call(settings, 'chainPermissions')) {
                settings['chainPermissions'] = cloneDefaults().chainPermissions;
            }
            settings.chainPermissions[payload.chain] = payload.rows;

            await writeSettings(settings);
            this.settings = settings;
        },

        async setLogoutTimeout(payload) {
            const settings = await readSettings();
            settings.logoutTimeout = payload.timeout;

            await writeSettings(settings);
            this.settings = settings;

            try {
                await window.electron.setLogoutTimeout(payload.timeout);
            } catch (error) {
                console.log(error);
            }
        }
    }
});
