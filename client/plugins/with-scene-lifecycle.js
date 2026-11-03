const { withAppDelegate, withInfoPlist } = require('expo/config-plugins');

// iOS 27 stops apps built with its SDK at launch unless they adopt the UIScene life cycle.
// Expo ships the scene delegate (EXExpoAppSceneDelegate); this plugin registers it in Info.plist and
// lets it own the window: the app delegate only creates the React Native factory and hands it over.
const SCENE_DELEGATE = 'EXExpoAppSceneDelegate';

const WINDOW_BLOCK = /\n#if os\(iOS\) \|\| os\(tvOS\)\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n\s*factory\.startReactNative\([\s\S]*?\)\n#endif\n/;

function withSceneManifest(config) {
  return withInfoPlist(config, (config) => {
    config.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          { UISceneConfigurationName: 'Default Configuration', UISceneDelegateClassName: SCENE_DELEGATE }
        ]
      }
    };
    return config;
  });
}

function withFactoryProvider(config) {
  return withAppDelegate(config, (config) => {
    if (config.modResults.language !== 'swift') {
      throw new Error('with-scene-lifecycle: expected a Swift AppDelegate');
    }
    let contents = config.modResults.contents;
    if (contents.includes('ExpoReactNativeFactoryProvider')) return config;
    const declaration = 'class AppDelegate: ExpoAppDelegate {';
    if (!contents.includes(declaration) || !WINDOW_BLOCK.test(contents)) {
      throw new Error('with-scene-lifecycle: AppDelegate template changed; update the plugin');
    }
    contents = contents
      .replace(declaration, 'class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {')
      .replace(WINDOW_BLOCK, '\n    // The scene delegate (EXExpoAppSceneDelegate) creates the window and starts React Native.\n');
    config.modResults.contents = contents;
    return config;
  });
}

module.exports = function withSceneLifecycle(config) {
  return withFactoryProvider(withSceneManifest(config));
};
