# 文章浏览计数

这是 `kidmaomao/NotionNext` 的个人功能，使用自己的 MongoDB 保存累计数据。浏览次数显示在 Simple 主题的文章信息栏。

## 启用

在 **NotionNext 的 Vercel 项目** `notion-next-20250821` 中设置以下环境变量，然后重新部署。Twikoo 是另一个项目，其环境变量不会自动传给 NotionNext。

| 变量                                       | 值                                                | 范围               |
| ------------------------------------------ | ------------------------------------------------- | ------------------ |
| `NEXT_PUBLIC_ANALYTICS_SELF_HOSTED_ENABLE` | `true`                                            | Production         |
| `VISIT_STATS_MONGODB_URI`                  | MongoDB 连接字符串，可复用 Twikoo 的 MongoDB 服务 | Production，Secret |
| `VISIT_STATS_MONGODB_DATABASE`             | `notionnext_visits`                               | Production         |
| `VISIT_STATS_NAMESPACE`                    | `noginogi:visits:production:v1`                   | Production         |
| `VISIT_STATS_HASH_SECRET`                  | 随机生成的固定密钥                                | Production，Secret |

只有开关使用 `NEXT_PUBLIC_`。数据库地址、密码和密钥不得放入 Notion 配置表、浏览器脚本、代码仓库或聊天回复。密钥用于生成匿名标识，长期保持不变；更换密钥会使同一浏览器被视为新访客。未设置密钥时使用连接字符串作为密钥，因此建议显式设置。

MongoDB 需要支持事务的副本集（例如 MongoDB Atlas）。计数使用 `visit_stats_counters`、`visit_stats_windows`、`visit_stats_rates` 三个集合。复用现有连接时，数据库用户须有统计数据库的读写及建索引权限。

Preview 默认不写入统计。需要测试预览时，配置独立测试数据库和 namespace，再设置 `VISIT_STATS_ALLOW_PREVIEW=true`；不要给预览配置生产统计凭据。

## 统计口径

- 一次打开文章计一次。同一天内，同一浏览器五分钟内重复打开同一篇文章只计一次，按上海时间切换日期。
- 计数使用文章的 Notion 页面 ID。现有文章继续使用原来的计数记录。
- 浏览器发送文章 ID 和本地随机标识。服务端用 HMAC 处理随机标识和网络地址，供去重和限流使用。
- 每个浏览器每分钟最多 60 次请求，每个网络地址最多 240 次。
- MongoDB 事务将写入去重记录和累加计数一起提交。

开启后，Simple 文章信息栏切换为独立计数，同时停止原不蒜子统计脚本。未开启时保留既有行为。加载时显示占位提示；接口异常、未配置数据库或数据库权限不足时显示“暂不可用”，不把故障显示成 0 次。

打开文章时，浏览器发送一次计数请求，由同一个响应返回最新次数。五分钟内的本地缓存用于先显示最近取得的数字，数字更新时沿用翻牌动画。

旧不蒜子的累计次数不自动导入。若能取回原始数字，可另行制定一次性的初始化方案；启用本功能本身不会访问或清空旧统计服务。
