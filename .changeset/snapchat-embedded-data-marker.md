---
'@replayablejs/export': patch
---

Stop the Snapchat export from rejecting embedded assets whose Base64 text spells "mraid" by
chance. The check now ignores unbroken Base64 runs of 200 characters or more in both the
readable modules and the packaged files. Real MRAID references are still rejected.
