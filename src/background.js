// This is main process of Electron, started as first thing when your
// app starts. It runs through entire life of your application.
// It doesn't have any windows which you can see on screen, but we can open
// window from here.
import path from "path";
import url from "url";
import fs from 'fs';
import os from 'os';
import { argv } from 'node:process';
import queryString from "query-string";
import { v4 as uuidv4 } from "uuid";

// Special module holding environment variables which you declared
// in config/env_xxx.json file.
import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  dialog,
  ipcMain,
  Notification,
  shell,
  safeStorage,
  powerMonitor
} from 'electron';
import mitt from 'mitt';
import sha512 from "crypto-js/sha512.js";
import aes from "crypto-js/aes.js";
import ENC from 'crypto-js/enc-utf8.js';
import * as secp from "@noble/secp256k1";

import Logger from '~/lib/Logger';
import {initApplicationMenu} from '~/lib/applicationMenu';
import { getSignature } from "./lib/SecureRemote";
import * as Actions from './lib/Actions';
import { setAppDir, validateSender, validateMainSender } from './lib/senderValidation';
import { blockchains } from './config/config.js';
import BitShares from './lib/blockchains/BitShares.js';
import Bitcoin from './lib/blockchains/Bitcoin.js';
import BTSWalletHandler from './lib/blockchains/bitshares/BTSWalletHandler.js';
import BeetServer from './lib/BeetServer.js';
import { parseDeeplink } from './lib/deeplinkParser.js';
import { setMainRuntime } from './lib/mainRuntime.js';
import {
    decryptAndSign,
    derivePubkeys,
    calculateFee,
    getRequiredSignatures,
    decryptAndCreateMemo
} from './lib/mainChain.js';
import { dispatchApi } from './lib/mainApi.js';
import { readDocFile, readManifest } from './lib/docsReader.js';
import { PrivateKey } from 'bitsharesjs';

// Register the directory containing the app's HTML files so IPC senders can
// be validated against it.
setAppDir(__dirname);

/**
 * Hardens a BrowserWindow against navigation and window-open attacks.
 * All pages are local, so any navigation or window.open is denied.
 */
const applyWindowSecurityGuards = (win) => {
    win.webContents.on('will-navigate', (event, url) => {
        event.preventDefault();
        console.debug(`[SECURITY] Prevented navigation to: ${url}`);
    });
    win.webContents.setWindowOpenHandler(({ url }) => {
        console.debug(`[SECURITY] Prevented window.open: ${url}`);
        return { action: 'deny' };
    });
};

// Keep a global reference of the window object, if you don't, the window will
// be closed automatically when the JavaScript object is garbage collected.
let mainWindow;
let modalWindows = {};
let modalRequests = {};

let receiptWindows = {};
let errorWindows = {};
let modalTimeouts = {};
const MODAL_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Tell the main window how many approval prompts are currently open.
 */
const broadcastActivePopups = () => {
    try {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('activePopups', Object.keys(modalRequests).length);
        }
    } catch (error) {
        console.log(error);
    }
};
let docWindow = null;
var timeout;

var isDevMode = process.execPath.match(/[\\/]electron/);
const logger = new Logger(isDevMode ? 3 : 0);
let tray = null;

/*
 * On modal popup this runs to create child browser window
 */
