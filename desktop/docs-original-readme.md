# VoiceMemoPitchViewer

VoiceMemoPitchViewer 是一个本地 macOS 桌面音高可视化播放器。它可以导入 Mac 语音备忘录导出的 `.m4a`，以及常见的 `.wav` / `.mp3` 文件，在本机离线分析基频 F0，并在播放时同步显示当前 Hz、音名、cents 偏差和音高曲线。

所有音频处理都在本地完成，不会上传音频，也不依赖云服务。

## 功能

- 拖拽或点击导入 `.m4a` / `.wav` / `.mp3`
- 使用 `librosa.pyin` 离线提取整段音频 F0
- 播放 / 暂停 / 拖动进度条跳转
- 播放时同步移动音高图游标
- 显示当前频率、音名、cents 偏差
- 音高曲线以 MIDI note number 绘制，未发声区域断开
- 支持缩放和平移图表，可选择跟随播放点
- 导出逐帧音高 CSV
- 可选导入 `.srt` / `.vtt` 字幕，并导出每个字幕区间的音高统计
- 预留 `TranscriptAligner` 接口，后续可接入 Whisper / WhisperX

## 环境要求

- macOS
- Python 3.11 或更新版本
- 推荐使用 Homebrew 安装 Python 和 ffmpeg

## 创建虚拟环境

```bash
cd VoiceMemoPitchViewer
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
```

如果系统里没有 `python3.11`，也可以先尝试：

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
```

## 安装依赖

```bash
pip install -r requirements.txt
```

当前 `requirements.txt` 固定使用 `PySide6==6.7.3`。这个版本已在本机验证可以正确加载 macOS `cocoa` Qt 插件；不建议直接升级 PySide6，除非升级后重新测试 `.app` 双击启动。

## 运行

```bash
./run.sh
```

## macOS 双击启动器

已经修好并安装到“应用程序”文件夹：

```text
/Applications/VoiceMemoPitchViewer.app
```

这个 `.app` 内部自带项目代码和 `.venv`，可以直接双击，也可以拖到 Dock。它实际执行的是 app 包内的：

```bash
Contents/Resources/VoiceMemoPitchViewer/.venv/bin/python main.py
```

输出目录里的 `.venv` 是指向这个 app 内环境的符号链接，所以 `./run.sh` 和双击 app 使用同一套依赖。启动日志会写到：

```text
~/Library/Logs/VoiceMemoPitchViewer.log
```

启动后可以：

1. 点击 `Open Audio` 选择音频，或直接把音频文件拖到窗口里。
2. 等待状态栏显示分析完成。
3. 点击 `Play` 播放，拖动底部进度条跳转。
4. 可选点击 `Open Subtitles` 导入 `.srt` / `.vtt`。
5. 点击 `Export Pitch CSV` 或 `Export Subtitle Stats` 导出结果。

## CSV 字段

逐帧音高 CSV：

- `time_sec`
- `f0_hz`
- `midi`
- `note`
- `cents`
- `voiced_prob`

字幕区间统计 CSV：

- `start_time`
- `end_time`
- `text`
- `mean_f0_hz`
- `median_f0_hz`
- `min_f0_hz`
- `max_f0_hz`
- `mean_note`
- `voiced_ratio`

## 如果 `.m4a` 读取失败

`.m4a` 通常需要 ffmpeg 作为解码后端。请安装：

```bash
brew install ffmpeg
```

安装后重新打开终端，确认：

```bash
ffmpeg -version
```

然后再次运行：

```bash
python main.py
```

如果仍然失败，请确认当前虚拟环境里已经安装：

```bash
pip install audioread soundfile librosa
```

## 项目结构

```text
VoiceMemoPitchViewer/
  README.md
  requirements.txt
  main.py
  app/
    __init__.py
    main_window.py
    audio_loader.py
    pitch_detector.py
    pitch_utils.py
    subtitle_loader.py
    exporter.py
```

## 注意

- `librosa.pyin` 对长音频会比较慢，加载后窗口会显示 `Analyzing...`，分析完成前不会重复计算。
- 当前版本不做实时麦克风输入，也不做自动歌词识别。
- QtMultimedia 在 macOS 上通常可以直接播放 `.m4a` / `.mp3` / `.wav`。若播放失败，请先确认文件本身可以被系统播放器打开。
