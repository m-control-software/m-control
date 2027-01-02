'use strict';

/**
 * What an agent runs for a hook of m-control:
 *
 *   node ~/.m-control/app/launch.js --hook apps/hook/report.js <harness>
 *
 * It takes three words out of the payload on standard input and gives them to the hub: the name of the event,
 * the id of the session, and the type of a notification. The payload also has prompts, commands, paths and, for
 * some agents, a mail address. Nothing of that leaves this file, and no file gets any of it.
 *
 * An agent runs it on every event and waits for it. So it prints nothing, because some agents read its output as
 * an answer; it always ends with 0, within a second; and it starts no other program. The reasons are in
 * apps/hook/AGENTS.md.
 */

const fs = require('node:fs');
const path = require('node:path');

/**
 * Where each agent has the three words in its payload. They differ: the next agent is one more line here. `test`
 * is `mctl hub hooks try`.
 */
const CLAUDE = {
  event: 'hook_event_name',
  sessionId: 'session_id',
  kind: 'notification_type',
};
const FIELDS = { claude: CLAUDE, test: CLAUDE };

const MOST_INPUT = 1024 * 1024;
/** The record of a hub has some hundred bytes, and a path in it. */
const MOST_RECORD = 64 * 1024;
/** What the hub answers on its channel is far shorter. Somebody else can send without an end. */
const MOST_ANSWER = 4096;
const CHANNEL_MS = 300;
const POST_MS = 500;
/** An agent can stop sending and not say so. */
const ALL_MS = 1000;

/** The shape that the contract gives a word. A prompt, a path and a mail address do not have it. */
const isWord = (value) =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);

/**
 * Whether another agent runs this, although the command was written for this one: Grok Build reads the hooks of
 * Claude Code too, and so does its Agents window. What tells them is in the payload or in the environment.
 */
const isOther = (payload, env) =>
  Boolean(env.GROK_HOOK_EVENT || env.GROK_SESSION_ID || env.CURSOR_VERSION) ||
  Object.hasOwn(payload, 'cursor_version');

/** What is sent, or null. Every field is picked by its name, so nothing else of the payload can get in. */
function eventIn(harness, text, env) {
  const fields = Object.hasOwn(FIELDS, harness) ? FIELDS[harness] : undefined;
  if (!fields) return null;
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof payload !== 'object' || payload === null) return null;
  // A trial says itself what it is, also in a terminal that one of them has opened.
  if (harness !== 'test' && isOther(payload, env)) return null;
  const event = payload[fields.event];
  if (!isWord(event)) return null;
  const wordIn = (name) => (isWord(payload[name]) ? payload[name] : null);
  return {
    harness,
    event,
    sessionId: wordIn(fields.sessionId),
    kind: wordIn(fields.kind),
  };
}

// The next two are what packages/core does, which this file may not import. test/hook.int.test.ts compares them.

/** The folder of the hub that belongs to this copy, and never the one of a demo. */
function stateDirOf(root, env, home) {
  if (env.M_CONTROL_STATE_DIR) return path.resolve(env.M_CONTROL_STATE_DIR);
  const isInstalled = fs.existsSync(path.join(root, 'install.json'));
  return path.join(home, '.m-control', isInstalled ? 'state' : 'state-dev');
}

/** The address of the local channel. The folder is there: it has a record. */
function channelOf(stateDir) {
  if (process.platform === 'win32') {
    const real = path.resolve(fs.realpathSync.native(stateDir)).toLowerCase();
    const hash = require('node:crypto').createHash('sha256').update(real);
    const name = `m-control-hub-${hash.digest('hex').slice(0, 32)}-channel`;
    return `\\\\.\\pipe\\${name}`;
  }
  if (process.platform !== 'linux') return path.join(stateDir, 'hub.sock');
  // A path of a socket has 108 bytes at most, and a home can be longer. The end of the process closes it.
  const handle = fs.openSync(stateDir, fs.constants.O_DIRECTORY);
  return `/proc/self/fd/${handle}/hub.sock`;
}

