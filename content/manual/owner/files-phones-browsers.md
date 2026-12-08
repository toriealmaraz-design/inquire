---
title: Photos, phones and browsers
audience: owner
last_reviewed: 2026-12-08
order: 24
---

# Photos, phones and browsers

## iPhone photos and large images

Photos (including iPhone HEIC/HEIF originals and large 12MP+ images) are prepared in the browser before upload:

- The real image type is read from the file contents, not the filename.
- HEIC/HEIF photos are converted to JPEG, large photos are downscaled, EXIF orientation is applied, and GPS/EXIF metadata is stripped by re-encoding.
- The limit is 25 MB per file. Over-limit files are rejected with a clear message such as “This photo is 18 MB. The limit is 25 MB.”

Where a device cannot decode HEIC at all, the original HEIC file is uploaded instead and remains downloadable; deliverable uploads are still verified server-side by content (magic bytes) before they can be submitted for review.

## In-app browsers (TikTok, Instagram and similar)

Inside those apps’ built-in browsers, downloads use same-tab navigation instead of popups, and a banner on intake, tracking and chat pages offers “Copy this link” for opening the page in a full browser. Returning clients can always recover with their **ticket number** on the tracking page (status needs nothing else) plus the **phone or email used for the brief** to download files or reopen their ticket chat — no account or stored browser state required.

## Keyboards, colour scheme and lost input

- Forms use dynamic viewport units, and the field being typed in is scrolled clear of the mobile keyboard. Floating chat/HUD buttons sit above the bottom edge and dashboards keep bottom padding for the mobile tab bar.
- The app is dark by design: `color-scheme: dark` is set globally, so native inputs, date pickers, selects and scrollbars stay dark and readable whether the phone is in light or dark mode.
- Intake progress saves per step in this browser for 7 days (without contact details) and restores on return; leaving with unsaved changes asks first. Admin ticket filters, page and view are kept in the URL, and scroll position restores on Back.

## Times and deadlines

Timestamps are stored in UTC (`timestamptz`). Deadlines are computed on the server and shown with an explicit GMT label plus relative text — for example “Fri 14 Mar, 5:00 PM GMT · in 5 h” — so a client abroad sees exactly the same deadline. Scheduled jobs run in UTC (see `vercel.json`).
