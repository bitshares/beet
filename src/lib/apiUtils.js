import { pinia } from '../stores/index.js';
import { useWalletStore } from '../stores/walletStore.js';
import { useAccountStore } from '../stores/accountStore.js';
import { useOriginStore } from '../stores/originStore.js';

const walletStore = () => useWalletStore(pinia);
const accountStore = () => useAccountStore(pinia);
const originStore = () => useOriginStore(pinia);

/*
 * @param {String} method
 * @param {String} id
 * @param {Object||Null} error
 * @param {promise} reject
 * @returns Error
 */
function _promptFail(method, id, error, reject) {
    console.log(error);
    return reject({
        id: id,
        result: {
            isError: true,
            method: method,
            error: error
        }
    });
}

/*
 * App requesting link to Beet wallet. Create window, wait for response.
 * @param {Object} request
 * @returns {Object}
 */
export async function linkRequest(request) {
    return new Promise(async (resolve, reject) => {
        let linkReq = {appName: request.appName, origin: request.origin, chain: request.chain};

        walletStore().notifyUser({notify: "request", message: window.t("common.link_alert", linkReq)}
        );

        let accounts =  accountStore().getSafeAccountList;
        if (!accounts) {
          return _promptFail("REQUEST_LINK", request.id, 'No accounts', reject);
        }

        let existingLinks = [];
        try {
          existingLinks = originStore().getExistingLinks(linkReq);
        } catch (error) {
          return _promptFail("REQUEST_LINK", request.id, error, reject);
        }

        window.electron.createPopup(
          {
            request: request,
            accounts: accounts,
            existingLinks: existingLinks
          }
        );

        window.electron.popupApproved(request.id, (result) => {
            accountStore().selectAccount(result.result);
            return resolve(result);
        })

        window.electron.popupRejected(request.id, (result) => {
          return _promptFail("REQUEST_LINK", request.id, result, reject);
        })
    });
}

/*
 * Relinking app to Beet wallet.
 * @param {Object} request
 * @returns {Object}
 */
export async function relinkRequest(request) {
  return new Promise(async (resolve, reject) => {
    let shownBeetApp = originStore().getBeetApp(request);
    if (!shownBeetApp) {
      return _promptFail("REQUEST_RELINK", request.id, 'No beetApp', reject);
    }

    let linkReq = {appName: request.appName, origin: request.origin, chain: request.chain};

    walletStore().notifyUser({notify: "request", message: window.t("common.relink_alert", linkReq)}
    );

    let account = accountStore().getSafeAccount(JSON.parse(JSON.stringify(shownBeetApp)));

    window.electron.createPopup(
      {
        request: request,
        accounts: [account]
      }
    )

    window.electron.popupApproved(request.id, (result) => {
        return resolve(result);
    })

    window.electron.popupRejected(request.id, (result) => {
        return _promptFail("REQUEST_RELINK", request.id, result, reject);
    })
  });
}

/*
 * Get the user's blockchain account details.
 * @param {Object} request
 * @returns {Object}
 */
export async function getAccount(request) {
  // identify request popup
  return new Promise(async (resolve, reject) => {
    let shownBeetApp = originStore().getBeetApp(request);
    if (!shownBeetApp) {
      return _promptFail("getAccount", request.id, 'No beetApp', reject);
    }

    let account = accountStore().getSafeAccount(JSON.parse(JSON.stringify(shownBeetApp)));
    walletStore().notifyUser({notify: "request", message: window.t('common.apiUtils.getAccount')});

    window.electron.createPopup(
      {
        request: request,
        accounts: [account]
      }
    )

    window.electron.popupApproved(request.id, (result) => {
        return resolve(result);
    })

    window.electron.popupRejected(request.id, (result) => {
      return _promptFail("getAccount", request.id, request, reject);
    })
  });
}

/*
 * sign or broadcast (REQUEST_SIGNATURE || INJECTED_CALL)
 *
 * @param {API} blockchain
 * @param {Object} request
 * @param {Promise} resolve
 * @param {Promise} reject
 * @param {Object} receipt
 * @returns {Object}
 */
