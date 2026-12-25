# Silent Visitor

**Category:** Forensics | **Difficulty:** Hard | **Author:** T0x1cG | **Event:** AICA CTF 2026 - Final

> A workstation at Mekong Ridge Logistics started talking to an address nobody recognises after its user "just opened an invoice". We took a triage image of the disk. Answer the investigation desk's questions.
> Files: `SilentVisitor.7z` (`SilentVisitor.dd`)

## TL;DR

Triage image of a Windows 11 workstation → registry hives give the build and IP → Thunderbird profile gives the victim and a phishing mail from `billing@kh-invoice-center.test` → the mail's `invoice_tool.ps1` downloads `sys.exe` from a reversed-Base64 URL → `sys.exe` (stripped Go) talks to `203.0.113.57:5000`, writes `agent.id`, persists in HKCU Run, and hides an XOR-`0x5A` token → answer 15 questions on the desk → flag.

## Answers at a glance

| # | Question | Answer |
|---|---|---|
| 1 | SHA256 of the image | `c72d6741...ad376956e` |
| 2 | OS build | `26300` |
| 3 | Victim IP | `192.168.144.128` |
| 4 | Mail application | Thunderbird |
| 5 | Victim email | `dara.sok@mekongridge.test` |
| 6 | Attacker email | `billing@kh-invoice-center.test` |
| 7 | Malware URL | `https://tmpfiles.org/dl/48172093/sys.exe` |
| 8 | SHA256 of malware | `8289b920...e48e0342ec` |
| 9 / 10 | C2 IP / port | `203.0.113.57` / `5000` |
| 11 | First request | `http://203.0.113.57:5000/api/v2/register` |
| 12 | Identity file content | `AGENT-MRL-4471-WS07` |
| 13 | Persistence key | `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\SysUpdate` |
| 14 | Value data | `"C:\Users\whoami\Documents\sys.exe" -bg` |
| 15 | Secret token | `sv_7c19e4b2a05f83d6` |

## 1. The image (Q1)

```text
7z x SilentVisitor.7z   ->  SilentVisitor.dd (1 GiB)
```

![Hash and partition layout of the image](images/silent-visitor-01.webp)

Q1: `c72d6741722b5d7a5d1f5f47358c93bc7473362d17de5fccaac1108ad376956e`. One NTFS partition at sector 2048.

It's a triage image (only the important folders were collected), with one user, `whoami`:

![Files in the user profile](images/silent-visitor-02.webp)

A `sys.exe` in Documents and an `invoice_tool.ps1` in Downloads - both with a `Zone.Identifier` alternate data stream (= downloaded from the Internet).

There are two ways to work the image:

- **Option 1 - GUI:** FTK Imager to browse the image and export files, Eric Zimmerman's Registry Explorer for the hives (Q2-Q7, Q12-Q14). The malware itself (Q8-Q11, Q15) is analysed the same way in both options (sections 6 and 8).
- **Option 2 - command line:** The Sleuth Kit (`fls` / `icat`), `hivex`, `grep` - sections 2 to 7.

## Option 1 - FTK Imager + Registry Explorer

In FTK Imager: File → Add Evidence Item → Image File → `SilentVisitor.dd`, then Partition 1 → Windows [NTFS] → `[root]`.

**Q7 - the dropper.** `Users\whoami\Downloads\invoice_tool.ps1` in FTK's text view (toolbar TEXT):

![invoice_tool.ps1: reversed Base64 in $p, downloaded to Documents and started hidden](images/silent-visitor-03.webp)

`Users\whoami\Documents\sys.exe` has an alternate data stream (it shows as a child node in the tree). Its `Zone.Identifier` gives the download URL directly:

![The Zone.Identifier stream of sys.exe with its HostUrl](images/silent-visitor-04.webp)

**Q12 - identity file.** `Users\whoami\AppData\Roaming\SysUpdate\agent.id`:

![Contents of agent.id](images/silent-visitor-05.webp)

**Q4/Q5 - mail client and victim.** `AppData\Roaming\Thunderbird\Profiles\k3v9x2qa.default-release\prefs.js`:

