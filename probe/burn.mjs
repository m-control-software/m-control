// Load: as many busy processes as asked for, for some seconds.
import { spawn } from 'node:child_process';
const [n, s] = process.argv.slice(2).map(Number);
for (let i = 0; i < n; i++) spawn(process.execPath, ['-e', `const e=Date.now()+${s * 1000};while(Date.now()<e);`], { stdio: 'ignore' });