const createModal = async (arg, modalEvent) => {
    let modalHeight = 600;
    let modalWidth = 800;
    if (!mainWindow) {
        logger.debug(`No window`);
        throw 'No main window';
    }

    let request = arg.request;
    let id = request.id;
    if (!request || !request.id) {
        logger.debug(`No request`);
        throw 'No request';
    }

    if (modalWindows[id] || modalRequests[id]) {
        throw 'Modal exists already!';
    }

    let type = request.type;
    if (!type) {
        throw 'No modal type'
    }

    modalRequests[id] = {request: request, event: modalEvent};
    broadcastActivePopups();

    // A prompt that is never answered must not leave the requesting flow
    // hanging forever. Reject it after the timeout and close the window.
    modalTimeouts[id] = setTimeout(() => {
        if (!modalRequests[id]) return;
        try {
            modalRequests[id].event.sender.send(`popupRejected_${id}`, {
                id: id,
                result: {
                    isError: true,
                    method: type,
                    error: 'Prompt timed out.'
                }
            });
        } catch (error) {
            console.log(error);
        }
        delete modalRequests[id];
        if (modalWindows[id]) {
            try { modalWindows[id].close(); } catch (error) { console.log(error); }
            delete modalWindows[id];
        }
        delete modalTimeouts[id];
        broadcastActivePopups();
    }, MODAL_TIMEOUT_MS);

    let targetURL = `file://${__dirname}/modal.html?id=${encodeURIComponent(id)}`;
    let modalData = { id, type, request };

    if (type === Actions.REQUEST_LINK) {
        let existingLinks = arg.existingLinks;
        if (existingLinks) {
            modalRequests[id]['existingLinks'] = existingLinks;
            modalData['existingLinks'] = existingLinks;
        }
    }

    if ([Actions.INJECTED_CALL, Actions.REQUEST_SIGNATURE].includes(type)) {
      let visualizedAccount = arg.visualizedAccount;
      let visualizedParams = arg.visualizedParams;
      if (!visualizedAccount || !visualizedParams) {
        throw 'Missing required visualized fields'
      }
      modalRequests[id]['visualizedAccount'] = visualizedAccount;
      modalRequests[id]['visualizedParams'] = visualizedParams;
      modalData['visualizedAccount'] = visualizedAccount;
      modalData['visualizedParams'] = visualizedParams;
    }

    if ([Actions.VOTE_FOR].includes(type)) {
      let payload = arg.payload;
      if (!payload) {
        throw 'Missing required payload field'
      }
      modalRequests[id]['payload'] = payload;
      modalData['payload'] = payload;
    }

    if ([
      Actions.REQUEST_LINK,
      Actions.REQUEST_RELINK,
      Actions.GET_ACCOUNT,
      Actions.SIGN_MESSAGE,
      Actions.SIGN_NFT
    ].includes(type)) {
      let accounts = arg.accounts;
      if (!accounts) {
        throw 'Missing required accounts field'
      }
      modalRequests[id]['accounts'] = accounts;
      modalData['accounts'] = accounts;
    }

    if ([Actions.TRANSFER].includes(type)) {
      let chain = arg.chain;
      let toSend = arg.toSend;
      let accountName = arg.accountName;

      if (!chain || !accountName || !toSend) {
        throw 'Missing required fields'
      }

      modalRequests[id]['chain'] = chain;
      modalRequests[id]['toSend'] = toSend;
      modalRequests[id]['accountName'] = accountName;

      let target = arg.target;
      modalRequests[id]['target'] = target;

      modalData['chain'] = chain;
      modalData['accountName'] = accountName;
      modalData['target'] = target;
      modalData['toSend'] = toSend;
    }

    if ([Actions.INJECTED_CALL, Actions.TRANSFER].includes(type)) {
        if (arg.isBlockedAccount) {
            modalRequests[id]['warning'] = true;
            modalData['warning'] = "blockedAccount";
        } else if (arg.serverError) {
            modalRequests[id]['warning'] = true;
            modalData['warning'] = "serverError";
        }
    }

    ipcMain.on(`get:prompt:${id}`, (event) => {
        if (!validateSender(event.senderFrame)) return;
        // The modal window is ready to receive data
        event.reply(`respond:prompt:${id}`, modalData);
    });

    modalWindows[id] = new BrowserWindow({
        parent: mainWindow,
        title: 'Beet prompt',
        width: modalWidth,
        height: modalHeight,
        minWidth: modalWidth,
        minHeight: modalHeight,
        maxWidth: modalWidth,
        maximizable: true,
        maxHeight: modalHeight,
        useContentSize: true,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            preload: path.join(__dirname, 'preloadModal.js')
        },
        icon: __dirname + '/img/beet-taskbar.png'
    });

    applyWindowSecurityGuards(modalWindows[id]);
    modalWindows[id].loadURL(targetURL);

    modalWindows[id].once('ready-to-show', () => {
        console.log('ready to show modal')
        modalWindows[id].show();
    })

    modalWindows[id].on('closed', () => {
      ipcMain.removeAllListeners(`get:prompt:${id}`);
      if (modalTimeouts[id]) {
          clearTimeout(modalTimeouts[id]);
          delete modalTimeouts[id];
      }
      if (modalWindows[id]) {
          delete modalWindows[id];
      }

      if (modalRequests[id]) {
          modalRequests[id].event.sender.send(`popupRejected_${id}`, {
              id: id,
              result: {
                  isError: true,
                  method: type,
                  error: 'User closed modal without answering prompt.'
              }
          });
          delete modalRequests[id];
          modalData = {};
      }

      broadcastActivePopups();
    });
}

/*
 * Creating an optional receipt browser window popup
 */
const createReceipt = async (arg, modalEvent) => {
    let modalHeight = 600;
    let modalWidth = 800;
    if (!mainWindow) {
        logger.debug(`No window`);
        throw 'No main window';
    }

    let request = arg.request;
    let id = request.id;
    let result = arg.result;
    let receipt = arg.receipt;
    let notifyTXT = arg.notifyTXT;
    if (!request || !request.id || !result || !notifyTXT || !receipt) {
        logger.debug(`No request`);
        throw 'No request';
    }

    if (receiptWindows[id]) {
        throw 'Receipt window exists already!';
    }

    let targetURL = `file://${__dirname}/receipt.html?id=${encodeURIComponent(id)}`;
   
    ipcMain.on(`get:receipt:${id}`, (event) => {
        if (!validateSender(event.senderFrame)) return;
        // The modal window is ready to receive data
        event.reply(
            `respond:receipt:${id}`,
            { id, request, result, receipt, notifyTXT }
        );
    });

    receiptWindows[id] = new BrowserWindow({
        parent: mainWindow,
        title: 'Beet receipt',
        width: modalWidth,
        height: modalHeight,
        minWidth: modalWidth,
        minHeight: modalHeight,
        maxWidth: modalWidth,
        maximizable: true,
        maxHeight: modalHeight,
        useContentSize: true,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            preload: path.join(__dirname, 'preloadReceipt.js')
        },
        icon: __dirname + '/img/beet-taskbar.png'
    });

    applyWindowSecurityGuards(receiptWindows[id]);
    receiptWindows[id].loadURL(targetURL);

    receiptWindows[id].once('ready-to-show', () => {
        console.log('ready to show modal')
        receiptWindows[id].show();
    })

    receiptWindows[id].on('closed', () => {
      ipcMain.removeAllListeners(`get:receipt:${id}`);
      if (receiptWindows[id]) {
          delete receiptWindows[id];
      }
    });
}

