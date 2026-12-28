# `styles/console/` — React 自有控制台样式

自 Vue `src/styles/{app,console-hub,ai-hub,ai-history}.css` **ownership 迁入**（P3），
构建不再依赖上级 Vue 样式。

| 文件 | 职责 |
| --- | --- |
| `tokens.css` | 色板 / 半径 / glass / layout / accent / 明暗主题变量 |
| `app.css` | shell、面板、表单、各业务页表面（体量大，后续按页裁剪） |
| `console-hub.css` | hub 布局、PageFill/Pinned、masthead |
| `ai-hub.css` / `ai-history.css` | AI 区样式（视觉微调另排期） |

**约定**：改视觉只动本目录；Vue 仓同名文件不再是 React 构建依赖。
完全切栈后再做「复刻原有视觉」的精细对齐。


### 只读标签

`Badge` 在所有页面使用同一套样式：普通信息用细边框 `outline` / `neutral`，辅助信息可用淡底 `secondary`，独立版本号用直角细边框 `version`，探测保留低强调度，警告淡染、严重错误才用实底。连接状态优先用 `StatusTone presentation="outline"`：在线用细边框、主题色圆点和文字，断开或探测保留可识别的标签。按钮、切换控件、可删除标签和代码路径不是只读标签，沿用各自的样式和交互。

### 路由私有样式

`home-route.css`、`charts-route.css`、`community-route.css`、`friends-groups-route.css`、
`plugin-store-route.css`、`logs-route.css` 与 `log-errors-route.css`
由相应的懒加载页面导入，不进 `main.tsx` 的入口样式。仅把能由页面选择器限定的规则放进这些文件；
若选择器还服务别页、弹层或共用工具栏，留在共用文件。拆分或调整顺序时，检查宽屏和窄屏的级联结果。
