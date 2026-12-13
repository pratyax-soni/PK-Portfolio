---
title: PeakCut
concept: true
summary: >-
  Turns long videos and live streams into captioned vertical clips, ready to post. Free, open source and runs
  on your own computer.
status: Open source (MIT licence)
services:
  - ai-integration
  - automation
  - web-apps
stack:
  - Python
  - FastAPI
  - FFmpeg
  - PostgreSQL
cover: ../../assets/projects/peakcut-home.webp
coverAlt: >-
  The PeakCut dashboard on a fresh install: a box to paste a YouTube, Twitch or Kick link, buttons to upload a video and make clips, and counters for recording, clips and posts.
featured: true
order: 2
publishedAt: 2026-12-12
---

## The problem

Short vertical clips are how most people now discover a creator. Cutting them by hand means scrubbing
through hours of video, finding the moments worth sharing, reframing them for a phone screen, typing
captions and posting each one. It is slow, repetitive work, and it is exactly the kind of work software should
take over.

## What we built

PeakCut is a tool that does the whole job. Paste a YouTube, Twitch or Kick link, or upload a file, and it:

1. **Transcribes the audio** on your own machine, so the audio never leaves it.
2. **Picks the moments** most likely to hold a stranger's attention, using an AI model you choose.
3. **Cuts each moment to 9:16**, adds word-by-word captions in one of three styles and a short hook.
4. **Posts them**, if you want: connect YouTube, Instagram and TikTok, then queue clips or post them
   automatically, with spacing between posts and a daily limit.

It can also **record a live stream** and clip the highlights while the stream is still running, using
loudness, chat activity and what is being said.

Each creator gets their own workspace with channels, clip settings, posting rules and an activity log.

## Decisions that matter

**Bring your own AI, or none.** PeakCut works with Gemini, OpenAI, Grok, Groq, OpenRouter, Claude, a model
running locally through Ollama, or any service that speaks the common chat format. With no AI key at all, it
still works: clips are then picked by loudness. You pay the AI service directly, and an **AI usage** page shows
how many requests each video took.

**Simple on your own computer, safe on a server.** On a personal computer it opens straight into the
dashboard with no sign-in. On a shared server, accounts switch on, with email or Google sign-in, and admin
rights can only be granted on the server itself, never through a web request.

**Keys stay out of the code.** API keys live in a settings file or the app's own data folder, both ignored by
version control.

**One-server deployment.** For teams, it ships with a ready setup for a single server with PostgreSQL and
automatic HTTPS.

## How it is built

A Python server (FastAPI) runs the clip pipeline, live recording and accounts. Video work is done with FFmpeg
and yt-dlp, and speech is transcribed locally with an open speech model. The pages are plain HTML, CSS and
JavaScript with no build step. It uses SQLite on a personal computer and PostgreSQL on a server.

## What this means for your project

PeakCut is automation in its purest form: a long, manual routine turned into a few clicks, with the person
still in control of what gets posted. The same approach works for invoices, reports and follow-ups in any
business.
