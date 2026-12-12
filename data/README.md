# 统一国家数据

`countries.json` 是唯一可编辑的国家记录数据源，不从外部服务实时读取法律数据。地球另外使用 `world-countries-50m.json` 的几何边界；它不包含或覆盖国家年份。地图来源、匹配规则和版本见 `MAP-SOURCES.md`。

`local/` 是两个 JSON 的自动生成预览副本，用于浏览器直接打开 HTML 的场景。运行 `node scripts/build-local-data.cjs` 更新，或加 `--check` 检查一致性；不要手工维护第二份数据。HTTP / HTTPS 访问仍读取原始 JSON，本地脚本不会掩盖服务器的数据加载错误。

- 范围：End Corporal Punishment Countdown 名录截至2025年的70条国家记录（按来源范围），不合并其另列的 nations 和 territories。
- 核对日期：2026-12-11。该日期表示本次查看来源的时间，不代表所有国家报告都更新到了这一天。
- `banYear`：Countdown 使用的记录年份；它并不是所有国家一律采用的通过日或生效日年份。已知生效信息另记为 `effectiveDate` 或 `effectiveYear`。
- 地区与代码：69条匹配 UN M49；Kosovo 按原名录保留，`id: XKX` 为项目代码，`iso2`、`iso3`、`m49` 为 null，Europe 为项目分类。
- 每条记录包含名称、别名、稳定 id、地区、年份、来源、核对日期、说明和本地国旗路径；只有原稿中的瑞典记录带照片。
- 详情中的常规简介依据名录事实生成；没有给未逐一研究的国家编造具体法条。特殊记录另带已核对的来源差异或生效说明。

元数据记录了来源角色、五条研究表差异、原稿保加利亚年份修正，以及下载来源表的 SHA-256 摘要。原始 HTML 仅在被 Git 忽略的 `tmp/data-audit/` 留作本次核对材料。

完整方法和差异见 `docs/PHASE-4.md`。编辑数据后运行 `node --test tests/country-model.test.cjs`，并用本地预览检查页面；不要手改图表的运行时数字。
