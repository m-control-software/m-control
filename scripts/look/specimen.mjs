// The specimen: the screens of the approved design (docs/design/) with every status
// and every fixed text, for the checks of `pnpm look` and for a person to look at. It
// is no product UI and no start of one: B-105 builds the components.
//
// Text that comes from the user's work goes through `user()`. That is the only text
// that may be cut. The texts use the longest value that can happen, such as a wait of
// hours, because a check of short ones proves nothing.

import {
  durationText,
  FONTS,
  ICONS,
  readText,
  STATUSES,
  THEMES,
  wordsOf,
} from '@m-control/tokens';

/** A name so that an editor and `pnpm raw-values` know what is inside. */
const html = String.raw;
const join = (list, f) => list.map(f).join('');

const user = (text, tag = 'span', cls = '') =>
  html`<${tag} class="${cls}" data-user>${text}</${tag}>`;
const icon = (id, cls = '') =>
  html`<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">
    ${ICONS[id]}
  </svg>`;
const button = (text, cls = '') =>
  html`<button class="btn ${cls}"><span class="t">${text}</span></button>`;

const MARK =
  '<path class="k" d="M0 236V70Q0 66 3 63L63 3Q66 0 70 0H130Q133 0 136 3L184 51 232 3Q235 0 238 0H298Q302 0 305 3L365 63Q368 66 368 70V236H300V87L279 66H252L218 100V164H150V100L116 66H89L68 87V236Z"/><path class="o" d="M150 180H218V236H150Z"/>';
const WORDS =
  '<g transform="translate(434 0)" class="k" fill-rule="evenodd"> <path d="M0 63H37V76C45 66 57 61 73 61C91 61 103 68 110 82C120 68 134 61 152 61C181 61 196 78 196 107V185H159V115C159 101 152 94 139 94C124 94 116.5 102 116.5 117V185H79.5V115C79.5 101 72.5 94 59.5 94C44.5 94 37 102 37 117V185H0Z"/> <path d="M211 105H274V136H211Z"/> <path d="M406 101L372.5 106C371 97 364 92 351 92H347C330 92 324 100 324 118V130C324 148 330 156 347 156H351C364 156 371 151 372.5 141L406 146C403 173 385 187 354 187H344C305 187 287 168 287 130V118C287 80 305 61 344 61H354C385 61 403 75 406 101Z"/> <path transform="translate(415 61)" d="M58 0H70C110 0 128 19 128 57V69C128 107 110 126 70 126H58C18 126 0 107 0 69V57C0 19 18 0 58 0ZM61 31C44 31 37 39 37 57V69C37 87 44 95 61 95H67C84 95 91 87 91 69V57C91 39 84 31 67 31Z"/> <path d="M559 63H596V76C604 66 617 61 635 61C666 61 682 78 682 107V185H645V116C645 101 637 94 622 94C605 94 596 102 596 118V185H559Z"/> <path d="M707 33H744V63H776V93H744V141C744 151 749 155 760 155C766 155 772 154 777 153V184C770 186 762 187 752 187C722 187 707 174 707 146V93H691V63H707Z"/> <path d="M792 63H829V77C837 66 850 61 866 61C869 61 872 61 875 61.5V96C870 95 864 95 858 95C839 95 829 103 829 122V185H792Z"/> <path transform="translate(880 61)" d="M58 0H70C110 0 128 19 128 57V69C128 107 110 126 70 126H58C18 126 0 107 0 69V57C0 19 18 0 58 0ZM61 31C44 31 37 39 37 57V69C37 87 44 95 61 95H67C84 95 91 87 91 69V57C91 39 84 31 67 31Z"/> <path d="M1024 17H1061V185H1024Z"/> </g>';
const symbol = html`<svg class="logo" viewBox="-8 -8 384 252">${MARK}</svg>`;
const logo = html`<svg class="logo" viewBox="-8.5 -8 1512 252">
  ${MARK}${WORDS}
</svg>`;
const VERSION = 'v0.3.0-dev';

// ── invented sessions ──

const LONG = 'quillbase-document-renderer-service';
const session = (status, project, title, more = {}) => ({
  status,
  project,
  title,
  branch: 'feature/1482-rate-limit-headers-and-retry-after',
  agent: 'Claude',
  surface: 'Terminal',
  minutes: 12,
  read: 2 / 60,
  ...more,
});