const hexToString = (hex) => {
    const bytes = new Uint8Array(hex.match(/.{1,2}/g).map((byte) => parseInt(byte, 16)));
    return new TextDecoder().decode(bytes);
};

const stringToHex = (str) => {
    return Array.from(new TextEncoder().encode(str))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
};

/*
 * Resolve which stored key should sign a request.
 * For BitShares, the chain is asked which of the available active/owner
 * public keys are actually required (handles multi-key accounts).
 * @param {Object} request
 * @returns {String} encrypted key
 */
async function _resolveSigningKey(request) {
    const chain = request.payload.chain;
    const activeKey = request.payload.account_id
        ? accountStore().getActiveKey(request)
        : accountStore().getCurrentActiveKey();

    if (!activeKey) {
        return activeKey;
    }

    if (!['BTS', 'BTS_TEST'].includes(chain) || !request.payload.account_id) {
        return activeKey;
    }

    const ownerKey = accountStore().getOwnerKey(request);
    if (!ownerKey) {
        return activeKey;
    }

    try {
        const pubkeys = await window.electron.derivePubkeys({
            encryptedKeys: { active: activeKey, owner: ownerKey },
            chain
        });
        const available = Object.values(pubkeys).filter(Boolean);
        if (!available.length) {
            return activeKey;
        }
        const response = await window.electron.getRequiredSignatures({
            chain,
            operation: request.payload.params,
            availableKeys: available
        });
        const required = (response && response.getRequiredSignatures) || [];
        if (required.includes(pubkeys.owner)) {
            return ownerKey;
        }
    } catch (error) {
        console.log({ error, location: '_resolveSigningKey' });
    }

    return activeKey;
}

/*
 * Re-encrypt incoming transfer memos and recalculate their fees before
 * signing. Only runs for BitShares requests; returns the request unchanged
 * on any parse/chain failure.
 * @param {Object} request
 * @returns {Object} request
 */
async function _preprocessMemoAndFees(request) {
    const chain = request.payload.chain;
    if (!['BTS', 'BTS_TEST'].includes(chain)) {
        return request;
    }
    if (!request.payload.params || !request.payload.params[1]) {
        return request;
    }

    let parsed;
    try {
        parsed = JSON.parse(request.payload.params[1]);
    } catch (error) {
        return request;
    }

    if (!parsed || !Array.isArray(parsed.operations) || !parsed.operations.length) {
        return request;
    }

    let changed = false;
    const operations = [];
    for (const operation of parsed.operations) {
        if (operation[0] !== 0 || !operation[1] || !operation[1].memo) {
            operations.push(operation);
            continue;
        }

        const memo = operation[1].memo;
        const memoKey = accountStore().getPrivateMemoKey(operation[1].from, chain);
        if (!memoKey || !memo.from || !memo.to || !memo.message) {
            operations.push(operation);
            continue;
        }

        let message;
        try {
            message = hexToString(memo.message);
        } catch (error) {
            operations.push(operation);
            continue;
        }

        let memoObject;
        try {
            memoObject = await window.electron.decryptAndCreateMemo({
                encryptedKey: memoKey,
                chain,
                from: memo.from,
                to: memo.to,
                nonce: memo.nonce ?? undefined,
                message
            });
        } catch (error) {
            console.log({ error, location: '_preprocessMemoAndFees.decryptAndCreateMemo' });
        }

        if (!memoObject) {
            operations.push(operation);
            continue;
        }

        let updatedOperation = [operation[0], {
            ...operation[1],
            memo: {
                ...memoObject,
                message: stringToHex(memoObject.message)
            }
        }];

        try {
            const feeResponse = await window.electron.calculateFee({
                chain,
                operation: updatedOperation
            });
            if (
                feeResponse &&
                feeResponse.calculateFee &&
                feeResponse.calculateFee.operations &&
                feeResponse.calculateFee.operations[0]
            ) {
                updatedOperation = feeResponse.calculateFee.operations[0];
            }
        } catch (error) {
            console.log({ error, location: '_preprocessMemoAndFees.calculateFee' });
        }

        operations.push(updatedOperation);
        changed = true;
    }

    if (!changed) {
        return request;
    }

    const params = [...request.payload.params];
    params[1] = JSON.stringify({ ...parsed, operations });
    return { ...request, payload: { ...request.payload, params } };
}

