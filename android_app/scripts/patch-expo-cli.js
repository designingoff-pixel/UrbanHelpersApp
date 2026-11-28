const fs = require('node:fs');
const path = require('node:path');

const targetFile = path.join(__dirname, '..', 'node_modules', '@expo', 'cli', 'build', 'src', 'start', 'server', 'metro', 'externals.js');
if (fs.existsSync(targetFile)) {
  let content = fs.readFileSync(targetFile, 'utf8');
  if (!content.includes('!x.includes(":")')) {
    content = content.replace(
      '!["sys"].includes(x)',
      '!["sys"].includes(x) && !x.includes(":")'
    );
    content = content.replace(
      '![\n            "sys"\n        ].includes(x)',
      '![\n            "sys"\n        ].includes(x) && !x.includes(":")'
    );
    fs.writeFileSync(targetFile, content, 'utf8');
    console.log('[patch-expo-cli] Patched @expo/cli externals.js for Windows Node compatibility.');
  }
}

// Patch 2: Disable foojay-resolver-convention in @react-native/gradle-plugin
// This prevents Gradle build failures from 403 Forbidden on repo.maven.apache.org (gson:2.9.1)
const gradlePluginSettings = path.join(__dirname, '..', 'node_modules', '@react-native', 'gradle-plugin', 'settings.gradle.kts');
if (fs.existsSync(gradlePluginSettings)) {
  let gradleContent = fs.readFileSync(gradlePluginSettings, 'utf8');
  if (gradleContent.includes('plugins { id("org.gradle.toolchains.foojay-resolver-convention")')) {
    gradleContent = gradleContent.replace(
      'plugins { id("org.gradle.toolchains.foojay-resolver-convention").version("0.5.0") }',
      '// plugins { id("org.gradle.toolchains.foojay-resolver-convention").version("0.5.0") }'
    );
    fs.writeFileSync(gradlePluginSettings, gradleContent, 'utf8');
    console.log('[patch-expo-cli] Patched @react-native/gradle-plugin/settings.gradle.kts (disabled foojay-resolver-convention).');
  }
}
