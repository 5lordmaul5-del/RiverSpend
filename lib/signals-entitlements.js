'use strict';

const SIGNALS_LIFETIME_PRODUCT = Object.freeze({
  code: 'SIGNALS_LIFETIME',
  priceCents: 200,
  currency: 'EUR',
  priceLabel: 'Non in vendita durante il collaudo',
  title: 'RiverSpaceSignals · modalità collaudo'
});

const FREE_MESSAGE_TYPES = new Set(['text', 'image', 'video']);

const PREMIUM_FEATURES = new Set([
  'group_chats', 'anonymous_chats', 'morse_tools', 'gifts',
  'money_transfers', 'games', 'statuses', 'voice_messages',
  'documents', 'stickers', 'location_sharing', 'money_requests',
  'enigma', 'river_ai', 'field_tools', 'area51'
]);

function isFreeSignalsMessage({ conversationType = 'direct', messageType = 'text', metadata = {} } = {}) {
  if (conversationType !== 'direct' || !FREE_MESSAGE_TYPES.has(messageType)) return false;
  if (metadata?.enigma === true || metadata?.enigma === 'true') return false;
  if (metadata?.kind === 'money_intent') return false;
  return true;
}

function isSignalsPremiumFeature(feature) {
  return PREMIUM_FEATURES.has(String(feature || ''));
}

// Durante il collaudo tutte le funzioni Premium sono abilitate per gli account ammessi.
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