async function _signOrBroadcast(
  blockchain,
  request,
  resolve,
  reject,
  receipt = null
) {
  let finalResult;
  let notifyTXT = "";

  let txType = request.payload.params[0] ?? "signAndBroadcast";
  if (txType == "broadcast") {
      try {
        const broadcastResponse = await window.electron.blockchainRequest({
            methods: ['broadcast'],
            chain: request.payload.chain,
            operation: request.payload.params
        });
        finalResult = broadcastResponse.broadcast;
      } catch (error) {
        console.log(error)
        return _promptFail(txType, request.id, error, reject);
      }
      notifyTXT = window.t('common.apiUtils.broadcast');
      return resolve({result: finalResult});
  }

  let activeKey;
  try {
    activeKey = await _resolveSigningKey(request);
  } catch (error) {
    console.log(error)
    return _promptFail(txType + '.getActiveKey', request.id, error, reject);
  }

  let signResponse;
  try {
    signResponse = await window.electron.decryptAndSign({
        encryptedKey: activeKey,
        chain: request.payload.chain,
        operation: request.payload.params,
        broadcast: txType !== 'sign'
    });
  } catch (error) {
    console.log(error)
    return _promptFail(txType + '.decryptAndSign', request.id, error, reject);
  }

  if (txType == "sign") {
      finalResult = signResponse.signed;
      notifyTXT = window.t('common.apiUtils.sign');
  } else if (txType == "signAndBroadcast") {
      finalResult = signResponse.result;
      notifyTXT = window.t('common.apiUtils.signAndBroadcast');
  }

  walletStore().notifyUser({notify: "request", message: notifyTXT});

  if (receipt) {
    try {
        window.electron.createReceipt(
            {
                request: request,
                result: finalResult,
                notifyTXT: notifyTXT,
                receipt: receipt
            }
        );
    } catch (error) {
        console.log(error)
    }
  }

  return resolve({result: finalResult});
}

/*
 * Prompt the user to provide their signature.
 * @param {Object} request
 * @param {Object} blockchain
 * @returns {Object}
 */
export async function requestSignature(request, blockchain) {
  // transaction request popup
  return new Promise(async (resolve, reject) => {
    walletStore().notifyUser({notify: "request", message: `Signature request type: ${request.params[0]}`});

    if (!request || !request.payload) {
      return _promptFail("requestSignature", 'requestSignature', request, reject);
    }

    let visualizedParams;
    try {
        const visualized = await window.electron.blockchainRequest({
            methods: ['visualize'],
            chain: request.payload.chain,
            thing: request.payload.params
        });
        visualizedParams = visualized.visualize;
    } catch (error) {
        console.log(error);
        return _promptFail("requestSignature.visualizedParams", request.id, request, reject);
    }

    let visualizedAccount;
    try {
        const visualizedAcc = await window.electron.blockchainRequest({
            methods: ['visualize'],
            chain: request.payload.chain,
            thing: request.payload.account_id
        });
        visualizedAccount = visualizedAcc.visualize;
    } catch (error) {
        console.log(error);
        return _promptFail("requestSignature.visualizedAccount", request.id, request, reject);
    }

    window.electron.createPopup(
      {
        request: request,
        visualizedAccount: visualizedAccount,
        visualizedParams: visualizedParams
      }
    );

    window.electron.popupApproved(request.id, async (result) => {
      return _signOrBroadcast(blockchain, request, resolve, reject);
    });

    window.electron.popupRejected(request.id, (result) => {
      return _promptFail("requestSignature", request.id, request, reject);
    })
  });
}

/*
 * Perform a query using an injected blockchain library
 * @param {Object} request
 * @returns {Object}
 */

