---
title: Photo Graph
concept: true
summary: >-
  Organises thousands of personal photos on your own computer: automatic categories, search by what's in a
  photo, and a map of people and events. Nothing is uploaded.
status: Working prototype
services:
  - ai-integration
  - automation
stack:
  - Python
  - Local AI models
featured: true
order: 3
publishedAt: 2026-12-12
---

## The problem

Most families and small businesses have years of photos spread across phones, laptops and old drives:
receipts, documents, events, people. Finding one picture means scrolling for minutes. Cloud services can
sort them, but only after you upload everything.

We wanted to know how much of that sorting could happen privately, on an ordinary computer, with no internet
connection at all.

## What we built

Photo Graph reads a folder of photos and builds an index you can search and browse in your browser:

- **Automatic categories**, named after what appears in the photos. You can rename them.
- **Search by what's inside**: text written in the photo, objects, or file and folder names. You can also
  search by meaning, in English or Hindi.
- **People and events.** Similar faces are grouped so you can name them once, and photos taken close together
  in time become events.
- **A graph of connections** between people, events and categories, with network, circle and timeline views.
- **Housekeeping**: exact duplicates, near-identical shots (sharpest first), and blurry or badly lit photos.
- **Your own detectors.** Type a word, then teach it with "Not this" until it finds what you mean.

## Decisions that matter

**Your photos are only ever read.** Photo Graph never moves, edits or deletes an original. Everything it learns
is stored separately.

**Private by design.** The app only listens on the computer it runs on. Viewing your photos from a phone on the
same Wi-Fi is optional: it stays off until you set a password for it. Indexing and browsing work offline, with
telemetry switched off.

**Honest about its limits.** Every category and detection is labelled as a guess. The optional AI description
feature runs a local model only while it's working, then shuts it down so the computer stays usable. We also
say plainly that the index is stored without encryption, so people can decide where to keep it.

**Picks up where it stopped.** Indexing a large collection takes time. It can be stopped at any point and
continues from the same place next time.

## How it is built

A Python app with a small local web server. Several open AI models run on the computer itself: one reads text
and objects, another double-checks matches, and an optional larger model writes descriptions. No photo or
result is sent anywhere.

## What this means for your project

If your business has a pile of documents, images or records that nobody can find anything in, the same ideas
apply: sort it automatically, keep the originals untouched, and keep private data on your own machines.