/*
 * Create an error popup window.
 * arg: { id?, title, message, details, context, logs }
 */
const createError = async (arg) => {
    let modalHeight = 600;
    let modalWidth = 800;
    if (!mainWindow) {
        throw 'No main window';
    }

    const id = arg.id || uuidv4();
    if (errorWindows[id]) {
        return;
    }

    const targetURL = `file://${__dirname}/error.html?id=${encodeURIComponent(id)}`;

    ipcMain.on(`get:error:${id}`, (event) => {
        if (!validateSender(event.senderFrame)) return;
        event.reply(`respond:error:${id}`, {
            title: arg.title,
            message: arg.message,
            details: arg.details,
            context: arg.context,
            logs: arg.logs
        });
    });

    errorWindows[id] = new BrowserWindow({
        parent: mainWindow,
        title: 'Beet error',
        width: modalWidth,
        height: modalHeight,
        minWidth: modalWidth,
        minHeight: modalHeight,
        maxWidth: modalWidth,
        maximizable: true,
        maxHeight: modalHeight,
        useContentSize: true,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            preload: path.join(__dirname, 'preloadError.js')
        },
        icon: __dirname + '/img/beet-taskbar.png'
    });

    applyWindowSecurityGuards(errorWindows[id]);
    errorWindows[id].loadURL(targetURL);

    errorWindows[id].once('ready-to-show', () => {
        errorWindows[id].show();
    });

    errorWindows[id].on('closed', () => {
        ipcMain.removeAllListeners(`get:error:${id}`);
        if (errorWindows[id]) {
            delete errorWindows[id];
        }
    });
};

/*
 * Create (or focus) the documentation window.
 * arg: { page }
 */
const createDoc = async (arg = {}) => {
    if (!mainWindow) {
        throw 'No main window';
    }

    if (docWindow && !docWindow.isDestroyed()) {
        docWindow.focus();
        return;
    }

    const page = arg.page || 'index';
    const targetURL = `file://${__dirname}/doc.html?page=${encodeURIComponent(page)}`;

    docWindow = new BrowserWindow({
        parent: mainWindow,
        title: 'Beet documentation',
        width: 900,
        height: 700,
        minWidth: 800,
        minHeight: 600,
        useContentSize: true,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            preload: path.join(__dirname, 'preloadDoc.js')
        },
        icon: __dirname + '/img/beet-taskbar.png'
    });

    applyWindowSecurityGuards(docWindow);
    docWindow.loadURL(targetURL);

    docWindow.once('ready-to-show', () => {
        docWindow.show();
    });

    docWindow.on('closed', () => {
        docWindow = null;
    });
};

/*
 * User approved modal contents. Close window, resolve promise, delete references.
 */
ipcMain.on('clickedAllow', (event, arg) => {
  if (!validateSender(event.senderFrame)) return;
  console.log('ipcmain clickedAllow');
  let id = arg.request.id;

  if (modalTimeouts[id]) {
      clearTimeout(modalTimeouts[id]);
      delete modalTimeouts[id];
  }

  if (modalWindows[id]) {
    modalWindows[id].close();
    delete modalWindows[id];
  }

  if (modalRequests[id]) {
    modalRequests[id].event.sender.send(`popupApproved_${id}`, arg);
    delete modalRequests[id];
  }
  broadcastActivePopups();
});

/*
 * User rejected modal contents. Close window, reject promise, delete references.
 */
ipcMain.on('clickedDeny', (event, arg) => {
  if (!validateSender(event.senderFrame)) return;
  console.log('ipcmain clickedDeny');
  let id = arg.request.id;

  if (modalTimeouts[id]) {
      clearTimeout(modalTimeouts[id]);
      delete modalTimeouts[id];
  }

  if (modalWindows[id]) {
    modalWindows[id].close();
    delete modalWindows[id];
  }

  if (modalRequests[id]) {
    modalRequests[id].event.sender.send(`popupRejected_${id}`, arg);
    delete modalRequests[id];
  }
  broadcastActivePopups();
});

/*
 * A modal error occurred. Close window, resolve promise, delete references.
 */
ipcMain.on('modalError', (event, arg) => {
  if (!validateSender(event.senderFrame)) return;
  if (modalWindows[arg.id]) {
    modalWindows[arg.id].close();
    delete modalWindows[arg.id];
  }
  if (modalRequests[arg.id]) {
    modalRequests[arg.id].event.sender.send(`popupRejected_${arg.id}`, arg);
    delete modalRequests[arg.id];
  }
});

/*
 * Creating the primary window, only runs once.
 */
