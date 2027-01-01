const { defineConfig } = require("@vue/cli-service");
module.exports = defineConfig({
  transpileDependencies: true,
  publicPath: "/tweezel/",
  productionSourceMap: false,
  // PWA 插件默认注入的图标链接指向项目里不存在的文件，这里改为项目实际拥有的图标。
  pwa: {
    iconPaths: {
      faviconSVG: null,
      appleTouchIcon: 'img/icons/apple-icon-152x152.png',
      maskIcon: null,
      msTileImage: 'img/icons/ms-icon-144x144.png'
    }
  }
});