/** What a large tile says below its status. */
const DETAIL = {
  terminal: 'Answer in the terminal',
  desktop: 'Answer in the desktop app',
  vscode: 'Answer in VS Code',
  twoOpen: '2 requests are open',
  registry: 'Read from the registry',
  log: 'Read from the event log',
  hooks: 'Read from hooks',
  own: 'Read from its own channel',
  finished: 'Finished its turn',
  error: 'Stopped with an error',
  inferred: 'Inferred from the log',
  found: 'Process found 6 s ago',
  gone: 'The process is gone',
  seenWorking: 'Last seen working',
  seenDone: 'Last seen done',
  cannotSay: 'It cannot say if it waits',
};

const WAITING = [
  session('awaiting-permission', 'tidepool', 'Fix the flaky sync test', {
    detail: DETAIL.terminal,
    minutes: 8,
  }),
  session('working', 'tidepool', 'Offline queue for uploads', {
    detail: DETAIL.registry,
    minutes: 59,
    surface: 'Desktop',
    read: 59 / 60,
  }),
  session('working', 'larkspur-api', 'Rate limit headers', {
    detail: DETAIL.log,
    agent: 'Copilot',
    surface: 'VS Code',
    minutes: 7,
  }),
  session('done', 'larkspur-web', 'Empty states for search', {
    detail: DETAIL.finished,
    agent: 'Copilot',
    minutes: 545,
  }),
  session('awaiting-input', 'gantry', 'Move the build to workspaces', {
    detail: DETAIL.desktop,
    surface: 'Desktop',
    minutes: 599,
    read: 10 / 60,
  }),
  session('stale', 'gantry', 'Smaller runner image', {
    detail: DETAIL.seenWorking,
    minutes: 59,
    read: 59,
  }),
  session('idle', LONG, 'Tables overflow the page', {
    detail: DETAIL.registry,
    surface: 'Desktop',
    minutes: 726,
  }),
  session('unknown', 'moss', 'Theme switcher', {
    detail: DETAIL.cannotSay,
    agent: 'Grok Build',
    minutes: undefined,
    read: 4 / 60,
  }),
];
const OTHER = [
  session('awaiting-permission', LONG, 'Rename the storage module', {
    managed: true,
    detail: '',
    surface: 'Desktop',
    minutes: 599,
    read: 10 / 60,
  }),
  session('failed', 'fernhill-mobile', 'Crash on cold start', {
    detail: DETAIL.error,
    agent: 'Codex',
    minutes: 599,
  }),
  session('starting', 'harbour', 'Metrics for the queue', {
    detail: DETAIL.found,
    agent: 'Codex',
    minutes: 0.1,
  }),
  session('working', 'moss', 'Icon set clean-up', {
    inferred: true,
    detail: DETAIL.inferred,
    agent: 'Grok Build',
    minutes: 48,
  }),
  session('awaiting-permission', 'gantry', 'Upgrade the camera module', {
    detail: DETAIL.vscode,
    surface: 'VS Code',
    minutes: 1,
  }),
  session('awaiting-input', 'gantry', 'Search ranking', {
    detail: DETAIL.twoOpen,
    minutes: 35,
  }),
  session('stale', 'larkspur-web', 'Import from CSV', {
    detail: DETAIL.seenDone,
    surface: 'Desktop',
    minutes: 599,
    read: 599,
  }),
  session('ended', 'larkspur-api', 'Bump the SDK', {
    detail: DETAIL.gone,
    agent: 'Copilot',
    surface: 'VS Code',
    minutes: 5000,
  }),
];
/** All ten statuses, twice, on compact tiles. */
const MANY = [...WAITING, ...OTHER, ...WAITING.slice(4)].map((s) => ({
  ...s,
  managed: false,
}));

const needsYou = (s) => STATUSES[s.status].needsYou;

// ── parts ──

const waitBar = (m) =>
  html`<div class="wait">
    <i style="width: ${Math.min(100, (m / 30) * 100)}%"></i>
  </div>`;

