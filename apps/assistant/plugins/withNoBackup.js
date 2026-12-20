// Nothing of the app's goes into backups or to a new phone: not the Gemini key (it is encrypted with a key
// that never leaves this phone, so a copy would be useless anyway), not the settings, not the speech models.
// allowBackup="false" stops cloud backups; on Android 12 and later, transfers to a new phone are stopped by
// data extraction rules that exclude everything.
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const DOMAINS = ['root', 'file', 'database', 'sharedpref', 'external', 'device_root', 'device_file', 'device_database', 'device_sharedpref'];
const excludeAll = DOMAINS.map(d => `    <exclude domain="${d}" path="." />`).join('\n');
const RULES = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${excludeAll}
  </cloud-backup>
  <device-transfer>
${excludeAll}
  </device-transfer>
</data-extraction-rules>
`;
const OLD_RULES = `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
${excludeAll.replace(/ {4}/g, '  ')}
</full-backup-content>
`;

module.exports = config => {
  config = withDangerousMod(config, ['android', async c => {
    const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'no_backup_rules.xml'), RULES);
    fs.writeFileSync(path.join(dir, 'no_full_backup.xml'), OLD_RULES);
    return c;
  }]);
  return withAndroidManifest(config, c => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app.$['android:allowBackup'] = 'false';
    app.$['android:fullBackupContent'] = '@xml/no_full_backup';
    app.$['android:dataExtractionRules'] = '@xml/no_backup_rules';
    return c;
  });
};