export async function injectedCall(request, blockchain) {
  // transaction request popup
  return new Promise(async (resolve, reject) => {
    if (!request || !request.payload) {
      return _promptFail("injectedCall", 'injectedCall', request, reject);
    }

    let regex = /1.2.\d+/g
    let isBlocked = false;
    let blockedAccounts;
    let foundIDs = [];

    if (request.payload.chain === "BTS") {
        // Decentralized warn list
        
        let stringifiedPayload = JSON.stringify(request.payload.params);
        let regexMatches = stringifiedPayload.matchAll(regex);
        for (const match of regexMatches) {
            foundIDs.push(match[0]);
        }

        if (foundIDs.length) {
            // Won't catch account names, only account IDs
            try {
                const blocked = await window.electron.blockchainRequest({
                    methods: ['getBlockedAccounts'],
                    chain: request.payload.chain
                });
                blockedAccounts = blocked.getBlockedAccounts;
            } catch (error) {
                console.log(error);
            }

            if (blockedAccounts) {
                const isBadActor = (actor) => blockedAccounts.find(x => x === actor) ? true : false;
                isBlocked = foundIDs.some(isBadActor);
            }
        }
    }

    let visualizedParams;
    try {
        const visualized = await window.electron.blockchainRequest({
            methods: ['visualize'],
            chain: request.payload.chain,
            thing: request.payload.params
        });
        visualizedParams = visualized.visualize;
    } catch (error) {
        console.log(error);
        return _promptFail("injectedCall", request.id, request, reject);
    }
    
    if (request.payload.chain === "BTS") {
        if (!isBlocked && visualizedParams) {
            // account names will have 1.2.x in parenthesis now - check again
            if (!blockedAccounts) {
                try {
                    const blocked = await window.electron.blockchainRequest({
                        methods: ['getBlockedAccounts'],
                        chain: request.payload.chain
                    });
                    blockedAccounts = blocked.getBlockedAccounts;
                } catch (error) {
                    console.log(error);
                }
            }

            let strVirtParams = JSON.stringify(visualizedParams);
            let regexMatches = strVirtParams.matchAll(regex);

            for (const match of regexMatches) {
                foundIDs.push(match[0]);
            }

            if (blockedAccounts) {
                const isBadActor = (actor) => blockedAccounts.find(x => x === actor) ? true : false;
                isBlocked = foundIDs.some(isBadActor);
            }
        }
    }

    let types = [];
    try {
        const typesResponse = await window.electron.blockchainRequest({
            methods: ['getOperationTypes'],
            chain: request.payload.chain
        });
        types = typesResponse.getOperationTypes || [];
    } catch (error) {
        console.log(error);
    }
    let fromField = types.find(type => type.method === request.type).from;

    let account;
    let visualizedAccount;
    if (!fromField || !fromField.length) {
        account = accountStore().getCurrentSafeAccount();
    } else {
        let visualizeContents = request.payload[fromField];
        try {
            const visualizedAcc = await window.electron.blockchainRequest({
                methods: ['visualize'],
                chain: request.payload.chain,
                thing: visualizeContents
            });
            visualizedAccount = visualizedAcc.visualize;
        } catch (error) {
            console.log(error);
            return _promptFail("injectedCall", request.id, request, reject);
        }
    }

    if ((!visualizedAccount && !account || !account.accountName) || !visualizedParams) {
        console.log("Missing required fields for injected call");
        return _promptFail("injectedCall", request.id, request, reject);
    }

    const popupContents = {
        request: request,
        visualizedAccount: visualizedAccount || account.accountName,
        visualizedParams: JSON.stringify(visualizedParams)
    };

    if (foundIDs.length) {
        popupContents['isBlockedAccount'] = isBlocked;
    }

    if (
        request.payload.chain === "BTS" &&
        (!blockedAccounts || !blockedAccounts.length)
    ) {
        popupContents['serverError'] = true;
    }

    try {
        window.electron.createPopup( popupContents);
    } catch (error) {
        return _promptFail("injectedCall", request.id, request, reject);
    }

    walletStore().notifyUser({notify: "request", message: window.t('common.apiUtils.inject')});

    window.electron.popupApproved(request.id, async (args) => {
        let memoObject;
        let reference = request;
        try {
            reference = await _preprocessMemoAndFees(request);
        } catch (error) {
            console.log({ error, location: 'injectedCall._preprocessMemoAndFees' });
        }
        if (request.payload.memo) {
            let from;
            let to;
            if (request.payload.from) {
                from = request.payload.from;
                to = request.payload.to;
            } else if (request.payload.withdraw_from_account) {
                from = request.payload.withdraw_from_account;
                to = request.payload.withdraw_to_account;
            } else if (request.payload.issuer) {
                from = request.payload.issuer;
                to = request.payload.issue_to_account;
            }

            try {
                const memoResponse = await window.electron.blockchainRequest({
                    methods: ['legacyMemo'],
                    chain: request.payload.chain,
                    from: from,
                    to: to,
                    memo: request.payload.memo,
                    optionalNonce: request.payload.params.optionalNonce ?? undefined,
                    encryptMemo: request.payload.params.encryptMemo ?? undefined
                });
                memoObject = memoResponse.legacyMemo;
            } catch (error) {
                console.log(error);
            }

            reference.payload.memo = memoObject;
        }

        return _signOrBroadcast(
            blockchain,
            reference,
            resolve,
            reject,
            args?.result?.receipt
                ? {
                    visualizedAccount: popupContents.visualizedAccount,
                    visualizedParams: popupContents.visualizedParams
                }
                : null
        );
    })

    window.electron.popupRejected(request.id, (result) => {
      return _promptFail("injectedCall", request.id, request, reject);
    })
  });
}

