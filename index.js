// Polyfills must load BEFORE any module that imports ExcelJS on Hermes.
import { Buffer } from 'buffer';
import processPolyfill from 'process';

if (typeof global.Buffer === 'undefined') {
  global.Buffer = Buffer;
}

if (typeof global.process === 'undefined') {
  global.process = processPolyfill;
}
global.process.env = global.process.env || {};

import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);
