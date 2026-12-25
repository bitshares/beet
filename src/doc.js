import { createApp } from 'vue';

import 'typeface-roboto';
import 'typeface-rajdhani';

import './css/style.css';
import './scss/beet.scss';
import './styles/globals.css';

import {i18n} from './lib/i18n.js';
import Documentation from './components/documentation.vue';

window.onerror = function (msg, url, lineNo, columnNo, error) {
  console.log(error);
  return false;
};

const app = createApp({});
app.config.errorHandler = function (err, vm, info) {
  console.log('error:' + err);
};

app.component('Documentation', Documentation);
app.use(i18n);

app.mount('#doc');
