#!/usr/bin/env node
/**
 * Sets up the SplitFree cloud on the user's Supabase account, using the
 * Management API with SUPABASE_ACCESS_TOKEN (a GitHub secret, never printed):
 *   - finds the project named "SplitFree" (creates it if there is none; other
 *     projects on the account, e.g. SafetyStop, are never touched),
 *   - waits until it runs, applies scripts/supabase/schema.sql,
 *   - turns on e-mail sign-in with a link that opens the app (splitfree://auth),
 *   - sets SplitFree e-mail subjects/texts (PL + EN) and, with the SMTP_PASS secret, own SMTP,
 *   - with PLAY_REVIEW_PASSWORD, keeps the account Google Play's reviewers sign in with,
 *   - checks on a throwaway account that deleting an account really deletes it,
 *   - writes the public URL and publishable key to src/cloud/config.json,
 *   - checks with the public key that anonymous users see nothing.
 *
 *   node scripts/supabase_provision.mjs            full setup
 *   node scripts/supabase_provision.mjs --ping     keep-alive query only
 */
import { Buffer } from 'node:buffer';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { connect } from 'node:tls';

const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
if (!TOKEN) {
  console.error('::error::Missing SUPABASE_ACCESS_TOKEN secret (Settings → Secrets and variables → Actions).');
  process.exit(1);
}
const API = 'https://api.supabase.com';
const CONFIG = 'src/cloud/config.json';
const NAME = 'SplitFree';

async function api(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sql = (ref, query) => api('POST', `/v1/projects/${ref}/database/query`, { query });

async function findProject() {
  const orgs = await api('GET', '/v1/organizations');
  if (!orgs.length) throw new Error('The Supabase account has no organization.');
  console.log(`Organizations: ${orgs.map((o) => o.slug ?? o.id).join(', ')}`);
  const projects = await api('GET', '/v1/projects');
  console.log(`Projects on the account: ${projects.map((p) => p.name).join(', ') || 'none'}`);
  const pick = projects.find((p) => /splitfree/i.test(p.name));
  if (pick) {
    console.log(`Project: ${pick.name} (${pick.ref ?? pick.id}), region ${pick.region}, status ${pick.status}`);
    return pick.ref ?? pick.id;
  }
  const org = orgs[0];
  console.log(`Creating project ${NAME} in ${org.slug ?? org.id}…`);
  const created = await api('POST', '/v1/projects', {
    name: NAME,
    organization_slug: org.slug ?? org.id,
    db_pass: randomBytes(24).toString('base64url'),
    region_selection: { type: 'smartGroup', code: 'emea' },
  }).catch((e) => {
    // The free plan allows two active projects per organization.
    throw new Error(`Could not create the project (free plan limit of 2 active projects?): ${e.message}`);
  });
  return created.ref ?? created.id;
}

async function waitHealthy(ref) {
  for (let i = 0; i < 60; i++) {
    const p = await api('GET', `/v1/projects/${ref}`);
    if (p.status === 'ACTIVE_HEALTHY') return;
    if (p.status === 'INACTIVE' || p.status === 'PAUSED') {
      console.log('Project paused: restoring…');
      await api('POST', `/v1/projects/${ref}/restore`).catch((e) => console.log(e.message));
    }
    console.log(`Status: ${p.status}, waiting…`);
    await sleep(10000);
  }
  throw new Error('The project did not start within 10 minutes.');
}

async function publishableKey(ref) {
  let keys = await api('GET', `/v1/projects/${ref}/api-keys`);
  let key = keys.find((k) => k.type === 'publishable') ?? null;
  if (!key) {
    try {
      key = await api('POST', `/v1/projects/${ref}/api-keys`, { type: 'publishable', name: 'default' });
    } catch (e) {
      console.log(`New publishable key not available (${e.message.slice(0, 80)}), using anon.`);
    }
  }
  if (!key) {
    keys = await api('GET', `/v1/projects/${ref}/api-keys`);
    key = keys.find((k) => k.name === 'anon') ?? null;
  }
  if (!key?.api_key) throw new Error('No public key found for the project.');
  return key.api_key;
}

async function setupAuth(ref) {
  // Sign-in uses the standard magic link, which opens the app (splitfree://auth).
  await api('PATCH', `/v1/projects/${ref}/config/auth`, {
    site_url: 'splitfree://auth',
    uri_allow_list: 'splitfree://**,exp://**,https://splitfree.davit.com.pl/**,https://davit-futures.github.io/SplitFree/**', // the site (and its old address): deleting an account
    external_email_enabled: true,
    disable_signup: false,
    mailer_otp_exp: 3600,
  });
  console.log('E-mail sign-in with a link to the app: on.');
}

// Own SMTP server, so that anyone gets the sign-in e-mail (Supabase's own mailer
// writes only to the project's team), from "SplitFree" instead of "Supabase Auth".
// Only the SMTP_PASS secret is needed (a Google app password); the other SMTP_*
// secrets are optional and win over these defaults. Without SMTP_PASS nothing changes.
const MAIL = 'davit.futures@gmail.com';
/** Signs in to the mail server and leaves, without sending anything. Throws with the server's answer. */
function checkSmtp(host, port, user, pass) {
  const steps = [
    ['220', 'EHLO splitfree'],
    ['250', 'AUTH LOGIN'],
    ['334', Buffer.from(user).toString('base64')],
    ['334', Buffer.from(pass).toString('base64')],
    ['235', 'QUIT'],
  ];
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port: Number(port), servername: host });
    const fail = (e) => (socket.destroy(), reject(e));
    let buffer = '';
    socket.setTimeout(20000, () => fail(new Error('no answer in 20 s')));
    socket.on('error', fail);
    socket.on('data', (chunk) => {
      buffer += chunk;
      if (!/^\d{3} .*\r?\n$/m.test(buffer) || !steps.length) return; // "250-…" lines: more to come
      const [expected, command] = steps.shift();
      const last = buffer.trimEnd().split('\n').at(-1);
      buffer = '';
      if (!last.startsWith(expected)) return fail(new Error(last));
      socket.write(`${command}\r\n`);
      if (!steps.length) resolve(socket.end());
    });
  });
}

