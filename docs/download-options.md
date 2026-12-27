# Download options in providers

Import `Stream`, `DownloadOption`, `DownloadTrack`, and `DownloadByteRange` from `../types`. Attach an optional `downloadOptions` array on a `getStream` result when a stream offers selectable qualities or audio tracks for offline downloads.

Keep `Stream.link` and `Stream.type` populated as usual — they remain the playback source and the fallback for older Vega builds.

## Selection behavior

- **Omitted or empty `downloadOptions`**: Vega keeps its default automatic selection on `Stream.link`.
- **Single valid option**: Vega skips the picker and starts downloading that option immediately.
- **Multiple valid options**: Vega prompts only for dimensions that actually vary (quality and/or audio). If only one quality exists, it goes straight to audio selection; if a chosen quality has only one audio track, it starts downloading immediately.
- **Batch / background quick downloads**: Vega picks the first valid option in provider order (or `Stream.link` if none).
- **Signed URL refreshes**: Keep each option's `id` stable across `getStream` calls so expired downloads refresh the exact same quality and audio track.

## HLS examples

### Direct media playlists with separate audio (no master fetch)

```ts
return [{
  server: 'CDN',
  link: 'https://cdn.example/master.m3u8',
  type: 'm3u8',
  headers: { Referer: 'https://provider.example/' },
  downloadOptions: [
    {
      id: '1080-en',
      quality: '1080p',
      audio: 'English',
      link: 'https://cdn.example/video_1080.m3u8',
      audioLink: 'https://cdn.example/audio_en.m3u8',
    },
    {
      id: '1080-hi',
      quality: '1080p',
      audio: 'Hindi',
      link: 'https://cdn.example/video_1080.m3u8',
      audioLink: 'https://cdn.example/audio_hi.m3u8',
    },
    {
      id: '720-en',
      quality: '720p',
      audio: 'English',
      link: 'https://cdn.example/video_720.m3u8',
      audioLink: 'https://cdn.example/audio_en.m3u8',
    },
  ],
}];
```

### Master playlist variant selection

Use `variantLink` when you want Vega to select a specific variant from `Stream.link` while retaining that variant's default `#EXT-X-MEDIA` audio group:

```ts
downloadOptions: [
  { id: '1080', quality: '1080p', variantLink: 'https://cdn.example/1080.m3u8' },
  { id: '720', quality: '720p', variantLink: 'https://cdn.example/720.m3u8' },
]
```

### Supported HLS features

Vega's Android HLS downloader supports muxed TS and fMP4/CMAF playlists, separate audio renditions, `#EXT-X-MAP` initialization segments, `#EXT-X-DISCONTINUITY`, `#EXT-X-BYTERANGE` (explicit and implicit), and clear `AES-128` encryption (`#EXT-X-KEY:METHOD=AES-128` with HTTP/HTTPS or `data:` keys, explicit `IV` or `#EXT-X-MEDIA-SEQUENCE` implicit IV, and key rotation). `SAMPLE-AES` and DRM `KEYFORMAT` playlists are rejected.

## Clear DASH / CMAF examples

For unencrypted DASH streams on Android, return provider-resolved `tracks` (or direct `mp4`/`mkv`/`m3u8` `link` options):

```ts
return [{
  server: 'DASH',
  link: 'https://cdn.example/manifest.mpd',
  type: 'dash',
  downloadOptions: [
    {
      id: '1080-en',
      quality: '1080p',
      audio: 'English',
      tracks: {
        video: {
          initUrl: 'https://cdn.example/v1080/init.mp4',
          segments: [
            { url: 'https://cdn.example/v1080/seg-1.m4s', duration: 4 },
            { url: 'https://cdn.example/v1080/seg-2.m4s', duration: 4 },
          ],
        },
        audio: {
          initUrl: 'https://cdn.example/a-en/init.mp4',
          segments: [
            { url: 'https://cdn.example/a-en/seg-1.m4s', duration: 4 },
            { url: 'https://cdn.example/a-en/seg-2.m4s', duration: 4 },
          ],
        },
      },
    },
  ],
}];
```

For `SegmentBase` / byte-range DASH, include `initRange` and per-segment `range` (`{ start, end }`, inclusive):

```ts
tracks: {
  video: {
    initUrl: 'https://cdn.example/video.mp4',
    initRange: { start: 0, end: 740 },
    segments: [
      { url: 'https://cdn.example/video.mp4', duration: 10, range: { start: 741, end: 524287 } },
    ],
  },
}
```

## Backward compatibility & platform notes

- **Older Vega builds** ignore `downloadOptions` and continue using `Stream.link` and `Stream.type` without breaking.
- **iOS** uses AVFoundation for offline HLS, so options using `variantLink`, `audioLink`, or `tracks` are filtered out on iOS; direct `link` options (`mp4`, `mkv`, `m3u8`) and `Stream.link` continue to work.
- **DRM streams** (`Stream.drm`) are excluded from downloads and ignore `downloadOptions`.
