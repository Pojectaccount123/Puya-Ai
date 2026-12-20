// app.json, plus the version code of each Google Play upload, which comes from the build (VERSION_CODE).
module.exports = ({ config }) => ({
  ...config,
  android: { ...config.android, versionCode: Number(process.env.VERSION_CODE || 1) },
});
