# P9M: more music, the takes ledger

The owner's note (2026-12-09): "Music is nice, let's use up the rest of my ElevenLabs credits to add more, maybe increase variety." The approved split: A, eight everyday pieces; B, the four missing season slots; C, a dance set for each of the four festivals; D, ten loops (six bandstand tunes, a fourth tune for the market, the green, the fields and the windmill); E, twelve spot sounds. Stop at 1,000 credits left.

Flow: "City Qoti: P9" (`JRYvloeQgGRM1IBtQFo9`). The reference: M1's anchor as an MP3 (the service's own MP3 preview of the shipped asset `3dAKggWNWmcqQNZgkeTv`, attached by URL as asset `3LpsSlYldO2QsbF7KwQq`, node `389RprlTN5vRw9gP7ep7`; this connector has no upload for a local file).

Credits are `character_limit - character_count` from `account_get_usage`, read before the first take and after every music take and every batch of sounds.

## Ledger

| # | Take | Node, generation | Credits before | After | Charged | Estimate | Gates | Kept |
|---|---|---|---|---|---|---|---|---|
| 0 | (start) | | 31,500 | | | | | |
| 1 | `old-morning-bright-2` with the MP3 anchor as reference | `AjFGmWipmfQENiVXw4IX`, `7bY3hhfyNqDvXseYp4iS` | 31,500 | 31,500 | 0 | 1,200 | failed at the service ("There was an unexpected error processing this generation"), not charged | no: the reference is dropped for every take after (the brief's rule) |
| 2 | `old-morning-bright-2`, whistle and mandolin, 6/8 at 112, C major, 80 s | `y8zItU6e5MwZbKdvKNcj`, `QW8gQeaZZ0B0QXSwkfpw` | 31,500 | 30,300 | 1,200 | 1,200 | all pass: 112.0 bpm, C major (bass on C in 69% of bars, margin 0.031), -12.1 LUFS, gain -5.9 dB | yes |
| 3 | `old-morning-gentle-2`, nylon guitar and clarinet, 68, A major asked | `NB6fSx74zq0r2B6lY422`, `cBURS8bdPveKvmDCmDNa` | 30,300 | 29,100 (with 4) | 1,200 | 1,200 | all pass: 68.0 bpm, D major (final chord D, bass on D in 37% of bars, margin 0.141), -15.6 LUFS, gain -2.4 dB | yes |
| 4 | `old-afternoon-bright-2`, concertina and fiddle hornpipe, 116, D major asked | `mjzlqEmqY4VsSnLYp2CU`, `L0S8OGKnE2lrg0Lkn9KC` | | 29,100 | 1,200 | 1,200 | all pass: 116.0 bpm, G major (final chord G, the bass on D, the fifth, in most bars, as M1's evening-bright; margin 0.102), gain -5.9 dB | yes |
| 5 | `old-afternoon-gentle-2`, dulcimer and cello in 4/4, 92, B-flat major asked | `Ovu2dnX2vrSkfPsFTOgg`, `RickK8JojmvdNkQ4bNTc` | 29,100 | 26,700 (with 4) | 1,200 | 1,200 | all pass: 92.1 bpm, C major (bass on C in 59% of bars, margin 0.082), -13.8 LUFS, gain -4.0 dB | yes |
| 6 | `old-evening-bright-2`, mandolin porch band, sixth chords, 100, F major | `t6Cy6rEkXrrmaUM3l44I`, `0JHToo25MQcPBSQ9ELCs` | 26,700 | 25,500 | 1,200 | 1,200 | all pass: 100.0 bpm, F major (bass on C, the fifth; margin 0.043), -16.3 LUFS, gain -1.4 dB | yes |
| 7 | `old-evening-gentle-2`, harp and low whistle air, 60, D major | `iIrGHLnX8QcOXOWEQMNG`, `969k62NKvlZKZIomOkHJ` | 25,500 | 24,300 | 1,200 | 1,200 | key failed on the bass alone (F#, the third, in most bars; D in 11%), every other gate passes: 60.1 bpm, final chord D, D major by 0.039, -16.5 LUFS, gain -1.2 dB. Kept with a key override confirming the measured D major: a duo with no bass instrument, M1's `old-festival-hamlet` shape | yes (override) |
| 8 | `old-night-bright-2`, fiddle and guitar lullaby, 76, F major asked, 60 s | `vybZCIT4kRBNqyk55QCI`, `gLF2SctYQ5TsJTZqCZSt` | 24,300 | 23,400 | 900 | 900 | all pass: 76.0 bpm, C major (bass on G, the fifth, and E-flat in some bars), -20.6 LUFS, gain +0.2 dB | yes |
| 9 | `old-night-gentle-2`, harp arpeggios and a far fiddle, 50, G major, 60 s | `Wqczq6HDTY6HXBwrBfwf`, `xtdRgTpEaFoQWeB0QfFM` | 23,400 | 22,500 | 900 | 900 | key failed on the mode margin alone (major 0.988, mixolydian 0.989); final chord G, bass mostly on D, the fifth; 48.1 bpm, -16.9 LUFS, gain -3.0 dB. Kept with a G major override, the same major and mixolydian tie as M1's `old-autumn-afternoon` | yes (override) |
| 10 | `old-spring-evening`, recorder, harp and cello in 6/8, 66, G major | `gi0h0KLeGp5KSWEw9DPF`, `GlMQ2szhZGTqJv1w2ud8` | 22,500 | 21,300 (read with 11 to 13) | 1,200 | 1,200 | all pass: 68.3 bpm, G major (bass on G in 60% of bars, a near tie settled by the asked mode), -13.1 LUFS, gain -4.6 dB | yes |
| 11 | `old-summer-morning`, fiddle, guitar, double bass and frame drum, 120, E major | `2xD099wiJkBuXWxVV68t`, `fCz2Ip6eNuAWjBBn0VeL` | 21,300 | 20,100 (read with 10 to 13) | 1,200 | 1,200 | all pass: 120.0 bpm, E major (bass on E in 78% of bars, margin 0.020), gain -5.2 dB | yes |
| 12 | D, the ten loops (`bandstand-airs-1`, then the other nine in one batch), Sound Effects v3, 30 s looping, influence 0.5. The flow's estimate read 300 each; one loop was run alone first and charged 100, as the brief said, so the batch went ahead | `d4V6VDVr...` and the nine in `nodes.json` | 20,100 | 19,100 (read with 10 to 13) | 1,000 | 1,000 | all pass: tonal 50% to 90%, loudness on target (market-4 at -19.2, inside 3 LU), true peak under -1 | yes, all ten |
| 13 | `old-autumn-morning` (started) | `G8YcPo1JndAzE7JTJso8`, `UwCpFKNGSwB2IXZoZufn` | 19,100 | 17,900 (read with 10 to 12: 22,100 used of 40,000) | 1,200 | 1,200 | | |