/*
 * Handle vote request for specific chain.
 * @param {Object} request
 * @returns {Object}
 */
export async function voteFor(request, blockchain) {
  // generic request popup
  return new Promise(async (resolve, reject) => {
    let payload = request.payload;

    payload.action = "vote";
    let mappedData;
    try {
      const mapped = await window.electron.blockchainRequest({
          methods: ['mapOperationData'],
          chain: payload.chain,
          payload: payload
      });
      mappedData = mapped.mapOperationData;
    } catch (error) {
      return _promptFail("voteFor", request.id, error, reject);
    }

    payload.generic = {
        title: window.t("operations.vote.title"),
        message: window.t("operations.vote.request", {
            appName: payload.appName,
            origin: payload.origin,
            entity: mappedData.entity,
            chain: payload.chain,
            accountName: payload.account_id
        }),
        details: mappedData.description,
        acceptText: window.t("operations.vote.accept_btn"),
        rejectText: window.t("operations.vote.reject_btn")
    };
    payload.vote_id = mappedData.vote_id;
    walletStore().notifyUser({notify: "request", message: window.t('common.apiUtils.vote')});

    window.electron.createPopup(
      {
        request: request,
        payload: payload
      }
    )

    window.electron.popupApproved(request.id, async (result) => {

        let shownBeetApp = originStore().getBeetApp(request);
        if (!shownBeetApp) {
          return _promptFail("getAccount", request.id, 'No beetApp', reject);
        }

        let approvedAccount = accountStore().getSafeAccount(JSON.parse(JSON.stringify(shownBeetApp)));

        let operation;
        try {
          const response = await window.electron.blockchainRequest({
              methods: ['getOperation'],
              chain: payload.chain,
              payload: payload,
              account: approvedAccount
          });
          operation = response.getOperation;
        } catch (error) {
          return _promptFail("voteFor.getOperation", request.id, error, reject);
        }

        if (operation.nothingToDo) {
          return resolve({
              result: {
                  name: approvedAccount.accountName,
                  chain: approvedAccount.chain,
                  id: approvedAccount.accountID
              },
              request: {
                id: request.id
              }
          });
        }

        let activeKey = accountStore().getActiveKey(request);

        let signResponse;
        try {
          signResponse = await window.electron.decryptAndSign({
              encryptedKey: activeKey,
              chain: request.payload.chain,
              operation: operation,
              broadcast: true
          });
        } catch (error) {
          return _promptFail("voteFor.decryptAndSign", request.id, error, reject);
        }

        let broadcastResult = signResponse.result;

        return !broadcastResult
          ? _promptFail("voteFor.broadcast", request.id, 'no broadcast', reject)
          : resolve({result: broadcastResult});
    })

    window.electron.popupRejected(request.id, (result) => {
      return _promptFail("voteFor", request.id, result, reject);
    })
  });
}

