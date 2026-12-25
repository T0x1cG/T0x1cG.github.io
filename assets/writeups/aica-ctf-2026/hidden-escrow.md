# Hidden Escrow

**Category:** Forensics | **Difficulty:** Hard | **Event:** AICA CTF 2026

## 1. Unpack and identify the files

![Listing and identifying the evidence files](images/hidden-escrow-01.webp)

This challenge gives us three different kinds of files, so each file probably holds one piece of the puzzle.

## 2. Read the email

An Outlook `.msg` file is like a small folder packed into one file. Inside it, every part of the email is stored separately:

| Part name ends with | Contains |
|---|---|
| `0037001F` | Subject |
| `007D001F` | Headers (the hidden "envelope" of the email) |
| `1000001F` | Body text |

Script (`msg_dump.py`):

```python
import sys, olefile
names = {"0037": "Subject", "007D": "Transport headers", "1000": "Body"}
o = olefile.OleFileIO(sys.argv[1])
for e in o.listdir():
    n = e[-1]
    if n.startswith("__substg1.0_") and n[12:16] in names:
        print(f"----- {names[n[12:16]]} ({n}) -----")
        print(o.openstream(e).read().decode("utf-16le").strip()); print()
```

```bash
python3 msg_dump.py email.msg
```

![Subject, headers and body of the email](images/hidden-escrow-02.webp)

From the result we get three useful values:

- Gateway ID: `GW-PNH-FN-04`
- DKIM body hash (`bh`): `b9c00f6bfa4c81d09840d6dc`
- Transaction: `TX-2026-Q4-5217`

DKIM is like a stamp a mail server puts on an email, so other servers can check it wasn't changed. The `bh` value is that stamp.

> **Note:** In real emails, the `bh` value is always 44 characters long and usually ends with `=`. Ours is only 24 characters, and only uses `0-9` and `a-f`. It doesn't look like a real one, so remember it. It will matter later.

## 3. Open the Excel macro

![Files inside the xlsm container](images/hidden-escrow-03.webp)

An Excel file (`.xlsm`) is really just a ZIP file with other files inside. Two of them are important:

- `xl/vbaProject.bin`: the macro (a small program)
- `xl/embeddings/oleObject1.bin`: the locked box that holds the secret

I use the `olevba` tool to show the macro code.

![Macro source shown by olevba](images/hidden-escrow-04.webp)

The macro explains how the secret was locked, like a cooking recipe:

1. Salt = SHA256(Gateway ID + `:` + DKIM `bh`). Join the two email values with `:` and hash them.
2. IKM = SHA256(Volume GUID). Hash the disk ID from the `.lnk` file.
3. Info = `MRL_ESCROW_REVIEW_Q4_V1`. A fixed label.
4. Key = HKDF(Salt, IKM, Info). Mix all three into one key.
5. Lock = AES-256-GCM. The box is laid out as `[Nonce 12 bytes][Tag 16 bytes][Secret data]`.

SHA-256 turns each clue (the email values and the disk ID) into a fixed-size fingerprint, and changing even one letter gives a totally different fingerprint. HKDF then blends these fingerprints with the label into one 32-byte key, so if any ingredient is even slightly wrong, the key is wrong too. Finally, AES-GCM uses that key to lock the secret and adds a seal (the tag). If you try to open it with the wrong key, the seal breaks and Python shows `MAC check failed`.

## 4. Read the spreadsheet cells

This script prints the text inside every sheet, so we don't have to open the file in Excel.

Script (`sheets.py`):

```python
import html, re, sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
for n in sorted(x for x in z.namelist() if x.startswith("xl/worksheets/")):
    cells = [c.strip() for c in re.sub(r"<[^>]+>", "\n", z.read(n).decode()).split("\n") if c.strip()]
    print(f"== {n}"); print("   " + html.unescape(" | ".join(cells)))
```

```bash
python3 sheets.py ledger.xlsm
```

![Text of every worksheet](images/hidden-escrow-05.webp)

Sheet 3 is marked RESTRICTED and shows:

- Company: `Lotus Harbor Escrow Ltd.` (Victoria, Seychelles)
- Transaction: `TX-2026-Q4-5217`, the same number as in the email
- Amount: `38,600,000 USD`
- Status: `SPLIT_PACKAGE_ACTIVE`

## 5. The shortcut file hides the disk ID

![Readable strings in the shortcut file](images/hidden-escrow-06.webp)

A Windows shortcut (`.lnk`) remembers more than just where a file is. It also secretly stores the computer name and the ID of the disk the file was on. That disk ID is called the volume GUID, and it is the piece the recipe needs.

`strings` only shows the readable text. The disk ID is hidden in the raw bytes, so we use a small script to read it.

Script (`lnk_tracker.py`):

```python
import sys, uuid
l = open(sys.argv[1], "rb").read()
i = l.find(b"\x03\x00\x00\xa0") - 4          # find where the hidden block starts
print("MachineID     :", l[i+16:i+32].rstrip(b"\0").decode())
d = l[i+32:i+96]
for name, off in (("Droid volume", 0), ("Droid object", 16), ("Birth volume", 32), ("Birth object", 48)):
    print(f"{name:14}:", uuid.UUID(bytes_le=d[off:off+16]))
```

