# HLSify++ HLS Native extension

This extension enhances HLS (HTTP Live Streaming) playback in your browser, integrating features from the original HLSify and Native HLS extensions with modern enhancements.

## Features

- **In-page Playback Fix:** Detects when sites fail to play an HLS stream, then dynamically loads [hls.js][1] to decode and play the video in-place. Autoplay is preserved.

- **Direct `.m3u8` Link Handling:** Intercepts navigation to `.m3u8` URLs and redirects them to a custom player page for a seamless viewing experience. This is based on the [Native HLS extension][2].

- **Modern Player UI:** Utilizes [Plyr.io][3] for a clean, accessible, and customizable media player when handling direct `.m3u8` links.

- **Enhanced Subtitle Support:** Enjoy better compatibility and rendering for subtitles, powered by the Plyr player.

No configuration is required; the extension operates passively. If your browser natively supports HLS, its built-in player will be utilized for in-page playback.

## Permissions

- **"Access your data for all sites"**: Required to detect HLS playback failures on any site.

## Credits

This is a fork building upon:
- The original HLSify extension
- [hls.js][1]
- [Native HLS extension][2]
- [Plyr.io][3]

[1]: https://github.com/video-dev/hls.js
[2]: https://addons.mozilla.org/en-US/firefox/addon/native_hls_playback/
[3]: https://github.com/sampotts/plyr