const createWindow = async () => {
  let width = 480;
  let height = 695;
  mainWindow = new BrowserWindow({
      width: width,
      height: height,
      minWidth: width,
      minHeight: height,
      maxWidth: width,
      maximizable: false,
      maxHeight: height,
      useContentSize: true,
      autoHideMenuBar: true,
      webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          preload: path.join(__dirname, 'preload.js')
      },
      icon: __dirname + '/img/beet-taskbar.png'
  });

  applyWindowSecurityGuards(mainWindow);
  initApplicationMenu(mainWindow);
  mainWindow.loadURL(
    url.format({
      pathname: path.join(__dirname, "index.html"),
      protocol: "file:",
      slashes: true
    })
  );

  tray = new Tray(__dirname + '/img/beet-tray.png');
  const contextMenu = Menu.buildFromTemplate([
      {
          label: 'Show App',
          click: function () {
              mainWindow.show();
          }
      },
      {
          label: 'Quit',
          click: function () {
              app.isQuiting = true;
              tray = null;
              app.quit();
          }
      }
  ]);
  tray.setToolTip('Beet');

  tray.on('right-click', (event, bounds) => {
      tray.popUpContextMenu(contextMenu);
  });

  /*
   * Create modal popup & wait for user response
   */
  ipcMain.on('createPopup', async (event, arg) => {
      if (!validateSender(event.senderFrame)) return;
      try {
        await createModal(arg, event);
      } catch (error) {
        console.log(error);
      }
  })

    /*
   * Create receipt popup & wait for user response
   */
    ipcMain.on('createReceipt', async (event, arg) => {
        if (!validateSender(event.senderFrame)) return;
        try {
          await createReceipt(arg, event);
        } catch (error) {
          console.log(error);
        }
    })

    ipcMain.on('sendError', async (event, arg) => {
        if (!validateSender(event.senderFrame)) return;
        try {
            await createError(arg);
        } catch (error) {
            console.log(error);
        }
    });

    ipcMain.on('createDoc', async (event, arg) => {
        if (!validateSender(event.senderFrame)) return;
        try {
            await createDoc(arg);
        } catch (error) {
            console.log(error);
        }
    });

    ipcMain.handle('readDoc', async (event, arg) => {
        if (!validateSender(event.senderFrame)) throw new Error('Unauthorized');
        const { locale, path: docPath } = arg || {};
        return await readDocFile(__dirname, locale, docPath);
    });

    ipcMain.handle('readManifest', async (event) => {
        if (!validateSender(event.senderFrame)) throw new Error('Unauthorized');
        return await readManifest(__dirname);
    });

  ipcMain.on('openURL', (event, arg) => {
      if (!validateSender(event.senderFrame)) return;
      const SAFE_DOMAINS = [
          'blocksights.info',
          'blockchain.com',
          'www.blockchain.com',
          'blockexplorer.com',
          'testnet.blockexplorer.com',
          'github.com',
          'bitshares.org'
      ];
      try {
          const parsedUrl = new URL(arg);
          if (SAFE_DOMAINS.includes(parsedUrl.hostname)) {
              shell.openExternal(arg);
          } else {
              console.error(`Rejected opening URL with unsafe domain: ${parsedUrl.hostname}`);
          }
      } catch (error) {
          console.error(`Failed to open URL: ${error.message}`);
      }
  });

  const showNotification = (arg) => {
      logger.debug('notify');
      const NOTIFICATION_TITLE = 'Beet wallet notification';
      const NOTIFICATION_BODY = arg == 'request' ? 'Beet has received a new request.' : arg;

      if (os.platform === 'win32') {
          app.setAppUserModelId(app.name);
      }

      new Notification({
          title: NOTIFICATION_TITLE,
          subtitle: 'subtitle',
          body: NOTIFICATION_BODY,
          icon: __dirname + '/img/beet-tray.png',
      }).show();
  };

  ipcMain.on('notify', (event, arg) => {
      if (!validateSender(event.senderFrame)) return;
      showNotification(arg);
  });

  // ---------------------------------------------------------------------
  // Session seed handling.
  // The seed is the SHA-512 password hash. It is kept only in memory and is
  // encrypted with Electron's safeStorage when an OS keyring is available.
  // The wallet storage format itself is unchanged.
  // ---------------------------------------------------------------------
  let _encryptedSeed = null; // { fallback:false, buffer } | { fallback:true, seed:Buffer }
  let _logoutTimeoutMs = 5 * 60 * 1000;

  function _setSeed(value) {
      if (!value) {
          _encryptedSeed = null;
          return;
      }
      if (safeStorage.isEncryptionAvailable()) {
          try {
              _encryptedSeed = { fallback: false, buffer: safeStorage.encryptString(value) };
              return;
          } catch (error) {
              console.log(error);
          }
      }
      _encryptedSeed = { fallback: true, seed: Buffer.from(value, 'utf8') };
  }

  function _getSeed() {
      if (!_encryptedSeed) return null;
      if (_encryptedSeed.fallback) return _encryptedSeed.seed.toString('utf8');
      try {
          return safeStorage.decryptString(_encryptedSeed.buffer);
      } catch (error) {
          console.log(error);
          return null;
      }
  }

  function _clearSeed() {
      if (_encryptedSeed && _encryptedSeed.seed) {
          _encryptedSeed.seed.fill(0);
      }
      _encryptedSeed = null;

      // Close any open prompt/error windows so a locked wallet cannot
      // leave an approval dialog behind.
      Object.keys(modalWindows).forEach((id) => {
          try { modalWindows[id].close(); } catch (error) { console.log(error); }
          delete modalWindows[id];
      });
      Object.keys(errorWindows).forEach((id) => {
          try { errorWindows[id].close(); } catch (error) { console.log(error); }
          delete errorWindows[id];
      });
  }

  function _resetTimeout() {
      if (timeout) clearTimeout(timeout);
      if (_encryptedSeed && _logoutTimeoutMs > 0) {
          timeout = setTimeout(timeoutHandler, _logoutTimeoutMs);
      }
  }

  function timeoutHandler() {
      _clearSeed();
      try {
          mainWindow.webContents.send('timeout', 'logout');
      } catch (error) {
          console.log(error);
      }
      clearTimeout(timeout);
  }

  function forceLogout() {
      if (!_encryptedSeed) return;
      _clearSeed();
      if (timeout) clearTimeout(timeout);
      try {
          if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('forceLogout');
          }
      } catch (error) {
          console.log(error);
      }
  }

  ipcMain.on('seeding', (event, arg) => {
      if (!validateMainSender(event.senderFrame)) return;
      if (arg === '' || arg === null || arg === undefined) {
          _clearSeed();
          if (timeout) clearTimeout(timeout);
          return;
      }
      _setSeed(arg);
      _resetTimeout();
  });

  ipcMain.on('clearSeed', (event) => {
      if (!validateMainSender(event.senderFrame)) return;
      _clearSeed();
      if (timeout) clearTimeout(timeout);
  });

  ipcMain.on('resetTimer', (event) => {
      if (!validateSender(event.senderFrame)) return;
      _resetTimeout();
  });

  ipcMain.on('setLogoutTimeout', (event, arg) => {
      if (!validateMainSender(event.senderFrame)) return;
      const minutes = Number(arg);
      if (Number.isFinite(minutes) && minutes >= 0) {
          _logoutTimeoutMs = minutes * 60 * 1000;
          _resetTimeout();
      }
  });

  // ---------------------------------------------------------------------
  // Main-process blockchain access.
  // The wallet storage format is unchanged. Renderer components call
  // `blockchainRequest` instead of touching chain libraries directly.
  // ---------------------------------------------------------------------
  const _mainBlockchains = {};

  const getMainBlockchain = async (chain, node = null) => {
      if (!blockchains[chain]) {
          throw new Error(`Unsupported chain: ${chain}`);
      }

      let instance = _mainBlockchains[chain];
      if (instance && node && instance._node !== node) {
          try { await instance.disconnect?.(); } catch (error) { console.log(error); }
          instance = null;
      }

      if (!instance) {
          if (['BTS', 'BTS_TEST'].includes(chain)) {
              instance = new BitShares(blockchains[chain], node);
          } else if (['BTC', 'BTC_TEST'].includes(chain)) {
              instance = new Bitcoin(blockchains[chain], node);
          } else {
              throw new Error(`Unsupported chain: ${chain}`);
          }
          _mainBlockchains[chain] = instance;
      }

      return instance;
  };

  const BTS_CHAINS = ['BTS', 'BTS_TEST'];

  const disconnectMainBlockchains = async () => {
      for (const chain of Object.keys(_mainBlockchains)) {
          try { await _mainBlockchains[chain].disconnect?.(); } catch (error) { console.log(error); }
          delete _mainBlockchains[chain];
      }
  };

  const decryptKeyWithSeed = (encryptedKey) => {
      const seed = _getSeed();
      if (!seed || !encryptedKey) return null;
      try {
          return aes.decrypt(encryptedKey, seed).toString(ENC);
      } catch (error) {
          console.log(error);
          return null;
      }
  };

  /*
   * Generic blockchain request dispatcher used by the renderer.
   * arg: { methods: [..], chain, node?, ...method arguments }
   */
  ipcMain.handle('blockchainRequest', async (event, arg) => {
      if (!validateSender(event.senderFrame)) throw new Error('Unauthorized');

      const { methods, chain, node } = arg || {};
      if (!Array.isArray(methods)) throw new Error('Missing methods');

      const blockchain = await getMainBlockchain(chain, node || null);
      const responses = {};
      const blockchainActions = [
          Actions.INJECTED_CALL,
          Actions.TRANSFER,
          Actions.VOTE_FOR
      ];

      for (const method of methods) {
          switch (method) {
              case 'getExplorer':
                  responses[method] = blockchain.getExplorer(arg.account, chain);
                  break;
              case 'getAccessType':
                  responses[method] = blockchain.getAccessType();
                  break;
              case 'getBalances':
                  responses[method] = await blockchain.getBalances(arg.accountname);
                  break;
              case 'getImportOptions':
                  responses[method] = blockchain.getImportOptions();
                  break;
              case 'getSignUpInput':
                  responses[method] = blockchain.getSignUpInput();
                  break;
              case 'getOperationTypes':
                  responses[method] = blockchain.getOperationTypes();
                  break;
              case 'supportsLocal':
                  responses[method] = blockchain.supportsLocal();
                  break;
              case 'supportsTOTP':
                  responses[method] = blockchain.supportsTOTP();
                  break;
              case 'supportsQR':
                  responses[method] = blockchain.supportsQR();
                  break;
              case 'supportsWeb':
                  responses[method] = blockchain.supportsWeb ? blockchain.supportsWeb() : false;
                  break;
              case 'broadcast':
                  responses[method] = await blockchain.broadcast(arg.operation);
                  break;
              case 'legacyMemo':
                  responses[method] = blockchain._createMemoObject(
                      arg.from, arg.to, arg.memo, arg.optionalNonce, arg.encryptMemo
                  );
                  break;
              case 'format':
                  responses[method] = await blockchain.format(arg.amount);
                  break;
              case 'getAccount':
                  responses[method] = await blockchain.getAccount(arg.accountName);
                  break;
              case 'getBlockedAccounts':
                  responses[method] = await blockchain.getBlockedAccounts();
                  break;
              case 'mapOperationData':
                  responses[method] = await blockchain.mapOperationData(arg.payload);
                  break;
              case 'getOperation':
                  responses[method] = await blockchain.getOperation(arg.payload, arg.account);
                  break;
              case 'visualize':
                  responses[method] = await blockchain.visualize(arg.thing, arg.allowedOperations);
                  break;
              case 'signNFT': {
                  const wif = decryptKeyWithSeed(arg.encryptedKey);
                  if (!wif) throw new Error('Key decryption failed');
                  responses[method] = await blockchain.signNFT(wif, arg.target);
                  break;
              }
              case 'transfer': {
                  const activeKey = decryptKeyWithSeed(arg.encryptedActiveKey);
                  if (!activeKey) throw new Error('Key decryption failed');
                  let memoInput;
                  if (arg.memo) {
                      const memoKey = arg.encryptedMemoKey ? decryptKeyWithSeed(arg.encryptedMemoKey) : null;
                      memoInput = { key: memoKey, memo: arg.memo };
                  }
                  responses[method] = await blockchain.transfer(
                      activeKey,
                      arg.from,
                      arg.to,
                      arg.amount,
                      memoInput,
                      arg.optionalNonce ?? undefined,
                      arg.encryptMemo ?? undefined
                  );
                  break;
              }
              case 'totpCode': {
                  const msg = uuidv4();
                  responses[method] = sha512(msg + arg.timestamp).toString().substring(0, 15);
                  break;
              }
              case 'signMessage': {
                  const wif = decryptKeyWithSeed(arg.encryptedKey);
                  if (!wif) throw new Error('Key decryption failed');
                  responses[method] = await blockchain.signMessage(wif, arg.accountName, arg.messageText);
                  break;
              }
              case 'verifyMessage':
                  responses[method] = await blockchain.verifyMessage(arg.signedMessage);
                  break;
              case 'verifyString':
                  responses[method] = blockchain._verifyString(arg.signature, arg.publicKey, arg.string);
                  break;
              case 'getOperations': {
                  const tr = await blockchain._parseTransactionBuilder(arg.params);
                  responses[method] = tr ? tr.operations : [];
                  break;
              }
              case 'handleQR': {
                  const tr = await blockchain.handleQR(arg.contents);
                  responses[method] = tr
                      ? { operations: tr.operations, transaction: tr.toObject() }
                      : null;
                  break;
              }
              case 'totpDeeplink': {
                  const apiobj = await parseDeeplink(
                      arg.requestContent, 'totp', chain, blockchain,
                      blockchainActions, arg.allowedOperations, arg.currentCode
                  );
                  if (apiobj) {
                      responses[method] = await dispatchApi(
                          apiobj, arg.allowedOperations || []
                      );
                  }
                  break;
              }
              case 'getRawLink': {
                  const apiobj = await parseDeeplink(
                      arg.requestBody, 'raw', chain, blockchain,
                      blockchainActions, arg.allowedOperations, null
                  );
                  if (apiobj) {
                      responses[method] = await dispatchApi(
                          apiobj, arg.allowedOperations || []
                      );
                  }
                  break;
              }
              case 'localFileUpload': {
                  const apiobj = await parseDeeplink(
                      arg.fileData, 'local', chain, blockchain,
                      blockchainActions, arg.allowedOperations, null
                  );
                  if (apiobj) {
                      responses[method] = await dispatchApi(
                          apiobj, arg.allowedOperations || []
                      );
                  }
                  break;
              }
              case 'processQR': {
                  let parsedData;
                  try {
                      parsedData = JSON.parse(arg.qrData);
                  } catch (error) {
                      console.log({ error, location: 'processQR.parse' });
                      break;
                  }

                  if (!BTS_CHAINS.includes(chain)) {
                      break;
                  }

                  let qrTX;
                  try {
                      qrTX = await blockchain.handleQR(JSON.stringify(parsedData));
                  } catch (error) {
                      console.log({ error, location: 'processQR.handleQR' });
                      break;
                  }
                  if (!qrTX) break;

                  let authorizedUse = false;
                  for (let i = 0; i < qrTX.operations.length; i++) {
                      if (
                          arg.allowedOperations &&
                          arg.allowedOperations.includes(qrTX.operations[i][0])
                      ) {
                          authorizedUse = true;
                          break;
                      }
                  }
                  if (!authorizedUse) {
                      console.log(`Unauthorized QR use of ${chain} blockchain operation`);
                      break;
                  }

                  responses[method] = await dispatchApi({
                      type: Actions.INJECTED_CALL,
                      id: uuidv4(),
                      payload: {
                          origin: 'localhost',
                          appName: 'qr',
                          browser: arg.qrChoice,
                          params: qrTX.toObject(),
                          chain: chain
                      }
                  }, arg.allowedOperations || []);
                  break;
              }
              case 'verifyAccount':
                  try {
                      responses[method] = await blockchain.verifyAccount(arg.accountname, arg.authorities || {});
                  } catch (error) {
                      responses['verifyAccountError'] = error;
                  }
                  break;
              case 'verifyCloudAccount': {
                  const { accountname, pass, legacy } = arg;
                  const active_seed = accountname + 'active' + pass;
                  const owner_seed = accountname + 'owner' + pass;
                  const memo_seed = accountname + 'memo' + pass;
                  const authorities = legacy
                      ? {
                          active: PrivateKey.fromSeed(active_seed).toWif(),
                          memo: PrivateKey.fromSeed(active_seed).toWif(),
                          owner: PrivateKey.fromSeed(owner_seed).toWif()
                      }
                      : {
                          active: PrivateKey.fromSeed(active_seed).toWif(),
                          memo: PrivateKey.fromSeed(memo_seed).toWif(),
                          owner: PrivateKey.fromSeed(owner_seed).toWif()
                      };
                  try {
                      const account = await blockchain.verifyAccount(accountname, authorities);
                      responses[method] = { account, authorities };
                  } catch (error) {
                      responses['verifyCloudAccountError'] = error;
                  }
                  break;
              }
              case 'decryptBackup': {
                  const handler = new BTSWalletHandler(arg.fileData);
                  const unlocked = await handler.unlock(arg.pass);
                  if (!unlocked) throw new Error('Wallet could not be unlocked');
                  responses[method] = await handler.lookupAccounts(blockchain);
                  break;
              }
              default:
                  console.log(`Unsupported blockchain method: ${method}`);
                  break;
          }
      }

      return responses;
  });

  ipcMain.handle('decryptAndSign', async (event, arg) => {
      if (!validateMainSender(event.senderFrame)) throw new Error('Unauthorized');
      return decryptAndSign(arg || {});
  });

  ipcMain.handle('derivePubkeys', async (event, arg) => {
      if (!validateMainSender(event.senderFrame)) throw new Error('Unauthorized');
      return derivePubkeys(arg || {});
  });

  ipcMain.handle('calculateFee', async (event, arg) => {
      if (!validateMainSender(event.senderFrame)) throw new Error('Unauthorized');
      return calculateFee(arg || {});
  });

  ipcMain.handle('getRequiredSignatures', async (event, arg) => {
      if (!validateMainSender(event.senderFrame)) throw new Error('Unauthorized');
      return getRequiredSignatures(arg || {});
  });

  ipcMain.handle('decryptAndCreateMemo', async (event, arg) => {
      if (!validateMainSender(event.senderFrame)) throw new Error('Unauthorized');
      return decryptAndCreateMemo(arg || {});
  });

  setMainRuntime({
      getMainWindow: () => mainWindow,
      getSeed: _getSeed,
      isUnlocked: () => !!_encryptedSeed,
      getBlockchain: getMainBlockchain,
      resetTimeout: _resetTimeout,
      notify: showNotification,
      createModal,
      createReceipt
  });

  // ---------------------------------------------------------------------
  // Local web server (socket.io) lifecycle.
  // The server and all wallet/chain authorization run in the main process;
  // only narrow store/UI queries are delegated to the renderer.
  // ---------------------------------------------------------------------
  ipcMain.handle('launchServer', async (event, arg) => {
      if (!validateMainSender(event.senderFrame)) throw new Error('Unauthorized');
      const { key, cert } = arg || {};
      try {
          return await BeetServer.initialize(
              60554,
              60555,
              key,
              cert,
              mainWindow.webContents,
              () => !!_encryptedSeed
          );
      } catch (error) {
          console.log(error);
          return { http: false, https: false };
      }
  });

  ipcMain.on('closeServer', async (event) => {
      if (!validateMainSender(event.senderFrame)) return;
      try {
          console.log(await BeetServer.close());
      } catch (error) {
          console.log(error);
      }
  });

  ipcMain.handle('getSafeStorageBackend', async (event) => {
      if (!validateMainSender(event.senderFrame)) throw new Error('Unauthorized');
      let backend = process.platform;
      if (process.platform === 'linux') {
          try {
              backend = safeStorage.getSelectedStorageBackend();
          } catch (error) {
              backend = `error: ${error.message}`;
          }
      }
      return { available: safeStorage.isEncryptionAvailable(), backend };
  });

  ipcMain.handle('fetchSSL', async (event) => {
      if (!validateMainSender(event.senderFrame)) throw new Error('Unauthorized');
      let key;
      let cert;
      try {
          key = await fetch('https://raw.githubusercontent.com/beetapp/beet-certs/master/beet.key').then(res => res.text());
      } catch (error) {
          console.log(error);
      }
      try {
          cert = await fetch('https://raw.githubusercontent.com/beetapp/beet-certs/master/beet.cert').then(res => res.text());
      } catch (error) {
          console.log(error);
      }
      return { key, cert };
  });

  ipcMain.on('downloadBackup', async (event, arg) => {
      if (!validateMainSender(event.senderFrame)) return;
    let walletName = arg.walletName;
    let accounts = JSON.parse(arg.accounts);
    let toLocalPath = path.resolve(
      app.getPath("desktop"),
      `BeetBackup-${walletName}-${new Date().toISOString().slice(0,10)}.beet`
    );
    dialog.showSaveDialog({ defaultPath: toLocalPath })
          .then(async (result) => {
            if (result.canceled) {
              console.log("Cancelled saving backup.")
              return;
            }

            let response = await getSignature('backup');
            if (!response) {
              console.log("Error: No signature");
              return;
            }

            let isValid;
            try {
              isValid = await secp.verify(
                response.signedMessage,
                response.msgHash,
                response.pubk
              );
            } catch (error) {
              console.log(error);
              return;
            }

            if (!isValid) {
              console.log("Failed to backup wallet (validation)");
              return;
            }

            const sessionSeed = _getSeed();
            if (!sessionSeed) {
              console.log('Failed to backup wallet: wallet locked');
              return;
            }

            let encrypted;
            try {
              encrypted = await aes.encrypt(
                JSON.stringify({wallet: walletName, accounts: accounts}),
                sessionSeed
              ).toString();
            } catch (error) {
              console.log(`encrypt: ${error}`);
              return;
            }

            if (!encrypted) {
              console.log("Failed to backup wallet (encryption)");
              return;
            }

            if (encrypted) {
              fs.writeFileSync(result.filePath, encrypted);
            }

          }).catch((error) => {
            console.log(error)
          });

  });

  ipcMain.on('log', (event, arg) => {
      if (!validateSender(event.senderFrame)) return;
      logger[arg.level](arg.data);
  });

  tray.on('click', () => {
      mainWindow.setAlwaysOnTop(true);
      mainWindow.show();
      mainWindow.focus();
      mainWindow.setAlwaysOnTop(false);
  });

  tray.on('balloon-click', () => {
      mainWindow.setAlwaysOnTop(true);
      mainWindow.show();
      mainWindow.focus();
      mainWindow.setAlwaysOnTop(false);
  });
};

