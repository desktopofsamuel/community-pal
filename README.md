# WhatsApp Group Conversation Analyzer

A local-first React app for exploring WhatsApp group exports (`_chat.txt`) with charts, participant insights, and date-range filtering.

![Screenshot of WhatsApp Group Conversation Analyzer](https://media.cleanshot.cloud/media/159251/EBpDZiDOks7ACfOW2yXbwAkarCsft9mo6q58zzMq.jpeg?Expires=1774387955&Signature=OKZEANptaEtxqffhrHzSfbqBVGctHudyKhVYkpDtdS97HpW8oT7y9Yh1XJ5WdPAioFrbZ30oVFUvl4vbxRD0b7FVQp3u6uF5-uvoc5sh6cICpvc-89izH20uIG-xihIedhIC8X~bVsNbCuRPnCXaWBhdyKoVaFmeULJP~GjIO83i6trun3zy1irgwIyS~FVw6oA8putpVmwx9bGmLzJpA0xBmEqUcUSaXJPQISvqIE4R51k3nLBxZH0bhy8v2FhEt6nh9E5WwuCjDr8xdVsAQRMoQypVxJsAmI-1HSEz-V3J5LgFloORDYj8Vpbc-zLi7yvQ02iQBCjqpDoR4lI9XQ__&Key-Pair-Id=K269JMAT9ZF4GZ)

## Features

- Parse WhatsApp exported chat files directly in the browser
- Drag-and-drop or click-to-upload `_chat.txt`
- View total messages, active participants, and top senders
- Analyze message trends over time with adaptive granularity
- Filter data by date ranges and quick period presets
- Calendar-style message heatmap by day
- All processing is done client-side (no backend required)

## Tech Stack

- React 19
- Vite 8
- Recharts (charts)
- `date-fns` + `react-day-picker` (date controls)
- Tailwind CSS 4
- Radix UI primitives

## Getting Started

### Prerequisites

- Node.js 18+ (Node.js 20+ recommended)
- `pnpm`

### Install

```bash
pnpm install
```

### Run in Development

```bash
pnpm dev
```

The app will run on Vite's local dev server (usually `http://localhost:5173`).

### Build for Production

```bash
pnpm build
```

### Preview Production Build

```bash
pnpm preview
```

## How to Export WhatsApp Chat

1. Open the target WhatsApp group.
2. Export the chat without media.
3. If WhatsApp gives you a ZIP, unzip it locally.
4. Upload the exported `_chat.txt` file into this app.

For best results, disable advanced privacy settings in WhatsApp that can hide message details before exporting.

## Privacy

- Your chat file is parsed entirely in your browser.
- No server upload is required for analysis.

## Project Structure

- `main.jsx` - app entry point
- `index.jsx` - main analyzer UI and parsing/aggregation logic
- `index.html` - Vite HTML shell
- `package.json` - scripts and dependencies

## Scripts

- `pnpm dev` - start development server
- `pnpm build` - create production build
- `pnpm preview` - preview production build locally