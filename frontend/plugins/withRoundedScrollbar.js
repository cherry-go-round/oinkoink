// 안드로이드 스크롤바 막대를 끝이 둥근 모양으로 바꾼다(QA -686).
// 앱 테마(AppTheme)에 막대 그림을 걸어서, 앱 안의 모든 스크롤바에 한 번에 적용된다. 다른 앱에는 영향이 없다.
// 네이티브 설정이라 바꾼 뒤에는 앱을 다시 빌드해야 보인다. iOS는 기본 막대가 이미 둥글어 건드리지 않는다.
const fs = require('node:fs');
const path = require('node:path');

const { AndroidConfig, withAndroidStyles, withDangerousMod } = require('expo/config-plugins');

const DRAWABLE_NAME = 'rounded_scrollbar_thumb';

// 모서리 반지름을 막대 굵기보다 크게 주면 양 끝이 반원이 된다. 색은 기본 막대처럼 옅은 회색이다.
const THUMB_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <corners android:radius="100dp" />
  <solid android:color="#8098A0AA" />
</shape>
`;

function withThumbDrawable(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const drawableDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app/src/main/res/drawable',
      );
      fs.mkdirSync(drawableDir, { recursive: true });
      fs.writeFileSync(path.join(drawableDir, `${DRAWABLE_NAME}.xml`), THUMB_XML);
      return modConfig;
    },
  ]);
}

function withThumbTheme(config) {
  return withAndroidStyles(config, (modConfig) => {
    let styles = modConfig.modResults;
    for (const name of ['android:scrollbarThumbVertical', 'android:scrollbarThumbHorizontal']) {
      styles = AndroidConfig.Styles.assignStylesValue(styles, {
        add: true,
        parent: AndroidConfig.Styles.getAppThemeGroup(),
        name,
        value: `@drawable/${DRAWABLE_NAME}`,
      });
    }
    modConfig.modResults = styles;
    return modConfig;
  });
}

module.exports = function withRoundedScrollbar(config) {
  return withThumbTheme(withThumbDrawable(config));
};