/**
 * The proof in the record of a hub, or an empty text. No timer runs while this does, so nothing here may wait: a
 * pipe is opened without waiting for who writes into it, and only a plain file that is small gets read.
 */
function proofIn(stateDir) {
  const { O_RDONLY, O_NONBLOCK = 0 } = fs.constants;
  const file = path.join(stateDir, 'hub.json');
  // The end of the process closes it.
  const handle = fs.openSync(file, O_RDONLY | O_NONBLOCK);
  const stat = fs.fstatSync(handle);
  if (!stat.isFile() || stat.size > MOST_RECORD) return '';
  const bytes = Buffer.alloc(stat.size);
  const length = fs.readSync(handle, bytes, 0, stat.size, 0);
  const { proof } = JSON.parse(bytes.toString('utf8', 0, length));
  return typeof proof === 'string' ? proof : '';
}

/** The text on standard input, or null when there is too much of it. Read to its end, so the agent can send it all. */
async function readInput() {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size <= MOST_INPUT) chunks.push(chunk);
    else chunks.length = 0;
  }
  return size > MOST_INPUT ? null : Buffer.concat(chunks).toString('utf8');
}

/** One question on the channel, and the text of its answer. Nothing secret is in the question. */
function ask(address, question) {
  return new Promise((resolve, reject) => {
    const socket = require('node:net').connect(address);
    let answer = '';
    const give = () => {
      socket.destroy();
      resolve(answer);
    };
    setTimeout(reject, CHANNEL_MS);
    socket.on('connect', () => socket.write(`${JSON.stringify(question)}\n`));
    socket.on('data', (chunk) => {
      answer += chunk;
      if (answer.includes('\n') || answer.length > MOST_ANSWER) give();
    });
    socket.on('error', reject);
    socket.on('close', give);
  });
}

/**
 * The credential and the port, from a hub that has proven to be the one of this folder. Anybody can have the
 * channel while no hub runs, and only the hub knows what is in its record.
 */
async function admit(stateDir) {
  const proof = proofIn(stateDir);
  if (proof === '') return null;
  const answer = JSON.parse(
    await ask(channelOf(stateDir), { command: 'hook' })
  );
  const { hook: credential, port } = answer;
  const isGood =
    answer.proof === proof &&
    typeof credential === 'string' &&
    /^[\w-]+$/.test(credential) &&
    Number.isInteger(port) &&
    port > 0 &&
    port < 65536;
  return isGood ? { credential, port } : null;
}

function send(event, { credential, port }) {
  const http = require('node:http');
  const body = JSON.stringify(event);
  return new Promise((resolve, reject) => {
    const request = http.request({
      host: '127.0.0.1',
      port,
      path: '/api/hook-event',
      method: 'POST',
      headers: {
        authorization: `Bearer ${credential}`,
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(body),
      },
      // One of its own: the usual one can be told by the environment to go through a proxy.
      agent: new http.Agent(),
    });
    setTimeout(reject, POST_MS);
    request.on('error', reject);
    // What the hub says to it is for nobody here.
    request.on('response', resolve);
    request.end(body);
  });
}

async function report(harness) {
  const input = await readInput();
  const event = input === null ? null : eventIn(harness, input, process.env);
  if (event === null) return;
  const home =
    (process.platform === 'win32' && process.env.USERPROFILE) ||
    require('node:os').homedir();
  const root = path.join(__dirname, '..', '..');
  const hub = await admit(stateDirOf(root, process.env, home));
  if (hub !== null) await send(event, hub);
}

module.exports = { eventIn, stateDirOf, channelOf };

// The launcher loads this file, so it is never the one that Node was started with.
const [, , harness] = process.argv;
if (Object.hasOwn(FIELDS, harness ?? '')) {
  // Whatever goes wrong is nothing that the agent or its user can do anything about.
  const end = () => process.exit(0);
  process.on('uncaughtException', end);
  setTimeout(end, ALL_MS);
  report(harness).then(end, end);
}
