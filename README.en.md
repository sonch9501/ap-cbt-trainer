<div align="center">

# AP CBT Trainer

**Rehearse the real CBT exam screen before exam day.**

A browser-based practice simulator that recreates the computer-based testing (CBT) interface of Japan's<br>
**Applied Information Technology Engineer Examination (応用情報技術者試験) — Part B**.<br>
Load the official question PDFs and practice with the same timer, markers, memo, and calculator you'll use on the day.

[日本語](README.md) · [English](README.en.md)

![No install](https://img.shields.io/badge/install-none-brightgreen)
![Vanilla JS](https://img.shields.io/badge/vanilla-JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Offline](https://img.shields.io/badge/works-offline-blue)
![Data](https://img.shields.io/badge/data-stays%20in%20your%20browser-555)

<img src="docs/assets/exam.png" alt="Exam screen with marker, answer panel and calculator" width="900">

</div>

---

## Why?

Since the exam moved to CBT, **you don't just answer questions — you operate a UI under time pressure.**
Highlighting text, jumping between questions, flagging items for review, using an on-screen calculator,
and typing written answers with character limits all cost time if you meet them for the first time on exam day.

Paper past-exam PDFs don't train that. **AP CBT Trainer does.**

## Features

- 🖥️ **Faithful exam flow** — login → name check → input method → exam list → question selection (Q1 required + choose the rest) → exam → finish
- ⏱️ **Countdown timer** with automatic finish, **exam mode** (official time & rules) and **practice mode** (pick any questions, set your own time)
- 🖍️ **Markers** (red / blue / yellow, eraser, sizes) drawn directly on the question text
- 🧮 **On-screen calculator**, 📝 **memo pad**, 🔍 zoom, ◐ **invert colors**
- 🪟 **Question in a separate window**, **answer status** overview, **flag for review**
- ✍️ All answer types — single choice, multiple choice, dropdowns, one-line & multi-line text with live character counter
- 🚫 Optional **copy / paste / right-click lock** to match the real exam (use the on-screen Cut / Copy / Paste buttons)
- 📄 **PDF import** — pick an official question booklet PDF; page ranges and answer fields are auto-detected, then fine-tuned in an editor
- 💾 Saved in your browser (IndexedDB). Export / import question sets as JSON
- 🧪 Includes an **original sample exam** so you can try every control immediately

| Question selection | Exam screen |
|---|---|
| <img src="docs/assets/select.png" alt="Question selection dialog"> | <img src="docs/assets/exam.png" alt="Exam screen"> |

## Quick start

No build step, no dependencies. You only need a local web server (ES modules don't run from `file://`).

```bash
git clone https://github.com/sonch9501/ap-cbt-trainer.git
cd ap-cbt-trainer/web
python3 -m http.server 8770
# open http://127.0.0.1:8770
```

On macOS you can simply double-click **`起動.command`** ("Start").

Any user ID / password works on the login screen — it's there only to rehearse the flow.

## Using official past exams

1. Download a Part B (科目B / 午後) question booklet PDF from the [IPA website](https://www.ipa.go.jp/shiken/mondai-kaiotu/index.html).
2. **Question sets → Create from PDF**, select the file.
3. Check the detected questions and answer fields in the editor, then save.

PDFs are rendered locally with [PDF.js](https://mozilla.github.io/pdf.js/) — nothing is uploaded anywhere.

## Design choices

- **No scoring, by design.** The goal is to master the operation and time allocation. After finishing you see which questions you answered, time used, and how many answer fields you filled.
- **Zero dependencies** apart from a vendored PDF.js (4.10.38). Plain HTML / CSS / JavaScript modules.

## Project structure

```text
web/
├── index.html
├── css/app.css
└── js/
    ├── app.js       # screens: login, exam list, settings
    ├── exam.js      # exam screen: timer, markers, calculator, memo, answers
    ├── editor.js    # question-set editor
    ├── parser.js    # PDF → questions / answer fields detection
    ├── pdf.js       # PDF.js wrapper
    ├── store.js     # IndexedDB storage
    ├── widgets.js   # answer field components
    └── sample.js    # original sample questions
```

## Contributing

Bug reports about differences from the real CBT screen are especially welcome.
If this helps your exam prep, please leave a ⭐ so other candidates can find it.

## Disclaimer & copyright

This project is unofficial practice software intended to support study for the Applied Information Technology Engineer Examination. It is not authorized, supervised, or endorsed by the Information-technology Promotion Agency, Japan (IPA).

This repository does not contain any IPA exam questions. For past exam questions you import yourself, please follow the terms of use set by IPA.

This application does not guarantee a complete match with the actual exam environment.

If we receive a notice of rights infringement, we will review it and correct or remove content as necessary.

IPA's official terms for using past exam questions:
https://www.ipa.go.jp/shiken/faq.html

The bundled sample questions are original.
