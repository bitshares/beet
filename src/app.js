import { createApp } from 'vue';
import VueRouter from 'vue-router';
import mitt from 'mitt';

import BalmUI from 'balm-ui'; // Official Google Material Components
import BalmUIPlus from 'balm-ui/dist/balm-ui-plus'; // BalmJS Team Material Components
import 'balm-ui-css';

import router from './router/index.js';
import { pinia } from './stores/index.js';
import { useSettingsStore } from './stores/settingsStore.js';
import { useWhitelistStore } from './stores/whitelistStore.js';
import RendererLogger from './lib/RendererLogger';
import {i18n} from './lib/i18n.js';
import { registerWebBridge } from './lib/webHandlers.js';

import 'typeface-roboto';
import 'typeface-rajdhani';

import './scss/beet.scss';
import './styles/globals.css';

const logger = new RendererLogger;

window.onerror = function (msg, url, lineNo, columnNo, error) {
  logger.error(error);
  console.log(error);
  return false;
};

window.addEventListener('unhandledrejection', (event) => {
  console.log('Unhandled Rejection at: Promise', event.promise, 'reason:', event.reason);
  try {
    window.electron?.sendError?.({
      title: 'Unhandled error',
      message: String(event.reason?.message || event.reason),
      details: event.reason?.stack || '',
      context: 'unhandledrejection',
      logs: []
    });
  } catch (error) {
    console.log(error);
  }
});

useSettingsStore(pinia).loadSettings();
useWhitelistStore(pinia).loadWhitelist();

const emitter = mitt();
const app = createApp({});
app.provide('emitter', emitter);

app.config.errorHandler = function (err, vm, info) {
  logger.error(err, vm, info);
  console.log(err);
};

app.use(i18n);

window.t = (key, params) => {
    return i18n.global.t(key, params)
}

app.use(VueRouter);
app.use(BalmUI, {
    $theme: {
        primary: '#C7088E',
        secondary: '#960069'
    }
});
app.use(BalmUIPlus);

app.use(router);
app.use(pinia);
app.mount('#app');

// Reset the wallet's inactivity timer on real user activity (throttled).
let _lastActivityReset = 0;
const _resetInactivityTimer = () => {
  const now = Date.now();
  if (now - _lastActivityReset < 30000) return;
  _lastActivityReset = now;
  try {
    window.electron?.resetTimer?.();
  } catch (error) {
    console.log(error);
  }
};
['click', 'keydown', 'mousemove'].forEach((evt) => {
  window.addEventListener(evt, _resetInactivityTimer, { passive: true });
});

registerWebBridge();

emitter.on('i18n', (data) => {
  i18n.global.locale.value = data
});
