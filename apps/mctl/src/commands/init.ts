import { configExists, initConfig, globalConfigPath } from '@m-control/core';

/**
 * mctl init — create ~/.m-control/config.json if it doesn't exist.
 *
 * It registers no tools root: every mctl finds the tools next to it by itself.
 */
export function runInit(): void {
  const configPath = globalConfigPath();

  if (configExists()) {
    console.log(`Config already exists: ${configPath}`);
    console.log('Nothing to do. Edit the file directly to change settings.');
    return;
  }

  initConfig();

  console.log(`Config created: ${configPath}`);
  console.log(
    'Tools of your own? Add their folder to paths.toolsRoots in the config.'
  );
  console.log('');
  console.log('Next steps:');
  console.log("  1. Run 'mctl list' to verify tool discovery");
  console.log(
    "  2. Run 'mctl doctor' - it names every tool's missing required config"
  );
  console.log(
    '  3. Add those keys under "tools" in the config file (each tool\'s README lists its keys)'
  );
}
