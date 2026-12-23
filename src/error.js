import { createApp } from 'vue';
import mitt from 'mitt';

import 'typeface-roboto';
import 'typeface-rajdhani';

import './css/style.css';
import './scss/beet.scss';
import './styles/globals.css';

import {i18n} from './lib/i18n.js';
import ErrorPopup from './components/errorpopup.vue';

window.onerror = function (msg, url, lineNo, columnNo, error) {
  console.log(error);
  return false;
};

const emitter = mitt();
const app = createApp({});
app.provide('emitter', emitter);

app.config.errorHandler = function (err, vm, info) {
  console.log('error:' + err);
};

app.component('ErrorPopup', ErrorPopup);
app.use(i18n);

app.mount('#error');
