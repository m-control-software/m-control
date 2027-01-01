'use strict';

// What Chrome really starts, through the launcher of the installed m-control
// (ADR-0016): that one loads a file, so host.js cannot tell that it is the
// program and not an import.

require('./host').main();
