# VoiceMemo Pitch Viewer

[English](README.en.md)

在浏览器里看见一段声音的音高走向。导入语音备忘录或普通音频，查看逐帧 F0、音名、音分偏差，并把 SRT / VTT 字幕区间与音高统计对齐。

音频解码、音高检测、字幕计算和 CSV 生成全部在本地浏览器完成。没有上传接口，没有分析服务器，也不依赖云端 API。

> 这是原 macOS / PySide6 应用的 Web 重构主版本。旧桌面实现作为归档保留在 `desktop-legacy/`，不再作为主要维护目标。

## 功能

- 导入 `.m4a`、`.wav`、`.mp3`，支持点击、拖放和键盘打开
- Web Worker 内运行 FFT 加速的 YIN 基频检测，不阻塞界面
- 播放、暂停、拖动跳转，曲线游标与播放时间同步
- 显示当前音符、Hz、cents 偏差、检测置信度和音准尺
- Canvas 音高曲线，支持滚轮缩放、拖动平移、点击定位、双击恢复全曲
- 波形概览、字幕区间色带和当前区间高亮
- 导入 UTF-8、GB18030 或西文编码的 SRT / VTT
- 导出逐帧音高 CSV 与字幕区间音高统计 CSV
- 自带一段合成音高示例，无需先准备音频
- 响应式布局，支持桌面和移动浏览器

## 本地运行

仓库没有运行时 npm 依赖，只需要 Node.js 20 或更新版本：

```bash
npm test
npm run dev
```

打开 `http://127.0.0.1:4173`。

构建静态站点：

```bash
npm run build
```

构建结果位于 `dist/`，可部署到任意静态托管。ChatGPT Sites 的托管清单示例见 `.openai/hosting.example.json`；部署时复制为自己的 `.openai/hosting.json` 并填入项目 ID。

## 使用

1. 打开或拖入一段音频。文件上限为 30 分钟、180 MB。
2. 等待浏览器完成解码与本地 F0 分析。
3. 播放或用鼠标定位；滚轮缩放曲线，拖拽平移，双击恢复全曲。
4. 可选导入 SRT / VTT，查看每条字幕区间的平均音高、音域和有声比例。
5. 导出 `*_pitch.csv` 或 `*_subtitle_pitch_stats.csv`。

快捷键：

- `Space`：播放 / 暂停
- `←` / `→`：后退 / 前进 2 秒
- `Shift + ←` / `Shift + →`：后退 / 前进 10 秒
- `⌘ O` / `Ctrl O`：打开音频

## 隐私模型

- 音频通过 `File` + Web Audio 读取，不会发起网络上传。
- 浏览器 Worker 只接收内存中的单声道分析信号，分析结束后由垃圾回收释放。
- Site 的 CSP 禁止外部脚本、外部连接和表单提交。
- 仓库不包含真实语音、个人字幕或用户数据；内置示例是程序生成的合成音。

隐私承诺不等于对浏览器或操作系统本身的安全保证。若未来接入云端识别，必须作为显式、可关闭的独立功能，并在发送前说明数据内容与目标。

## 音高检测

Web 版按以下流程运行：

1. 使用 `AudioContext.decodeAudioData()` 解码文件。
2. 通过 16 kHz 单声道 `OfflineAudioContext` 做带宽限制和下采样。
3. 在 Web Worker 中以 2048 点窗口、20 ms 帧距运行 YIN。
4. 使用 FFT 计算自相关，把逐帧差值函数降到可用于长录音的复杂度。
5. 对结果做中值平滑和极短有声段清理，输出 F0、置信度和 RMS。

默认检测范围为 65–1100 Hz（约 C2–C6）。这是单声部工具，适合人声、哼唱与持续音；强烈伴奏、多人同时说话、气声和极低信噪比可能产生八度跳变或断点。

## 测试与检查

```bash
npm test
npm run build
```

测试覆盖音名与音分换算、YIN 对多种频率和富谐波信号的检测、SRT/VTT 解析、字幕统计、CSV 转义。

## 项目结构

```text
voice-memo-pitch-viewer/
  index.html               页面结构
  styles.css               响应式视觉系统
  src/
    app.js                 交互与状态编排
    audio.js               解码、降采样、示例生成
    pitch.js               YIN / FFT 基频检测
    pitch-worker.js        Web Worker 入口
    chart.js               音高曲线与波形概览
    notes.js               音高、音符、时间格式化
    subtitles.js           字幕解析与区间统计
    csv.js                 CSV 导出与下载
  tests/                   Node 内置测试
  scripts/                 静态构建与本地服务器
  desktop-legacy/          原 PySide6 桌面版归档
```

## 原桌面版为何归档

原应用代码虽然有完整功能，但仓库化状态不适合直接开源：

- 源码只存在于 `.app` 包内，`~/Developer/VoiceMemoPitchViewer` 实际为空目录
- `.app` 自带约 2.9 GB 虚拟环境，不适合进入 Git
- 依赖只有宽范围版本约束，缺少锁文件、测试、CI 和许可证
- PySide6 的 LGPL 分发与 Qt 插件打包需要额外合规说明
- 桌面打包、ffmpeg 解码与 macOS 启动器维护成本明显高于 Web 版

归档代码只用于保留实现参考，未包含虚拟环境和构建产物。详见 `desktop-legacy/README.md`。

## 浏览器支持

建议使用最新版 Chrome、Edge 或 Safari。浏览器需要支持：

- Web Audio API
- `AudioContext.decodeAudioData`
- `OfflineAudioContext`
- ES Modules 和 Module Worker
- Canvas 2D

不同浏览器支持的音频编码略有差异。若 M4A 无法解码，可先转为 WAV 或 MP3。

## 贡献

请先阅读 `CONTRIBUTING.md`。安全相关问题请按 `SECURITY.md` 的方式私下报告。

## License

[MIT](LICENSE)