```bash
python3 lnk_tracker.py shortcut.lnk
```

![Volume and object GUIDs from the shortcut](images/hidden-escrow-07.webp)

The disk ID we need is the Droid volume: `7c5d7cbd-9cbc-408a-a727-959891f3d1d5`

## 6. Build the key and unlock the box

First we take the locked box out of the Excel file:

![Extracting the workbook contents](images/hidden-escrow-08.webp)

The locked box is `extracted/xl/embeddings/oleObject1.bin`. As the macro said, it has three parts:

- the first 12 bytes are the nonce (a random starting number)
- the next 16 bytes are the tag (the seal)
- everything after that is the locked secret

Follow the recipe with the values as we found them.

Script (`try_recipe.py`):

```python
import hashlib, hmac, sys
from Crypto.Cipher import AES

def hkdf(salt, ikm, info, n=32):                  # the "key blender"
    prk = hmac.new(salt, ikm, hashlib.sha256).digest()
    out, t, i = b"", b"", 1
    while len(out) < n:
        t = hmac.new(prk, t + info + bytes([i]), hashlib.sha256).digest(); out += t; i += 1
    return out[:n]

gateway = "GW-PNH-FN-04"                          # from the email
bh      = "b9c00f6bfa4c81d09840d6dc"              # from the email (as written)
guid    = "7c5d7cbd-9cbc-408a-a727-959891f3d1d5"  # from the .lnk file
info    = b"MRL_ESCROW_REVIEW_Q4_V1"              # from the macro

salt = hashlib.sha256(f"{gateway}:{bh}".encode()).digest()
ikm  = hashlib.sha256(guid.encode()).digest()
key  = hkdf(salt, ikm, info)

blob = open(sys.argv[1], "rb").read()
nonce, tag, ct = blob[:12], blob[12:28], blob[28:]
AES.new(key, AES.MODE_GCM, nonce=nonce).decrypt_and_verify(ct, tag)
```

```bash
cd extracted/xl
python3 try_recipe.py embeddings/oleObject1.bin
```

![The first attempt fails the MAC check](images/hidden-escrow-09.webp)

Result: `MAC check failed`. The seal broke, so our key is wrong. The recipe is correct, so one of our values must be wrong. Let's check them one by one:

- Label: copied straight from the macro
- Gateway ID: clear and simple
- Disk ID: the value is right, but we don't know if the author wrote it in small letters, CAPITAL letters or with `{ }` around it
- DKIM `bh`: we already saw in step 2 that it looks wrong

Real values sometimes get extra characters stuck on the end. So we try shorter and shorter versions of `bh` (24 characters, then 23, then 22, and so on). For each one, we also try the disk ID written 6 different ways. That is only 144 tries, and it takes about one second.

We don't need to guess which try is right. The seal tells us: wrong key, it breaks; right key, the box opens.

Script (`sweep.py`):

```python
import hashlib, hmac, sys, uuid
from Crypto.Cipher import AES

def hkdf(salt, ikm, info, n=32):
    prk = hmac.new(salt, ikm, hashlib.sha256).digest()
    out, t, i = b"", b"", 1
    while len(out) < n:
        t = hmac.new(prk, t + info + bytes([i]), hashlib.sha256).digest(); out += t; i += 1
    return out[:n]

gateway, bh, info = "GW-PNH-FN-04", "b9c00f6bfa4c81d09840d6dc", b"MRL_ESCROW_REVIEW_Q4_V1"
g = uuid.UUID("7c5d7cbd-9cbc-408a-a727-959891f3d1d5")
spellings = [str(g), str(g).upper(), "{%s}" % g, "{%s}" % str(g).upper(), g.hex, g.hex.upper()]

blob = open(sys.argv[1], "rb").read()
nonce, tag, ct = blob[:12], blob[12:28], blob[28:]

tries = 0
for n in range(len(bh), 0, -1):                   # 24, 23, 22 ... 1 characters of bh
    for v in spellings:
        tries += 1
        key = hkdf(hashlib.sha256(f"{gateway}:{bh[:n]}".encode()).digest(),
                   hashlib.sha256(v.encode()).digest(), info)
        try:
            pt = AES.new(key, AES.MODE_GCM, nonce=nonce).decrypt_and_verify(ct, tag)
        except ValueError:
            continue                              # seal broke -> wrong guess, try the next one
        print(f"HIT after {tries} tries: bh = '{bh[:n]}' ({n} hex chars), GUID = {v}")
        open("package.json", "wb").write(pt); sys.exit()
print("no hit")
```

```bash
python3 sweep.py embeddings/oleObject1.bin
```

![The sweep finds the correct key](images/hidden-escrow-10.webp)

The box opened after 61 tries:

- The real `bh` is only the first 14 characters: `b9c00f6bfa4c81`
- The disk ID is the normal form (small letters, with dashes)

## 7. Open the package

```bash
python3 -m json.tool package.json
```

![Decrypted package with the authorization codes redacted](images/hidden-escrow-11.webp)

The package lists 3 payments, and each one has a flag. Only one is real, so we compare them with what we already know:

- Transaction: `TX-2026-Q4-5217`
- Company: Lotus Harbor Escrow (Seychelles)

Only the second payment matches both, so its authorization code is the flag.

## Flag

[flag omitted from the public copy]