app.disableHardwareAcceleration();

app.on('before-quit', () => {
    try {
        BeetServer.close();
    } catch (error) {
        console.log(error);
    }
});

let currentOS = os.platform();
if (currentOS == 'win32') {
    // windows specific steps
    const gotTheLock = app.requestSingleInstanceLock()

    if (!gotTheLock) {
        app.quit()
    } else {
        // Handle the protocol. In this case, we choose to show an Error Box.
        app.on('second-instance', (event, args) => {
            // Someone tried to run a second instance, we should focus our window.
            if (mainWindow) {
                if (mainWindow.isMinimized()) {
                    mainWindow.restore()
                }
                mainWindow.focus()
                
                if (process.platform == 'win32' && args.length > 2) {
                    let urlType = args[3].includes('raw') ? 'rawdeeplink' : 'deeplink';

                    let deeplinkingUrl = args[3].replace(
                        urlType === 'deeplink' ? 'beet://api/' : 'rawbeet://api/',
                        ''
                    );

                    let qs;
                    try {
                        qs = queryString.parse(deeplinkingUrl);
                    } catch (error) {
                        console.log(error);
                        return;
                    }

                    if (qs) {
                        mainWindow.webContents.send(urlType, qs);
                    }
                }

            }
        })
    
        let defaultPath;
        try {
            defaultPath = path.resolve(argv[1]);
        } catch (error) {
            console.log(error)
        }
        
        app.setAsDefaultProtocolClient('beet', process.execPath, [defaultPath])
        app.setAsDefaultProtocolClient('rawbeet', process.execPath, [defaultPath])

        app.whenReady().then(() => {
            createWindow();
        });       
    }
} else {
    app.setAsDefaultProtocolClient('beet')
    app.setAsDefaultProtocolClient('rawbeet')
    
    // mac or linux
    app.whenReady().then(() => {
        createWindow()
    })
    
    // Handle the protocol. In this case, we choose to show an Error Box.
    app.on('open-url', (event, urlString) => {
        let urlType = urlString.contains('raw') ? 'rawdeeplink' : 'deeplink';

        let deeplinkingUrl = urlString.replace(
            urlType === 'deeplink' ? 'beet://api/' : 'rawbeet://api/',
            ''
        );

        let qs;
        try {
            qs = queryString.parse(deeplinkingUrl);
        } catch (error) {
            console.log(error);
            return;
        }

        if (qs) {
            mainWindow.webContents.send(urlType, qs);
        }
    })

    // This method will be called when Electron has finished
    // initialization and is ready to create browser windows.
    // Some APIs can only be used after this event occurs.
    // Quit when all windows are closed.
    app.on('window-all-closed', () => {
        // On OS X it is common for applications and their menu bar
        // to stay active until the user quits explicitly with Cmd + Q
        if (process.platform !== 'darwin') {
            app.quit();
        }
    });
    
    app.on('activate', () => {
        // On OS X it's common to re-create a window in the app when the
        // dock icon is clicked and there are no other windows open.
        if (mainWindow === null) {
            createWindow();
        }
    });
}