function look(s) {
  const { look: kind, surface, motion, ink } = STATUSES[s.status];
  return {
    cls: [
      kind,
      ink === 'ink' ? '' : 'quiet',
      needsYou(s) ? 'waits' : '',
      motion === 'arrive' && s.minutes < 3 ? 'arrive' : '',
      s.cls ?? '',
    ].join(' '),
    attributes: surface ? `data-surface="${surface}"` : '',
    ink: `color: var(--c-${ink})`,
  };
}
function statusIcon(s) {
  const { icon: id, iconInk, motion } = STATUSES[s.status];
  return html`<span
    style="color: ${iconInk ? `var(--c-${iconInk})` : 'inherit'}"
  >
    ${icon(id, motion === 'spin' ? 'spin' : '')}
  </span>`;
}
const age = (s) =>
  s.minutes === undefined
    ? ''
    : html`<span class="t num age">${durationText(s.minutes)}</span>`;

function tile(s, compact) {
  const { cls, attributes, ink } = look(s);
  const answer = needsYou(s) && s.managed && !compact;
  return html`<article
    class="tile ${cls}"
    ${attributes}
    style="${ink}"
    tabindex="0"
  >
    ${compact
      ? ''
      : html`<div class="meta">
          <span class="t">${s.agent} · ${s.surface}</span>
          <span class="t num">${readText(s.read)}</span>
        </div>`}
    ${user(s.project, 'div', 't name')} ${user(s.title, 'div', 't title')}
    ${compact || answer ? '' : user(s.branch, 'div', 't branch')}
    <div class="st">
      ${statusIcon(s)}<span class="t">${wordsOf(s.status, s)}</span>
    </div>
    ${answer
      ? html`<div class="act">${button('Answer here', 'small')}${age(s)}</div>`
      : compact
        ? age(s)
        : html`<div class="subrow">
            <span class="t sub">${s.detail}</span>${age(s)}
          </div>`}
    ${needsYou(s) ? waitBar(s.minutes) : ''}
  </article>`;
}
/** Two sessions of one project that are next to each other stand closer together. */
const joined = (list, columns) =>
  list.map((s, i) =>
    i % columns && list[i - 1].project === s.project ? { ...s, cls: 'join' } : s
  );
const board = (list, columns, compact = false, spot = '') =>
  html`<div
    class="board"
    style="--columns: ${columns}"
    ${compact ? 'data-density="compact"' : ''}
  >
    ${join(joined(list, columns), (s) => tile(s, compact))}${spot}
  </div>`;

const laneFoot = html`<div class="lanefoot">
  ${symbol}<span class="t">${VERSION}</span>
  <span class="t num clock">14:32</span>
  <button class="btn line square" aria-label="Settings">
    ${icon('settings')}
  </button>
</div>`;
const laneItem = (s) =>
  html`<div class="litem" tabindex="0">
    <div class="row">
      ${age(s)}
      <div class="stack">
        ${user(s.project, 'span', 't name fs-item')}
        <span class="t mute">
          ${wordsOf(s.status)} · ${s.managed ? 'here' : s.surface}
        </span>
      </div>
    </div>
    ${waitBar(s.minutes)}
  </div>`;
/** On the strip the whole lane is lit, on the other screens only its top. */
const litTop = (inside, surface) =>
  html`<aside class="lane lit-top">
    <div data-surface="${surface}">${inside}</div>
    ${laneFoot}
  </aside>`;
const lane = (inside, surface) =>
  html`<aside class="lane" ${surface ? `data-surface="${surface}"` : ''}>
    ${inside}${laneFoot}
  </aside>`;
const also = html`<div class="also row">
    ${icon('failed')}<span class="t">12 failed</span>
  </div>
  <div class="also row">
    ${icon('done')}<span class="t">12 done, not read</span>
  </div>`;
const laneHead = (count) =>
  html`<div class="lanehead">
    <span class="t num count">${count}</span>
    <div class="stack">
      <span class="t fs-title">${count === 1 ? 'needs' : 'need'} you</span>
      <span class="t mute">18 of 20 read clearly</span>
    </div>
  </div>`;
const cannotSay = html`<p class="t long mute">
  ${user('gantry')} (${user('Smaller runner image')}) and ${user('moss')} cannot
  say if they wait. Look there yourself.
</p>`;

const waits = WAITING.filter(needsYou);
const ALERT = html`<div class="stack oldest">
    <span class="t num age">9 h 59</span>
    ${user('gantry', 'span', 't name strong')}
    <span class="t words">${wordsOf('awaiting-permission')} · Terminal</span>
  </div>
  ${waitBar(12)}${button('Remind me in 15 min')}${laneItem(waits[0])}`;
const FAILED = html`<div class="row failhead">
    ${icon('failed')}
    <div class="stack">
      ${user('fernhill-mobile', 'span', 't name')}
      <span class="t">Failed 9 h 59 ago · Terminal</span>
    </div>
  </div>
  ${button('Got it')}${join(waits, laneItem)}`;
