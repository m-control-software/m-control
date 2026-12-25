import { describeInstallation, findRoot } from '../installation';

/** mctl --version — which copy of m-control answers, and where it is. */
export function runVersion(): void {
  const root = findRoot();
  if (root === null) {
    console.log('mctl (unknown version: this file was copied on its own)');
    return;
  }
  const { kind, version } = describeInstallation(root);
  console.log(`mctl ${version}`);
  console.log(`${kind}: ${root}`);
}
