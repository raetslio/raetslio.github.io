/* Erkennt QR-Codes abseits der Seite (siehe qr-decode.js) */
'use strict';
importScripts('vendor/jsQR.js');
onmessage = function (e) {
  var d = e.data, text = '';
  try { var q = self.jsQR(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' }); text = q && q.data || ''; } catch (x) {}
  postMessage({ text: text });
};
postMessage({ ready: true });
