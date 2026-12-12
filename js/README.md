# Phase 4/5 JavaScript

`country-model.js` 是独立的数据处理层：校验、名字标准化、搜索、排序、年代汇总、统计与并列排名。它不读写页面，可用 Node 的内置测试工具检查。

`app.js` 是页面层：通过 `data-loader.js` 读取国家数据，更新首页摘要、列表、搜索结果、国家详情与图表。它使用原生 DOM、事件监听、URLSearchParams 和 History API，并通过 `CountryGlobe` 的简单接口同步地图。只有地图页加载 D3，没有框架或运行时外部 API。

`globe-model.js` 负责数字代码与边界匹配，以及年份所属的颜色组，可独立运行 Node 测试。`globe.js` 读取本地边界，用 `vendor/` 中固定版本的 D3 和 TopoJSON Client 画 SVG 正射地球、旋转、缩放，并处理鼠标、触摸和键盘选择。地球只通过回调请求选择国家，由 `app.js` 统一更新详情和浏览历史；搜索再调用 `setSelectedCountry` 把国家转到地球正面。地图失败时搜索和详情继续可用。

所有外部数据文字使用 `textContent` 写入页面。数据没有通过校验时，控件保持禁用，显示重试入口；没有 JavaScript 时保留导航和 HTML 预览。

`data-loader.js` 在 HTTP / HTTPS 下读取源 JSON；在 `file:` 下按需载入 `data/local/` 的经典脚本。两条路径最终提供相同结构的数据，继续经过原来的校验和页面逻辑。生成文件由 `scripts/build-local-data.cjs` 从源 JSON 自动构建，测试检查其一致性。因此直接双击 HTML 也能使用全量交互；源文件变化后需要重新生成本地副本。详见项目 README。
