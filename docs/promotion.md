# Promotion copy

## One-line positioning

**中文：** 把朗读、歌声或哼唱变成可播放、可缩放、可导出的连续音高轨迹。

**English:** Turn speech, singing or humming into a playable, zoomable pitch contour that never leaves your device.

## Short description

**中文：** VoiceMemo Pitch Viewer 是一个免费、开源、浏览器本地运行的人声音高分析工具。导入 M4A、WAV 或 MP3，即可查看逐帧音高、音名、音分偏差和字幕区间统计，并导出 CSV。Web 与 macOS 桌面版并行维护。

**English:** VoiceMemo Pitch Viewer is a free, open-source pitch workbench for voice memos. Open M4A, WAV or MP3 audio to inspect a frame-by-frame F0 contour, note names, cents deviation and subtitle cue statistics, then export CSV. Audio stays on your device. Available for the Web and macOS.

## GitHub repository description

`Local-first pitch, note and subtitle viewer for voice memos, singing and humming. Full Web app and maintained macOS desktop app.`

## Social post

**中文：**

我做了一个完全在浏览器本地运行的人声音高查看器：导入语音备忘录、清唱或哼唱，就能看到连续 F0、音名、音分偏差、波形和字幕区间统计。录音不会上传，CSV 也可以直接导出。

这次同时修掉了 Web 端两个关键问题：连续弱声不再被二次静音门限整段抹掉，iPhone 语音备忘录的 AAC 起始填充也会按容器信息正确裁剪，时间轴与 macOS 本地版一致。公开样本中，清晰朗读、歌声和哼唱的音高召回率达到 98.9–100%。代码和 macOS 版都已开源。

在线试用：https://minatomugino864-lgtm.github.io/voice-memo-pitch-viewer/
源码：https://github.com/minatomugino864-lgtm/voice-memo-pitch-viewer

**English:**

I built a local-first pitch viewer for voice memos, singing and humming. It shows a continuous F0 contour, note names, cents deviation, waveform and subtitle cue statistics, with CSV export. Recordings never leave the browser.

The latest release fixes both the discontinuous-contour problem and the iPhone Voice Memo timing offset. Quiet continuous passages are no longer erased by a second-stage silence gate, and AAC priming is trimmed from container metadata so the Web timeline matches the macOS decoder. Clean speech, singing and humming retain 98.9–100% of reference-voiced frames on the public benchmark. The Web app and macOS app are both open source.

Try it: https://minatomugino864-lgtm.github.io/voice-memo-pitch-viewer/
Source: https://github.com/minatomugino864-lgtm/voice-memo-pitch-viewer

## Launch post

**Title:** VoiceMemo Pitch Viewer 1.1.2: continuous pitch with desktop-aligned M4A timing

VoiceMemo Pitch Viewer turns a recording into a continuous, interactive pitch trace. It is built for language practice, singing practice, humming, melody inspection and manual subtitle timing. M4A, WAV and MP3 are decoded locally; pitch analysis, subtitle statistics and CSV generation run in the browser without an analysis server.

Version 1.1.2 removes the second-stage silence gate that could make an entire quiet passage disappear from the contour and fixes the remaining iPhone Voice Memo timing offset. AAC priming is read from the MP4 container, avoided when explicit timing metadata already exists, and reflected in playback seeking so the Web curve stays aligned with macOS decoding.

The Web app is the primary distribution and covers the desktop workflow, including file import, playback and seek, pitch curve interaction, SRT/VTT statistics and CSV export. The maintained macOS app remains available for fully offline use and browser-memory edge cases.

Known limitation: noisy historical speech is still the weakest benchmark, at 64.8% recall. Strong accompaniment, overlapping speakers and extremely low signal-to-noise audio are outside the intended monophonic use case. The complete results are published in `docs/pitch-benchmark.md`.

## Suggested topics

`audio`, `audio-visualization`, `local-first`, `music`, `pitch`, `pitch-detection`, `pitch-tracking`, `privacy`, `pyin`, `singing`, `vanilla-javascript`, `voice`, `web-audio`