![prefs.js shows the victim's address](images/silent-visitor-06.webp)

**Q6 - attacker.** `ImapMail\mail.mekongridge.test\INBOX` is a plain mbox file; the last mail is the phishing mail:

![The phishing mail in INBOX](images/silent-visitor-07.webp)

**Q2/Q3 - registry.** Export the hives from `Windows\System32\config` (right-click → Export Files..., one hive at a time):

![Exporting the registry hives](images/silent-visitor-08.webp)

![FTK Imager confirms the export](images/silent-visitor-09.webp)

Load SYSTEM and SOFTWARE in Registry Explorer (File → Load hive). Tools → Find (Ctrl+F) searches value names; search `CurrentBuildNumber`:

![Searching for CurrentBuildNumber](images/silent-visitor-10.webp)

Double-click the `Microsoft\Windows NT\CurrentVersion` hit to jump to the key - Q2: `26300`:

![CurrentBuildNumber in Registry Explorer](images/silent-visitor-11.webp)

Search `DhcpIPAddress` - only one interface has an address:

![Searching for DhcpIPAddress](images/silent-visitor-12.webp)

![The interface key with DhcpIPAddress = 192.168.144.128 (Q3)](images/silent-visitor-13.webp)

**Q13/Q14 - persistence.** Export `Users\whoami\NTUSER.DAT` the same way, load it, and open the Run key (Available bookmarks tab → Run):

![The SysUpdate value in the Run key](images/silent-visitor-14.webp)

For Q1 (image SHA-256) and Q8-Q11, Q15 (the malware), export `sys.exe` and continue with sections 6 and 8 below.

## Option 2 - command line

## 2. System information from the registry (Q2, Q3)

Extract the hives with `icat` (SYSTEM, SOFTWARE, NTUSER.DAT, Amcache) and query them with `hivexget`.

Q2 - build number (`SOFTWARE\Microsoft\Windows NT\CurrentVersion`):

![Build number from the SOFTWARE hive](images/silent-visitor-15.webp)

`CurrentBuildNumber = 26300`. (`ProductName` still says "Windows 10 Pro" - a well-known quirk of Windows 11; the build number is what counts.)

Q3 - IP address (`SYSTEM\ControlSet001\Services\Tcpip\Parameters\Interfaces\{GUID}\DhcpIPAddress`):

![IP address from the SYSTEM hive](images/silent-visitor-16.webp)

Only one interface has an address: `192.168.144.128`.

## 3. The mail client (Q4, Q5)

![Thunderbird installation and profile](images/silent-visitor-17.webp)

- Q4: `Program Files\Mozilla Thunderbird` + a profile in `AppData\Roaming\Thunderbird` → Thunderbird.
- Q5: `prefs.js` → `mail.identity.id1.useremail` = `dara.sok@mekongridge.test`.

## 4. The phishing mail (Q6)

Thunderbird stores each IMAP folder as an mbox file. List the mails in the INBOX:

![Mails in the INBOX](images/silent-visitor-18.webp)

Two internal mails and one from an outside domain. Read it:

![The phishing mail](images/silent-visitor-19.webp)

Q6: the attacker is `billing@kh-invoice-center.test`. The mail pushes the victim to download and run `invoice_tool.ps1` "from our official repository".

## 5. The dropper (Q7)

![The dropper script and its decoded URL](images/silent-visitor-20.webp)

`invoice_tool.ps1` stores the URL as reversed Base64 (`-join $p[($p.Length-1)..0]` reverses the string), then downloads it to `Documents\sys.exe` and starts it hidden. Reverse + decode gives Q7: `https://tmpfiles.org/dl/48172093/sys.exe`

The `Zone.Identifier` alternate data streams (Mark of the Web) confirm both downloads:

![Zone.Identifier streams of both files](images/silent-visitor-21.webp)

## 6. The malware (Q8 - Q11)

![Hash, file type and strings of sys.exe](images/silent-visitor-22.webp)

- Q8: SHA256 `8289b920e7175a1917f14239b5ea1d4e0726969e2d034a0e48ed12e48e0342ec`
- A 64-bit Windows GUI executable (stripped Go binary).
- Strings show the C2 base URL `http://203.0.113.57:5000` (Q9 IP, Q10 port 5000) and the path `/api/v2/register` (Go stores strings back-to-back, so it's printed as `/api/v2/registerhttp`) → Q11: `http://203.0.113.57:5000/api/v2/register`.
- Also: the headers `X-Host`, `X-Agent-Token`, the user agent `SysUpdate/1.4`, and a file name `agent.id`.

It was executed: there is a Prefetch file and an Amcache entry:

![Prefetch and Amcache evidence of execution](images/silent-visitor-23.webp)

## 7. Identity file and persistence (Q12 - Q14)

The malware writes its ID to `%APPDATA%\SysUpdate\agent.id`:

![Reading agent.id](images/silent-visitor-24.webp)

Q12: `AGENT-MRL-4471-WS07`

Persistence is in the user's Run key (`NTUSER.DAT\Software\Microsoft\Windows\CurrentVersion\Run`):

![The Run key from NTUSER.DAT](images/silent-visitor-25.webp)

- Q13: `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\SysUpdate` (next to the legitimate OneDrive entry)
- Q14: `"C:\Users\whoami\Documents\sys.exe" -bg`

## 8. Reversing the secret token (Q15)

The token is sent as `X-Agent-Token`, but it isn't in the strings - it's encoded. The binary is a stripped Go program, so first recover the function names with GoReSym (it reads Go's pclntab, which survives stripping):

![GoReSym recovers main.main](images/silent-visitor-26.webp)

`main.main` is at `0x657400` - `0x6579b7` (the small `secret()` helper was inlined into it). Disassemble that range and look for a decode loop:

![The XOR decode loop](images/silent-visitor-27.webp)

The loop reads bytes from a global byte slice (pointer at `0x8ef620`, length at `0x8ef628`), XORs each byte with `0x5A`, and writes it to a new buffer. Read the slice header, then the 19 bytes it points to, and XOR them:

![Decoding the token](images/silent-visitor-28.webp)

Q15: `sv_7c19e4b2a05f83d6`

(In Ghidra/IDA the same loop appears as `out[i] = blob[i] ^ 0x5a` inside `main.main`.)

## 9. The investigation desk

Connect to the instance (`ncat --ssl <host> 1337`) and answer the questions. A wrong answer just asks again. (Below the same desk program is run locally with `nc`.)

![Answering questions 1 to 8](images/silent-visitor-29.webp)

![Answering questions 9 to 15 (flag redacted)](images/silent-visitor-30.webp)

## Flag

[flag omitted from the public copy]
