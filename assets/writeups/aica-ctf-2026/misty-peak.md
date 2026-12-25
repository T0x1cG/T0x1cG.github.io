# Misty Peak

**Category:** Forensics | **Difficulty:** Easy | **Author:** T0x1cG | **Event:** AICA CTF 2026 - Final

> A ranger on Bokor mountain sent one photo of the morning mist and said the notes are "inside".
> The photo opens fine. The notes are nowhere to be seen - maybe they are just white on white.
> File: `misty_peak.jpg`

## TL;DR

`misty_peak.jpg` → zip appended after the JPEG → `zip2john` + rockyou → password `foggy` → `bokor_notes.txt` hides data in trailing whitespace → `stegsnow` → Base64 → ROT13 → flag.

| Step | Technique | Tool |
|---|---|---|
| 1 | Find data appended to the image | `file`, `exiftool`, `binwalk` |
| 2 | Carve the hidden zip | `binwalk -e` |
| 3 | Crack ZipCrypto password | `zip2john`, `john` + rockyou |
| 4 | Whitespace steganography ("white on white") | `cat -A`, `stegsnow` |
| 5 | Decode | `base64`, ROT13 (`tr` / CyberChef) |

## 1. First look at the photo

The handout is a single JPEG of the Bokor plateau in the mist. It opens normally in any image viewer.

![misty_peak.jpg: the photo opens fine, nothing visible on it](images/misty-peak-01.webp)

`file` and `exiftool` confirm a normal JPEG (1920x1440). The EXIF only contains a description and the photo credit, so nothing is hidden in the metadata.

![file output for the photo](images/misty-peak-02.webp)

![exiftool output for the photo](images/misty-peak-03.webp)

## 2. Something is appended after the JPEG

The file is ~664 KB, which is a bit large, and the description says the notes are inside. `binwalk` scans the file for embedded signatures:

![binwalk finds an encrypted zip after the JPEG](images/misty-peak-04.webp)

After the JPEG data there is a Zip archive at offset `0xA1ECE` containing `bokor_notes.txt`, and binwalk already says it is encrypted.

The zip was simply appended to the end of the JPEG: image viewers stop at the JPEG end marker (`FF D9`), so the photo still opens.

Carve it out with `binwalk -e` (or `foremost`, or simply `unzip misty_peak.jpg`, because unzip searches for the central directory from the end):

![Carving the archive with binwalk](images/misty-peak-05.webp)

## 3. Crack the zip password

Trying to extract it asks for a password:

![The archive asks for a password](images/misty-peak-06.webp)

The archive uses legacy ZipCrypto, so the password can be brute-forced offline. `zip2john` converts the zip into a hash John the Ripper understands, then run it with the rockyou wordlist:

![John the Ripper cracks the password](images/misty-peak-07.webp)

John finds the password in under a second: `foggy`.

## 4. "White on white" - whitespace steganography

Extract the notes with the password and read them:

![Extracting the notes](images/misty-peak-08.webp)

![The visible text of bokor_notes.txt](images/misty-peak-09.webp)

The text looks like ordinary field notes about the trip to Bokor - no flag. But the challenge hint says the notes might be "white on white". Show the invisible characters with `cat -A` (`^I` = TAB, `$` = end of line):

![Trailing spaces and tabs revealed by cat -A](images/misty-peak-10.webp)

Almost every line ends with a run of spaces and tabs, and there are extra lines made only of whitespace. That is the signature of SNOW (Steganographic Nature Of Whitespace), which hides bits in trailing whitespace. Extract the message with `stegsnow`; the data was compressed, so use `-C` (no password needed):

![stegsnow recovers the hidden message](images/misty-peak-11.webp)

The hidden message is a Base64 string.

## 5. Decode: Base64 → ROT13

Base64-decoding gives a string starting with `NVPN` followed by a body in braces. The flag shape with the right length tells us the letters are shifted: `NVPN` → `AICA` is ROT13.

![Decoding in the terminal](images/misty-peak-12.webp)

The same in CyberChef (recipe From Base64 → ROT13):

![CyberChef recipe: From Base64, ROT13 (output redacted)](images/misty-peak-13.webp)

## Flag

[flag omitted from the public copy]
