# The World Is Moving Forward

SI 539 Final Project · Phase 6 本地检查记录。视觉设计来自用户在 SI 616 中完成的 Figma 项目。

**Phase 6 本地技术检查与修复已完成。** 用户已补充说明课程后续允许使用 AI，本项目按该最新规定继续，不再将旧版 syllabus 的 AI 限制列为提交阻碍。代码、测试和文档中的 AI 辅助及第三方来源仍如实记录。检查结果见 [Phase 6 记录](docs/PHASE-6.md)，报告、真实工时、展示、人工实测与部署等剩余事项见 [提交核对清单](docs/SUBMISSION-CHECKLIST.md)。尚未推送或发布。

## 打开网站

直接打开 `index.html` 即可使用已附带的本地预览数据，包括国家列表、搜索排序、详情和交互地球。也可以在此目录运行 `python -m http.server 8000 --bind 127.0.0.1`，然后打开 `http://localhost:8000`；停止服务器用 Ctrl+C。网站不需要 npm 安装，发布到普通静态网站托管也可运行。

通过网站地址访问时仍读取原始 JSON；直接双击 HTML 时改为读取从同一 JSON 自动生成的 `data/local/` 预览脚本，避免浏览器对本地 JSON 的读取限制。关闭 JavaScript 时保留导航和静态文字预览，交互功能需要 JavaScript。

编辑 `data/countries.json` 或地图边界后，运行 `node scripts/build-local-data.cjs` 更新本地预览副本，再刷新页面；`node scripts/build-local-data.cjs --check` 可检查副本是否与源文件一致。不要手改生成文件。已附带生成结果，因此仅打开网站不需要运行此命令。

## 文件说明

| 文件 / 目录 | 作用 |
| --- | --- |
| `index.html` | 首页气泡与摘要，数字从统一数据计算 |
| `map.html` | D3 交互地球、国家搜索和70个国家的来源详情 |
| `chart.html` | 由国家年份汇总的年代气泡图和文字数值 |
| `list.html` | 全量国家列表、实时搜索、年份／名称／地区排序 |
| `about.html` | 项目背景、研究来源、阅读指南、数据说明与设计署名 |
| `css/style.css` | 设计变量、字体、共享组件、响应式布局 |
| `assets/fonts/` | Ubuntu Light / Regular / Medium 本地字体和 UFL 许可 |
| `assets/images/` | Figma 导出的地图、八面国旗与瑞典详情照片 |
| `assets/icons/` | Figma 导出的返回、列表箭头与详情顶部装饰线 |
| `assets/flags/` | 补齐国家使用的62个本地 SVG 国旗及 MIT 许可 |
| `data/countries.json` | 唯一国家记录数据源，含70条记录、来源和核对说明 |
| `data/world-countries-50m.json` | 本地 World Atlas 2.0.2 世界边界，与国家记录分开维护 |
| `data/local/` | 从两个 JSON 自动生成的直接打开 HTML 用预览脚本 |
| `scripts/build-local-data.cjs` | 生成／校验预览脚本，JSON 仍为唯一可编辑数据源 |
| `data/MAP-SOURCES.md` | 地图来源、版本、匹配规则和文件摘要 |
| `js/country-model.js` | 与页面分离的数据校验、搜索、排序和统计 |
| `js/data-loader.js` | 根据打开方式选择源 JSON 或生成的本地预览数据 |
| `js/globe-model.js` | 地图边界匹配与年份配色分组 |
| `js/globe.js` | SVG 地球、旋转、缩放和国家选择；沿用共享详情状态 |
| `js/vendor/` | 固定版本的本地 D3 / TopoJSON Client 和许可证 |
| `js/app.js` | 数据加载、页面更新、国家详情、URL 和浏览历史 |
| `tests/country-model.test.cjs` | Node 内置测试，无额外测试依赖 |
| `tests/globe-model.test.cjs` | 70国边界匹配、年份分组和异常检查 |
| `tests/local-data.test.cjs` | 防止本地预览副本与源 JSON 不一致 |
| `tests/local-preview.cjs` | 直接打开 HTML 时的全部国家详情与交互检查 |
| `docs/PHASE-2.md` | 代码讲解、设计取值、实现取舍和课程工作记录建议 |
| `docs/PHASE-3.md` | 本阶段的页面变化、SVG 弧形文字说明、验证和已知限制 |
| `docs/PHASE-4.md` | Phase 4 数据核对、实现讲解和测试记录 |
| `docs/PHASE-5.md` | 当前地球实现、代码阅读路线、验证和限制 |
| `docs/PHASE-6.md` | 本轮实际修复、检查结果、验证器限制和新发现的课程AI规定 |
| `docs/SUBMISSION-CHECKLIST.md` | 个人决策与提交缺项；不代写报告或工时 |

## 响应式规则

