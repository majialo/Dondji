# 原网站替换及授权清单

原站的主页面、帮助页、群二维码页、样式、语言包、打包脚本、维护者介绍与发布信息、下载组件、刷写及读写模块、访问统计和第三方网络依赖均已审查。核对了原站的运行事例和 `ee9d65b5` 固件源码。固件源码决定新工具的布局、字段和可写边界。

| 内容 | 处理 |
| --- | --- |
| `docs/index.html` | 改为 Fusion CPS 入口，完整界面位于 `docs/cps/` |
| `help.html`、`wechat-group.html`、`css/`、`js/`、旧 `package.json` | 删除由新工作台替代的 HTML、CSS、脚本、混淆产物与原构建流程 |
| 捐赠表、支付与群二维码、原站宣传外链 | 从应用移除，删除 `data/donations.csv` 和三张相关图片 |
| Busuanzi、SheetJS、SortableJS、Marked、DOMPurify CDN 及远端发布列表请求 | 从应用删除，Excel 导入导出使用随文件分发的 ExcelJS 4.4.0 |
| 固件、中文字库、说明书、LCD 验收截图、历史官方固件及存档 | 保留。两份中文字库文件分别用于生成流程及浏览器下载。旧说明书 Markdown 保留原图并修正相对路径。 |
| 协议封装及 Bootloader 命令 | 依据旧站成熟流程和固件实现独立分层，保留 BD1AHN、muzkr 和 Dual Tachyon 的相关版权声明，附 Apache 2.0 授权和 NOTICE |
| ExcelJS | 取自 npm `exceljs@4.4.0`，使用发布包的 `dist/exceljs.min.js`，移除指向未分发源映射的注释。包完整性 `sha512-XctvKaEMaj1Ii9oDOqbW/6e1gXknSY4g/aLCDicOXqBE4M0nRWkUu0PTp++UPNzoFY12BNHMfs/VadKIS6llvg==`，许可证及分发包内嵌的声明随文件保留。 |

## 核心流程对照

| 原站流程 | Fusion CPS |
| --- | --- |
| 串口连接、配置和信道读写 | 按 Fusion 布局识别，配置先读后写，完整扫描 1,024 个槽位，写前备份差异与完整回读 |
| 旧表格导入导出与功率选项 | CSV、XLSX 及旧站中文表头导入，六档功率按当前固件解码 |
| 扫描与通讯录 | 24 个列表及全部列表模式，浏览器别名。MDC 通讯录可编辑、导出和导入 CSV。 |
| 选固件刷写 | 可刷交付的 Fusion Dev0.4 和 Dev0.5 BIN，校验长度、SHA-256 与 Bootloader 应答 |
| 字库与开机图 | 字库 v2 结构检查与读回。开机图可转换、预览、读取和写入。 |
| 校准及配置单文件备份 | Fusion 配置完整映像及校准独立备份。旧原始配置 BIN、通用校准恢复、校准编辑及公共样例校准写入不开放。 |
| 捐赠、群、访问统计、固件宣传和远程发布列表 | 应用资源与帮助链接保留必要的同源静态文件。 |

历史站点仍可在 Git 中从交付基准查看。嵌入式源代码、固件交付 BIN 和字库 BIN 沿用当前分支内容。
