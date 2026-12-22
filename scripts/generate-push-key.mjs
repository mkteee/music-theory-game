#!/usr/bin/env node
// Creates the key pair that signs the reminder pushes (VAPID). The private key goes to a
// git-ignored file and from there into the GitHub secret VAPID_PRIVATE_KEY; the public key is
// part of the app. Running this again invalidates existing subscriptions.
import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { publicKeyOf } from './send-reminder.mjs';

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const secret = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
// "wx": never overwrite an existing key by accident.
writeFileSync('.secrets/vapid-private-key.txt', secret, { mode: 0o600, flag: 'wx' });
writeFileSync(
  'src/reminder/vapidPublicKey.ts',
  `// Public half of the push signing key, safe to publish. Created by scripts/generate-push-key.mjs.\nexport const VAPID_PUBLIC_KEY =\n  '${publicKeyOf(privateKey)}';\n`,
);
console.log('Private key: .secrets/vapid-private-key.txt (not printed). Public key: src/reminder/vapidPublicKey.ts');