const LANES = {
  waiting: lane(laneHead(2) + join([waits[1], waits[0]], laneItem) + also),
  full: lane(
    laneHead(12) +
      join([waits[1], { ...OTHER[0], minutes: 48 }, OTHER[4]], laneItem)
  ),
  calm: lane(
    html`<span class="t fs-head">Nothing needs you</span>
      <p class="t long mute">
        10 working, 10 starting, 10 idle, 10 done, 10 failed. 18 of 20 read
        clearly.
      </p>
      ${cannotSay}`
  ),
  source: lane(
    html`<span class="t fs-head">Can’t tell</span>
      <p class="t long mute">5 of 8 sessions need nothing.</p>
      <div class="srcfail">
        <span class="t fs-item">Copilot cannot be read</span>
        <span class="t long">
          Last reading 12 min ago. ${user('larkspur-api')} and
          ${user('larkspur-web')} may be waiting for you.
        </span>
      </div>
      ${cannotSay}`
  ),
  none: lane(
    html`<span class="t fs-head">No agents</span>
      <p class="t long mute">Turn one on in Settings, under Agents.</p>`
  ),
  alert: lane(ALERT, 'need'),
  failed: lane(FAILED, 'fail'),
  alertTop: litTop(ALERT, 'need'),
  failedTop: litTop(FAILED, 'fail'),
};

const REQUESTS = [
  {
    head: 'Run a command',
    command: 'npm run migrate -- --from storage/v1 --to storage/v2',
    // The focus starts here.
    cls: 'is-focus',
  },
  {
    head: 'Change a file outside the project',
    command: '~/.config/tidepool/storage.json',
    long: true,
  },
];
const request = ({ head, command, long, cls = '' }) =>
  html`<div class="req">
    <div class="row fs-action">
      ${icon('permission')}<span class="t">${head}</span>
    </div>
    <div class="reqbody ${cls}" tabindex="0">
      <div class="cmd" data-user>${command}</div>
      <p class="t long mute" data-user>
        “Moves the saved data to the new format.” In the tidepool folder.
      </p>
      <span class="t mute">Asked 9 h 59 ago</span>
    </div>
    ${long
      ? html`<div class="row strong">
          ${icon('down')}<span class="t">Scroll to the end to approve</span>
        </div>`
      : ''}
    <div class="decide">${button('Deny', 'line')}${button('Approve')}</div>
  </div>`;

const sessionBar = (s, more = '') =>
  html`<div class="bar">
    <div class="stack">
      ${user(s.project, 'span', 't name fs-item')}
      ${user(s.title, 'span', 't fs-meta mute')}
    </div>
    <div class="row strong">
      ${statusIcon(s)}<span class="t">${wordsOf(s.status, s)}</span>
    </div>
    ${more}
  </div>`;
const CLOSE = button('Close', 'line');

const WHERE = [
  ['Answer in the terminal', 'Show the terminal'],
  ['Runs in the desktop app', 'Show the app'],
  ['Answer in VS Code', 'Show VS Code'],
];
const details = (s, where = 0) =>
  html`<section class="pane">
    ${sessionBar(s, CLOSE)}
    <div class="log">
      <div>
        <time class="mute num">13:51</time>
        <span data-user>
          You asked: “Move the build to workspaces, keep the scripts.”
        </span>
      </div>
      <div>
        <time class="mute num">14:06</time>
        <span data-user>Edited package.json and 4 more files</span>
      </div>
      <div class="hot" data-surface="need">
        <time class="mute num">14:24</time>
        <span
          ><b class="strong">Asked for permission.</b> It waits for you
          there.</span
        >
      </div>
      <div>
        <time class="mute num">Now</time>
        <span>Waiting for permission to run a command</span>
      </div>
    </div>
    <div class="facts">
      <span class="t strong">${WHERE[where][0]}</span>
      <p class="t long mute">
        m-control only watches this session, so it cannot answer for you.
      </p>
      <div class="btns">
        ${button(WHERE[where][1], 'often')}${button(
          'Open the folder',
          'often line'
        )}
      </div>
      <span class="t strong">26 files changed</span>
      ${join(
        [
          [
            'src/storage/adapters/filesystem/migrate-from-version-one.ts',
            '+1118 −1041',
          ],
          ['.npmrc', '+1 −0'],
        ],
        ([file, change]) =>
          html`<div class="row">
            ${user(file, 'span', 't')}<span class="t num mute">${change}</span>
          </div>`
      )}
      <span class="t mute">22 more</span>
    </div>
  </section>`;

