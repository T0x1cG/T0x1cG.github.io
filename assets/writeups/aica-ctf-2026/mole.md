# Mole

**Category:** Forensics | **Difficulty:** Medium | **Author:** T0x1cG | **Event:** AICA CTF 2026 - Final

> Hassan from the IT support team has been making a lot of foreign connections from his workstation.
> We imaged his disk. Find what he was looking at on the other side.
> File: `mole.7z`

## TL;DR

`mole.img` (NTFS) → Hassan's hidden `Documents\Default.rdp` shows an RDP session to `203.0.113.77` as `Administrator` → the RDP client's bitmap cache (`AppData\Local\Microsoft\Terminal Server Client\Cache\Cache0000.bin`) keeps 64x64 tiles of what was on the remote screen → `bmc-tools` extracts 608 tiles → RdpCacheStitcher puts the Notepad window `handover.txt` back together → the flag is written in it.

| Step | Technique | Tool |
|---|---|---|
| 1 | Open the disk image | Option 1: FTK Imager · Option 2: `mmls`, `fsstat`, `fls` |
| 2 | Find the "foreign connection" | `Default.rdp`, NTFS timestamps (`istat`) |
| 3 | Export the RDP bitmap cache | Option 1: FTK Imager Export Files · Option 2: `icat` |
| 4 | Extract the cached tiles | bmc-tools (ANSSI) |
| 5 | Rebuild the remote screen | RdpCacheStitcher (BSI) |

## 1. Open the disk image

```text
7z x mole.7z   ->  mole.img (302 MB raw disk)
```

The disk part (steps 1-4: find the RDP artifacts and export the cache) can be done in two ways.

### Option 1 - FTK Imager (GUI)

File → Add Evidence Item → Image File → `mole.img`. FTK shows one NTFS volume, `Windows [NTFS]`. Browse `[root]` → Users → Hassan. In Documents there is a hidden `Default.rdp`; select it - the hex pane shows its UTF-16 text (`screen mode id`, `full address`, ...):

![FTK Imager: Default.rdp in Hassan's Documents folder](images/mole-01.webp)

Then go to `Users\Hassan\AppData\Local\Microsoft\Terminal Server Client\Cache`. `Cache0000.bin` (modified 18 Nov 22:43) starts with the `RDP8bmp` header. Right-click it → Export Files...:

![FTK Imager: exporting Cache0000.bin](images/mole-02.webp)

Choose a destination folder:

![Choosing the export folder](images/mole-03.webp)

FTK confirms the export (9,968,780 bytes):

![FTK Imager confirms the export](images/mole-04.webp)

Continue with step 5 (bmc-tools) on the exported `Cache0000.bin`. The `.rdp` contents and timestamps are explained in Option 2 below.

### Option 2 - The Sleuth Kit (command line)

![File listing and mmls output for the image](images/mole-05.webp)

One NTFS partition starting at sector 2048. All Sleuth Kit commands below use `-o 2048`.

![fsstat details of the NTFS volume](images/mole-06.webp)

A Windows-like layout with one user profile: Hassan.

## 2. Hassan's profile

List everything under `Users/Hassan` (`-p` prints full paths, `-r` recursive):

![Recursive listing of Hassan's profile](images/mole-07.webp)

Two things stand out:

- `Documents/Default.rdp` - the file Windows' Remote Desktop client (mstsc) saves the last connection to.
- `AppData/Local/Microsoft/Terminal Server Client/Cache/Cache0000.bin` and `Cache0001.bin` - the RDP bitmap cache.

The desktop notes are just normal IT-support work (tickets, backups on fs01, remote support):

![Hassan's desktop notes](images/mole-08.webp)

## 3. The foreign connection

`Default.rdp` is UTF-16LE text. Convert and read it:

![Contents of Default.rdp](images/mole-09.webp)

- `full address:s:203.0.113.77` → Hassan connected to 203.0.113.77, an external address (the "foreign connection").
- `username:s:Administrator`
- `bitmapcachepersistenable:i:1` → the persistent bitmap cache is enabled: the client saved parts of the remote screen to disk.

Check the timestamps of the three files (`$STANDARD_INFORMATION`, times shown in +07):

![NTFS timestamps of the RDP files](images/mole-10.webp)

| File | Created | Modified | Notes |
|---|---|---|---|
| `Default.rdp` (Hidden) | 2026-11-18 21:58:36 | 21:58:36 | saved when the session started |
| `Cache0000.bin` | 2026-11-18 21:58:36 | 22:43:07 | written during the session, last update when it ended |
| `Cache0001.bin` | 2026-11-17 10:12:41 | 10:12:41 | an older session (internal file server, no flag) |

So `Cache0000.bin` belongs to the session with 203.0.113.77.

## 4. Export the cache

![Exporting the cache with icat](images/mole-11.webp)

`RDP8bmp` is the header of the Windows 7+ cache format (`CacheXXXX.bin`).

## 5. Extract the tiles with bmc-tools

bmc-tools (ANSSI) parses `bcache*.bmc` and `Cache*.bin` files. `-b` also writes a collage of all tiles:

![bmc-tools extracts 608 tiles](images/mole-12.webp)

608 tiles of 64x64 pixels. The collage (`Cache0000.bin_collage.bmp`) shows pieces of the remote desktop - Server Manager, File Explorer, a command prompt, Notepad - but in the wrong order:

![bmc-tools collage of all 608 tiles](images/mole-13.webp)

Zoomed in, fragments of the flag are visible together with words like handover.txt, buyer and verification, but scrambled across tiles. The tiles must be put back in the right place to read the text.

## 6. Rebuild the screen with RdpCacheStitcher

RdpCacheStitcher (BSI) is a GUI to reassemble RDP cache tiles:

1. File → New case and select the folder with the bmc-tools output (`out/`).
2. Tiles are shown in the tile store; drag them onto the canvas. The tool highlights tiles whose edges match the neighbours, which makes it much faster than doing it by hand.
3. Rebuild the Notepad window titled `handover.txt - Notepad`.

In RdpCacheStitcher, File → New case and pick the folder with the extracted `.bmp` tiles:

![Selecting the tile folder](images/mole-16.webp)

All 608 tiles are loaded into the Tile store (bottom). The empty grid above is the screen to rebuild (64x64 cells):

![Empty grid and tile store](images/mole-17.webp)

Select an empty cell to get hints, click tiles to place them, and use Autoplace to fill in the best-fitting neighbours. Start from distinctive tiles (window title bars, the Notepad menu bar, text with sharp edges) and grow outwards. Once the Notepad window is complete:

![The remote screen rebuilt from the cache: handover.txt over the command prompt on WIN-AMM-SRV02 (flag redacted)](images/mole-18.webp)

The rebuilt Notepad text contains the line "verification code for the buyer:" followed by the flag.

## Flag

[flag omitted from the public copy]
