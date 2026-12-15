import { defineConfig } from "vitepress";

export default defineConfig({
  lang: "zh-CN",
  title: "CDE",
  description: "通过 HTTP API 创建、连接和操作云开发容器。",
  base: process.env.DOCS_BASE || "/",
  cleanUrls: true,
  themeConfig: {
    nav: [{ text: "快速入门", link: "/" }, { text: "API 参考", link: "/#api-参考" }],
    sidebar: [
      {
        text: "开始使用",
        items: [
          { text: "快速入门", link: "/" },
          { text: "选择模板", link: "/#选择模板" },
          { text: "创建容器", link: "/#创建容器" },
        ],
      },
      {
        text: "使用容器",
        items: [
          { text: "执行命令", link: "/#执行命令" },
          { text: "连接容器", link: "/#连接容器" },
          { text: "生命周期", link: "/#生命周期" },
          { text: "API 参考", link: "/#api-参考" },
          { text: "问题排查", link: "/#问题排查" },
        ],
      },
    ],
    search: { provider: "local" },
    outline: { label: "本页内容", level: [2, 3] },
    sidebarMenuLabel: "目录",
    returnToTopLabel: "返回顶部",
  },
});