const MESSAGES = html`<div class="msgs">
  <div class="me" data-user>Keep the uploads in order after a reconnect.</div>
  <div data-user>
    Each retry goes to the end of the queue, so the order is lost.
  </div>
  <div class="tool">
    <div class="row">
      <span class="t strong">Edited</span>
      ${user('src/queue.ts', 'span', 't')}
      <span class="t num mute">+3 −1</span>
    </div>
    <div class="diff" data-user>
      <div class="d">- queue.push(upload);</div>
      <div class="a">+ upload.seq ??= nextSeq();</div>
    </div>
  </div>
  <div class="ask" data-surface="need">
    <span class="t strong">12 requests are open</span>
    ${button('Answer here', 'small')}
  </div>
</div>`;
const chat = (s) =>
  html`<section class="conv">${sessionBar(s, CLOSE)}${MESSAGES}</section>`;

const KEYS = html`<div class="keys">
  ${join(
    [[...'qwertyuiop'], [...'asdfghjkl'], ['Shift', ...'zxcvbnm', 'Del']],
    (keys) =>
      html`<div>
        ${join(
          keys,
          (k) =>
            html`<button class="key ${k.length > 1 ? 'wide' : ''}">
              ${k}
            </button>`
        )}
      </div>`
  )}
  <div>
    <button class="key wide">Hide</button><button class="key">,</button>
    <button class="key space">space</button><button class="key">.</button>
    <button class="key">?</button>
    <button class="key send">Send</button>
  </div>
</div>`;
const compose = (keyboard) =>
  html`<div class="compose">
    <div class="box">
      ${keyboard
        ? html`<span data-user>No, skip it and retry later</span
            ><span class="caret"></span>`
        : html`<span class="mute">Tap here, then type on your keyboard</span>`}
    </div>
    ${keyboard
      ? KEYS
      : html`<div class="btns">
          ${button('Attach', 'line often wide')}${button(
            'Keyboard',
            'line often wide'
          )}
          ${button('Stop', 'line often wide')}${button('Send', 'often wide')}
        </div>`}
  </div>`;

const mini = (s) => {
  const { cls, attributes, ink } = look(s);
  const band = STATUSES[s.status].look === 'band';
  return html`<div class="mini ${cls}" ${attributes} style="${band ? '' : ink}">
    ${statusIcon(s)}
    <div class="stack">
      ${user(s.project, 'span', 't name')}
      <span class="t">${STATUSES[s.status].short}</span>
    </div>
    ${needsYou(s) ? waitBar(s.minutes) : ''}
  </div>`;
};
const rail = (sessions, critical) =>
  html`<div class="rail">
    <div class="railneed" data-surface="need">
      <div class="lanehead">
        <span class="t num count">${critical ? 59 : 12}</span>
        <div class="stack">
          <span class="t fs-item">${critical ? 'min' : 'need you'}</span>
          ${critical
            ? html`<span class="row">
                ${user('gantry', 'span', 't')}<span class="t">is waiting</span>
              </span>`
            : html`<span class="row">
                ${user('gantry', 'span', 't')}<span class="t num">9 h 59</span>
              </span>`}
        </div>
      </div>
      ${critical ? waitBar(30) + button('Got it') : ''}
    </div>
    <div class="minis" data-density="mini">
      ${join(
        sessions.map((s, i) => (i === 1 ? { ...s, cls: 'current' } : s)),
        mini
      )}
    </div>
  </div>`;

const takeover = (words, id, where) =>
  html`<div class="take" data-surface="need">
    <div class="big">
      ${icon(id)}
      <div>
        <h2>${user('gantry')} ${words}</h2>
        <p>${user('Move the build to workspaces')} · Codex</p>
        <p class="strong">${where}</p>
      </div>
    </div>
    <div class="side">
      <span class="t num age">9 h 59</span>
      ${waitBar(30)}${button('Got it')}
      <p class="t long">Stops this alert. Does not answer the agent.</p>
    </div>
    <div class="foot">
      ${symbol}<span class="t">Also waiting:</span> ${user(
        'tidepool',
        'span',
        't'
      )}<span class="t num">9 h 58</span>
      <span class="t num strong right">14:54</span>
    </div>
    <div class="edge"></div>
  </div>`;

