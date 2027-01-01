/**
 * Replaces fetch in a tool under test, so that no test sends a request to a
 * real service. Preloaded with NODE_OPTIONS=--require.
 *
 * FAKE_FETCH_LOG  file that gets one JSON line per request that would be sent
 * FAKE_FETCH      how the request ends, see `endings`
 * FAKE_ANSWERS    for the ending `answers`: a JSON file with the text of the answer
 *                 for each host, sent with HTTP 200
 */

'use strict';

const fs = require('fs');

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status });

const endings = {
  ok: () => json({ agents: [], items: [] }),
  answers: (_authorization, { host }) =>
    new Response(JSON.parse(fs.readFileSync(process.env.FAKE_ANSWERS))[host]),
  'http-401': () => json({ message: 'Bad credentials' }, 401),
  'not-json': (authorization) => new Response(authorization),
  unreachable: () => {
    throw new TypeError('fetch failed', {
      cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }),
    });
  },
  timeout: () => {
    throw new DOMException('The operation was aborted', 'TimeoutError');
  },
  // No fetch known today does this after the header check. The tool must not
  // depend on that.
  'quotes-token': (authorization) => {
    throw new TypeError(`cannot send "${authorization}"`, {
      cause: Object.assign(new Error(authorization), {
        code: authorization.replace('Bearer ', ''),
      }),
    });
  },
};

globalThis.fetch = async (url, init) => {
  // The real check of the headers, with its real message.
  const request = new Request(url, init);
  const authorization = request.headers.get('authorization');
  fs.appendFileSync(
    process.env.FAKE_FETCH_LOG,
    JSON.stringify({ url: request.url, authorization }) + '\n'
  );
  return endings[process.env.FAKE_FETCH](authorization, new URL(request.url));
};
