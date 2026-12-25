# NotFS Workshop

**Category:** Forensics | **Difficulty:** Medium | **Author:** T0x1cG | **Event:** AICA CTF 2026 - Final

> The organisers handed back the USB stick with the workshop photos, but now it looks blank.
> Make the necessary adjustments and find the team photo.
> File: `NotFS_Workshop.7z` (`Chall.img`)

## TL;DR

`Chall.img` is a 2 GiB disk whose MBR partition entries were wiped (only the `55 AA` signature is left), so `fdisk` / `mmls` see nothing → TestDisk Analyse → Quick Search finds a lost NTFS `PHOTOS` (sector 2048) and an ext4 `workshop` partition → the NTFS holds `CTF2026 Orientation Workshop.png` + a hint `hmmmREadHa` ("a file is what its header says") → the PNG's first 4 magic bytes are zeroed → write `89 50 4E 47` back → the flag is on the photo.

| Step | Technique | Tool |
|---|---|---|
| 1 | Triage the disk image | `file`, `fdisk`, `mmls`, `xxd`, `strings` |
| 2 | Recover the lost partitions | TestDisk (Analyse → Quick Search) |
| 3 | Extract the files | Option 1: TestDisk Write + FTK Imager · Option 2: Sleuth Kit `fls` / `icat -o 2048` |
| 4 | Repair the PNG signature | Option 1: HxD · Option 2: `xxd` + `dd` |

## 1. Unpack and triage

```text
7z x NotFS_Workshop.7z     ->  Chall.img (2,099,249,152 bytes)
```

![file reports only a boot sector](images/notfs-workshop-01.webp)

`file` only says `DOS/MBR boot sector` - normally it would also list the partitions (`partition 1 : ID=0x7, ...`), but here there are none. `fdisk` and The Sleuth Kit's `mmls` agree: there is no partition table (mmls prints nothing and exits with an error):

![fdisk and mmls find no partitions](images/notfs-workshop-02.webp)

Look at the MBR itself. The partition table lives at offset `0x1BE` - `0x1FD` (4 entries x 16 bytes), followed by the boot signature `55 AA`:

![Zeroed partition entries in the MBR](images/notfs-workshop-03.webp)

All four partition entries are zeroed, but the `55 AA` signature and the disk identifier (`0x2026c7f0`) are still there. The data is clearly still on the disk though - `strings` finds NTFS structures, an ext4 `lost+found`, and workshop-related text:

![Leftover file-system strings](images/notfs-workshop-04.webp)

So the partitions exist; only the table pointing to them was wiped ("NotFS" - it's not the file system that's broken, it's the partition table).

## 2. Recover the partitions with TestDisk

TestDisk scans the disk for file-system boot sectors/superblocks and rebuilds the table. Run `testdisk Chall.img`:

![Select the media Chall.img and Proceed](images/notfs-workshop-05.webp)

TestDisk detects the partition table type: Intel (classic MBR), because of the `55 AA` signature:

![TestDisk detects an Intel partition table](images/notfs-workshop-06.webp)

Choose Analyse:

![TestDisk menu: Analyse](images/notfs-workshop-07.webp)

The current structure is empty (no partitions) - choose Quick Search:

![Empty partition structure](images/notfs-workshop-08.webp)

Quick Search finds two lost partitions:

![Quick Search finds both partitions](images/notfs-workshop-09.webp)

| Partition | Start | Size (sectors) | Label |
|---|---|---|---|
| HPFS - NTFS | sector 2048 (CHS 0 32 33) | 1,024,000 (500 MiB) | PHOTOS |
| Linux (ext4) | sector 1,026,048 | 3,072,000 (1.5 GiB) | workshop |

Press `P` on the NTFS partition to list its files:

![Files in the PHOTOS partition](images/notfs-workshop-10.webp)

The PHOTOS partition contains six WEBP posters, the team photo `CTF2026 Orientation Workshop.png` and a small 30-byte file `hmmmREadHa`.

The ext4 workshop partition only has workshop admin files (schedule, scripts, slides, todo) - nothing about the flag:

![Files in the workshop partition](images/notfs-workshop-11.webp)

From here there are two ways to get the files out.

## 3. Extract the files

### Option 1 - TestDisk Write + FTK Imager (GUI)

First, what FTK Imager sees on the original image (File → Add Evidence Item → Image File):

![FTK Imager: Add Evidence Item](images/notfs-workshop-12.webp)

![FTK Imager on the original image: only unpartitioned space, because the partition table is empty](images/notfs-workshop-13.webp)

FTK Imager trusts the partition table, so we let TestDisk write the recovered table back (always on a copy: `cp Chall.img Chall_fixed.img`). In the Quick Search result screen press Enter, then choose Write:

![Writing the recovered table](images/notfs-workshop-14.webp)

Confirm with `Y`:

![Confirming the write](images/notfs-workshop-15.webp)

TestDisk writes the two entries into the MBR:

![TestDisk after writing](images/notfs-workshop-16.webp)

The partition table is back:

![The restored partition table](images/notfs-workshop-17.webp)

Now add `Chall_fixed.img` to FTK Imager: it shows Partition 1 [500MB] → PHOTOS [NTFS] and Partition 2 (the ext4). Open `[root]` of PHOTOS and select `hmmmREadHa` - FTK shows the text directly:

![PHOTOS volume with the hint "a file is what its header says"](images/notfs-workshop-18.webp)

Select `CTF2026 Orientation Workshop.png`: FTK's automatic viewer can't render it (broken-image icon). Switch the viewer to HEX (toolbar) to see why:

![FTK Imager cannot render the PNG](images/notfs-workshop-19.webp)

![Hex view: the file starts with 00 00 00 00 0D 0A 1A 0A, so the PNG signature is damaged](images/notfs-workshop-20.webp)

Right-click the PNG → Export Files... and save it to a folder:

![Exporting the damaged PNG](images/notfs-workshop-21.webp)

Then repair it in HxD (see step 4).

### Option 2 - The Sleuth Kit (command line)

No need to write the table: with the offset TestDisk reported (`-o 2048`), the NTFS can be read directly from the original image:

![Listing the NTFS volume with fls](images/notfs-workshop-22.webp)

Extract the hint and the photo with `icat` (inode numbers from `fls`):

![Extracting the hint and the photo](images/notfs-workshop-23.webp)

- The hint says: "a file is what its header says".
- `file` reports the photo as plain `data` - not a PNG.
- Its first bytes are `00 00 00 00 0D 0A 1A 0A 00 00 00 0D 49 48 44 52`. A PNG must start with the 8-byte signature `89 50 4E 47 0D 0A 1A 0A` (`.PNG....`). The rest (`IHDR`, `IDAT`) is intact - only the first 4 bytes were zeroed.

## 4. Repair the PNG signature

### Option 1 - HxD (GUI)

Open the exported PNG; offset 0 starts with `00 00 00 00`:

![HxD before the fix](images/notfs-workshop-24.webp)

Overtype the first 4 bytes with `89 50 4E 47` and save:

![HxD after the fix](images/notfs-workshop-25.webp)

### Option 2 - command line

Write the 4 bytes with `dd`:

![Repairing the signature with dd](images/notfs-workshop-26.webp)

`file` now recognises a 1032 x 774 PNG. Open it, and the flag is on the banner at the bottom of the recovered team photo.

![Top of the recovered workshop photo (cropped: attendees and flag removed)](images/notfs-workshop-27.webp)

## Flag

[flag omitted from the public copy]