const none = html`<div class="none">
  <div class="stack">
    ${logo}
    <h2>No agents connected</h2>
    <p>
      There is nothing to show until you turn one on. You find them in Settings,
      under Agents.
    </p>
    <div>${button('Open the agent settings')}</div>
    <span class="t mute version">${VERSION}</span>
  </div>
  <div>
    ${join(
      ['Claude Code', 'GitHub Copilot', 'Codex', 'Grok Build'],
      (a) =>
        html`<div class="row">
          <b class="t">${a}</b>
          <span class="t mute">Not set up</span>
        </div>`
    )}
  </div>
</div>`;

// ── settings ──

const pick = (text, on = false, cls = '', attributes = '') =>
  html`<button class="pick ${cls} ${on ? 'on' : ''}" ${attributes}>
    <span class="t">${text}</span>
    <span class="on-only">${icon('done')}</span>
  </button>`;
/** Every choice is shown as the chosen one, because the tick takes room. */
const choice = (label, options, columns = options.length, cls = '') =>
  html`<div class="stack">
    <span class="t mute">${label}</span>
    <div class="choices ${cls}" style="--columns: ${columns}">
      ${join(options, (o) => (o.startsWith('<') ? o : pick(o, true)))}
    </div>
  </div>`;
const stepper = (label, value) =>
  html`<div class="row">
    <span class="t">${label}</span>
    <div class="stepper">
      ${button('−', 'line often')}<span class="t num fs-item"
        >${value} min</span
      >
      ${button('+', 'line often')}
    </div>
  </div>`;
const keysTable = [
  ['Arrows', 'Move between sessions and buttons'],
  ['Enter', 'Open, or press the button'],
  ['Esc', 'Back to the board'],
  ['N', 'On the board: jump to the longest wait'],
  ['?', 'Show this list'],
];

const PAGES = {
  Alerts: [
    'All screens',
    html`<div class="col">
        <div class="stack limits">
          ${waitBar(8)}
          <div class="demo mute">
            <span class="t">0</span><span class="t at">Alert</span>
            <span class="t">Takeover</span>
          </div>
        </div>
        ${stepper('Alert when a wait reaches', 115)}
        ${stepper('Take over the strip at', 120)}
        ${stepper('Remind me again after', 60)}
      </div>
      <div class="col">
        ${choice('When a session fails', ['Alert', 'Only turn red'])}
        ${choice('Sound', ['Off', 'Critical', 'Every alert'])}
        ${choice('Quiet hours', ['Off', '22:00 to 07:00'])}
      </div>`,
  ],
  Appearance: [
    'This screen only',
    html`<div class="col">
        ${choice(
          'Theme',
          Object.entries(THEMES).map(
            ([id, { name }]) =>
              html`<button class="pick theme on" data-theme="${id}">
                <span class="swatches">
                  <i style="background: var(--c-need)"></i>
                  <i style="background: var(--c-tile)"></i>
                  <i style="background: var(--c-plate)"></i>
                </span>
                <span class="row"><span class="t">${name}</span></span>
              </button>`
          ),
          3,
          'themes'
        )}
      </div>
      <div class="col">
        ${choice('Brightness', ['System', 'Dark', 'Light'])}
        ${choice(
          'Font',
          Object.entries(FONTS).map(([id, { name }]) =>
            pick(
              name,
              true,
              '',
              `data-font="${id}" style="font-family: var(--font)"`
            )
          ),
          3
        )}
        ${choice('Motion', ['Full', 'Reduced'])}
      </div>`,
  ],
  Agents: [
    'All screens',
    html`<div class="col full">
      ${join(
        [
          ['Claude Code', '14 sessions, read 10 s ago'],
          ['GitHub Copilot', 'Off. Its sessions are not shown.'],
          ['Codex', 'Not set up'],
          ['Grok Build', '1 session. It cannot say if it waits.'],
        ],
        ([name, says]) =>
          html`<div class="row agent">
            <div class="stack">
              <span class="t fs-item">${name}</span>
              <span class="t mute">${says}</span>
            </div>
            <div
              class="choices"
              style="--columns: 2; width: calc(var(--u) * 62)"
            >
              ${pick('On', true)}${pick('Off')}
            </div>
          </div>`
      )}
    </div>`,
  ],
  Keyboard: [
    '',
    html`<div class="col full">
      <div class="shortcuts">
        ${join(
          keysTable,
          ([key, does]) =>
            html`<span class="t strong">${key}</span>
              <span class="t mute">${does}</span>`
        )}
      </div>
      <p class="t long mute">
        No single key approves anything. Move to Approve, then press Enter.
      </p>
    </div>`,
  ],
  About: [
    '',
    html`<div class="col full about">
      ${logo}
      <div class="shortcuts">
        <span class="t strong">Dashboard</span>
        <span class="t mute">${VERSION}</span>
        <span class="t strong">Hub</span><span class="t mute">${VERSION}</span>
      </div>
      <p class="t long mute">
        Fonts: Barlow, Sofia Sans, Inter Tight, Atkinson Hyperlegible Next and
        Iosevka, under the SIL Open Font License 1.1.
      </p>
    </div>`,
  ],
};
const settings = (name) =>
  html`<section class="settings">
    <nav class="snav">
      <span class="t fs-title">Settings</span>
      ${join(Object.keys(PAGES), (p) => pick(p, p === name))}
      ${button('Close', 'line')}
    </nav>
    <div class="page">
      <div class="row">
        <span class="t fs-title">${name}</span>
        <span class="t mute">${PAGES[name][0]}</span>
      </div>
      ${PAGES[name][1]}
    </div>
  </section>`;