async function setupSmtp(ref) {
  // Secrets that are not set arrive as empty strings, hence || and not default values.
  const SMTP_HOST = process.env.SMTP_HOST || 'smtp.gmail.com';
  let SMTP_PASS = process.env.SMTP_PASS;
  // Google shows app passwords in groups of four; the spaces are not part of them.
  if (SMTP_PASS && SMTP_HOST === 'smtp.gmail.com') SMTP_PASS = SMTP_PASS.replace(/\s/g, '');
  const SMTP_PORT = process.env.SMTP_PORT || 465;
  const SMTP_USER = process.env.SMTP_USER || MAIL;
  const SMTP_FROM = process.env.SMTP_FROM || SMTP_USER;
  if (!SMTP_PASS) {
    console.log('No SMTP_PASS secret: e-mails go through the built-in Supabase mailer.');
    return;
  }
  // Port 465 speaks TLS from the start; others are not checked. A wrong password must not replace a working setup.
  if (String(SMTP_PORT) === '465') {
    await checkSmtp(SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS);
    console.log(`Mail server ${SMTP_HOST}: signed in as ${SMTP_USER}.`);
  }
  await api('PATCH', `/v1/projects/${ref}/config/auth`, {
    smtp_host: SMTP_HOST,
    smtp_port: String(SMTP_PORT),
    smtp_user: SMTP_USER,
    smtp_pass: SMTP_PASS,
    smtp_admin_email: SMTP_FROM,
    smtp_sender_name: 'SplitFree',
    rate_limit_email_sent: 30,
  });
  console.log(`Own SMTP (${SMTP_HOST}) with sender name SplitFree: on.`);
}

// Bilingual SplitFree e-mails (scripts/supabase/email/*.html). Free projects created
// after June 2026 may only change them with their own SMTP server (setupSmtp).
async function setupEmails(ref) {
  const read = (name) => readFileSync(`scripts/supabase/email/${name}.html`, 'utf8');
  await api('PATCH', `/v1/projects/${ref}/config/auth`, {
    mailer_subjects_magic_link: 'SplitFree: link do logowania / sign-in link',
    mailer_templates_magic_link_content: read('magic_link'),
    mailer_subjects_confirmation: 'SplitFree: potwierdź e-mail / confirm your e-mail',
    mailer_templates_confirmation_content: read('confirmation'),
  });
  console.log('SplitFree e-mail subjects and texts (PL + EN): on.');
}

