# VoiceMemo Pitch Viewer 1.1.2

This release fixes the remaining Web/desktop timing discrepancy for Apple MP4/M4A recordings.

## AAC container timing

Chrome's Web Audio decoder can expose the AAC encoder's leading priming samples, while macOS AudioToolbox trims them. For an iPhone Voice Memo, that produced a 2112-sample (`44 ms`) offset even when both implementations found nearly the same pitch contour.

The Web app now reads the MP4 container without uploading or transforming the recording:

- a track edit list, `iTunSMPB` gapless metadata or an AAC roll sample group is treated as explicit timing
- when an AAC track has none of those markers, QuickTime's implicit 2112-sample priming is removed
- explicit metadata is never trimmed a second time
- playback time is mapped back across any priming retained by the browser, keeping seek, playhead and note readout aligned

## Verification

- Added synthetic parser tests for implicit AAC priming, edit lists, `iTunSMPB`, AAC roll groups and malformed input.
- The Web and desktop versions now report `254.633 s` for the same 4m14.6s iPhone Voice Memo.
- After correction, the real-recording frame timelines have zero offset. Median pitch error is 2.54 cents, and 97.41% of jointly voiced frames are within 25 cents.
- Playback, seek, CSV export, the public benchmark suite and the production build are checked before deployment.

## Scope

AAC priming correction applies to MP4-family audio. WAV and MP3 do not use this trim path. The pitch tracker remains monophonic; strong accompaniment, overlapping voices and very low SNR can still create gaps or octave jumps.
