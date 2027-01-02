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
    },
    workboxOptions: {
      // 单页应用：子路由的导航请求由预缓存的 index.html 响应，直接打开或刷新深层链接（含离线）都能进入应用。
      navigateFallback: 'index.html',
      // 换版后立即接管，不需要关闭全部标签页才会更新。
      skipWaiting: true,
      clientsClaim: true
    }
  }
});
