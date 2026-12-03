import webpush from 'web-push';

const keys = webpush.generateVAPIDKeys();
console.log('Add these values to the server environment only. Never commit the private key.');
console.log('SIGNALS_VAPID_PUBLIC_KEY=' + keys.publicKey);
console.log('SIGNALS_VAPID_PRIVATE_KEY=' + keys.privateKey);
console.log('SIGNALS_VAPID_SUBJECT=mailto:YOUR-CONTACT@example.com');
