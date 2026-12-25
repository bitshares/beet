import { defineStore } from 'pinia';
import aes from "crypto-js/aes.js";
import sha512 from "crypto-js/sha512.js";

import { pinia } from './index.js';
import { useWalletStore } from './walletStore.js';

export const useAccountStore = defineStore('account', {
    state: () => ({
        selectedIndex: null,
        accountlist: []
    }),

    getters: {
        getAccount: (state) => state.accountlist[state.selectedIndex],
        getCurrentSafeAccount: (state) => () => {
            let currentAccount = state.accountlist[state.selectedIndex];
            if (!currentAccount) {
                return undefined;
            }
            return {
                accountID: currentAccount.accountID,
                accountName: currentAccount.accountName,
                chain: currentAccount.chain
            };
        },
        getCurrentIndex: (state) => state.selectedIndex ?? -1,
        getChain: (state) => state.accountlist[state.selectedIndex]?.chain,
        getAccountList: (state) => state.accountlist,
        getSafeAccountList: (state) => state.accountlist.map(account => {
            return {
                accountID: account.accountID,
                accountName: account.accountName,
                chain: account.chain
            };
        }),
        getSafeAccount: (state) => (request) => {
            let safeAccounts = state.accountlist.map(account => {
                return {
                    accountID: account.accountID,
                    accountName: account.accountName,
                    chain: account.chain,
                    memoKey: account.keys.memo
                };
            });

            let requestedAccounts = safeAccounts.filter(account => {
                return account.accountID == request.account_id && account.chain == request.chain
                    ? true
                    : false;
            });

            if (!requestedAccounts || !requestedAccounts.length) {
                console.log("Couldn't retrieve account safely.");
                return;
            }

            return requestedAccounts[0];
        },
        getCurrentActiveKey: (state) => () => {
            let currentAccount = state.accountlist[state.selectedIndex];
            return currentAccount ? currentAccount.keys.active : undefined;
        },
        getActiveKey: (state) => (request) => {
            let signing = state.accountlist.filter(account => {
                return (
                    account.accountID == request.payload.account_id &&
                    account.chain == request.payload.chain
                );
            });

            if (!signing || !signing.length) {
                return;
            }

            return signing.slice()[0].keys.active;
        },
        getOwnerKey: (state) => (request) => {
            let signing = state.accountlist.filter(account => {
                return (
                    account.accountID == request.payload.account_id &&
                    account.chain == request.payload.chain
                );
            });

            if (!signing || !signing.length) {
                return;
            }

            return signing.slice()[0].keys.owner;
        },
        getPrivateMemoKey: (state) => (accountId, chain) => {
            const account = state.accountlist.find(
                (x) => x.chain === chain && (x.accountID === accountId || x.accountName === accountId)
            );
            return account && account.keys ? account.keys.memo : null;
        },
        getSigningKey: (state) => (request) => {
            let signing = state.accountlist.filter(account => {
                return (
                    account.accountID == request.payload.account_id &&
                    account.chain == request.payload.chain
                );
            });

            if (!signing || !signing.length) {
                return;
            }

            let keys = signing.slice()[0].keys;

            return keys.memo
                ? keys.memo
                : keys.active;
        }
    },

    actions: {
        addAccount(payload) {
            return new Promise((resolve, reject) => {
                let existingAccount = this.accountlist.find(
                    x => x.chain == payload.account.chain && x.accountID == payload.account.accountID
                );

                if (!existingAccount) {
                    for (let keytype in payload.account.keys) {
                        payload.account.keys[keytype] = aes.encrypt(
                            payload.account.keys[keytype],
                            sha512(payload.password).toString()
                        ).toString();
                    }

                    useWalletStore(pinia).saveAccountToWallet(payload)
                        .then(() => {
                            this.accountlist.push(payload.account);
                            this.selectedIndex = this.accountlist.length - 1;
                            return resolve('Account added');
                        }).catch((error) => {
                            console.log(error);
                            return reject(error);
                        });
                } else {
                    return reject('Account already exists');
                }
            });
        },

        removeAccount(payload) {
            return new Promise(async (resolve, reject) => {
                try {
                    await useWalletStore(pinia).removeAccountFromWallet(payload);
                } catch (error) {
                    return reject(error);
                }
                this.accountlist = this.accountlist.filter((x) => {
                    return !(x.accountID === payload.accountID && x.chain === payload.chain);
                });
                if (this.selectedIndex >= this.accountlist.length) {
                    this.selectedIndex = Math.max(0, this.accountlist.length - 1);
                }
                resolve('Account removed');
            });
        },

        loadAccounts(payload) {
            return new Promise((resolve, reject) => {
                if (payload && payload.length > 0) {
                    this.accountlist = payload;
                    this.selectedIndex = 0;
                    resolve('Accounts Loaded');
                } else {
                    reject('Empty Account list');
                }
            });
        },

        logout() {
            return new Promise((resolve, reject) => {
                this.selectedIndex = null;
                this.accountlist = [];
                resolve();
            });
        },

        selectAccount(payload) {
            return new Promise((resolve, reject) => {
                let index = -1;
                for (let i = 0; i < this.accountlist.length; i++) {
                    if ((payload.chain == this.accountlist[i].chain) && (payload.accountID == this.accountlist[i].accountID)) {
                        index = i;
                        break;
                    }
                }

                if (index != -1) {
                    this.selectedIndex = index;
                    resolve('Account found');
                }
            });
        }
    }
});
