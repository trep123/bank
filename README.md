# 题库 · 前端简易题库系统

一个纯静态的在线刷题系统：**题库用 SQLite 数据库（`data/bank.db`）存储，浏览器端通过 [sql.js](https://github.com/sql-js/sql.js)（WebAssembly）直接读取，用户账号也在同一个数据库的 `users` 表里，密码经 PBKDF2-SHA256 加盐哈希**。无需后端、无需构建，可直接部署到 GitHub Pages。

## ✨ 功能

- **登录**：账号由管理员通过脚本分配，支持「7 天内自动登录」
- **顺序练习**：自动记住上次做到的位置，随时继续
- **随机练习**：打乱题目顺序
- **即时反馈**：作答后立即显示对错、正确答案与解析；单选/判断点选即提交，多选勾选后提交
- **模拟考试**：自定义题量、时长、及格分；倒计时（最后 5 分钟变色提醒），时间到自动交卷；可标记题目；刷新页面可续考
- **成绩分析**：分数环、题型正确率、答题回顾（全部 / 错题 / 未答 / 答对筛选）
- **错题本**：答错自动收录，在错题本中答对自动移出
- **收藏**：收藏重点题目单独练习
- **背题模式**：直接显示正确答案与解析；可开启「遮住答案」先回忆再翻开；标记「已掌握」，按 全部 / 未掌握 / 错题 / 收藏 分组背；各分组自动记住进度；手机可左右滑动切题
- **考试记录**：成绩走势图、平均分、通过率
- **体验**：亮色/暗色主题、手机适配（答题卡底部抽屉）、键盘快捷键

### 键盘快捷键

| 按键 | 作用 |
| --- | --- |
| `A`–`D` 或 `1`–`4` | 选择选项 |
| `Enter` | 提交答案 / 下一题（练习） |
| `←` `→` | 上一题 / 下一题 |
| `F` | 收藏（练习） |
| `M` | 标记（考试） |
| `空格` | 显示答案 / 下一题（背题） |
| `S` | 标记已掌握（背题） |
| `H` | 开关「遮住答案」（背题） |

## 🚀 运行

由于浏览器的安全限制（`fetch` 读取数据库与 WASM、Web Crypto 加密校验），**不能直接双击打开 `index.html`**，需要通过 HTTP 访问：

```bash
# 任选其一
python -m http.server 8080
npx serve .
```

然后打开 <http://localhost:8080>。

### 部署到 GitHub Pages

仓库 **Settings → Pages → Build and deployment**，Source 选 `Deploy from a branch`，分支选 `main`、目录选 `/ (root)`，保存后访问 `https://<用户名>.github.io/bank/`。

### 默认账号

管理员账号 `Admin`，密码请向管理员索取。可用下方脚本修改。

## 👤 用户管理

用户存放在 `data/bank.db` 的 **`users`** 表，用脚本管理（只需 Python 3）：

```bash
python tools/adduser.py zhangsan MyPass123 "张三"         # 添加或修改密码（默认角色 user）
python tools/adduser.py lisi MyPass123 "李四" admin       # 指定角色
python tools/adduser.py --disable zhangsan                # 停用账号（--enable 恢复）
python tools/adduser.py --remove zhangsan                 # 删除用户
python tools/adduser.py --list                            # 查看用户
```

脚本会生成随机盐并计算哈希写入数据库，提交 `data/bank.db` 即可生效。

| 列 | 说明 |
| --- | --- |
| `username` | 登录名，主键，不区分大小写 |
| `name` | 显示名称 |
| `role` | `admin` / `user` |
| `salt` / `hash` | 16 字节随机盐、PBKDF2-SHA256 结果（hex）。**不要手工改**，改密码请用脚本 |
| `iterations` | 迭代次数，默认 100000 |
| `disabled` | `1` = 停用，`0` = 正常（也可在 DB Browser 里直接改） |

## 🗂️ 题库存储：SQLite

所有题库和用户都在一个 SQLite 文件 **`data/bank.db`** 里，配图和导出文件仍是普通文件：

```
data/
├── bank.db                        ← 全部题库与用户（banks / questions / users 表）
├── banks/
│   └── <id>/img/p012_1.jpeg …     ← 各题库配图
└── exports/<id>.docx / <id>.pdf   ← 可选：导出下载用的 Word / PDF
```

### 表结构

**`banks`**（一行一个题库，首页按 `sort` 从小到大排列）

| 列 | 说明 |
| --- | --- |
| `id` | 题库 id，小写字母、数字和 `-`（如 `hcip-h12-222`），配图目录、导出文件同名 |
| `sort` | 排序号，现有题库为 10、20、30… |
| `title` / `description` | 标题、简介（简介里的题量需手动更新） |
| `icon` / `color` | 卡片短文字、主题色 |
| `image_base` | 配图目录，相对 `data/banks/`，如 `h3c-gb0-372/img/` |
| `exam` | JSON：`{"count":60,"duration":120,"passScore":80}` |
| `scores` | JSON：`{"single":1,"multiple":2,"judge":1,"fill":1}` |
| `meta` | JSON：题库特性，如 `{"math":true}`（JSON 里写 `"math": true`） |
| `exports` | JSON，可空：`{"docx":"data/exports/<id>.docx","pdf":"…","docxSize":95575,"pdfSize":553034}` |

**`questions`**（一行一道题，主键 `bank_id + qid`）

| 列 | 说明 |
| --- | --- |
| `bank_id` | 所属题库 id |
| `seq` | 顺序练习时的题目顺序 |
| `qid` | 题目 id，题库内唯一。**发布后请勿改动**，错题、收藏、进度都依赖它 |
| `type` | `single` 单选 / `multiple` 多选 / `judge` 判断 / `fill` 填空 / `calc` 计算 / `essay` 解答 |
| `chapter` | 章节，可空 |
| `question` | 题干，可用反引号写 `行内代码`，`\n` 换行 |
| `options` | JSON 数组，最多 10 项；判断题可为 `[]`（默认「正确 / 错误」） |
| `answer` | JSON 值：单选 `"B"`、多选 `"ABD"`、判断 `true`/`false`、填空 `"文本"`（不区分大小写，可用竖线分隔多个可接受答案，也可写成数组）；也支持下标数组 `[0,2]` |
| `analysis` | 解析，可空 |
| `images` | JSON 数组，配图文件名，如 `["p012_1.jpeg"]` |

### 修改题库的两种方式

**方式一：图形界面直接改**——用 [DB Browser for SQLite](https://sqlitebrowser.org/) 打开 `data/bank.db`，在「浏览数据」里改题干、答案、解析，或新增行，然后「写入更改」。JSON 列（`options`、`answer`、`images` 等）要保持合法 JSON，例如字符串要带双引号：`"B"`。

**方式二：导出成 JSON 编辑后再导入**（适合批量修改、新增整个题库），只需 Python 3：

```bash
python tools/bankdb.py list                      # 查看题库与题量
python tools/bankdb.py export hcia-ai            # 导出到 data/json/hcia-ai.json
#   …用编辑器修改 data/json/hcia-ai.json …
python tools/bankdb.py import data/json/hcia-ai.json   # 覆盖写回数据库
python tools/bankdb.py export-all                # 全部导出到 data/json/
python tools/bankdb.py import-all                # 从 data/json/ 全部导回
python tools/bankdb.py remove <id>               # 删除题库
```

`data/json/` 只是临时编辑目录，已加入 `.gitignore`，不会提交。

### 新增一个题库

1. 照下面格式写一个 JSON 文件（一个文件 = 一个题库）：
   ```json
   {
     "id": "h3c-gb0-372", "sort": 60,
     "title": "H3CSE-RS GB0-372 高级路由交换技术1",
     "description": "共 405 题：单选 107 · 多选 289 · 填空 9，含拓扑配图",
     "icon": "372", "color": "#e11d48",
     "imageBase": "h3c-gb0-372/img/",
     "exam":   { "count": 60, "duration": 120, "passScore": 80 },
     "scores": { "single": 1, "multiple": 2, "fill": 1 },
     "exports": { "docx": "data/exports/h3c-gb0-372.docx", "pdf": "data/exports/h3c-gb0-372.pdf", "docxSize": 1345147, "pdfSize": 2010735 },
     "questions": [
       { "id": "1-1", "type": "single", "chapter": "STP", "question": "题干", "options": ["A 项", "B 项", "C 项", "D 项"], "answer": "B", "analysis": "解析", "images": ["p012_1.jpeg"] },
       { "id": "1-2", "type": "multiple", "question": "题干", "options": ["…", "…", "…", "…"], "answer": "ABD", "analysis": "解析" },
       { "id": "1-3", "type": "judge", "question": "题干", "answer": true, "analysis": "解析" }
     ]
   }
   ```
   `imageBase`、`exports`、`chapter`、`images`、`analysis` 都可省略。
2. `python tools/bankdb.py import 文件.json`
3. 有配图就放进 `data/banks/<id>/img/`；有 Word / PDF 就放进 `data/exports/`。
4. 提交 `data/bank.db`（和图片）并 push 到 `main`，Pages 部署 1–2 分钟后刷新即可。站点在 Cloudflare 后面，如长时间不更新，可在 Cloudflare 清除 `data/bank.db` 的缓存。

## ✍️ 手写作答与数学题型

- **手写板**：填空、计算、解答题旁有「手写」按钮，写公式自动转成 LaTeX，写文字自动识别成文本，可修改后插入。识别完全在浏览器本机运行（ONNX Runtime Web），首次使用会下载约 34 MB（公式）或 29 MB（文字）模型，之后缓存离线可用。快捷键：`Ctrl+Enter` 识别、`Ctrl+Z/Y` 撤销重做、`P/E` 画笔/橡皮、`Esc` 关闭。
- **公式输入增强**：公式输入框、解答题、手写板结果框下有「公式工具」面板（常用符号、希腊字母、分数微分、根式角标、极限对数、三角函数、积分运算、大型运算、括号取整、数组矩阵、信号系统），点一下插入，带空位的模板光标自动落在第一个空位。输入 `\` 加命令会弹出补全（如输入 `\del` 列出 `\delta`、`\Delta`、`\delta(t)`…），`↑` `↓` 选择，`Tab` / `Enter` 补全，`Esc` 关闭；没有弹窗时 `Tab` 跳到下一个空的 `{}`。解答题里插入的公式会自动包上 `$…$`。代码在 `assets/js/texinput.js`。
- **公式排版**：题干、选项、解析里用 `\( 行内 \)`、`\[ 独立成行 \]` 写公式，用 KaTeX 渲染。题库 JSON 加 `"math": true` 后还支持 `$行内$`、`$$独立$$`（计算题、解答题始终支持）。
- **计算题 `calc`**：只填最终结果，按数学等价自动判分（`\frac{1}{2}`、`1/2`、`0.5` 视为相同；`\sqrt{12}` 与 `2\sqrt{3}` 相同）。`answer` 可写字符串或多个可接受答案的数组。可进入模拟考试。
- **解答题 `essay`**：逐行写解题步骤（公式行用 `$…$`，手写板可「插入并继续」），提交后显示参考答案 `answer`（多行字符串），自己判「答对 / 没答对」，没答对进错题本。需要自评，暂不进入模拟考试。

```json
{ "id": "c1", "type": "calc", "question": "计算 $\\int_0^{\\pi}\\sin x\\,dx$", "answer": ["2"], "analysis": "…" },
{ "id": "e1", "type": "essay", "question": "求曲线 $y=x^2$ 在 $(1,1)$ 处的切线方程。", "answer": "$y'=2x$\n$k=2$\n$y=2x-1$", "analysis": "评分要点…" }
```

数学类题库示例见 `ss-final`（信号与系统期末综合测试）：单选/填空用 `$…$` 写公式，公式型填空的 `answer` 用数组列出等价写法（如 `["$|F_n|$"]`，答案里含 `|` 时必须用数组），简答与多问计算题用 `essay`。手写板源码与构建方式见 `tools/inkpad/README.md`。

## 📁 目录结构

```
bank/
├── index.html
├── assets/
│   ├── css/style.css
│   ├── js/
│   │   ├── app.js      # 路由与页面
│   │   ├── auth.js     # 登录与 PBKDF2 校验
│   │   ├── bank.js     # 题库加载（sql.js 读取 SQLite）与规范化
│   │   ├── store.js    # 学习数据（localStorage）
│   │   └── utils.js
│   └── vendor/sqljs/   # sql.js 1.13.0（sql-wasm.js + sql-wasm.wasm，MIT）
├── data/
│   ├── bank.db         # SQLite 数据库：题库 + 用户与密码哈希
│   ├── banks/<id>/img/ # 题库配图
│   └── exports/        # 可选：题库导出的 docx / pdf
└── tools/
    ├── adduser.py      # 用户管理脚本
    └── bankdb.py       # 题库 SQLite 导入 / 导出脚本
```

## 🔒 安全说明

- 密码不以明文保存，使用 PBKDF2-SHA256 + 每用户随机盐 + 10 万次迭代，在浏览器中用 Web Crypto 校验。
- 这是**纯静态站点**：`bank.db`（含用户名与密码哈希）可以被直接下载，登录只是访问门槛，不能替代服务端鉴权。请设置足够强的密码，不要放入敏感内容。
- 练习进度、背题进度、已掌握、错题、收藏和考试记录保存在当前浏览器的 `localStorage` 中，按用户区分；换设备或清除浏览器数据后不会保留。