const STATES = [
  ['At rest', ''],
  ['Mouse over', 'is-hover'],
  ['Keyboard focus', 'is-focus'],
  ['Pressed', 'is-press'],
  ['Open', 'is-open'],
];
const states = html`<div class="states">
  ${join(STATES, ([name]) => html`<span class="t fs-item">${name}</span>`)}
  ${join(STATES, ([, cls], i) =>
    tile({ ...(i % 2 ? WAITING[4] : WAITING[1]), cls })
  )}
  ${join(
    STATES,
    ([, cls]) =>
      html`<div class="decide">
        <button class="btn ${cls}"><span class="t">Approve</span></button>
        <button class="btn line ${cls}"><span class="t">Deny</span></button>
      </div>`
  )}
</div>`;

// ── desktop and ultrawide ──

const top = html`<header class="top bar">
  <div class="row brand">
    ${logo}<span class="t mute fs-meta">${VERSION}</span>
  </div>
  <div class="nav">
    <span class="t strong">Agents</span><span class="t mute">Today</span>
    <span class="t mute">Reviews</span><span class="t mute">Tools</span>
  </div>
  ${button('Settings', 'line')}
  <span class="t num fs-title">14:32</span>
</header>`;
const banner = html`<div class="banner" data-surface="need">
  ${icon('input')}
  <span class="row words">
    ${user('gantry', 'span', 't')}<span class="t">needs an answer</span>
  </span>
  <span class="t">It has waited 9 h 59. Answer in the terminal.</span>
  <span class="t right"></span>${button('Got it')}
</div>`;
const chatPane = (s) =>
  html`<section class="pane chat">
    ${sessionBar(s)}${MESSAGES}
    <div class="compose">
      <div class="box">
        <span class="mute">Answer, or give the next task</span>
      </div>
      <div class="btns">
        ${button('Attach', 'line')}${button('Stop', 'line')}${button('Send')}
      </div>
    </div>
  </section>`;
const panes = (...inside) => html`<div class="panes">${inside.join('')}</div>`;

const strip = (inside, cls = '') =>
  html`<div class="strip ${cls}">${inside}</div>`;
const desk = (inside, cls = '') =>
  html`<div class="desk ${cls}">${top}${inside}</div>`;
const EDGE = html`<div class="edge"></div>`;
const more = html`<div class="spot">
  <span class="t strong">12 more sessions</span>
  <span class="t mute">not shown here</span>
</div>`;

/**
 * Every screen: `{ id, name, layout, html }`. A strip screen is the inside of a stage
 * of 2560 × 720, and so on: the sizes are in scripts/look.mjs.
 */
