# Tuk-Tuk Odyssey

**Category:** Forensics | **Difficulty:** Medium | **Author:** T0x1cG | **Event:** AICA CTF 2026 - Final

> A rider's phone captured traffic from the TukTukGo app while he "checked prices" in forty cities.
> Every city hands out a promo code. Only one of them is real: the one for the city where he actually was when he shared his trip.
> Where was he, and what is the real code?
> File: `tuk_tuk.pcapng`

## TL;DR

40 city lookups each return a base64 JSON with a promo code → the single `POST /v1/trip/share` has an `X-Trip-Ref` header → Base32 → GPS coordinates `13°05'44.5"N 103°12'08.0"E` → reverse geocode → Battambang → base64 body of the `name=Battambang` lookup → flag.

| Step | Technique | Tool |
|---|---|---|
| 1 | Overview of the HTTP traffic | Wireshark, `tshark` |
| 2 | Find the odd request out | `tshark -T fields` + `uniq -c` |
| 3 | Decode the trip reference | Base32 (`base32 -d` / CyberChef) |
| 4 | Coordinates → city | OpenStreetMap / Nominatim |
| 5 | Read that city's response | Follow HTTP stream, Base64 |

## 1. Overview

The capture is 808 packets from one phone (`192.168.50.23`) talking plain HTTP to `api.tuktukgo.example` (`203.0.113.88`), plus some Android connectivity checks (`/generate_204`).

![Capture summary](images/tuk-tuk-odyssey-01.webp)

Open it in Wireshark and filter `http.request`: the app looks up city after city (`/v1/city/lookup?name=...`) and the drivers nearby (`/v1/drivers/nearby?city=...`).

![The capture in Wireshark](images/tuk-tuk-odyssey-02.webp)

![Wireshark with the display filter http.request: 77 HTTP requests](images/tuk-tuk-odyssey-03.webp)

## 2. Find the request that is different

Every lookup response contains a promo code, so we can't just grep for the flag prefix (the body is base64-encoded anyway). The description says the real code is for the city where he was when he shared his trip, so look for a "share" action. Count the request methods and endpoints:

```bash
tshark -r tuk_tuk.pcapng -Y http.request -T fields -e http.request.method | sort | uniq -c
tshark -r tuk_tuk.pcapng -Y http.request -T fields -e http.request.uri | cut -d? -f1 | sort | uniq -c
```

![Request methods](images/tuk-tuk-odyssey-04.webp)

![Request endpoints](images/tuk-tuk-odyssey-05.webp)

76 requests are `GET`, and exactly one is a `POST`, to `/v1/trip/share`. Filter `http.request.method==POST` in Wireshark:

![The only POST, with an unusual X-Trip-Ref header in the hex pane](images/tuk-tuk-odyssey-06.webp)

The full HTTP headers with `tshark`:

![Following the HTTP stream of the POST](images/tuk-tuk-odyssey-07.webp)

![Full request headers](images/tuk-tuk-odyssey-08.webp)

The body is only a contact number (`{"share": "contact:+855xxxxxxx"}`), but the custom header `X-Trip-Ref: GEZ4FMBQGUTTINBOGURE4IBRGAZ4FMBRGITTAOBOGAREK` is interesting. Only uppercase A-Z and digits 2-7 → this is Base32 (without the `=` padding).

## 3. Decode the trip reference

The string is 45 characters long; Base32 needs a multiple of 8, so add `===` padding:

![Decoding the trip reference](images/tuk-tuk-odyssey-09.webp)

The same in CyberChef with From Base32:

![CyberChef: From Base32](images/tuk-tuk-odyssey-10.webp)

The trip reference is a GPS position in degrees/minutes/seconds: `13°05'44.5"N 103°12'08.0"E`.

## 4. Where is that?

Convert to decimal: 13 + 5/60 + 44.5/3600 = 13.095694, 103 + 12/60 + 8/3600 = 103.202222, then search it on OpenStreetMap (reverse geocoding with Nominatim):

![13.095694, 103.202222 is Street 202, Battambang, Cambodia](images/tuk-tuk-odyssey-12.webp)

The rider was in Battambang. (Pailin, Sisophon and Pursat are also in the capture and are nearby - they are the traps for anyone who only guesses "somewhere in western Cambodia".)

## 5. Read Battambang's promo code

Find the lookup for Battambang (`http.request.uri contains "Battambang"` → frame 432, TCP stream 41) and follow the HTTP stream (Wireshark: right click → Follow → HTTP Stream, or with `tshark`):

![The HTTP stream of the Battambang lookup](images/tuk-tuk-odyssey-13.webp)

Base64-decode the response body to read the promo code:

![The decoded response (flag redacted)](images/tuk-tuk-odyssey-14.webp)

## Flag

[flag omitted from the public copy]
