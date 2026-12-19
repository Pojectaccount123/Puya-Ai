// Android: build and package only arm64-v8a, the ABI of every phone that can run a 2B model.
// The prebuilt native libraries for other ABIs (ONNX Runtime, llama.cpp) are left out of the APK.
const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

module.exports = function withArm64Only(config) {
  config = withGradleProperties(config, c => {
    c.modResults = c.modResults.filter(p => !(p.type === 'property' && p.key === 'reactNativeArchitectures'));
    c.modResults.push({ type: 'property', key: 'reactNativeArchitectures', value: 'arm64-v8a' });
    return c;
  });
  return withAppBuildGradle(config, c => {
    if (!c.modResults.contents.includes('abiFilters "arm64-v8a"')) {
      c.modResults.contents = c.modResults.contents.replace(
        /defaultConfig\s*\{/,
        m => `${m}\n        ndk { abiFilters "arm64-v8a" }`,
      );
    }
    return c;
  });
};
