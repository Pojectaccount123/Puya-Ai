// app.json, plus two things that come from the build:
// APP_VARIANT=test names the app "MeiteiLon Assistant (test)" (a build that answers with an App Check
// debug token typed into Settings, to try before Google Play); VERSION_CODE numbers each Play upload.
module.exports = ({ config }) => {
  const test = process.env.EXPO_PUBLIC_APP_VARIANT === 'test';
  const versionCode = Number(process.env.VERSION_CODE || 1);
  return {
    ...config,
    name: test ? 'MeiteiLon Assistant (test)' : config.name,
    android: { ...config.android, versionCode },
  };
};
