'use strict';

// Modalità collaudo: le limitazioni Free/Plus sono sospese temporaneamente.
const SIGNALS_LIFETIME_PRODUCT = Object.freeze({
  code: 'SIGNALS_LIFETIME',
  priceCents: 200,
  currency: 'EUR',
  priceLabel: 'Non in vendita durante il collaudo',
  title: 'RiverSpaceSignals · modalità collaudo'
});

const FREE_MESSAGE_TYPES = new Set(['text', 'image', 'video']);
const PREMIUM_FEATURES = new Set();

function isFreeSignalsMessage() {
  return true;
}

function isSignalsPremiumFeature() {
  return false;
}

function canUseSignalsFeature() {
  return true;
}

module.exports = {
  SIGNALS_LIFETIME_PRODUCT,
  FREE_MESSAGE_TYPES,
  PREMIUM_FEATURES,
  isFreeSignalsMessage,
  isSignalsPremiumFeature,
  canUseSignalsFeature
};