- 默认：单列内容，Home 与四项切换栏共同置于与页面同色的浅色吸顶栏中；窄屏或文字放大时自动换行。
- ≥768px：增加留白，调整内容最大宽度；列表示例可变成两列。
- ≥1024px：首页、地图、图表、列表和 About 使用适合内容的双列布局，保持浅色吸顶导航。

所有页面共享同一个样式文件。导航结构在五个 HTML 中保留为可直接阅读的静态标记，只有当前页的 `aria-current="page"` 不同。Home 在首页标为当前页，其他页面在对应导航项标为当前页。导航滚动时停留在顶部，使用与页面背景一致的浅色全宽底，控件组上下留白对称，保留棕色切换栏。页面按实际顶栏高度预留锚点滚动距离，避免定位到的标题被遮住。

## 当前范围

保留 Phase 3 的颜色、Ubuntu 字体、弧形标签、国旗窗口、面板与两个响应式断点。列表、国家详情、首页摘要和图表现在共享一个 JSON 文件；图表数值与圆形大小由数据计算，不再维护几份独立数字。

列表搜索支持英文名称、别名和国家代码；三种排序可与搜索组合。国家详情有独立链接，比如 `map.html?country=BGR#country-details`。地图页也可搜索、选择国家，浏览器前进后退会恢复选择。加载失败、无结果、未知国家与重试都有明确状态；数据通过校验后才启用控件。

国家详情顶部的灰色把手只在手机视图（不足768px）显示，可点按或向下滑动关闭，键盘 Escape 也可关闭。关闭后焦点返回地球，重新选择国家会再次打开详情。平板和桌面隐藏把手，并保持当前国家详情可见。

采用 [End Corporal Punishment Countdown](https://endcorporalpunishment.org/countdown/) 截至2025年的70条记录，核对日期2026-12-11。年份表示该来源的记录年份，不等于每条法律的通过日或生效日；已知生效信息另列。原稿保加利亚改为2000年，并记录与原始研究表的五条年份差异。六个年代汇总为1、3、4、20、30、12。

地图已改为 D3 正射投影地球，默认展示瑞典，初始位置会让当前国家居中。可拖动、用方向按钮或键盘旋转，按钮与 + / − 键缩放；Home 或 Reset view 恢复欧洲视角。搜索、点击、深链接和前进后退共用国家选择；小国有放大点击标记。十档颜色从既有 Figma 变量读取，灰色表示未收录，不能解释为没有禁令。地图和库均在本地，不依赖运行时 CDN。原稿插图仅在无 JavaScript 或地图加载失败时保留为明确标注的预览。

Figma 没有提供独立 About 成稿，因此该页沿用原稿字体、颜色、留白和卡片样式补齐内容。没有把其他页面截图当作实现素材。

## 设计来源

- [Desktop · 128:1030](https://www.figma.com/design/KDVRm6HCZdiGIns17HXfsJ/SI520-616-Graphic-Design?node-id=128-1030)
- [Mobile · 76:1275](https://www.figma.com/design/KDVRm6HCZdiGIns17HXfsJ/SI520-616-Graphic-Design?node-id=76-1275)
- [Design manual · 95:3005](https://www.figma.com/design/KDVRm6HCZdiGIns17HXfsJ/SI520-616-Graphic-Design?node-id=95-3005)

## 学术诚信与 Git

本次 HTML/CSS 由 Codex 按用户设计生成并检查，不能描述成完全独立手写代码。请依据课程 AI 政策如实披露，亲自阅读、修改并理解实现；实际学习与调试时间由你记录，本项目未填写或推算个人工时。

Phase 6 检查中读到了旧版 syllabus 的 AI 限制；用户随后明确补充课程已允许 AI 使用，因此以该后续说明为准。区分自己的视觉设计、技术决策与修改、AI 辅助和第三方资源，按实际情况说明贡献；不以自动检查代替个人工时、学习经历或最终评分。

Phase 4/5 的数据整理、JavaScript 和测试同样为 AI 辅助工作。可从 `docs/PHASE-4.md`、`docs/PHASE-5.md` 的代码阅读路线开始，亲自解释各个数据操作、地理匹配和事件处理。不要把调用 D3 库的方法描述成自己实现了投影数学。

Phase 2 开始时 Dashboard 为空，未发现本地 `.git`。后续阶段延续现有文件；未初始化、连接、提交或推送 Git 仓库，也没有改动远程仓库。

## 检查数据逻辑

运行 `node --test tests/*.test.cjs` 可检查数据逻辑。浏览器检查的实际记录及复查方式见 `docs/PHASE-4.md`、`docs/PHASE-5.md`、`docs/PHASE-6.md`；相关测试同样记录为 AI 辅助工作。临时检查材料位于 Git 忽略的 `tmp/`，不参与网站运行。
