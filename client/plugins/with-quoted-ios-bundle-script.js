const { withXcodeProject } = require('expo/config-plugins');

module.exports = function withQuotedIosBundleScript(config) {
  return withXcodeProject(config, (config) => {
    const phases = config.modResults.hash.project.objects.PBXShellScriptBuildPhase ?? {};
    for (const phase of Object.values(phases)) {
      if (typeof phase !== 'object' || !phase.shellScript) continue;
      const script = JSON.parse(phase.shellScript);
      // Expo's template executes this substitution unquoted, splitting paths with spaces.
      const quoted = script.replace(
        /^(`[^\n]*react-native-xcode\.sh[^\n]*`)$/m,
        '"$1"'
      );
      if (quoted !== script) phase.shellScript = JSON.stringify(quoted);
    }
    return config;
  });
};
