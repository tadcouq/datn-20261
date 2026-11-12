// Adds the build label shown in Settings: <year>.<month>.<day>.<short commit> of the commit being built.
const { execSync } = require('node:child_process');

function buildVersion() {
  if (process.env.STUDYSNAP_BUILD_VERSION) return process.env.STUDYSNAP_BUILD_VERSION;
  try {
    return execSync('git log -1 --date=format:%Y.%m.%d --format=%cd.%h', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString().trim() || 'dev';
  } catch {
    return 'dev';
  }
}

module.exports = ({ config }) => ({ ...config, extra: { ...config.extra, buildVersion: buildVersion() } });