/*
 * Sign a Bitshares NFT
 * @param {Object} request
 * @returns {Object}
 */
export async function signNFT(request, blockchain) {
    //signed NFT popup
    return new Promise(async (resolve, reject) => { 
      let shownBeetApp = originStore().getBeetApp(request);
      if (!shownBeetApp) {
        return _promptFail("REQUEST_RELINK", request.id, 'No beetApp', reject);
      }
  
      let account = accountStore().getSafeAccount(JSON.parse(JSON.stringify(shownBeetApp)));
      walletStore().notifyUser({notify: "request", message: window.t('common.apiUtils.signNFT')});

      window.electron.createPopup(
        {
          request: request,
          accounts: [account]
        }
      );
  
      window.electron.popupApproved(request.id, async (result) => {
  
          let retrievedKey;
          try {
            retrievedKey = accountStore().getSigningKey(request);
          } catch (error) {
            return _promptFail("signNFT.getSigningKey", request.id, error, reject);
          }
  
          let response;
          try {
              response = await window.electron.blockchainRequest({
                  methods: ['signNFT'],
                  chain: request.payload.chain,
                  encryptedKey: retrievedKey,
                  target: request.payload.params
              });
          } catch (error) {
            return _promptFail("blockchain.signNFT", request.id, error, reject);
          }
          const signedNFT = response.signNFT;
  
          return resolve({result: signedNFT});
      })
  
      window.electron.popupRejected(request.id, (result) => {
        return _promptFail("signNFT.reject", request.id, result, reject);
      })
    });
  }

/*
 * Sign a message
 * @param {Object} request
 * @returns {Object}
 */
export async function signMessage(request, blockchain) {
  //signed message popup
  return new Promise(async (resolve, reject) => {
    let shownBeetApp = originStore().getBeetApp(request);
    if (!shownBeetApp) {
      return _promptFail("REQUEST_RELINK", request.id, 'No beetApp', reject);
    }

    let account = accountStore().getSafeAccount(JSON.parse(JSON.stringify(shownBeetApp)));
    walletStore().notifyUser({notify: "request", message: window.t('common.apiUtils.signMessage')});

    window.electron.createPopup(
      {
        request: request,
        accounts: [account]
      }
    );

    window.electron.popupApproved(request.id, async (result) => {

        let retrievedKey;
        try {
          retrievedKey = accountStore().getSigningKey(request);
        } catch (error) {
          return _promptFail("signMessage.getSigningKey", request.id, error, reject);
        }

        let accountName;
        try {
          accountName = account.accountName;
        } catch (error) {
          return _promptFail("signMessage.accountName", request.id, error, reject);
        }

        let response;
        try {
            response = await window.electron.blockchainRequest({
                methods: ['signMessage'],
                chain: request.payload.chain,
                encryptedKey: retrievedKey,
                accountName: accountName,
                messageText: request.payload.params
            });
        } catch (error) {
          return _promptFail("blockchain.signMessage", request.id, error, reject);
        }
        const signedMessage = response.signMessage;

        return resolve({result: signedMessage});
    })

    window.electron.popupRejected(request.id, (result) => {
      return _promptFail("signMessage.reject", request.id, result, reject);
    })
  });
}

/*
 * Transfer an asset to another blockchain account
 * @param {Object} request
 * @returns {Object}
 */
