# VoiceMemo Pitch Viewer

**See your voice. Understand your pitch.**

[English](README.en.md)

VoiceMemo Pitch Viewer 是一个免费、开源的人声音高可视化工具。导入语音备忘录、朗读、清唱或哼唱，即可看到逐帧 F0、音名、音分偏差，并让播放位置、波形和字幕时间轴同步移动。

音频解码、音高分析、字幕计算和 CSV 生成都在当前设备完成。Web 端不上传录音，桌面端可以完全离线运行。

![Web 端男声朗读分析](assets/screenshots/web-speech.png)

## 为什么现在可以替代桌面版

Web 端不是“轻量演示版”。它已经覆盖桌面版的核心工作流，并额外提供响应式移动布局、波形概览、实时置信度和更细的曲线交互：

- M4A、WAV、MP3 导入，文件选择与拖放
- 2048 点分析窗、512 点帧距、65–1100 Hz 检测范围
- 多候选 pYIN 思路 + 连续性 Viterbi 解码，减少连续歌声被切成碎片
- 播放、暂停、跳转、播放游标和自动跟随
- Canvas 音高曲线，支持滚轮缩放、拖动平移、点击定位和双击复位
- 当前音名、Hz、cents、稳定度和音准尺
- 波形概览、字幕区间色带和字幕统计
- 逐帧音高 CSV、字幕区间统计 CSV
- 本地合成示例，不需要先准备录音
- 移动端触控布局和键盘快捷键

| Web 端朗读 | Web 端歌声 |
| --- | --- |
| ![Web voice](assets/screenshots/web-speech.png) | ![Web singing](assets/screenshots/web-singing.png) |

![macOS 桌面版录音分析](assets/screenshots/desktop-speech.png)

短操作演示：[Web 端 GIF](assets/screenshots/web-demo.gif)

## 在线体验

公开静态体验站（不包含私人录音）：

<https://minatomugino864-lgtm.github.io/voice-memo-pitch-viewer/>

个人 GPT 站点仍保留为私人访问站点，不等同于公开体验站，也不会因为仓库开源而自动公开。

## 本地运行 Web 版

只需要 Node.js 20 或更新版本：

```bash
npm ci
npm test
npm run dev
```

打开 <http://127.0.0.1:4173>。构建静态站点：

```bash
npm run build
```

产物位于 `dist/`，可以部署到任意静态托管。详见 [自托管说明](docs/self-hosting.md)。

## 下载 macOS 桌面版

从 [GitHub Releases](https://github.com/minatomugino864-lgtm/voice-memo-pitch-viewer/releases/latest) 下载 macOS arm64 的 DMG 或 ZIP。当前本地构建使用 ad-hoc 签名，不是 Developer ID 公证包；首次打开请按 release notes 中的 macOS 提示操作。

桌面版源码、依赖锁定、测试和可复现打包流程位于 [`desktop/`](desktop/)：

```bash
cd desktop
uv sync --frozen --extra dev
uv run pytest
./scripts/build-macos.sh
```

## 音高质量

我们没有用“能显示一条线”来证明迁移完成。仓库内有七个可合法分发的真实录音样本和对应的 `librosa.pyin` 参考结果，覆盖男声、女声、弱声、噪声、清唱、颤音和哼唱。运行：

```bash
npm test
npm run benchmark
```

当前公开测试集的清晰朗读、歌声和哼唱样本召回率为 98.9–100%，音高 MAE 约 2.5–2.6 cents。此前造成大段连续人声消失的两层静音门限已经移除；噪声历史录音仍是最弱场景，结果和限制公开记录在 [pitch benchmark](docs/pitch-benchmark.md)。

iPhone 语音备忘录的 AAC 容器可能省略编码器起始填充信息。Web 端会读取 MP4 容器并去除 QuickTime 隐式 `2112` 个 priming 样本；如果文件已有 edit list、`iTunSMPB` 或 AAC roll 信息，则不会重复裁剪。这样时间轴与 macOS 本地解码保持一致。

这是单声部可视化工具，不是专业声乐评分、医学诊断或自动转写工具。强烈伴奏、多人同时说话和极低信噪比音频仍可能产生断点或八度跳变。

## 隐私

- 没有上传接口，没有分析服务器，没有云端 API。
- Web 音频通过 File API 读取，使用浏览器本地解码和 Worker 分析。
- 页面 CSP 禁止外部脚本、外部连接和表单提交。
- 公开仓库不包含个人录音、私人字幕或访问凭据；演示音频来源和哈希见 `benchmarks/manifest.json`。

## 文档

- [功能对照表](docs/feature-parity.md)
- [音高测试方法与结果](docs/pitch-benchmark.md)
- [构建与自托管](docs/self-hosting.md)
- [隐私与版权审计](docs/privacy-audit.md)
- [恢复指南](RECOVERY.md)
- [第三方声明](THIRD_PARTY_NOTICES.md)
- [更新记录](CHANGELOG.md)

## 项目结构

```text
voice-memo-pitch-viewer/
├── index.html, styles.css, src/     Web 应用
├── desktop/                         macOS PySide6 桌面版
├── benchmarks/                      公开测试音频、参考 CSV 和指标
├── tests/                           Web 自动化测试
├── docs/                            功能和构建文档
├── examples/                        示例字幕
└── .github/workflows/               CI、Pages 和 Release
```

## 浏览器支持

建议使用最新版 Chrome、Edge 或 Safari。需要 Web Audio、ES Modules、Module Worker 和 Canvas 2D。不同浏览器支持的音频编码略有差异；若 M4A 无法解码，可先转为 WAV 或 MP3。

## 贡献与许可

请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

项目代码使用 [MIT License](LICENSE)。桌面构建包含的 Qt/PySide6 等第三方组件仍适用各自许可证，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
