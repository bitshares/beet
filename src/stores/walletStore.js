import { defineStore } from 'pinia';
import { v4 as uuid } from "uuid";
import sha512 from "crypto-js/sha512.js";
import aes from "crypto-js/aes.js";
import ENC from 'crypto-js/enc-utf8.js';

import BeetDB from '../lib/BeetDB.js';
import RendererLogger from "../lib/RendererLogger";
import { pinia } from './index.js';
import { useAccountStore } from './accountStore.js';

const logger = new RendererLogger();

export const useWalletStore = defineStore('wallet', {
    state: () => ({
        wallet: {},
        hasWallet: false,
        walletlist: [],
        unlocked: {},
        isUnlocked: false
    }),

    getters: {
        getWallet: (state) => state.wallet,
        getWalletName: (state) => state.wallet.name,
        getHasWallet: (state) => state.hasWallet,
        getWalletList: (state) => state.walletlist
    },

    actions: {
        getWallet(payload) {
            return new Promise((resolve, reject) => {
                BeetDB.wallets_encrypted.get({
                    id: payload.wallet_id
                }).then((wallet) => {
                    let bytes = aes.decrypt(
                        wallet.data,
                        payload.legacy ? payload.wallet_pass : sha512(payload.wallet_pass).toString()
                    );
                    let decrypted_wallet = JSON.parse(bytes.toString(ENC));
                    let public_wallets = this.walletlist.filter((x) => {
                        return x.id == payload.wallet_id
                    });

                    this.wallet = public_wallets[0];
                    let accountlist = decrypted_wallet;
                    window.electron.seed(sha512(payload.wallet_pass).toString());
                    useAccountStore(pinia).loadAccounts(accountlist);
                    resolve();
                }).catch((e) => {
                    reject(e);
                });
            });
        },

        confirmUnlock() {
            console.log('Unlocked wallet!');
            this.unlocked.resolve();
            this.isUnlocked = true;
        },

        restoreWallet(payload) {
            return new Promise((resolve, reject) => {
                let walletid = uuid();
                let newwallet = {
                    id: walletid,
                    name: payload.backup.wallet,
                    chain: '',
                    accounts: payload.backup.accounts.map(x => x.accountID)
                };
                BeetDB.wallets_public.put(newwallet).then(() => {
                    BeetDB.wallets_public.toArray().then((wallets) => {
                        let unlock;
                        let unlocked = new Promise(function (resolve) {
                            unlock = resolve
                        });
                        this.unlocked = {
                            promise: unlocked,
                            resolve: unlock
                        };
                        this.hasWallet = true;
                        this.walletlist = wallets;

                        let walletdata = aes.encrypt(
                            JSON.stringify(payload.backup.accounts),
                            sha512(payload.password).toString()
                        ).toString();

                        BeetDB.wallets_encrypted.put({
                            id: walletid,
                            data: walletdata
                        });

                        window.electron.seed(sha512(payload.password).toString());
                        this.wallet = newwallet;
                        useAccountStore(pinia).loadAccounts(payload.backup.walletdata);
                        resolve();
                    }).catch((e) => {
                        throw (e);
                    });
                }).catch((e) => {
                    reject(e);
                });
            });
        },

        saveWallet(payload) {
            return new Promise((resolve, reject) => {
                let walletid = uuid();
                let newwallet = {
                    id: walletid,
                    name: payload.walletname,
                    accounts: [{ accountID: payload.walletdata.accountID, chain: payload.walletdata.chain }]
                };
                BeetDB.wallets_public.put(newwallet).then(() => {
                    BeetDB.wallets_public.toArray().then((wallets) => {
                        let unlock;
                        let unlocked = new Promise(function (resolve) {
                            unlock = resolve
                        });
                        this.unlocked = {
                            promise: unlocked,
                            resolve: unlock
                        };
                        this.hasWallet = true;
                        this.walletlist = wallets;

                        for (let keytype in payload.walletdata.keys) {
                            try {
                                payload.walletdata.keys[keytype] = aes.encrypt(
                                    payload.walletdata.keys[keytype],
                                    sha512(payload.password).toString()
                                ).toString();
                            } catch (error) {
                                console.log(error);
                                reject('AES encryption failure');
                            }
                        }

                        let walletdata = aes.encrypt(
                            JSON.stringify([payload.walletdata]),
                            sha512(payload.password).toString()
                        ).toString();

                        BeetDB.wallets_encrypted.put({
                            id: walletid,
                            data: walletdata
                        });
                        window.electron.seed(sha512(payload.password).toString());
                        this.wallet = newwallet;
                        useAccountStore(pinia).loadAccounts([payload.walletdata]);
                        resolve();
                    }).catch((e) => {
                        throw (e);
                    });
                }).catch((e) => {
                    reject(e);
                });
            });
        },

        saveAccountToWallet(payload) {
            return new Promise(async (resolve, reject) => {
                let walletdata = useAccountStore(pinia).accountlist.slice();
                let newwalletdata = walletdata;
                newwalletdata.push(payload.account);

                await BeetDB.wallets_encrypted.get({
                    id: this.wallet.id
                }).then(async (wallet) => {
                    try {
                        let bytes = aes.decrypt(wallet.data, sha512(payload.password).toString());
                        JSON.parse(bytes.toString(ENC));
                    } catch (error) {
                        console.log(error);
                        throw ('invalid');
                    }

                    let encryptedSTR = sha512(payload.password).toString();
                    let encwalletdata = aes.encrypt(
                        JSON.stringify(newwalletdata),
                        encryptedSTR
                    ).toString();

                    let updatedWallet = JSON.parse(JSON.stringify(this.wallet));
                    updatedWallet.accounts.push({
                        accountID: payload.account.accountID,
                        chain: payload.account.chain
                    });

                    let docID = updatedWallet.id;
                    let newAccounts = updatedWallet.accounts;

                    await BeetDB.wallets_encrypted.update(docID, {
                        "data": encwalletdata
                    }).then(async () => {
                        await BeetDB.wallets_public.update(docID, {
                            "accounts": newAccounts
                        }).then(() => {
                            this.wallet = updatedWallet;
                            resolve('Account saved');
                        }).catch((error) => {
                            console.log(error);
                            reject('update_failed');
                        });
                    }).catch((error) => {
                        console.log(error);
                        reject(error);
                    });
                }).catch((error) => {
                    console.log(error);
                    reject(error);
                });
            });
        },

        removeAccountFromWallet(payload) {
            return new Promise(async (resolve, reject) => {
                let walletdata = useAccountStore(pinia).accountlist.slice();
                if (walletdata.length <= 1) {
                    return reject('last_account');
                }

                let index = walletdata.findIndex((x) => {
                    return x.accountID === payload.accountID && x.chain === payload.chain;
                });

                if (index === -1) {
                    return reject('account_not_found');
                }

                let newwalletdata = walletdata.slice();
                newwalletdata.splice(index, 1);

                let wallet;
                try {
                    wallet = await BeetDB.wallets_encrypted.get({ id: this.wallet.id });
                } catch (error) {
                    return reject('db_failure');
                }

                let decrypted;
                try {
                    decrypted = aes.decrypt(wallet.data, sha512(payload.password).toString()).toString(ENC);
                    JSON.parse(decrypted);
                } catch (error) {
                    return reject('invalid_password');
                }

                let encwalletdata = aes.encrypt(
                    JSON.stringify(newwalletdata),
                    sha512(payload.password).toString()
                ).toString();

                let updatedWallet = JSON.parse(JSON.stringify(this.wallet));
                updatedWallet.accounts = updatedWallet.accounts.filter((x) => {
                    return !(x.accountID === payload.accountID && x.chain === payload.chain);
                });

                try {
                    await BeetDB.wallets_encrypted.update(updatedWallet.id, { data: encwalletdata });
                    await BeetDB.wallets_public.update(updatedWallet.id, { accounts: updatedWallet.accounts });
                    this.wallet = updatedWallet;
                    resolve('Account removed');
                } catch (error) {
                    console.log(error);
                    reject('update_failed');
                }
            });
        },

        loadWallets() {
            return new Promise((resolve, reject) => {
                BeetDB.wallets_public.toArray().then((wallets) => {
                    if (wallets && wallets.length > 0) {
                        let unlock;
                        let unlocked = new Promise(function (resolve) {
                            unlock = resolve
                        });
                        this.unlocked = {
                            promise: unlocked,
                            resolve: unlock
                        };
                        this.hasWallet = true;
                        this.walletlist = wallets;
                        resolve('Wallets Found');
                    } else {
                        resolve('Wallets not found');
                    }
                    resolve();
                }).catch(() => {
                    reject();
                });
            });
        },

        notifyUser(payload) {
            return new Promise((resolve, reject) => {
                if (payload.notify == 'request') {
                    window.electron.notify(payload.message);
                    resolve();
                } else {
                    reject();
                }
            });
        },

        logout() {
            return new Promise((resolve, reject) => {
                this.wallet = {};
                this.hasWallet = false;
                this.walletlist = [];
                this.unlocked = {};
                this.isUnlocked = false;
                window.electron.seed('');

                useAccountStore(pinia).logout();
                resolve();
            });
        }
    }
});
