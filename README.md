# Hedge ID Finder

**Hedge Pensions Smart Matcher + Schedule Generator**

A browser-based Excel matching tool for pension workflows. It compares a **Name List** (records missing IDs) against a **Master List** (records with IDs), then generates a match audit file and a submission-ready schedule — all client-side, with no backend and no file uploads.

🔗 **Live app:** https://ekafui07.github.io/Hedge-ID-Finder/

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [File Requirements](#file-requirements)
- [Getting Started](#getting-started)
- [Usage Guide](#usage-guide)
- [Output Files](#output-files)
- [Matching Behavior](#matching-behavior)
- [Troubleshooting](#troubleshooting)
- [Privacy](#privacy)
- [Templates](#templates)

---

## Overview

A landing page (`index.html`) guides users and links to the full matcher app (`app.html`). The app:

1. Loads two Excel files (`.xlsx` / `.xls`)
2. Lets you map the correct columns for each file
3. Finds the member ID for each name record, by name, with National ID and SSNIT numbers as supporting evidence (`matcher.js`)
4. Auto-accepts high-confidence matches using a configurable threshold
5. Collects every doubtful case into one review queue at the end, each with the reason it needs a decision
6. Shows a full results table with status and confidence
7. Exports two downloadable output files

## Features

| Feature | Description |
|---|---|
| Two-file matching | Name List vs. Master List |
| Flexible column mapping | Choose which columns represent first/other/last names and ID |
| Fuzzy name matching | Handles misspellings, name order differences, and partial variations |
| Confidence threshold slider | Controls when a match is auto-accepted |
| Manual review modal | Resolve uncertain matches interactively |
| "Not Found" review | Re-check unresolved rows after the first pass |
| Dual export | Match audit file + branch/date-formatted submission file |
| Privacy-first | All processing happens in-browser |

## File Requirements

### Name List (missing IDs)
- **Required:** First Name, Last Name, Basic Salary, 2nd Tier
- **Optional:** Other Name, National ID, SSNIT ID

### Master List (contains IDs)
- **Required:** ID Column, First Name, Last Name
- **Optional:** Other Name, National ID, SSNIT ID (map these when both files have them: they help tell apart members who share a name)

> **Note:** The same name appearing twice with two different pension IDs in the Master List is normal and expected — not a data error.

## Getting Started

### Option A — Use the hosted app
Open: https://ekafui07.github.io/Hedge-ID-Finder/

### Option B — Run locally
1. Clone or download this repository
2. Open `index.html` in a modern browser and click **"Open Matcher"** to launch the app (`app.html`)

No install, no build step, no server process required.

## Usage Guide

1. **Upload files** — Name List and Master List
2. **Map columns** — select the right fields for names and IDs (the run button enables once all required fields are mapped)
3. **Set output metadata** — Branch / Management Unit, Region (pick one of the 10), Cycle Date, Investment Date (type mm/dd/yyyy or use the calendar; click the month name to jump to another month)
4. **Set confidence threshold** — default 80%; higher = stricter auto-matching, lower = more auto-matches but potentially less accurate
5. **Run comparison** — progress bar updates as rows are processed
6. **Resolve uncertain matches** — for rows below threshold, choose the correct candidate or skip as `NOT FOUND`
7. **Review results** — check summary stats (auto matched / manually matched / not found), filter/search the table, optionally re-run **Review Not Found**
8. **Download outputs** — Match Results and Submission File

## Output Files

### Match Results
- Name List Name
- Found ID
- Master List Name
- Confidence
- Status (`Auto`, `Manual`, `Not Found`)
- Note (why it matched, or why it needs attention)

### Submission File
- Branch
- Membership ID
- First Name / Other Names / Surname
- Cycle Date / Investment Date
- Basic Salary / 2nd Tier / 3rd Tier fields
- Management Unit / Region

Rows marked `NOT FOUND` are included so they can be corrected later.

## Matching Behavior

An ID is filled in automatically only when the evidence points to **one** member. Everything else is a question for you.

- **The name decides.** Names are compared word by word, ignoring order, titles, punctuation and common spelling differences (Mensah/Mensa, Adjei/Agyei, Kwasi/Kwesi). Small typing mistakes lower the score.
- **ID numbers only support a name.** The member file is typed in by people, so a National ID or SSNIT number can sit on the wrong member or on several. A matching number separates two members with the same name, but never assigns an ID by itself. Numbers that appear more than once in either file are ignored.
- **Look-alikes stay apart.** Yaw/Yaa and Kojo/Kwasi are different people, not misspellings.
- **It always asks when** two members share the name, an ID is already used on another row, the name and the ID number point to different members, a common name has a different ID number, or a middle name is missing on a common name.
- **The threshold** applies to the name score, after those checks.

In the review popup, press `1`-`8` to choose, `S` to skip and `B` to go back.

### Schedule Comparer

`compare.html` uses the same rules to compare last month's submission with this month's list. Each name is looked for on last month's schedule first, then in the member ID file (optional, but recommended). Anyone who had no ID last month is looked up again. When two people share a name, the popup lists the one with the same salary as last month first. **Review Missing IDs** goes back to every row still without an ID.

### Code

| File | What it does |
|---|---|
| `matcher.js` | Matches names to member IDs |
| `reconcile.js` | Month-to-month matching, on top of `matcher.js` |
| `page-tools.js` | Spreadsheet helpers, the region list and the review popup, shared by both pages |
| `date-picker.js` | The date boxes and calendar, shared by both pages |

Run the matching tests with `node --test`.

## Troubleshooting

| Issue | Fix |
|---|---|
| "Run Comparison" stays disabled | Confirm both files are uploaded and all required column mappings are selected |
| Too many wrong auto matches | Increase the confidence threshold |
| Too many manual prompts | Lower the threshold slightly |
| Unexpected empty values in output | Re-check salary/tier mappings and input data quality |

## Privacy

All processing happens in the browser. Your spreadsheets never leave your machine.

## Templates

Available in the repository root:
- `ID_Template.xlsx` — example ID/metadata template
- `LIST_TEMPLATE.xlsx` — example Name List template

Open the landing page (`index.html`) and use the **"Download ID Template"** / **"Download List Template"** buttons to save the sample files.

If published via GitHub Pages, `index.html` is the landing page users see first; `app.html` contains the full matcher app.