// Supabase Auth admin API, with the project's secret key (read here, never printed).
async function authAdmin(ref) {
  const keys = await api('GET', `/v1/projects/${ref}/api-keys?reveal=true`);
  const legacy = keys.find((k) => k.name === 'service_role' && k.api_key);
  const key = (legacy ?? keys.find((k) => k.type === 'secret' && k.api_key))?.api_key;
  if (!key) throw new Error('No secret key for the project.');
  console.log(`::add-mask::${key}`);
  return async (method, path, body) => {
    const res = await fetch(`https://${ref}.supabase.co/auth/v1/admin${path}`, {
      method,
      headers: { apikey: key, ...(legacy ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    if (!res.ok && res.status !== 404) throw new Error(`auth admin ${method}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res.status === 404 ? null : res.json();
  };
}

// The account for Google Play's reviewers (REVIEW_EMAIL in src/cloud/cloud.ts). Also runs with the
// keep-alive ping, because a reviewer may test deleting the account.
const REVIEW_EMAIL = 'play.review@davit.com.pl';
async function setupReviewer(ref, { url, publishableKey }) {
  const password = process.env.PLAY_REVIEW_PASSWORD;
  if (!password) return console.log('No PLAY_REVIEW_PASSWORD secret: no Google Play review account.');
  const admin = await authAdmin(ref);
  const [found] = await sql(ref, `select id from auth.users where email = '${REVIEW_EMAIL}'`);
  if (found) await admin('PUT', `/users/${found.id}`, { password });
  else await admin('POST', '/users', { email: REVIEW_EMAIL, password, email_confirm: true });
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: REVIEW_EMAIL, password }),
  });
  if (!res.ok) throw new Error(`sign-in: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  console.log(`Google Play review account: ${found ? 'kept' : 'created'}, signs in with its password.`);
}

// Creates an account with a group, deletes it the way the app does and checks that nothing is left.
async function checkAccountDeletion(ref, { url, publishableKey: key }) {
  const admin = await authAdmin(ref);
  const email = `deletion-check-${randomBytes(6).toString('hex')}@davit.com.pl`;
  const password = randomBytes(24).toString('base64url');
  const { id } = await admin('POST', '/users', { email, password, email_confirm: true });
  try {
    const post = async (path, body, token) => {
      const res = await fetch(url + path, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      return res;
    };
    const { access_token: token } = await (await post('/auth/v1/token?grant_type=password', { email, password })).json();
    console.log(`::add-mask::${token}`);
    await post('/rest/v1/groups', { id: randomUUID(), name: 'Deletion check', currency: 'PLN' }, token);
    await post('/rest/v1/rpc/delete_my_account', {}, token);
    const [left] = await sql(ref, `select (select count(*) from auth.users where id = '${id}') + (select count(*) from public.groups where owner = '${id}') as n`);
    if (Number(left.n) !== 0) throw new Error(`${left.n} rows left after deleting the account`);
    console.log('Deleting an account: works, nothing left.');
  } catch (e) {
    await admin('DELETE', `/users/${id}`).catch(() => {});
    throw e;
  }
}

const ping = process.argv.includes('--ping');
const ref = ping ? JSON.parse(readFileSync(CONFIG, 'utf8')).ref : await findProject();
if (ping) {
  await waitHealthy(ref);
  await sql(ref, 'select count(*) from public.groups');
  console.log(`Ping OK (${ref})`);
  await setupReviewer(ref, JSON.parse(readFileSync(CONFIG, 'utf8'))).catch((e) => console.log(`::warning::Review account: ${e.message}`));
  process.exit(0);
}
await waitHealthy(ref);
await sql(ref, readFileSync('scripts/supabase/schema.sql', 'utf8'));
console.log('Database schema: applied.');
await setupAuth(ref).catch((e) => console.log(`::warning::Sign-in settings: ${e.message}`));
await setupSmtp(ref).catch((e) => console.log(`::warning::SMTP: ${e.message}`));
await setupEmails(ref).catch((e) => console.log(`::warning::E-mail texts (need own SMTP on free projects?): ${e.message}`));
const previous = JSON.parse(readFileSync(CONFIG, 'utf8'));
const config = { ...previous, url: `https://${ref}.supabase.co`, ref, publishableKey: await publishableKey(ref) };
writeFileSync(CONFIG, JSON.stringify(config, null, 2) + '\n');
console.log(`Wrote ${CONFIG}: ${config.url}`);

// Smoke test with the app's public key: private data hidden, sign-in on.
const pub = { apikey: config.publishableKey };
const rest = await fetch(`${config.url}/rest/v1/expenses?select=id`, { headers: pub });
console.log(`REST /expenses without sign-in (must be blocked): HTTP ${rest.status}`);
const priv = await sql(
  ref,
  "select has_table_privilege('authenticated','public.expenses','INSERT') as auth_insert, has_table_privilege('anon','public.expenses','SELECT') as anon_read, has_table_privilege('anon','public.groups','SELECT') as anon_groups",
);
console.log(`Privileges: ${JSON.stringify(priv)}`);
const okPriv = priv?.[0]?.auth_insert === true && priv?.[0]?.anon_read === false && priv?.[0]?.anon_groups === false;
const settings = await fetch(`${config.url}/auth/v1/settings`, { headers: pub }).then((r) => r.json());
console.log(`Sign-in: e-mail ${settings.external?.email ? 'on' : 'OFF'}, sign-up ${settings.disable_signup ? 'OFF' : 'on'}`);
if (!okPriv || rest.status === 200) process.exit(1);
await setupReviewer(ref, config).catch((e) => console.log(`::warning::Review account: ${e.message}`));
await checkAccountDeletion(ref, config);
