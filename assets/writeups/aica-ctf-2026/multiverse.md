# MultiVerse

**Category:** Forensics | **Difficulty:** Hard | **Author:** T0x1cG | **Event:** AICA CTF 2026 - Final

> Corporate files belonging to pbrown showed up somewhere they shouldn't be. IT pulled a KAPE triage of jsmith's workstation with Velociraptor.
> Find where the data went and what was hidden in it.

## TL;DR

Velociraptor KAPE triage → `jsmith`'s PowerShell history shows `rclone copy \\fs01\Corporate\Users\pbrown rreemote:aica2026` and then `Remove-Item rclone.conf` → the config is gone from disk, but it was small enough to be resident in its `$MFT` record → MFTECmd shows the deleted record with `type = mega` + credentials → `rclone reveal` → log in to MEGA → download the exfiltrated zip → the folder name + zip name are Base64 that spell out "Decode Base64, Decrypt RC4" and the key → decrypt the text in `notes.docx` → flag.

| Step | Technique | Tool |
|---|---|---|
| 1 | Understand the collection | Velociraptor offline collector layout |
| 2 | Find the exfiltration | PSReadLine `ConsoleHost_history.txt` |
| 3 | Recover the deleted rclone config | `$MFT` resident data - MFTECmd / MFTExplorer / `strings` |
| 4 | Access the attacker's cloud | `rclone reveal`, `rclone ls/copy` (MEGA) |
| 5 | Decode the instructions | Base64 |
| 6 | Decrypt | RC4 (CyberChef / Python) |

> The account name and password of the challenge's MEGA account are redacted in this public copy.

## 1. The collection

`MultiVerse_Collection.zip` is a Velociraptor offline collection. `collection_context.json` shows what was collected: the artifact `Windows.Triage.Targets` (the KAPE target set) with `_SANS_Triage`, `ServerTriage`, `Antivirus` and `CloudStorage_Metadata`:

![Layout of the Velociraptor collection](images/multiverse-01.webp)

- `uploads/auto/C%3A/...` - normal files (registry, event logs, user profiles ...)
- `uploads/ntfs/%5C%5C.%5CC%3A/` - raw NTFS metadata files: `$MFT`, `$LogFile`, `$Boot`, `$Extend`, `$Secure:$SDS`
- Users: `jsmith`, `jwilliams`, `lgarcia`, `mjohnson`, `pbrown`, `rjones` (+ the default Windows Sandbox accounts)

## 2. What did jsmith do?

The PowerShell PSReadLine history of `jsmith`:

![PowerShell history of jsmith](images/multiverse-02.webp)

1. `.\rclone.exe config` - configured an rclone remote
2. `.\rclone.exe copy \\fs01\Corporate\Users\pbrown rreemote:aica2026 -P` - copied pbrown's corporate folder to the remote `rreemote`, folder `aica2026`
3. `.\rclone.exe ls rreemote:` - checked the upload
4. `Remove-Item $env:APPDATA\rclone\rclone.conf` - deleted the config to hide where the data went

We need the remote's type and credentials, which were in `rclone.conf`. It's not in the collection:

![rclone.conf is missing from the collected files](images/multiverse-03.webp)

(ZeroTier is also installed - a VPN tool, context for "foreign" connectivity, but the data went out through rclone.)

## 3. Recover rclone.conf from the $MFT

On NTFS, every file has a 1024-byte record in the Master File Table. If the content is small (a few hundred bytes), NTFS stores it inside the MFT record itself (a resident `$DATA` attribute). Deleting the file only marks the record as free - the bytes stay there until the record is reused. An rclone config is ~100 bytes, so it is a perfect candidate.

Parse the collected `$MFT` with Eric Zimmerman's MFTECmd and search for rclone:

![MFTECmd lists the deleted rclone.conf](images/multiverse-04.webp)

Entry 12806: `.\Users\jsmith\AppData\Roaming\rclone\rclone.conf`, `InUse = False` (deleted), 111 bytes. Dump that record:

![The deleted MFT record still holds the config (credentials redacted)](images/multiverse-05.webp)

The record is `IsFree`, but the resident `$DATA` is intact:

```ini
[rreemote]
type = mega
user = <redacted>
pass = <redacted>
```

The same in Eric Zimmerman's MFTExplorer (File → Load MFT, then browse to `Users\jsmith\AppData\Roaming\rclone`): `rclone.conf` has the deleted icon and Is deleted ticked, and the raw MFT record (hex pane) shows the resident config text at offset `0x120`:

![MFTExplorer: deleted rclone.conf with resident data (credentials redacted)](images/multiverse-06.webp)

(Quick and dirty, `strings` on the `$MFT` finds it too:)

![strings finds the same config (credentials redacted)](images/multiverse-07.webp)

## 4. Into the attacker's MEGA

The `pass` value is not encrypted, only obscured by rclone - `rclone reveal` turns it back into the password:

![rclone reveal recovers the password (redacted)](images/multiverse-08.webp)

Either log in on mega.nz, or simply use the recovered config with rclone:

![Browsing the remote with the recovered config (credentials redacted)](images/multiverse-09.webp)

The remote holds one folder `aica2026` with one zip. Download it:

![Downloading and listing the exfiltrated zip](images/multiverse-10.webp)

The zip has pbrown's corporate files - and a folder with a strange name containing `notes.docx`.

## 5. Two Base64 halves

Both the folder name `MS4gRGVjb2RlIEJhc2U2NAoyLiBEZWNyeXB0IFJDNAoJLSBL` and the zip name `ZXk6IEFJQ0FGbGFnVDB4MWNHClhxN0xtMlB6OVZlNFJrVA` are Base64. Decoded separately they are cut in the middle of "K" and "ey"; joined (folder first, add `==` padding) they read:

![Decoding the two halves together](images/multiverse-11.webp)

```text
1. Decode Base64
2. Decrypt RC4
        - Key: AICAFlagT0x1cG
Xq7Lm2Pz9Ve4RkT        <- filler
```

## 6. Decrypt notes.docx

`notes.docx` contains one line of Base64. Extract it from `word/document.xml`, Base64-decode, and RC4-decrypt with the key `AICAFlagT0x1cG`:

![Decrypting the note in the terminal (flag redacted)](images/multiverse-12.webp)

The same in CyberChef (From Base64 → RC4, passphrase UTF8 `AICAFlagT0x1cG`):

![CyberChef recipe: From Base64, RC4 (output redacted)](images/multiverse-13.webp)

## Flag

[flag omitted from the public copy]