export async function transfer(request, blockchain) {
  // transfer req popup
  return new Promise(async (resolve, reject) => {
    let shownBeetApp = originStore().getBeetApp(request);
    if (!shownBeetApp) {
      return _promptFail("transfer", request.id, 'No beetApp', reject);
    }

    let accountDetails;
    try {
      accountDetails = accountStore().getSafeAccount(JSON.parse(JSON.stringify(shownBeetApp)));
    } catch (error) {
      return _promptFail("transfer", request.id, 'getSafeAccount', reject);
    }

    let toSend;
    try {
      const formatted = await window.electron.blockchainRequest({
          methods: ['format'],
          chain: request.payload.chain,
          amount: request.payload.params.amount
      });
      toSend = formatted.format;
    } catch (error) {
      console.log(error);
      return _promptFail("transfer", request.id, 'No toSend', reject);
    }

    let targetID;
    let targetAccount = request.payload.params.to;
    if (!targetAccount.includes("1.2.")) {
        let targetAccountContents;
        try {
            const response = await window.electron.blockchainRequest({
                methods: ['getAccount'],
                chain: request.payload.chain,
                accountName: targetAccount
            });
            targetAccountContents = response.getAccount;
        } catch (error) {
            console.log(error);
            return reject();
        }

        if (!targetAccountContents) {
            return _promptFail("transfer.getAccount", request.id, 'Account not found', reject);
        }

        targetID = targetAccountContents.id;
    } else {
        targetID = targetAccount;
    }

    let blockedAccounts;
    try {
        const response = await window.electron.blockchainRequest({
            methods: ['getBlockedAccounts'],
            chain: request.payload.chain
        });
        blockedAccounts = response.getBlockedAccounts;
    } catch (error) {
        console.log(error);
    }

    let isBlocked = blockedAccounts.find(x => x === targetID) ? true : false;


    walletStore().notifyUser({notify: "request", message: window.t('common.apiUtils.transfer')});

    window.electron.createPopup(
      {
        chain: accountDetails.chain,
        accountName: accountDetails.accountName,
        request: request,
        toSend: toSend,
        target: targetID,
        serverError: !blockedAccounts || !blockedAccounts.length ? true : false,
        isBlockedAccount: isBlocked
      }
    );

    window.electron.popupApproved(request.id, async (result) => {
      let activeKey = accountStore().getActiveKey(request);

      let transferResult;
      try {
        const response = await window.electron.blockchainRequest({
            methods: ['transfer'],
            chain: request.payload.chain,
            encryptedActiveKey: activeKey,
            encryptedMemoKey: request.payload.params.memo ? accountDetails.memoKey : null,
            memo: request.payload.params.memo ?? null,
            from: accountDetails.accountName,
            to: request.payload.params.to,
            amount: {
                amount: request.payload.params.amount.amount ||
                        request.payload.params.amount.satoshis,
                asset_id: request.payload.params.amount.asset_id
            },
            optionalNonce: request.payload.params.optionalNonce,
            encryptMemo: request.payload.params.encryptMemo
        });
        transferResult = response.transfer;
      } catch (error) {
        return _promptFail("blockchain.transfer", request.id, error, reject);
      }

      if (!transferResult) {
        return _promptFail("blockchain.transfer", request.id, 'No blockchain transfer result', reject);
      }

      walletStore().notifyUser({notify: "request", message: window.t('common.apiUtils.transferComplete')});
      return resolve({result: transferResult});
    })

    window.electron.popupRejected(request.id, (result) => {
      return _promptFail("Transfer.reject", request.id, result, reject);
    })
  });
}

/*
 * Verify a signed message
 * @param {Object} request
 * @returns {Object}
 */
export async function messageVerification(request, blockchain) {
  return new Promise(async (resolve, reject) => {
    walletStore().notifyUser({notify: "request", message: window.t('common.apiUtils.msgVerify')});
    window.electron.blockchainRequest({
        methods: ['verifyMessage'],
        chain: request.payload.chain,
        signedMessage: request
    })
    .then(response => {
        return resolve({result: response.verifyMessage});
    })
    .catch((error) => {
        return _promptFail("blockchain.verifyMessage", request.id, error, reject);
    });
  });
}