export const SCREENS = [
  [
    'strip',
    'waiting',
    'Two sessions wait',
    strip(LANES.waiting + board(WAITING, 4)),
  ],
  [
    'strip',
    'statuses',
    'The other statuses',
    strip(LANES.calm + board(OTHER, 4)),
  ],
  [
    'strip',
    'compact',
    'Many sessions',
    strip(LANES.full + board(MANY.slice(0, 19), 5, true, more)),
  ],
  [
    'strip',
    'alert',
    'Alert: a long wait',
    strip(LANES.alert + board(WAITING, 4) + EDGE, 'alert'),
  ],
  [
    'strip',
    'failed',
    'Alert: a session failed',
    strip(
      LANES.failed + board(OTHER, 4) + html`<div class="edge fail"></div>`,
      'alert'
    ),
  ],
  [
    'strip',
    'takeover',
    'Critical: an answer',
    takeover('needs an answer', 'input', 'Answer in the terminal'),
  ],
  [
    'strip',
    'takeover-permission',
    'Critical: a permission',
    takeover('needs permission', 'permission', 'Answer in the desktop app'),
  ],
  ['strip', 'none', 'No sources set up', strip(none)],
  [
    'strip',
    'source',
    'A source has failed',
    strip(LANES.source + board(WAITING, 4)),
  ],
  [
    'strip',
    'requests',
    'Open requests',
    strip(
      LANES.waiting +
        html`<section class="sheet">
          <div class="bar">
            <div class="stack">
              ${user('tidepool', 'span', 't name fs-action')}
              <span class="row">
                ${user('Rename the storage module', 'span', 't')}
                <span class="t">12 requests are open</span>
              </span>
            </div>
            ${button('Back to the board', 'line often')}
          </div>
          <div class="reqs">${join(REQUESTS, request)}</div>
        </section>`
    ),
  ],
  [
    'strip',
    'details',
    'One open session',
    strip(LANES.waiting + details(WAITING[4])),
  ],
  [
    'strip',
    'chat',
    'Chat',
    strip(rail(WAITING) + chat(OTHER[0]) + compose(false)),
  ],
  [
    'strip',
    'keyboard',
    'Chat with keys, critical',
    strip(rail(OTHER, true) + chat(WAITING[1]) + compose(true)),
  ],
  ...Object.keys(PAGES).map((p) => [
    'strip',
    `settings-${p.toLowerCase()}`,
    `Settings: ${p}`,
    strip((p === 'About' ? LANES.none : LANES.waiting) + settings(p)),
  ]),
  ['strip', 'states', 'Touch, mouse, keyboard', strip(states)],

  [
    'desktop',
    'desktop',
    'Two sessions wait',
    desk(LANES.waiting + board(WAITING, 4) + panes(details(WAITING[4]))),
  ],
  [
    'desktop',
    'desktop-critical',
    'Critical',
    desk(
      banner + LANES.waiting + board(OTHER, 4) + panes(details(OTHER[1], 1)),
      'has-banner'
    ),
  ],
  [
    'desktop',
    'desktop-compact',
    'Many sessions, and a chat',
    desk(LANES.full + board(MANY, 5, true) + panes(chatPane(OTHER[0]))),
  ],
  [
    'desktop',
    'desktop-alert',
    'Alert: a long wait',
    desk(
      LANES.alertTop + board(WAITING, 4) + panes(details(WAITING[4])),
      'alert'
    ),
  ],
  [
    'desktop',
    'desktop-failed',
    'Alert: a session failed',
    desk(LANES.failedTop + board(OTHER, 4) + panes(details(OTHER[1])), 'alert'),
  ],
  ['desktop', 'desktop-none', 'No sources set up', desk(none)],
  ...Object.keys(PAGES).map((p) => [
    'desktop',
    `desktop-settings-${p.toLowerCase()}`,
    `Settings: ${p}`,
    desk(LANES.source + settings(p)),
  ]),

  [
    'ultrawide',
    'ultrawide',
    'Two sessions wait',
    desk(
      LANES.waiting +
        board(WAITING, 8) +
        panes(details(WAITING[4], 2), details(WAITING[1], 1)),
      'wide'
    ),
  ],
  [
    'ultrawide',
    'ultrawide-statuses',
    'The other statuses',
    desk(
      LANES.calm +
        board(OTHER, 8) +
        panes(details(OTHER[1]), chatPane(OTHER[0])),
      'wide'
    ),
  ],
  [
    'ultrawide',
    'ultrawide-compact',
    'Many sessions',
    desk(
      LANES.full + board(MANY, 10, true) + panes(details(WAITING[4])),
      'wide'
    ),
  ],
].map(([layout, id, name, inside]) => ({
  id,
  name,
  layout,
  html: inside.replace('<div class="', `<div data-layout="${layout}" class="`),
}));
