# PDF Somlab

**Category:** Forensics | **Difficulty:** Medium | **Author:** T0x1cG | **Event:** AICA CTF 2026 - Final

> T0x1cG locked something inside this PDF and left a little shell to guard it.
> Open it in Chrome or Firefox and get it out.
> File: `PDF_Somlab.pdf`

## TL;DR

The PDF contains a fake Linux shell made of form fields + JavaScript. `cat flag.zip | base64` shows the zip as a picture of Base64 (no text to copy) → transcribe the 240 characters by hand → `base64 -d > flag.zip` → check with `sha256sum` inside the PDF shell → `zip2john` + rockyou → `Canelita06` → unzip → flag.

| Step | Technique | Tool |
|---|---|---|
| 1 | Triage the PDF (encrypted, JavaScript, AcroForm) | `file`, `pdfinfo`, `qpdf` |
| 2 | Use the in-PDF shell to learn about `flag.zip` | Firefox / Chrome PDF viewer |
| 3 | Dump the zip as Base64 and copy it by hand | the PDF shell, your eyes |
| 4 | Rebuild + verify the zip | `base64 -d`, `sha256sum` |
| 5 | Crack the zip password | `zip2john`, `john` + rockyou |

## 1. Triage the PDF

![pdfinfo output](images/pdf-somlab-01.webp)

`pdfinfo` already tells us a lot: an AcroForm (interactive form) with JavaScript, encrypted with RC4 (but with an empty user password and all permissions, so it opens without a password).

Because the streams are encrypted, simple `strings` / `grep` on the file shows nothing useful - the flag is not in the file as text:

![Searching the raw PDF finds nothing](images/pdf-somlab-02.webp)

Even after decrypting the PDF with `qpdf`, there is no Base64 zip (`UEsDB...` = Base64 of `PK\x03\x04`) inside. The PDF has a single full-page image, which is where the shell's background is drawn:

![The decrypted PDF has only one page image](images/pdf-somlab-03.webp)

So the static route is a dead end: we need to use the shell inside the PDF.

## 2. Open it in the browser

Open `PDF_Somlab.pdf` in Firefox (pdf.js) or Chrome/Edge. The page is a small terminal window with an input box and a Run button:

![PDF_Somlab.pdf in Firefox's PDF viewer](images/pdf-somlab-04.webp)

Type `help` and press Enter:

![The help command](images/pdf-somlab-05.webp)

Available commands: `help ls pwd whoami file sha256sum cat base64 unzip clear`.

## 3. Learn about flag.zip

![Inspecting flag.zip in the PDF shell](images/pdf-somlab-06.webp)

- `ls -la` → one file, `flag.zip`, 178 bytes
- `file flag.zip` → Zip archive data, encrypted
- `unzip flag.zip` → "this shell cannot decrypt archives. Take it home."

So we have to get the zip out of the PDF and crack it on our own machine. Note the hash first - it lets us check our copy later:

![SHA-256 of flag.zip](images/pdf-somlab-07.webp)

```text
sha256(flag.zip) = d83bc1483dbb2a2765f779fdaa424e9ce79f01031ccc2ea17116ae0e2d5343f7
```

## 4. Dump the zip as Base64

`cat flag.zip | base64` (or `base64 flag.zip`) shows the whole file as Base64 - 240 characters in 4 lines:

![The zip shown as Base64 in the page image](images/pdf-somlab-08.webp)

This output is part of the page image, not text: you can't select or copy it (Ctrl+A / copy gives nothing useful). It has to be typed by hand (or OCR'd from a screenshot and then checked very carefully).

Watch out for look-alike characters: `l` / `1` / `I`, `0` / `O`, `+` / `/`.

Transcribed:

```text
UEsDBAoACQAAAAAghl2OaK/5MAAAACQAAAAIAAAAZmxhZy50eHT+FLRJpopKHjSD
v9HseFMl1bMpkdZjshk/IeDq+cAbsuqec614ZmNgf/9s9jsGzoVQSwcIjmiv+TAA
AAAkAAAAUEsBAh4DCgAJAAAAACCGXY5or/kwAAAAJAAAAAgAAAAAAAAAAQAAAP+B
AAAAAGZsYWcudHh0UEsFBgAAAAABAAEANgAAAGYAAAAAAA==
```

## 5. Rebuild and verify

![Rebuilding the zip and checking its hash](images/pdf-somlab-09.webp)

The rebuilt file is 178 bytes, a valid zip, and its SHA-256 matches the hash printed by the PDF shell (`d83bc148...5343f7`), so the transcription is correct. (If it doesn't match, one character is wrong - compare line by line.)

## 6. Crack the password

The zip uses ZipCrypto, so crack it with John the Ripper and rockyou:

![John the Ripper finds the password](images/pdf-somlab-10.webp)

Password: `Canelita06` (it's deep in rockyou, around line 11.3 million, but John gets there in about 3 seconds).

## 7. Get the flag

![Extracting flag.txt (flag redacted)](images/pdf-somlab-11.webp)

## Flag

[flag omitted from the public copy]
